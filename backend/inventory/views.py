from django.db import transaction
from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from accounts.permissions import PerActionPermissionMixin
from admin_extras.models import log_action
from catalog.models import Category
from ims.api import MAX_QTY, BranchScopedMixin, lines_of, to_int

from . import queries, services
from .models import InventoryItem, StockMovement, StockTransfer, StockTransferLine, Stocktake, StocktakeLine


class InventoryItemSerializer(serializers.ModelSerializer):
    sku = serializers.CharField(source="product.sku", read_only=True)
    name = serializers.CharField(source="product.name", read_only=True)
    unit = serializers.CharField(source="product.unit", read_only=True)
    category = serializers.CharField(source="product.category.name", read_only=True, default=None)
    value_paisa = serializers.SerializerMethodField()
    # The product's usual supplier: "Order these" preselects it on the new purchase order.
    supplier = serializers.IntegerField(source="product.supplier_id", read_only=True, default=None)

    class Meta:
        model = InventoryItem
        fields = ["id", "product", "sku", "name", "unit", "category", "quantity_on_hand", "reorder_point",
                  "reorder_qty", "weighted_avg_cost_paisa", "allow_negative", "value_paisa", "supplier"]
        read_only_fields = ["product", "quantity_on_hand", "weighted_avg_cost_paisa"]
        extra_kwargs = {"reorder_point": {"min_value": 0, "max_value": MAX_QTY},
                        "reorder_qty": {"min_value": 0, "max_value": MAX_QTY}}

    def get_value_paisa(self, item):
        return max(item.quantity_on_hand, 0) * item.weighted_avg_cost_paisa


class StockRowSerializer(serializers.Serializer):
    """One product's stock at the branch (inventory.queries.branch_stock): the
    same fields as InventoryItemSerializer, ``id`` None when never stocked here."""

    id = serializers.IntegerField(source="item_id", allow_null=True)
    product = serializers.IntegerField(source="pk")
    sku = serializers.CharField()
    name = serializers.CharField()
    unit = serializers.CharField()
    category = serializers.CharField(source="category.name", default=None)
    quantity_on_hand = serializers.IntegerField(source="on_hand")
    reorder_point = serializers.IntegerField()
    reorder_qty = serializers.IntegerField()
    weighted_avg_cost_paisa = serializers.IntegerField(source="avg_cost")
    allow_negative = serializers.BooleanField()
    value_paisa = serializers.SerializerMethodField()
    supplier = serializers.IntegerField(source="supplier_id", default=None)
    stocked = serializers.BooleanField()

    def get_value_paisa(self, row):
        return max(row.on_hand, 0) * row.avg_cost if row.stocked else 0


class MovementSerializer(serializers.ModelSerializer):
    sku = serializers.CharField(source="product.sku", read_only=True)
    name = serializers.CharField(source="product.name", read_only=True)
    by_name = serializers.CharField(source="by.username", read_only=True, default=None)

    class Meta:
        model = StockMovement
        fields = ["id", "product", "sku", "name", "type", "qty", "unit_cost_paisa", "ref", "ref_type", "at",
                  "by_name", "reason"]


class InventoryItemViewSet(BranchScopedMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin,
                           mixins.UpdateModelMixin, viewsets.GenericViewSet):
    serializer_class = InventoryItemSerializer
    queryset = InventoryItem.objects.select_related("product", "product__category")
    action_perms = {"list": ("inventory.view",), "retrieve": ("inventory.view",), "summary": ("inventory.view",)}
    default_perms = ("inventory.adjust",)
    # Writes name their branch in the body (accounts.permissions.target_branch).
    target_perms = {"adjust": "inventory.adjust", "stock_settings": "inventory.adjust"}
    http_method_names = ["get", "patch", "post"]

    def list(self, request):
        """Every product of the business at this branch, stocked here or not
        (inventory.queries). Filters use the same definitions as the tiles."""
        from django.db.models import Q

        rows = queries.branch_stock(request.branch)
        p = request.query_params
        if q := p.get("q"):
            rows = rows.filter(Q(name__icontains=q) | Q(sku__icontains=q))
        for flag, cond in (("low", queries.LOW), ("out", queries.OUT), ("negative", queries.NEGATIVE),
                           ("not_stocked", queries.NOT_STOCKED)):
            if p.get(flag) == "1":
                rows = rows.filter(cond)
        page = self.paginate_queryset(rows)
        return self.get_paginated_response(StockRowSerializer(page, many=True).data)

    @action(detail=False, methods=["get"])
    def summary(self, request):
        return Response(queries.stock_counts(request.branch))

    @action(detail=False, methods=["post"], url_path="settings")
    def stock_settings(self, request):
        """Reorder point, reorder quantity and "allow below zero" for a product
        at this branch, stocked here yet or not (a settings row, no stock change)."""
        from catalog.models import Product

        product_id = to_int(request.data.get("product"), "product", min_value=1)
        branch = request.target_branch
        if not Product.objects.filter(pk=product_id, org_id=branch.org_id).exists():
            raise serializers.ValidationError({"product": "Unknown product"})
        item, _ = InventoryItem.objects.get_or_create(
            branch=branch, product_id=product_id,
            defaults={"weighted_avg_cost_paisa": Product.objects.get(pk=product_id).cost_price_paisa})
        ser = InventoryItemSerializer(item, data={k: request.data[k] for k in ("reorder_point", "reorder_qty",
                                                                                "allow_negative") if k in request.data},
                                      partial=True)
        ser.is_valid(raise_exception=True)
        self.perform_update(ser)
        return Response(ser.data)

    def perform_update(self, serializer):
        item = serializer.save()
        log_action(self.request.user, "inventory.settings", item, item.branch, self.request,
                   reorder_point=item.reorder_point, allow_negative=item.allow_negative)

    @action(detail=False, methods=["post"])
    def adjust(self, request):
        product_id = to_int(request.data.get("product"), "product", min_value=1)
        delta = to_int(request.data.get("qty"), "qty", min_value=-MAX_QTY, max_value=MAX_QTY)
        reason = request.data.get("reason", "")
        branch = request.target_branch
        with transaction.atomic():
            item = services.adjust_stock(branch, product_id, delta, request.user, reason)
        log_action(request.user, "inventory.adjusted", item, branch, request, qty=delta, reason=reason)
        return Response(InventoryItemSerializer(InventoryItem.objects.get(pk=item.pk)).data)


