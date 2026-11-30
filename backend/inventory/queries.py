"""Stock at one branch, read the same way by every screen that shows it.

The Stock page, its tiles and the dashboard's per-outlet figures all come from
here, so a count can never disagree with the list it summarises.

Every active product of the branch's business is a row, stocked here or not:
``InventoryItem`` rows only exist after a first stock movement at that branch,
so a product that was imported (or created) and never moved shows as on hand 0,
"not stocked here". Nothing is written to show it: the item is a LEFT JOIN.
An archived product still shows while it has stock here (else the stock value
would include goods no row explains).
"""
from django.db.models import (BigIntegerField, BooleanField, Case, Count, ExpressionWrapper, F, FilteredRelation, Q,
                              Sum, Value, When)
from django.db.models.functions import Coalesce

from catalog.models import Product

# Low: has a reorder point, is at or below it, but isn't out (out is its own count).
LOW = Q(reorder_point__gt=0, on_hand__gt=0, on_hand__lte=F("reorder_point"))
OUT = Q(on_hand__lte=0)
NEGATIVE = Q(on_hand__lt=0)
NOT_STOCKED = Q(item_id__isnull=True)


def branch_stock(branch):
    """Products of ``branch``'s business with this branch's stock annotated:
    ``item_id`` (None = never stocked here), ``on_hand``, ``reorder_point``,
    ``reorder_qty``, ``avg_cost`` (the item's weighted average, else the
    product's default cost), ``allow_negative`` and ``stocked``."""
    return (
        Product.objects.filter(org_id=branch.org_id)
        .annotate(here=FilteredRelation("inventory", condition=Q(inventory__branch=branch)))
        .annotate(
            item_id=F("here__id"),
            on_hand=Coalesce(F("here__quantity_on_hand"), Value(0)),
            reorder_point=Coalesce(F("here__reorder_point"), Value(0)),
            reorder_qty=Coalesce(F("here__reorder_qty"), Value(0)),
            avg_cost=Coalesce(F("here__weighted_avg_cost_paisa"), F("cost_price_paisa")),
            allow_negative=Coalesce(F("here__allow_negative"), Value(False)),
            stocked=ExpressionWrapper(Q(here__id__isnull=False), output_field=BooleanField()),
        )
        .filter(Q(archived_at__isnull=True, is_active=True) | Q(on_hand__lt=0) | Q(on_hand__gt=0))
        .select_related("category")
    )


def stock_counts(branch):
    """The Stock tiles and the dashboard's stock figures for one branch, from
    the same rows the Stock list shows."""
    c = branch_stock(branch).aggregate(
        items=Count("id"),
        inventory_value_paisa=Sum(
            Case(When(on_hand__gt=0, then=F("on_hand") * F("here__weighted_avg_cost_paisa")), default=Value(0)),
            output_field=BigIntegerField()),
        low_stock=Count("id", filter=LOW),
        out_of_stock=Count("id", filter=OUT),
        not_stocked=Count("id", filter=NOT_STOCKED),
        negative_stock=Count("id", filter=NEGATIVE),
    )
    c["inventory_value_paisa"] = c["inventory_value_paisa"] or 0
    return c
