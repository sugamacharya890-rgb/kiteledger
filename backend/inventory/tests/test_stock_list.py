"""The Stock screen lists every product of the business at a branch, stocked
there or not, and its tiles count exactly the rows it lists (inventory.queries)."""
from decimal import Decimal

from django.db import transaction
from django.test import TestCase

from accounts.models import UserBranchRole
from accounts.roles import ORG_ADMIN
from catalog.models import Product
from ims.testutils import World
from inventory import services
from inventory.models import InventoryItem, StockMovement
from inventory.services import Receipt, receive_stock
from reporting.queries import branch_summary, low_stock_alerts
from tenancy.models import Branch, Organization


def rows(client, query=""):
    out, path = [], f"/api/v1/inventory/{query}"
    while path:
        r = client.get(path)
        assert r.status_code == 200, r.data
        out += r.data["results"]
        path = r.data["next"]
    return out


class StockListTests(TestCase):
    def setUp(self):
        self.w = World()  # P1-P3 stocked at A and B (10 each)
        # Imported, never moved anywhere: no InventoryItem row exists.
        self.new = Product.objects.create(org=self.w.org, sku="NEW", name="Imported only", sale_price_paisa=900,
                                          cost_price_paisa=500, tax_rate=Decimal("13"))
        self.c = self.w.client(self.w.clerk_a, self.w.a)

    def test_never_stocked_product_is_listed_at_zero(self):
        listed = {r["sku"]: r for r in rows(self.c)}
        self.assertEqual(set(listed), {"P1", "P2", "P3", "NEW"})
        new = listed["NEW"]
        self.assertEqual((new["id"], new["quantity_on_hand"], new["stocked"], new["value_paisa"]), (None, 0, False, 0))
        self.assertTrue(listed["P1"]["stocked"])
        self.assertFalse(InventoryItem.objects.filter(product=self.new).exists())  # shown, not created

    def test_tiles_count_the_listed_rows(self):
        s = self.c.get("/api/v1/inventory/summary/").data
        self.assertEqual((s["items"], s["out_of_stock"], s["not_stocked"], s["low_stock"], s["negative_stock"]),
                         (4, 1, 1, 0, 0))
        self.assertEqual(s["items"], len(rows(self.c)))
        self.assertEqual(s["out_of_stock"], len(rows(self.c, "?out=1")))
        self.assertEqual(s["not_stocked"], len(rows(self.c, "?not_stocked=1")))

    def test_low_filter_matches_low_tile(self):
        with transaction.atomic():
            services.adjust_stock(self.w.a, self.w.p1.id, -10, self.w.admin, "count")  # P1 out, reorder point 0
        item = self.w.item(self.w.a, self.w.p2)
        item.reorder_point = 10  # P2 low
        item.save()
        s = self.c.get("/api/v1/inventory/summary/").data
        low = rows(self.c, "?low=1")
        self.assertEqual([r["sku"] for r in low], ["P2"])  # the out-of-stock P1 is not "low"
        self.assertEqual(s["low_stock"], len(low))

    def test_archived_product_with_stock_still_listed(self):
        Product.objects.filter(pk=self.w.p3.pk).update(archived_at="2026-01-01T00:00:00Z")
        Product.objects.filter(pk=self.new.pk).update(archived_at="2026-01-01T00:00:00Z")
        skus = {r["sku"] for r in rows(self.c)}
        self.assertIn("P3", skus)  # 10 on hand: its value is still counted
        self.assertNotIn("NEW", skus)  # archived and never stocked: gone

    def test_settings_on_a_never_stocked_product(self):
        c = self.w.client(self.w.manager_a, self.w.a)
        r = c.post("/api/v1/inventory/settings/", {"branch": self.w.a.id, "product": self.new.id, "reorder_point": 4}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        item = InventoryItem.objects.get(branch=self.w.a, product=self.new)
        self.assertEqual((item.reorder_point, item.quantity_on_hand), (4, 0))
        self.assertFalse(StockMovement.objects.filter(product=self.new).exists())

    def test_branch_user_cannot_read_another_branch(self):
        c = self.w.client(self.w.clerk_a, self.w.b)  # the header asks for B; clerk_a has no role there
        self.assertEqual(c.get("/api/v1/inventory/").status_code, 403)
        self.assertEqual(c.get("/api/v1/inventory/summary/").status_code, 403)

    def test_dashboard_counts_match_stock_screen(self):
        s = self.c.get("/api/v1/inventory/summary/").data
        d = branch_summary(self.w.a)
        for k in ("inventory_value_paisa", "low_stock", "out_of_stock", "not_stocked", "negative_stock"):
            self.assertEqual(d[k], s[k], k)

    def test_alerts_are_stocked_items_only_and_tagged(self):
        with transaction.atomic():
            services.adjust_stock(self.w.a, self.w.p1.id, -10, self.w.admin, "count")
        alerts = low_stock_alerts([self.w.a])
        self.assertEqual([(a["sku"], a["kind"]) for a in alerts], [("P1", "out")])  # NEW is not an alert


class StockListOtherBusinessTests(TestCase):
    def setUp(self):
        self.w = World()
        self.org_b = Organization.objects.create(name="Clothing Co", code="cloth")
        self.branch_b = Branch.objects.create(org=self.org_b, name="Cloth KTM", code="CKTM")
        self.shirt = Product.objects.create(org=self.org_b, sku="SHIRT", name="Shirt", sale_price_paisa=100)
        self.admin_b = self.w.user("admin_b", [])
        UserBranchRole.objects.create(user=self.admin_b, org=self.org_b, role=ORG_ADMIN)
        with transaction.atomic():
            receive_stock(self.branch_b, [Receipt(self.shirt.id, 3, 50)], StockMovement.PURCHASE_IN, self.admin_b)

    def test_other_business_products_never_listed(self):
        skus = {r["sku"] for r in rows(self.w.client(self.w.admin, self.w.a))}
        self.assertNotIn("SHIRT", skus)
        self.assertEqual({r["sku"] for r in rows(self.w.client(self.admin_b, self.branch_b))}, {"SHIRT"})

    def test_other_business_branch_refused(self):
        # Business A's admin asks for business B's branch: no role there, so no branch, so no stock.
        c = self.w.client(self.w.admin, self.branch_b)
        self.assertEqual(c.get("/api/v1/inventory/").status_code, 403)
        self.assertEqual(c.get("/api/v1/inventory/summary/").status_code, 403)

    def test_settings_refuses_other_business_product(self):
        c = self.w.client(self.w.manager_a, self.w.a)
        r = c.post("/api/v1/inventory/settings/", {"branch": self.w.a.id, "product": self.shirt.id, "reorder_point": 2}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertFalse(InventoryItem.objects.filter(branch=self.w.a, product=self.shirt).exists())