class MovementViewSet(BranchScopedMixin, viewsets.ReadOnlyModelViewSet):
    serializer_class = MovementSerializer
    queryset = StockMovement.objects.select_related("product", "by")
    default_perms = ("inventory.view",)

    def get_queryset(self):
        qs = super().get_queryset()
        if product := self.request.query_params.get("product"):
            qs = qs.filter(product_id=product)
        if mtype := self.request.query_params.get("type"):
            qs = qs.filter(type=mtype)
        return qs


# --- Transfers ---------------------------------------------------------------

class TransferLineSerializer(serializers.ModelSerializer):
    sku = serializers.CharField(source="product.sku", read_only=True)
    name = serializers.CharField(source="product.name", read_only=True)

    class Meta:
        model = StockTransferLine
        fields = ["id", "product", "sku", "name", "qty_sent", "qty_received", "unit_cost_paisa", "variance_reason"]
        read_only_fields = ["qty_received", "unit_cost_paisa", "variance_reason"]


class TransferSerializer(serializers.ModelSerializer):
    lines = TransferLineSerializer(many=True)
    from_branch_code = serializers.CharField(source="from_branch.code", read_only=True)
    to_branch_code = serializers.CharField(source="to_branch.code", read_only=True)
    by_name = serializers.CharField(source="by.username", read_only=True)

    class Meta:
        model = StockTransfer
        fields = ["id", "from_branch", "from_branch_code", "to_branch", "to_branch_code", "status", "started_at",
                  "by_name", "dispatched_at", "received_at", "note", "lines"]
        read_only_fields = ["from_branch", "status", "dispatched_at", "received_at"]

    def validate_to_branch(self, branch):
        from_branch = self.context["request"].target_branch
        if branch == from_branch:
            raise serializers.ValidationError("Cannot transfer to the same branch")
        if not branch.is_active:
            raise serializers.ValidationError("Destination branch is inactive")
        if branch.org_id != from_branch.org_id:
            # Moving stock to another business is a sale between businesses, not a transfer.
            raise serializers.ValidationError("Transfers stay within one business")
        return branch

    def validate_lines(self, lines):
        if not lines:
            raise serializers.ValidationError("Add at least one line")
        if any(l["qty_sent"] <= 0 for l in lines):
            raise serializers.ValidationError("Quantities must be positive")
        # Only this business's products move between its branches (and another business's
        # product id must not come back in the reply with its name and SKU).
        org_id = self.context["request"].target_branch.org_id
        if any(l["product"].org_id != org_id for l in lines):
            raise serializers.ValidationError("Unknown product")
        return lines

    @transaction.atomic
    def create(self, data):
        lines = data.pop("lines")
        transfer = StockTransfer.objects.create(**data)
        StockTransferLine.objects.bulk_create([StockTransferLine(transfer=transfer, **l) for l in lines])
        return transfer


