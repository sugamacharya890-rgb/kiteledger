"""Branch writes name their branch in the body (accounts.permissions.target_branch).

For every write that changes one branch's data: the org admin can write to a
branch other than the one in the header, and it lands there; a branch-role user
is refused at a branch where they have no role; another business's branch is
refused; and a missing branch is refused rather than taken from the header."""
from decimal import Decimal

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase

from accounts.models import UserBranchRole
from accounts.roles import ORG_ADMIN
from catalog.models import BranchPrice, Supplier
from ims.testutils import World
from inventory.models import InventoryItem, StockMovement, StockTransfer, Stocktake
from purchasing.models import PurchaseOrder, PurchaseReturn
from tenancy.models import Branch, Organization


class TargetBranchWrites(TestCase):
    def setUp(self):
        self.w = World()  # business A: branches A and B; manager_a manages A only
        self.supplier = Supplier.objects.create(org=self.w.org, name="Supplier")
        # World books opening stock for P1-P3 everywhere; the import test needs a product with none yet.
        self.fresh = self.w.product("FRESH", 500, Decimal("13"), True, cost=300)
        self.org_b = Organization.objects.create(name="Clothing Co", code="cloth")
        self.other = Branch.objects.create(org=self.org_b, name="Cloth KTM", code="CKTM")
        admin_b = self.w.user("admin_b", [])
        UserBranchRole.objects.create(user=admin_b, org=self.org_b, role=ORG_ADMIN)

    # Each write: (url, body without "branch", format, a check that it landed at the branch).
    def writes(self):
        p1, w = self.w.p1, self.w
        return {
            "adjust": ("/api/v1/inventory/adjust/", {"product": p1.id, "qty": 3, "reason": "found"}, "json",
                       lambda b: StockMovement.objects.filter(branch=b, type="adjust_in", product=p1).exists()),
            "settings": ("/api/v1/inventory/settings/", {"product": p1.id, "reorder_point": 7}, "json",
                         lambda b: InventoryItem.objects.filter(branch=b, product=p1, reorder_point=7).exists()),
            "opening_stock": ("/api/v1/import/opening-stock", lambda: {
                "file": SimpleUploadedFile("s.csv", b"sku,qty\nFRESH,4\n", content_type="text/csv"), "dry_run": "false"},
                "multipart", lambda b: StockMovement.objects.filter(branch=b, ref_type="opening_stock", ref="FRESH",
                                                                    qty=4).exists()),
            "po": ("/api/v1/purchase-orders/", {"supplier": self.supplier.id,
                                                "lines": [{"product": p1.id, "qty_ordered": 2, "unit_cost_paisa": 100}]},
                   "json", lambda b: PurchaseOrder.objects.filter(branch=b).exists()),
            "purchase_return": ("/api/v1/purchase-returns/", {"supplier": self.supplier.id, "reason": "damaged",
                                                              "lines": [{"product": p1.id, "qty": 1}]},
                                "json", lambda b: PurchaseReturn.objects.filter(branch=b).exists()),
            "transfer": ("/api/v1/transfers/", lambda: {"to_branch": (w.a if self._at == w.b else w.b).id,
                                                       "lines": [{"product": p1.id, "qty_sent": 1}]},
                         "json", lambda b: StockTransfer.objects.filter(from_branch=b).exists()),
            "stocktake": ("/api/v1/stocktakes/", {}, "json", lambda b: Stocktake.objects.filter(branch=b).exists()),
            "branch_price": (f"/api/v1/products/{p1.id}/branch-price/", {"sale_price_paisa": 12345}, "json",
                             lambda b: BranchPrice.objects.filter(branch=b, product=p1, sale_price_paisa=12345).exists()),
        }

    def post(self, user, header, name, branch):
        self._at = branch
        url, body, fmt, _ = self.writes()[name]
        body = dict(body() if callable(body) else body)
        if branch is not None:
            body["branch"] = branch.id
        return self.w.client(user, header).post(url, body, format=fmt)

    def test_admin_writes_to_the_branch_named_in_the_body_not_the_header(self):
        for name, (_, _, _, landed) in self.writes().items():
            with self.subTest(name):
                r = self.post(self.w.admin, self.w.a, name, self.w.b)  # header says A, body says B
                self.assertLess(r.status_code, 300, (name, r.status_code, getattr(r, "data", None)))
                self.assertTrue(landed(self.w.b), name)
                self.assertFalse(landed(self.w.a), name)

    def test_branch_role_user_refused_at_another_branch(self):
        for name in self.writes():
            if name == "branch_price":
                continue  # needs catalog.manage, which no branch role has: refused at every branch (below)
            with self.subTest(name):
                r = self.post(self.w.manager_a, self.w.a, name, self.w.b)  # manager of A, writing to B
                self.assertEqual(r.status_code, 403, (name, getattr(r, "data", None)))
                self.assertFalse(self.writes()[name][3](self.w.b), name)

    def test_branch_role_user_allowed_at_own_branch(self):
        for name in self.writes():
            if name == "branch_price":
                continue
            with self.subTest(name):
                r = self.post(self.w.manager_a, self.w.a, name, self.w.a)
                self.assertLess(r.status_code, 300, (name, getattr(r, "data", None)))

    def test_branch_price_needs_catalog_manage(self):
        r = self.post(self.w.manager_a, self.w.a, "branch_price", self.w.a)
        self.assertEqual(r.status_code, 403)

    def test_other_business_branch_refused(self):
        for name in self.writes():
            with self.subTest(name):
                r = self.post(self.w.admin, self.w.a, name, self.other)
                self.assertEqual(r.status_code, 400, (name, getattr(r, "data", None)))
                self.assertIn("branch", r.data)
                self.assertFalse(self.writes()[name][3](self.other), name)

    def test_missing_branch_refused_not_taken_from_header(self):
        for name in self.writes():
            with self.subTest(name):
                r = self.post(self.w.admin, self.w.a, name, None)
                self.assertEqual(r.status_code, 400, (name, getattr(r, "data", None)))
                self.assertIn("branch", r.data)
                self.assertFalse(self.writes()[name][3](self.w.a), name)

    def test_inactive_branch_refused(self):
        Branch.objects.filter(pk=self.w.b.pk).update(is_active=False)
        r = self.post(self.w.admin, self.w.a, "adjust", self.w.b)
        self.assertEqual(r.status_code, 400)