class TransferViewSet(PerActionPermissionMixin, mixins.CreateModelMixin, mixins.ListModelMixin,
                      mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """Visible to both the sending and receiving branch (§6, §9.9)."""

    serializer_class = TransferSerializer
    default_perms = ("transfer.manage",)
    action_perms = {"list": ("inventory.view",), "retrieve": ("inventory.view",)}
    target_perms = {"create": "transfer.manage"}  # the sending branch is named in the body

    def get_queryset(self):
        return (StockTransfer.objects.visible_to(self.request.branch)
                .select_related("from_branch", "to_branch", "by").prefetch_related("lines__product"))

    def perform_create(self, serializer):
        branch = self.request.target_branch
        transfer = serializer.save(from_branch=branch, by=self.request.user)
        log_action(self.request.user, "transfer.created", transfer, branch, self.request)

    def _locked(self, side):
        transfer = self.get_object()
        if getattr(transfer, f"{side}_branch_id") != self.request.branch.id:
            raise PermissionDenied(f"Only the {side} branch can do this")
        return StockTransfer.objects.select_for_update().get(pk=transfer.pk)

    @action(detail=True, methods=["post"], url_path="dispatch")
    def dispatch_transfer(self, request, pk=None):
        with transaction.atomic():
            transfer = self._locked("from")
            services.dispatch_transfer(transfer, request.user)
        log_action(request.user, "transfer.dispatched", transfer, request.branch, request)
        return Response(self.get_serializer(self.get_queryset().get(pk=transfer.pk)).data)

    @action(detail=True, methods=["post"])
    def receive(self, request, pk=None):
        received = {
            to_int(l.get("id"), "id"): (to_int(l.get("qty_received"), "qty_received", min_value=0, max_value=MAX_QTY),
                                        l.get("variance_reason", ""))
            for l in lines_of(request)
        }
        with transaction.atomic():
            transfer = self._locked("to")
            services.receive_transfer(transfer, received, request.user)
        log_action(request.user, "transfer.received", transfer, request.branch, request)
        return Response(self.get_serializer(self.get_queryset().get(pk=transfer.pk)).data)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        with transaction.atomic():
            transfer = self._locked("from")
            services.cancel_transfer(transfer, request.user)
        log_action(request.user, "transfer.cancelled", transfer, request.branch, request)
        return Response(self.get_serializer(self.get_queryset().get(pk=transfer.pk)).data)


# --- Stocktakes -----------------------------------------------------------------

class StocktakeLineSerializer(serializers.ModelSerializer):
    sku = serializers.CharField(source="product.sku", read_only=True)
    name = serializers.CharField(source="product.name", read_only=True)

    class Meta:
        model = StocktakeLine
        fields = ["id", "product", "sku", "name", "system_qty", "counted_qty", "variance", "reason"]


class StocktakeSerializer(serializers.ModelSerializer):
    by_name = serializers.CharField(source="by.username", read_only=True)
    line_count = serializers.IntegerField(source="lines.count", read_only=True)
    counted_count = serializers.SerializerMethodField()

    class Meta:
        model = Stocktake
        fields = ["id", "status", "started_at", "finished_at", "by_name", "scope", "line_count", "counted_count"]

    def get_counted_count(self, st):
        return st.lines.filter(counted_qty__isnull=False).count()


class StocktakeViewSet(BranchScopedMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin,
                       viewsets.GenericViewSet):
    serializer_class = StocktakeSerializer
    queryset = Stocktake.objects.select_related("by")
    default_perms = ("stocktake.manage",)
    target_perms = {"create": "stocktake.manage"}  # the branch to count is named in the body

    def create(self, request):
        branch = request.target_branch
        category = None
        if cid := request.data.get("category"):
            category = Category.objects.filter(pk=to_int(cid, "category", min_value=1), org_id=branch.org_id).first()
            if category is None:
                raise serializers.ValidationError({"category": "Unknown category"})
        with transaction.atomic():
            st = services.start_stocktake(branch, request.user, category)
        log_action(request.user, "stocktake.started", st, branch, request, scope=st.scope)
        return Response(StocktakeSerializer(st).data, status=201)

    @action(detail=True, methods=["get", "post"])
    def lines(self, request, pk=None):
        st = self.get_object()
        if request.method == "POST":
            if st.status != Stocktake.COUNTING:
                raise serializers.ValidationError({"detail": "Stocktake is not open for counting"})
            updates = {to_int(u.get("id"), "id"): u for u in lines_of(request)}
            lines = list(st.lines.filter(id__in=updates))
            for line in lines:
                u = updates[line.id]
                line.counted_qty = to_int(u.get("counted_qty"), "counted_qty", None, min_value=0, max_value=MAX_QTY)
                line.reason = u.get("reason", line.reason) or ""
            StocktakeLine.objects.bulk_update(lines, ["counted_qty", "reason"])
        qs = st.lines.select_related("product").order_by("product__name")
        if q := request.query_params.get("q"):
            qs = qs.filter(product__name__icontains=q) | qs.filter(product__sku__icontains=q)
        return Response(StocktakeLineSerializer(qs, many=True).data)

    @action(detail=True, methods=["post"])
    def finish(self, request, pk=None):
        with transaction.atomic():
            st = Stocktake.objects.select_for_update().get(pk=self.get_object().pk)
            services.finish_stocktake(st, request.user)
        log_action(request.user, "stocktake.finished", st, request.branch, request)
        return Response(StocktakeSerializer(st).data)

