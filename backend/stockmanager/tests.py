from decimal import Decimal
from datetime import timedelta

from django.contrib.auth.models import Permission
from django.utils import timezone
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from .models import (
    CashMovement,
    CashSession,
    BusinessSettings,
    CentralInboundTransfer,
    CentralStockTransfer,
    CentralWarehouse,
    CentralWarehouseMovement,
    CentralWarehouseReceipt,
    CentralWarehouseStock,
    Customer,
    Expense,
    ExpenseCategory,
    InventoryCount,
    InventoryCountLine,
    Payment,
    Product,
    ProductCategory,
    Purchase,
    Sale,
    SaleItem,
    StockMovement,
    StockTransfer,
    Store,
    StoreProduct,
    Supplier,
    User,
    UserStore,
)


class BackendWorkflowTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="owner@example.test",
            full_name="Owner",
            password="test-password",
            role=User.Role.OWNER,
        )
        self.store = Store.objects.create(
            code="TEST",
            name="Test store",
            location="Test",
            invoice_prefix="TEST",
        )
        self.client.force_authenticate(self.user)

    def create_store_user(self, email, stores, permissions):
        user = User.objects.create_user(
            email=email,
            full_name=email.split("@")[0],
            password="test-password",
            role=User.Role.MANAGER,
        )
        for index, store in enumerate(stores):
            UserStore.objects.create(user=user, store=store, is_default=index == 0)
        user.user_permissions.add(*Permission.objects.filter(
            content_type__app_label="stockmanager",
            codename__in=permissions,
        ))
        return user

    def test_authenticated_user_data_includes_only_business_name_for_documents(self):
        BusinessSettings.objects.create(id=1, name="Ma Société")
        cashier = User.objects.create_user(
            email="cashier-brand@example.test",
            full_name="Cashier",
            password="test-password",
            role=User.Role.CASHIER,
        )

        self.client.force_authenticate(cashier)
        response = self.client.get("/api/auth/me/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["company_name"], "Ma Société")
        self.assertNotIn("nif", response.data)

    def create_completed_sale(self, store, number, amount="100", *, status=Sale.Status.COMPLETED):
        return Sale.objects.create(
            store=store,
            sale_number=number,
            cashier=self.user,
            sale_type=Sale.SaleType.RETAIL,
            status=status,
            sold_at=timezone.now(),
            subtotal=Decimal(amount),
            total_amount=Decimal(amount),
        )

    def open_cash_session(self, opening_amount="100"):
        response = self.client.post(
            "/api/cash-sessions/open/",
            {"store": self.store.id, "opening_amount": opening_amount},
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        return CashSession.objects.get(pk=response.data["id"])

    def test_category_manager_can_list_and_create_product_categories(self):
        manager = self.create_store_user(
            "category-manager@example.test",
            [self.store],
            ["categories_manage"],
        )
        self.client.force_authenticate(manager)

        listing = self.client.get("/api/product-categories/")
        self.assertEqual(listing.status_code, 200, listing.data)
        response = self.client.post(
            "/api/product-categories/",
            {"name": "Papeterie"},
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["name"], "Papeterie")
        self.assertEqual(response.data["status"], "active")

    def test_unused_product_category_can_be_deleted(self):
        category = ProductCategory.objects.create(name="Old category")

        response = self.client.delete(f"/api/product-categories/{category.id}/")

        self.assertEqual(response.status_code, 204, response.data)
        self.assertFalse(ProductCategory.objects.filter(pk=category.pk).exists())

    def test_product_category_in_use_cannot_be_deleted(self):
        category = ProductCategory.objects.create(name="Papeterie")
        Product.objects.create(code="CATEGORY-1", name="Notebook", category=category)

        response = self.client.delete(f"/api/product-categories/{category.id}/")

        self.assertEqual(response.status_code, 400, response.data)
        self.assertIn("utilisée par des produits", response.data["detail"])
        self.assertTrue(ProductCategory.objects.filter(pk=category.pk).exists())

    def test_store_can_be_archived_when_products_are_inactive_and_stock_is_zero(self):
        store = Store.objects.create(
            code="DELETE",
            name="Store to delete",
            location="Delete",
            invoice_prefix="DELETE",
        )
        product = Product.objects.create(code="STORE-ARCHIVE", name="Archived stock")
        StoreProduct.objects.create(store=store, product=product, is_active=False)
        movement = StockMovement.objects.create(
            store=store,
            product=product,
            movement_type=StockMovement.MovementType.ADJUSTMENT,
            quantity_delta=Decimal("3"),
            reason="Historical adjustment",
            occurred_at=timezone.now(),
            created_by=self.user,
        )

        response = self.client.delete(f"/api/stores/{store.id}/")

        self.assertEqual(response.status_code, 200, response.data)
        store.refresh_from_db()
        self.assertEqual(store.status, "inactive")
        self.assertTrue(StoreProduct.objects.filter(store=store, product=product).exists())
        self.assertTrue(StockMovement.objects.filter(pk=movement.pk, store=store).exists())

    def test_store_cannot_be_archived_with_active_products_or_positive_stock(self):
        Store.objects.create(
            code="STORE-REMAINING",
            name="Remaining active store",
            location="Remaining",
            invoice_prefix="REMAIN",
        )
        product = Product.objects.create(code="STORE-DATA", name="Store data")
        stock = StoreProduct.objects.create(store=self.store, product=product)

        response = self.client.delete(f"/api/stores/{self.store.id}/")

        self.assertEqual(response.status_code, 400, response.data)
        self.assertIn("stock à zéro", response.data["detail"])
        self.assertTrue(Store.objects.filter(pk=self.store.pk).exists())

        stock.is_active = False
        stock.on_hand_quantity = Decimal("1")
        stock.save(update_fields=["is_active", "on_hand_quantity"])
        response = self.client.delete(f"/api/stores/{self.store.id}/")

        self.assertEqual(response.status_code, 400, response.data)
        self.assertIn("stock à zéro", response.data["detail"])

        stock.on_hand_quantity = Decimal("0")
        stock.save(update_fields=["on_hand_quantity"])
        response = self.client.delete(f"/api/stores/{self.store.id}/")

        self.assertEqual(response.status_code, 200, response.data)
        self.store.refresh_from_db()
        self.assertEqual(self.store.status, "inactive")

    def test_pending_expense_records_payment_method(self):
        response = self.client.post("/api/expenses/record/", {
            "store": self.store.id,
            "amount": "1250",
            "category": "Transport",
            "description": "Course locale",
            "method": "mvola",
            "status": "En attente",
        }, format="json")

        self.assertEqual(response.status_code, 201, response.data)
        expense = Expense.objects.get(pk=response.data["id"])
        payment = Payment.objects.get(expense=expense)
        self.assertEqual(expense.status, Expense.Status.PENDING)
        self.assertEqual(payment.status, Payment.Status.PENDING)
        self.assertEqual(payment.method, Payment.Method.MVOLA)
        self.assertEqual(response.data["category_name"], "Transport")
        self.assertEqual(response.data["payment_method"], "mvola")

    def test_validated_expense_creates_confirmed_payment(self):
        response = self.client.post("/api/expenses/record/", {
            "store": self.store.id,
            "amount": "500",
            "category": "Internet",
            "description": "Facture internet",
            "method": "bank_transfer",
            "status": "Validée",
        }, format="json")

        self.assertEqual(response.status_code, 201, response.data)
        expense = Expense.objects.get(pk=response.data["id"])
        payment = Payment.objects.get(expense=expense)
        self.assertEqual(expense.status, Expense.Status.PAID)
        self.assertEqual(payment.status, Payment.Status.CONFIRMED)
        self.assertEqual(payment.method, Payment.Method.BANK_TRANSFER)
        self.assertEqual(payment.verified_by, self.user)

    def test_owner_can_reset_application_data(self):
        token = Token.objects.create(user=self.user)
        self.client.force_authenticate(self.user, token=token)
        other_user = User.objects.create_user(
            email="other@example.test",
            full_name="Other",
            password="test-password",
            role=User.Role.MANAGER,
        )
        product = Product.objects.create(code="RESET-1", name="Reset product")
        StoreProduct.objects.create(store=self.store, product=product)
        BusinessSettings.objects.create(id=1, name="Old company")

        response = self.client.post("/api/auth/reset-data/")

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["preserved_user"], self.user.email)
        self.assertTrue(User.objects.filter(pk=self.user.pk, role=User.Role.OWNER).exists())
        self.assertFalse(User.objects.filter(pk=other_user.pk).exists())
        self.assertFalse(Store.objects.exists())
        self.assertFalse(Product.objects.exists())
        self.assertFalse(BusinessSettings.objects.exists())
        self.assertTrue(Permission.objects.exists())
        preserved_owner = User.objects.get(pk=self.user.pk)
        self.assertTrue(preserved_owner.check_password("test-password"))
        self.assertTrue(Token.objects.filter(key=token.key, user=preserved_owner).exists())

    def test_non_owner_cannot_reset_application_data(self):
        manager = self.create_store_user(
            "reset-manager@example.test",
            [self.store],
            [],
        )
        self.client.force_authenticate(manager)

        response = self.client.post("/api/auth/reset-data/")

        self.assertEqual(response.status_code, 403, response.data)
        self.assertTrue(Store.objects.filter(pk=self.store.pk).exists())

    def test_open_cash_session_rejects_negative_amount(self):
        response = self.client.post(
            "/api/cash-sessions/open/",
            {"store": self.store.id, "opening_amount": "-1"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertFalse(CashSession.objects.exists())

    def test_close_cash_session_calculates_expected_amount_on_server(self):
        session = self.open_cash_session()
        now = timezone.now()
        CashMovement.objects.create(
            cash_session=session,
            movement_type=CashMovement.MovementType.OUT,
            amount=Decimal("25"),
            reason="Petty cash",
            created_by=self.user,
            occurred_at=now,
        )
        Payment.objects.create(
            store=self.store,
            direction=Payment.Direction.IN,
            method=Payment.Method.CASH,
            amount=Decimal("60"),
            status=Payment.Status.CONFIRMED,
            paid_at=now,
            cash_session=session,
            recorded_by=self.user,
        )

        response = self.client.post(
            f"/api/cash-sessions/{session.id}/close/",
            {"counted_amount": "130", "expected_amount": "99999"},
            format="json",
        )

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(Decimal(response.data["expected_amount"]), Decimal("135"))
        self.assertEqual(Decimal(response.data["variance_amount"]), Decimal("-5"))

    def test_cash_session_must_be_closed_before_next_day_sales_and_reopening(self):
        session = self.open_cash_session()
        session.opened_at = timezone.now() - timedelta(days=1)
        session.save(update_fields=["opened_at"])

        product = Product.objects.create(code="DAILY-CASH", name="Daily cash item", retail_price=Decimal("10"))
        StoreProduct.objects.create(store=self.store, product=product, on_hand_quantity=Decimal("5"))
        sale = self.client.post("/api/sales/checkout/", {
            "store": self.store.id,
            "items": [{"product": product.id, "quantity": "1"}],
        }, format="json")
        self.assertEqual(sale.status_code, 409, sale.data)

        movement = self.client.post("/api/cash-movements/", {
            "cash_session": session.id,
            "movement_type": "in",
            "amount": "10",
            "reason": "Old session",
            "occurred_at": timezone.now().isoformat(),
        }, format="json")
        self.assertEqual(movement.status_code, 409, movement.data)

        still_open = self.client.post("/api/cash-sessions/open/", {
            "store": self.store.id,
            "opening_amount": "100",
        }, format="json")
        self.assertEqual(still_open.status_code, 409, still_open.data)

        closed = self.client.post(f"/api/cash-sessions/{session.id}/close/", {
            "counted_amount": "100",
        }, format="json")
        self.assertEqual(closed.status_code, 200, closed.data)
        reopened = self.client.post("/api/cash-sessions/open/", {
            "store": self.store.id,
            "opening_amount": "100",
        }, format="json")
        self.assertEqual(reopened.status_code, 201, reopened.data)

    def test_close_cash_session_requires_counted_amount(self):
        session = self.open_cash_session()

        response = self.client.post(
            f"/api/cash-sessions/{session.id}/close/",
            {},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        session.refresh_from_db()
        self.assertEqual(session.status, CashSession.Status.OPEN)

    def test_cash_session_is_shared_between_cashier_devices(self):
        product = Product.objects.create(code="CASH-SHARED-1", name="Shared cash item", retail_price=Decimal("1000"))
        StoreProduct.objects.create(store=self.store, product=product, on_hand_quantity=Decimal("5"))
        opener = self.create_store_user("opener@example.test", [self.store], ["cash_manage"])
        self.client.force_authenticate(opener)
        opened = self.client.post("/api/cash-sessions/open/", {
            "store": self.store.pk,
            "opening_amount": "10000",
            "opening_note": "Ouverture du matin",
        }, format="json")
        self.assertEqual(opened.status_code, 201, opened.data)

        cashier = self.create_store_user("cashier-device@example.test", [self.store], ["cash_manage", "sales_create"])
        self.client.force_authenticate(cashier)
        sessions = self.client.get(f"/api/cash-sessions/?store={self.store.pk}")
        self.assertEqual(sessions.status_code, 200, sessions.data)
        shared_session = sessions.data[0]
        self.assertEqual(shared_session["id"], opened.data["id"])
        self.assertEqual(shared_session["opened_by_name"], opener.full_name)
        self.assertEqual(shared_session["opening_note"], "Ouverture du matin")

        sale = self.client.post("/api/sales/checkout/", {
            "store": self.store.pk,
            "method": "cash",
            "amount_received": "1000",
            "items": [{"product": product.pk, "quantity": "1"}],
        }, format="json")
        self.assertEqual(sale.status_code, 201, sale.data)
        self.assertEqual(sale.data["cash_session"], opened.data["id"])

        movement = self.client.post("/api/cash-movements/", {
            "cash_session": opened.data["id"],
            "movement_type": "withdraw",
            "amount": "400",
            "reason": "Remise en banque",
            "occurred_at": timezone.now().isoformat(),
        }, format="json")
        self.assertEqual(movement.status_code, 201, movement.data)
        self.assertEqual(self.client.get(f"/api/cash-movements/?store={self.store.pk}").data[0]["id"], movement.data["id"])

        self.client.force_authenticate(opener)
        closed = self.client.post(f"/api/cash-sessions/{opened.data['id']}/close/", {
            "counted_amount": "10600",
            "closing_note": "Fin de journée",
        }, format="json")
        self.assertEqual(closed.status_code, 200, closed.data)
        self.assertEqual(Decimal(closed.data["expected_amount"]), Decimal("10600"))
        self.assertEqual(Decimal(closed.data["variance_amount"]), Decimal("0"))
        self.assertEqual(closed.data["closing_note"], "Fin de journée")

    def test_cash_open_permission_can_view_shared_open_session_without_closing_it(self):
        open_session = self.open_cash_session()
        yesterday = timezone.now() - timedelta(days=1)
        CashSession.objects.create(
            store=self.store,
            opened_by=self.user,
            closed_by=self.user,
            status=CashSession.Status.CLOSED,
            opened_at=yesterday,
            closed_at=yesterday,
            opening_amount=Decimal("0"),
        )
        cashier = self.create_store_user("shared-cashier@example.test", [self.store], ["cash_open"])
        self.client.force_authenticate(cashier)

        sessions = self.client.get(f"/api/cash-sessions/?store={self.store.pk}")

        self.assertEqual(sessions.status_code, 200, sessions.data)
        self.assertEqual([row["id"] for row in sessions.data], [open_session.pk])
        self.assertEqual(sessions.data[0]["opened_by_name"], self.user.full_name)

        close = self.client.post(
            f"/api/cash-sessions/{open_session.pk}/close/",
            {"counted_amount": "100"},
            format="json",
        )
        self.assertEqual(close.status_code, 403, close.data)

    def test_checkout_rejects_duplicate_cart_lines_that_exceed_stock(self):
        product = Product.objects.create(
            code="ITEM-1",
            name="Item",
            retail_price=Decimal("10"),
        )
        StoreProduct.objects.create(
            store=self.store,
            product=product,
            on_hand_quantity=Decimal("5"),
        )
        self.open_cash_session()

        response = self.client.post(
            "/api/sales/checkout/",
            {
                "store": self.store.id,
                "items": [
                    {"product": product.id, "quantity": "3"},
                    {"product": product.id, "quantity": "3"},
                ],
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertFalse(Sale.objects.exists())
        stock = StoreProduct.objects.get(store=self.store, product=product)
        self.assertEqual(stock.on_hand_quantity, Decimal("5"))

    def test_checkout_records_sale_payment_and_stock_movement(self):
        product = Product.objects.create(
            code="ITEM-5",
            name="Item",
            retail_price=Decimal("10"),
        )
        stock = StoreProduct.objects.create(
            store=self.store,
            product=product,
            on_hand_quantity=Decimal("5"),
        )
        self.open_cash_session()

        response = self.client.post(
            "/api/sales/checkout/",
            {
                "store": self.store.id,
                "amount_received": "25",
                "items": [{"product": product.id, "quantity": "2"}],
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["created_by_name"], self.user.full_name)
        self.assertEqual(response.data["validated_by_name"], self.user.full_name)
        stock.refresh_from_db()
        self.assertEqual(stock.on_hand_quantity, Decimal("3"))
        self.assertEqual(SaleItem.objects.count(), 1)
        movement = StockMovement.objects.get(movement_type=StockMovement.MovementType.SALE)
        self.assertEqual(movement.quantity_delta, Decimal("-2"))
        payment = Payment.objects.get(sale_id=response.data["id"])
        self.assertEqual(payment.amount, Decimal("20"))
        self.assertEqual(Decimal(response.data["change_amount"]), Decimal("5"))
        current_sales = self.client.get("/api/sales/")
        self.assertEqual(current_sales.status_code, 200, current_sales.data)
        self.assertEqual(current_sales.data[0]["id"], response.data["id"])
        self.assertEqual(current_sales.data[0]["status"], Sale.Status.COMPLETED)
        self.assertTrue(current_sales.data[0]["sold_at"])
        filtered_sales = self.client.get("/api/sales/", {
            "store": self.store.id,
            "user": self.user.id,
            "status": Sale.Status.COMPLETED,
            "from": timezone.localdate().isoformat(),
            "to": timezone.localdate().isoformat(),
        })
        self.assertEqual(filtered_sales.status_code, 200, filtered_sales.data)
        self.assertEqual([sale["id"] for sale in filtered_sales.data], [response.data["id"]])

    def test_checkout_requires_approval_for_discount_below_cost_and_credit_overrides(self):
        operator = self.create_store_user(
            "approval-operator@example.test",
            [self.store],
            ["sales_create"],
        )
        self.open_cash_session()
        self.client.force_authenticate(operator)

        discounted_product = Product.objects.create(
            code="APPROVAL-DISCOUNT",
            name="Discount item",
            retail_price=Decimal("100"),
        )
        StoreProduct.objects.create(
            store=self.store,
            product=discounted_product,
            on_hand_quantity=Decimal("5"),
            average_cost=Decimal("50"),
        )
        discount_payload = {
            "store": self.store.id,
            "discount_amount": "10",
            "items": [{"product": discounted_product.id, "quantity": "1"}],
        }
        rejected_discount = self.client.post("/api/sales/checkout/", discount_payload, format="json")
        self.assertEqual(rejected_discount.status_code, 403, rejected_discount.data)
        self.assertFalse(Sale.objects.exists())

        operator.user_permissions.add(Permission.objects.get(
            content_type__app_label="stockmanager",
            codename="discount_approve",
        ))
        operator = User.objects.get(pk=operator.pk)
        self.client.force_authenticate(operator)
        approved_discount = self.client.post("/api/sales/checkout/", discount_payload, format="json")
        self.assertEqual(approved_discount.status_code, 201, approved_discount.data)
        self.assertEqual(Decimal(approved_discount.data["discount_amount"]), Decimal("10"))

        below_cost_product = Product.objects.create(
            code="APPROVAL-COST",
            name="Below-cost item",
            retail_price=Decimal("10"),
        )
        StoreProduct.objects.create(
            store=self.store,
            product=below_cost_product,
            on_hand_quantity=Decimal("5"),
            average_cost=Decimal("20"),
        )
        below_cost_payload = {
            "store": self.store.id,
            "items": [{"product": below_cost_product.id, "quantity": "1"}],
        }
        rejected_below_cost = self.client.post("/api/sales/checkout/", below_cost_payload, format="json")
        self.assertEqual(rejected_below_cost.status_code, 403, rejected_below_cost.data)

        operator.user_permissions.add(Permission.objects.get(
            content_type__app_label="stockmanager",
            codename="below_cost_approve",
        ))
        operator = User.objects.get(pk=operator.pk)
        self.client.force_authenticate(operator)
        approved_below_cost = self.client.post("/api/sales/checkout/", below_cost_payload, format="json")
        self.assertEqual(approved_below_cost.status_code, 201, approved_below_cost.data)

        credit_product = Product.objects.create(
            code="APPROVAL-CREDIT",
            name="Credit item",
            retail_price=Decimal("10"),
        )
        StoreProduct.objects.create(
            store=self.store,
            product=credit_product,
            on_hand_quantity=Decimal("5"),
        )
        customer = Customer.objects.create(name="Credit approval customer", credit_limit=Decimal("5"))
        credit_payload = {
            "store": self.store.id,
            "customer": customer.id,
            "method": "credit",
            "items": [{"product": credit_product.id, "quantity": "1"}],
        }
        rejected_credit = self.client.post("/api/sales/checkout/", credit_payload, format="json")
        self.assertEqual(rejected_credit.status_code, 400, rejected_credit.data)

        operator.user_permissions.add(Permission.objects.get(
            content_type__app_label="stockmanager",
            codename="credit_approve",
        ))
        operator = User.objects.get(pk=operator.pk)
        self.client.force_authenticate(operator)
        approved_credit = self.client.post("/api/sales/checkout/", credit_payload, format="json")
        self.assertEqual(approved_credit.status_code, 201, approved_credit.data)

    def test_checkout_creates_customer_from_name_in_same_transaction(self):
        product = Product.objects.create(code="CLIENT-1", name="Item", retail_price=Decimal("10"))
        StoreProduct.objects.create(store=self.store, product=product, on_hand_quantity=Decimal("5"))
        self.open_cash_session()

        response = self.client.post("/api/sales/checkout/", {
            "store": self.store.id,
            "customer_name": "  Kassim  ",
            "items": [{"product": product.id, "quantity": "1"}],
        }, format="json")

        self.assertEqual(response.status_code, 201, response.data)
        customer = Customer.objects.get(name="Kassim")
        sale = Sale.objects.get(pk=response.data["id"])
        self.assertEqual(sale.customer, customer)
        self.assertEqual(customer.phone, None)
        self.assertEqual(Payment.objects.get(sale=sale).customer, customer)

    def test_checkout_reuses_existing_customer_and_does_not_create_comptoir(self):
        product = Product.objects.create(code="CLIENT-2", name="Item", retail_price=Decimal("10"))
        StoreProduct.objects.create(store=self.store, product=product, on_hand_quantity=Decimal("5"))
        customer = Customer.objects.create(name="Kassim")
        self.open_cash_session()

        existing_response = self.client.post("/api/sales/checkout/", {
            "store": self.store.id,
            "customer_name": "kassim",
            "items": [{"product": product.id, "quantity": "1"}],
        }, format="json")
        counter_response = self.client.post("/api/sales/checkout/", {
            "store": self.store.id,
            "customer_name": "Comptoir",
            "items": [{"product": product.id, "quantity": "1"}],
        }, format="json")

        self.assertEqual(existing_response.status_code, 201, existing_response.data)
        self.assertEqual(Sale.objects.get(pk=existing_response.data["id"]).customer, customer)
        self.assertEqual(counter_response.status_code, 201, counter_response.data)
        self.assertIsNone(Sale.objects.get(pk=counter_response.data["id"]).customer)
        self.assertEqual(Customer.objects.filter(name__iexact="Comptoir").count(), 0)

    def test_checkout_rounds_fractional_line_amounts_to_currency_precision(self):
        product = Product.objects.create(code="ROUND-1", name="Item", retail_price=Decimal("1.01"))
        StoreProduct.objects.create(store=self.store, product=product, on_hand_quantity=Decimal("1"))
        self.open_cash_session()

        response = self.client.post("/api/sales/checkout/", {
            "store": self.store.id,
            "items": [{"product": product.id, "quantity": "0.333"}],
        }, format="json")

        self.assertEqual(response.status_code, 201, response.data)
        sale = Sale.objects.get(pk=response.data["id"])
        line = SaleItem.objects.get(sale=sale)
        self.assertEqual(sale.subtotal, Decimal("0.34"))
        self.assertEqual(sale.total_amount, Decimal("0.34"))
        self.assertEqual(line.line_total, Decimal("0.34"))

    def test_customer_search_returns_active_name_matches(self):
        Customer.objects.create(name="Kassim R.")
        Customer.objects.create(name="Kassim inactif", status="inactive")
        Customer.objects.create(name="Autre client")

        response = self.client.get("/api/customers/?search=Kassim")

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual([row["name"] for row in response.data], ["Kassim R."])

    def test_sale_cancellation_restores_stock_and_reverses_confirmed_payment_once(self):
        product = Product.objects.create(code="CANCEL-1", name="Cancel item", retail_price=Decimal("10"))
        stock = StoreProduct.objects.create(store=self.store, product=product, on_hand_quantity=Decimal("5"))
        self.open_cash_session()
        sale_response = self.client.post("/api/sales/checkout/", {
            "store": self.store.id,
            "items": [{"product": product.id, "quantity": "2"}],
        }, format="json")
        self.assertEqual(sale_response.status_code, 201, sale_response.data)

        cancel_response = self.client.post(
            f"/api/sales/{sale_response.data['id']}/cancel/",
            {"reason": "Saisie incorrecte"},
            format="json",
        )
        self.assertEqual(cancel_response.status_code, 200, cancel_response.data)
        self.assertEqual(cancel_response.data["status"], Sale.Status.CANCELLED)
        self.assertEqual(cancel_response.data["cancelled_by"], self.user.id)
        self.assertEqual(cancel_response.data["cancellation_reason"], "Saisie incorrecte")
        stock.refresh_from_db()
        self.assertEqual(stock.on_hand_quantity, Decimal("5"))
        self.assertEqual(StockMovement.objects.filter(sale_item__sale_id=sale_response.data["id"]).count(), 2)
        self.assertEqual(Payment.objects.filter(sale_id=sale_response.data["id"], direction=Payment.Direction.OUT).count(), 1)
        stats = self.client.get("/api/sales/stats/")
        self.assertEqual(stats.status_code, 200, stats.data)
        self.assertEqual(stats.data["count"], 0)
        self.assertEqual(Decimal(stats.data["revenue"]), Decimal("0"))

        duplicate = self.client.post(
            f"/api/sales/{sale_response.data['id']}/cancel/",
            {"reason": "Double demande"},
            format="json",
        )
        self.assertEqual(duplicate.status_code, 409)
        self.assertEqual(StockMovement.objects.filter(sale_item__sale_id=sale_response.data["id"]).count(), 2)

    def test_user_permissions_are_saved_returned_and_enforced(self):
        store_permission = Permission.objects.get(content_type__app_label="stockmanager", codename="sales_view")
        create_permission = Permission.objects.get(content_type__app_label="stockmanager", codename="sales_create")
        payload = {
            "email": "cashier@example.test",
            "full_name": "Cashier",
            "role": User.Role.CASHIER,
            "status": User.Status.ACTIVE,
            "password": "test-password",
            "store_ids": [self.store.id],
            "permissions": ["sales_view"],
        }
        created = self.client.post("/api/users/", payload, format="json")
        self.assertEqual(created.status_code, 201, created.data)
        self.assertEqual(created.data["permissions"], ["sales_view"])
        login = self.client.post("/api/auth/login/", {"email": payload["email"], "password": payload["password"]}, format="json")
        self.assertEqual(login.status_code, 200, login.data)
        self.assertEqual(login.data["user"]["permissions"], ["sales_view"])
        user = User.objects.get(pk=created.data["id"])
        self.assertTrue(user.user_permissions.filter(pk=store_permission.pk).exists())

        self.client.force_authenticate(user)
        self.assertEqual(self.client.get("/api/sales/").status_code, 200)
        self.assertEqual(self.client.post("/api/sales/checkout/", {}, format="json").status_code, 403)

        self.client.force_authenticate(self.user)
        changed = self.client.patch(f"/api/users/{user.pk}/", {"permissions": ["sales_create"]}, format="json")
        self.assertEqual(changed.status_code, 200, changed.data)
        user.refresh_from_db()
        self.assertFalse(user.user_permissions.filter(pk=store_permission.pk).exists())
        self.assertTrue(user.user_permissions.filter(pk=create_permission.pk).exists())

    def test_role_defaults_and_custom_role_are_persisted(self):
        manager = self.client.post("/api/users/", {
            "email": "role-manager@example.test",
            "full_name": "Role manager",
            "role": User.Role.MANAGER,
            "password": "test-password",
            "store_ids": [self.store.id],
        }, format="json")
        self.assertEqual(manager.status_code, 201, manager.data)
        self.assertIn("products_view", manager.data["permissions"])
        self.assertNotIn("users_manage_permissions", manager.data["permissions"])

        custom = self.client.post("/api/users/", {
            "email": "custom-user@example.test",
            "full_name": "Custom user",
            "role": User.Role.CUSTOM,
            "password": "test-password",
            "store_ids": [self.store.id],
        }, format="json")
        self.assertEqual(custom.status_code, 201, custom.data)
        self.assertEqual(custom.data["permissions"], [])
        self.client.force_authenticate(User.objects.get(pk=custom.data["id"]))
        self.assertEqual(self.client.get("/api/stores/").status_code, 200)
        self.assertEqual(self.client.get("/api/products/").status_code, 403)

    def test_granular_report_permissions_do_not_expose_cost_or_financial_values(self):
        self.create_completed_sale(self.store, "REPORT-GRANULAR-1", "100")
        reporter = self.create_store_user(
            "sales-report-only@example.test",
            [self.store],
            ["reports_sales_view"],
        )
        self.client.force_authenticate(reporter)

        summary = self.client.get("/api/reports/store-summary/")
        self.assertEqual(summary.status_code, 200, summary.data)
        self.assertEqual(summary.data["totals"]["sales_count"], 1)
        self.assertEqual(Decimal(summary.data["totals"]["revenue"]), Decimal("100"))
        for field in ("profit", "expenses", "purchases", "stock_value"):
            self.assertNotIn(field, summary.data["totals"])
            self.assertNotIn(field, summary.data["stores"][0])

        stats = self.client.get("/api/sales/stats/")
        self.assertEqual(stats.status_code, 200, stats.data)
        self.assertNotIn("profit", stats.data)

    def test_product_price_changes_require_the_price_permission(self):
        product = Product.objects.create(code="PRICE-PERM-1", name="Price item", retail_price=Decimal("10"))
        editor = self.create_store_user("product-editor@example.test", [self.store], ["products_update"])
        self.client.force_authenticate(editor)

        name_update = self.client.patch(f"/api/products/{product.pk}/", {"name": "Renamed"}, format="json")
        self.assertEqual(name_update.status_code, 200, name_update.data)
        price_update = self.client.patch(f"/api/products/{product.pk}/", {"retail_price": "12"}, format="json")
        self.assertEqual(price_update.status_code, 400, price_update.data)

        price_editor = self.create_store_user("price-editor@example.test", [self.store], ["products_price_sale"])
        self.client.force_authenticate(price_editor)
        price_update = self.client.patch(f"/api/products/{product.pk}/", {"retail_price": "12"}, format="json")
        self.assertEqual(price_update.status_code, 200, price_update.data)

    def test_cashier_reads_only_their_sales_and_cash_activity(self):
        cashier = self.create_store_user(
            "own-sales@example.test",
            [self.store],
            ["sales_view", "sales_detail", "cash_own_view", "payments_view"],
        )
        other_sale = self.create_completed_sale(self.store, "CASHIER-OTHER-1")
        own_sale = Sale.objects.create(
            store=self.store,
            sale_number="CASHIER-OWN-1",
            cashier=cashier,
            sale_type=Sale.SaleType.RETAIL,
            status=Sale.Status.COMPLETED,
            sold_at=timezone.now(),
            subtotal=Decimal("50"),
            total_amount=Decimal("50"),
        )
        now = timezone.now()
        other_session = CashSession.objects.create(
            store=self.store, opened_by=self.user, closed_by=self.user,
            status=CashSession.Status.CLOSED, opened_at=now, closed_at=now,
            opening_amount=Decimal("0"),
        )
        own_session = CashSession.objects.create(
            store=self.store, opened_by=cashier, closed_by=cashier,
            status=CashSession.Status.CLOSED, opened_at=now, closed_at=now,
            opening_amount=Decimal("0"),
        )
        for session, actor in ((other_session, self.user), (own_session, cashier)):
            CashMovement.objects.create(
                cash_session=session,
                movement_type=CashMovement.MovementType.IN,
                amount=Decimal("10"),
                reason="Test movement",
                created_by=actor,
                occurred_at=now,
            )
        for sale, actor in ((other_sale, self.user), (own_sale, cashier)):
            Payment.objects.create(
                store=self.store,
                direction=Payment.Direction.IN,
                method=Payment.Method.CASH,
                amount=Decimal("10"),
                status=Payment.Status.CONFIRMED,
                paid_at=now,
                sale=sale,
                recorded_by=actor,
            )

        self.client.force_authenticate(cashier)
        self.assertEqual([row["id"] for row in self.client.get("/api/sales/").data], [own_sale.pk])
        self.assertEqual([row["id"] for row in self.client.get("/api/cash-sessions/").data], [own_session.pk])
        self.assertEqual([row["id"] for row in self.client.get("/api/cash-movements/").data], [own_session.movements.get().pk])
        self.assertEqual([row["id"] for row in self.client.get("/api/payments/").data], [own_sale.payments.get().pk])

    def test_reports_permission_loads_sales_for_report_without_sales_view(self):
        product = Product.objects.create(code="REPORT-1", name="Report item", retail_price=Decimal("25"))
        StoreProduct.objects.create(store=self.store, product=product, on_hand_quantity=Decimal("3"))
        self.open_cash_session()
        sale_response = self.client.post("/api/sales/checkout/", {
            "store": self.store.id,
            "items": [{"product": product.id, "quantity": "1"}],
        }, format="json")
        self.assertEqual(sale_response.status_code, 201, sale_response.data)

        reporter = User.objects.create_user(
            email="reporter@example.test",
            full_name="Reporter",
            password="test-password",
            role=User.Role.ACCOUNTANT,
        )
        UserStore.objects.create(user=reporter, store=self.store, is_default=True)
        report_permission = Permission.objects.get(content_type__app_label="stockmanager", codename="reports_view")
        reporter.user_permissions.add(report_permission)
        self.client.force_authenticate(reporter)

        sales = self.client.get("/api/sales/")
        self.assertEqual(sales.status_code, 200, sales.data)
        self.assertEqual([sale["id"] for sale in sales.data], [sale_response.data["id"]])
        payments = self.client.get("/api/payments/")
        self.assertEqual(payments.status_code, 200, payments.data)
        self.assertEqual(len(payments.data), 1)
        self.assertEqual(self.client.get("/api/customers/").status_code, 200)
        self.assertEqual(self.client.post("/api/sales/checkout/", {}, format="json").status_code, 403)

    def test_store_scope_separates_reads_and_rejects_store_parameter_bypass(self):
        store_b = Store.objects.create(code="STORE-B", name="Store B", location="B", invoice_prefix="STOREB")
        store_c = Store.objects.create(code="STORE-C", name="Store C", location="C", invoice_prefix="STOREC")
        sale_a = self.create_completed_sale(self.store, "TEST-A-000001")
        sale_b = self.create_completed_sale(store_b, "STOREB-000001", "250")
        product = Product.objects.create(code="SCOPED-ITEM", name="Scoped item", retail_price=Decimal("100"))
        StoreProduct.objects.create(store=self.store, product=product, on_hand_quantity=Decimal("5"))
        StoreProduct.objects.create(store=store_b, product=product, on_hand_quantity=Decimal("11"))
        transfer_private = StockTransfer.objects.create(
            source_store=store_b,
            destination_store=store_c,
            transfer_number="STOREB-T000001",
            reason="Private transfer",
            shipped_at=timezone.now(),
            created_by=self.user,
        )
        transfer_visible = StockTransfer.objects.create(
            source_store=self.store,
            destination_store=store_b,
            transfer_number="TEST-T000001",
            reason="Transfer involving assigned store",
            shipped_at=timezone.now(),
            created_by=self.user,
        )
        reporter = self.create_store_user("store-a-manager@example.test", [self.store], [
            "sales_view", "sales_detail", "sales_other_cashiers", "stock_view", "stock_manage", "users_manage",
        ])
        hidden_user = User.objects.create_user(
            email="store-b-only@example.test", full_name="Store B only", password="test-password", role=User.Role.CASHIER,
        )
        UserStore.objects.create(user=hidden_user, store=store_b, is_default=True)
        multi_store_user = User.objects.create_user(
            email="store-a-and-b@example.test", full_name="Store A and B", password="test-password", role=User.Role.CASHIER,
        )
        UserStore.objects.create(user=multi_store_user, store=self.store, is_default=True)
        UserStore.objects.create(user=multi_store_user, store=store_b, is_default=False)
        self.client.force_authenticate(reporter)

        sales = self.client.get("/api/sales/")
        self.assertEqual(sales.status_code, 200, sales.data)
        self.assertEqual([row["id"] for row in sales.data], [sale_a.id])
        self.assertEqual(self.client.get(f"/api/sales/?store={store_b.id}").status_code, 403)
        stock = self.client.get("/api/store-products/")
        self.assertEqual(stock.status_code, 200, stock.data)
        self.assertEqual([row["store"] for row in stock.data], [self.store.id])
        self.assertEqual(self.client.get(f"/api/store-products/?store={store_b.id}").status_code, 403)

        transfers = self.client.get("/api/stock-transfers/")
        self.assertEqual(transfers.status_code, 200, transfers.data)
        self.assertEqual([row["id"] for row in transfers.data], [transfer_visible.id])
        self.assertEqual(self.client.get(f"/api/stock-transfers/{transfer_private.id}/").status_code, 404)
        self.assertEqual(self.client.get(f"/api/stock-transfers/?store={store_b.id}").status_code, 403)
        self.assertEqual(self.client.get(f"/api/sales/{sale_b.id}/").status_code, 404)
        users = self.client.get("/api/users/")
        self.assertEqual(users.status_code, 200, users.data)
        self.assertNotIn(hidden_user.id, [row["id"] for row in users.data])
        visible_multi_store_user = next(row for row in users.data if row["id"] == multi_store_user.id)
        self.assertEqual(visible_multi_store_user["store_ids"], [self.store.id])
        self.assertEqual(self.client.get(f"/api/users/{hidden_user.id}/").status_code, 404)
        self.assertEqual(self.client.get(f"/api/users/?store={store_b.id}").status_code, 403)

    def test_store_scope_blocks_cross_store_custom_writes(self):
        store_b = Store.objects.create(code="WRITE-B", name="Write B", location="B", invoice_prefix="WRITEB")
        product = Product.objects.create(code="WRITE-ITEM", name="Write item", retail_price=Decimal("10"))
        stock_a = StoreProduct.objects.create(store=self.store, product=product, on_hand_quantity=Decimal("5"))
        StoreProduct.objects.create(store=store_b, product=product, on_hand_quantity=Decimal("8"))
        session_b = CashSession.objects.create(
            store=store_b, opened_by=self.user, status=CashSession.Status.OPEN,
            opened_at=timezone.now(), opening_amount=Decimal("0"),
        )
        customer = Customer.objects.create(name="Cross-store customer", credit_limit=Decimal("100"))
        sale_b = Sale.objects.create(
            store=store_b, sale_number="WRITEB-000001", customer=customer, cashier=self.user,
            sale_type=Sale.SaleType.RETAIL, status=Sale.Status.COMPLETED,
            sold_at=timezone.now(), subtotal=Decimal("20"), total_amount=Decimal("20"),
            credit_status=Sale.CreditStatus.OPEN,
        )
        payment_b = Payment.objects.create(
            store=store_b, direction=Payment.Direction.IN, method=Payment.Method.MVOLA,
            amount=Decimal("10"), status=Payment.Status.PENDING, paid_at=timezone.now(),
            sale=sale_b, customer=customer, recorded_by=self.user,
        )
        operator = self.create_store_user(
            "store-a-operator@example.test", [self.store],
            ["purchases_manage", "expenses_manage", "cash_manage", "customers_manage", "stock_manage"],
        )
        self.client.force_authenticate(operator)

        purchase = self.client.post("/api/purchases/receive/", {
            "store": store_b.id, "supplier": 1, "product": product.id,
            "quantity": "1", "unit_cost": "5",
        }, format="json")
        self.assertEqual(purchase.status_code, 403, purchase.data)
        expense = self.client.post("/api/expenses/record/", {
            "store": store_b.id, "amount": "10", "category": "Cross-store",
            "description": "Must not be written", "method": "mvola", "status": "paid",
        }, format="json")
        self.assertEqual(expense.status_code, 403, expense.data)
        payment = self.client.post("/api/payments/record/", {
            "store": store_b.id, "sale": sale_b.sale_number,
            "amount": "10", "method": "mvola", "reference": "CROSS-STORE",
        }, format="json")
        self.assertEqual(payment.status_code, 403, payment.data)
        payment_update = self.client.patch(f"/api/payments/{payment_b.id}/", {"status": "confirmed"}, format="json")
        self.assertEqual(payment_update.status_code, 403, payment_update.data)
        movement = self.client.post("/api/cash-movements/", {
            "cash_session": session_b.id, "movement_type": "in", "amount": "10",
            "reason": "Cross-store cash movement", "occurred_at": timezone.now().isoformat(),
        }, format="json")
        self.assertEqual(movement.status_code, 403, movement.data)
        transfer = self.client.post("/api/stock-transfers/dispatch/", {
            "source_store": self.store.id, "destination_store": store_b.id,
            "reason": "Unauthorized transfer", "items": [{"product": product.id, "quantity": "1"}],
        }, format="json")
        self.assertEqual(transfer.status_code, 403, transfer.data)
        self.assertEqual(StockTransfer.objects.count(), 0)
        self.assertEqual(Expense.objects.count(), 0)
        stock_a.refresh_from_db()
        self.assertEqual(stock_a.on_hand_quantity, Decimal("5"))

    def test_store_report_summary_separates_and_consolidates_authorized_results(self):
        store_b = Store.objects.create(code="REPORT-B", name="Report B", location="B", invoice_prefix="REPORTB")
        product = Product.objects.create(code="REPORT-ITEM", name="Report item", retail_price=Decimal("200"))
        sale_a = self.create_completed_sale(self.store, "TEST-R-000001", "100")
        sale_b = self.create_completed_sale(store_b, "REPORTB-000001", "200")
        old_sale = self.create_completed_sale(self.store, "TEST-R-OLD", "50")
        old_sale.sold_at = timezone.now() - timedelta(days=400)
        old_sale.save(update_fields=["sold_at"])
        for sale, price, cost in ((sale_a, "100", "40"), (sale_b, "200", "80")):
            SaleItem.objects.create(
                sale=sale, product=product, product_code_snapshot=product.code,
                product_name_snapshot=product.name, unit_snapshot=product.unit,
                quantity=Decimal("1"), unit_price=Decimal(price), unit_cost_snapshot=Decimal(cost),
                line_total=Decimal(price),
            )
        self.create_completed_sale(store_b, "REPORTB-CANCELLED", "500", status=Sale.Status.CANCELLED)
        StoreProduct.objects.create(store=self.store, product=product, on_hand_quantity=Decimal("5"), average_cost=Decimal("10"))
        StoreProduct.objects.create(store=store_b, product=product, on_hand_quantity=Decimal("9"), average_cost=Decimal("10"))
        supplier = Supplier.objects.create(name="Report supplier")
        Purchase.objects.create(
            store=self.store, supplier=supplier, purchase_number="TEST-A-000001",
            status=Purchase.Status.RECEIVED, ordered_at=timezone.now(), subtotal=Decimal("25"),
            total_amount=Decimal("25"), created_by=self.user,
        )
        Purchase.objects.create(
            store=store_b, supplier=supplier, purchase_number="REPORTB-A00001",
            status=Purchase.Status.RECEIVED, ordered_at=timezone.now(), subtotal=Decimal("35"),
            total_amount=Decimal("35"), created_by=self.user,
        )
        central_receipt = CentralWarehouseReceipt.objects.create(
            warehouse=CentralWarehouse.objects.get(pk=1),
            supplier=supplier,
            received_at=timezone.now(),
            subtotal=Decimal("17"),
            total_amount=Decimal("17"),
            created_by=self.user,
        )
        category = ExpenseCategory.objects.create(name="Report expense")
        Expense.objects.create(
            store=self.store, expense_number="TEST-D00001", category=category,
            description="Store A expense", amount=Decimal("12"), status=Expense.Status.PAID,
            occurred_at=timezone.now(), created_by=self.user,
        )
        Expense.objects.create(
            store=store_b, expense_number="REPORTB-D00001", category=category,
            description="Store B pending expense", amount=Decimal("99"), status=Expense.Status.PENDING,
            occurred_at=timezone.now(), created_by=self.user,
        )

        global_summary = self.client.get("/api/reports/store-summary/")
        self.assertEqual(global_summary.status_code, 200, global_summary.data)
        self.assertEqual(global_summary.data["totals"]["sales_count"], 3)
        self.assertEqual(Decimal(global_summary.data["totals"]["revenue"]), Decimal("350"))
        self.assertEqual(Decimal(global_summary.data["totals"]["profit"]), Decimal("230"))
        self.assertEqual(Decimal(global_summary.data["totals"]["purchases"]), Decimal("77"))
        self.assertEqual(Decimal(global_summary.data["central_warehouse"]["purchases"]), central_receipt.total_amount)
        self.assertEqual(Decimal(global_summary.data["totals"]["expenses"]), Decimal("12"))
        rows = {row["store_id"]: row for row in global_summary.data["stores"]}
        self.assertEqual(Decimal(rows[self.store.id]["stock_value"]), Decimal("50"))
        self.assertEqual(Decimal(rows[store_b.id]["stock_value"]), Decimal("90"))
        self.assertEqual(self.client.get(f"/api/reports/store-summary/?store={self.store.id}").data["totals"]["sales_count"], 2)
        self.assertEqual(Decimal(self.client.get(f"/api/reports/store-summary/?store={self.store.id}").data["totals"]["purchases"]), Decimal("25"))
        now = timezone.now()
        period_summary = self.client.get("/api/reports/store-summary/", {
            "from": (now - timedelta(days=7)).isoformat(),
            "to": (now + timedelta(minutes=1)).isoformat(),
        })
        self.assertEqual(period_summary.status_code, 200, period_summary.data)
        self.assertEqual(period_summary.data["totals"]["sales_count"], 2)
        self.assertEqual(Decimal(period_summary.data["totals"]["revenue"]), Decimal("300"))

        reporter = self.create_store_user("store-a-report@example.test", [self.store], ["reports_view"])
        self.client.force_authenticate(reporter)
        own_summary = self.client.get("/api/reports/store-summary/")
        self.assertEqual(own_summary.status_code, 200, own_summary.data)
        self.assertEqual([row["store_id"] for row in own_summary.data["stores"]], [self.store.id])
        self.assertEqual(Decimal(own_summary.data["totals"]["revenue"]), Decimal("150"))
        self.assertEqual(self.client.get(f"/api/reports/store-summary/?store={store_b.id}").status_code, 403)

    def test_credit_checkout_enforces_customer_limit(self):
        product = Product.objects.create(
            code="ITEM-2",
            name="Item",
            retail_price=Decimal("10"),
        )
        StoreProduct.objects.create(
            store=self.store,
            product=product,
            on_hand_quantity=Decimal("5"),
        )
        customer = Customer.objects.create(
            name="Customer",
            credit_limit=Decimal("5"),
        )
        self.open_cash_session()
        operator = self.create_store_user(
            "credit-limit-operator@example.test",
            [self.store],
            ["sales_create"],
        )
        self.client.force_authenticate(operator)

        response = self.client.post(
            "/api/sales/checkout/",
            {
                "store": self.store.id,
                "customer": customer.id,
                "method": "credit",
                "items": [{"product": product.id, "quantity": "1"}],
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertFalse(Sale.objects.exists())
        stock = StoreProduct.objects.get(store=self.store, product=product)
        self.assertEqual(stock.on_hand_quantity, Decimal("5"))

    def test_cash_force_close_permission_closes_another_cashier_session(self):
        opener = self.create_store_user("force-close-opener@example.test", [self.store], ["cash_open"])
        self.client.force_authenticate(opener)
        opened = self.client.post("/api/cash-sessions/open/", {
            "store": self.store.id,
            "opening_amount": "100",
        }, format="json")
        self.assertEqual(opened.status_code, 201, opened.data)

        force_closer = self.create_store_user(
            "force-closer@example.test",
            [self.store],
            ["cash_force_close"],
        )
        self.client.force_authenticate(force_closer)
        closed = self.client.post(
            f"/api/cash-sessions/{opened.data['id']}/close/",
            {"counted_amount": "100"},
            format="json",
        )
        self.assertEqual(closed.status_code, 200, closed.data)
        self.assertEqual(closed.data["status"], CashSession.Status.CLOSED)

    def test_cash_settings_permission_only_updates_discount_approval_limit(self):
        settings_user = self.create_store_user(
            "cash-settings@example.test",
            [self.store],
            ["settings_cash_update"],
        )
        self.client.force_authenticate(settings_user)
        response = self.client.patch("/api/business-settings/1/", {
            "discount_approval_limit": "10",
        }, format="json")
        self.assertEqual(response.status_code, 200, response.data)

        denied_business_change = self.client.patch("/api/business-settings/1/", {
            "name": "Unauthorized name",
        }, format="json")
        self.assertEqual(denied_business_change.status_code, 400, denied_business_change.data)

    def test_stock_movement_updates_inventory_and_ledger_together(self):
        product = Product.objects.create(
            code="ITEM-3",
            name="Item",
            retail_price=Decimal("10"),
        )
        stock = StoreProduct.objects.create(
            store=self.store,
            product=product,
            on_hand_quantity=Decimal("5"),
        )

        response = self.client.post(
            "/api/stock-movements/record/",
            {
                "store": self.store.id,
                "product": product.id,
                "movement_type": "damage",
                "quantity_delta": "-2",
                "unit_cost": "3",
                "reason": "Damaged goods",
                "occurred_at": timezone.now().isoformat(),
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["created_by_name"], self.user.full_name)
        self.assertEqual(response.data["validated_by_name"], self.user.full_name)
        stock.refresh_from_db()
        self.assertEqual(stock.on_hand_quantity, Decimal("3"))
        self.assertEqual(response.data["created_by"], self.user.id)

    def test_stock_movement_rejects_positive_damage_without_changing_stock(self):
        product = Product.objects.create(
            code="ITEM-4",
            name="Item",
            retail_price=Decimal("10"),
        )
        stock = StoreProduct.objects.create(
            store=self.store,
            product=product,
            on_hand_quantity=Decimal("5"),
        )

        response = self.client.post(
            "/api/stock-movements/record/",
            {
                "store": self.store.id,
                "product": product.id,
                "movement_type": "damage",
                "quantity_delta": "2",
                "reason": "Damaged goods",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        stock.refresh_from_db()
        self.assertEqual(stock.on_hand_quantity, Decimal("5"))

    def test_purchase_reception_updates_stock_and_weighted_cost(self):
        supplier = Supplier.objects.create(name="Supplier", phone="123")
        product = Product.objects.create(
            code="ITEM-6",
            name="Item",
            retail_price=Decimal("10"),
        )
        StoreProduct.objects.create(
            store=self.store,
            product=product,
            on_hand_quantity=Decimal("2"),
            average_cost=Decimal("8"),
        )

        response = self.client.post(
            "/api/purchases/receive/",
            {
                "store": self.store.id,
                "supplier": supplier.id,
                "product": product.id,
                "supplier_invoice_number": "INV-1",
                "quantity": "2",
                "unit_cost": "12",
                "paid_amount": "0",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        stock = StoreProduct.objects.get(store=self.store, product=product)
        self.assertEqual(stock.on_hand_quantity, Decimal("4"))
        self.assertEqual(stock.average_cost, Decimal("10"))
        self.assertEqual(Purchase.objects.count(), 1)
        movement = StockMovement.objects.get(movement_type=StockMovement.MovementType.RECEIPT)
        self.assertEqual(movement.quantity_delta, Decimal("2"))

    def test_cash_purchase_can_be_received_without_an_open_cash_session(self):
        supplier = Supplier.objects.create(name="Supplier", phone="123")
        product = Product.objects.create(code="ITEM-11", name="Item", retail_price=Decimal("10"))
        stock = StoreProduct.objects.create(store=self.store, product=product, on_hand_quantity=Decimal("2"))

        response = self.client.post(
            "/api/purchases/receive/",
            {
                "store": self.store.id,
                "supplier": supplier.id,
                "product": product.id,
                "supplier_invoice_number": "INV-CASH",
                "quantity": "1",
                "unit_cost": "5",
                "paid_amount": "5",
                "method": "cash",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        purchase = Purchase.objects.get(pk=response.data["id"])
        payment = Payment.objects.get(purchase=purchase)
        self.assertEqual(payment.amount, Decimal("5"))
        self.assertEqual(payment.method, Payment.Method.CASH)
        self.assertIsNone(payment.cash_session)
        stock.refresh_from_db()
        self.assertEqual(stock.on_hand_quantity, Decimal("3"))

    def test_inventory_count_persists_expected_count_and_stock_adjustment(self):
        product = Product.objects.create(
            code="ITEM-7",
            name="Item",
            retail_price=Decimal("10"),
        )
        stock = StoreProduct.objects.create(
            store=self.store,
            product=product,
            on_hand_quantity=Decimal("5"),
            average_cost=Decimal("3"),
        )

        response = self.client.post(
            "/api/inventory-counts/record/",
            {
                "store": self.store.id,
                "product": product.id,
                "counted_quantity": "3",
                "reason": "Quarterly count",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        stock.refresh_from_db()
        self.assertEqual(stock.on_hand_quantity, Decimal("3"))
        count = InventoryCount.objects.get(pk=response.data["id"])
        self.assertEqual(count.status, InventoryCount.Status.COMPLETED)
        line = InventoryCountLine.objects.get(inventory_count=count)
        self.assertEqual(line.expected_quantity, Decimal("5"))
        self.assertEqual(line.counted_quantity, Decimal("3"))
        self.assertEqual(line.difference_quantity, Decimal("-2"))
        movement = StockMovement.objects.get(inventory_count_line=line)
        self.assertEqual(movement.movement_type, StockMovement.MovementType.INVENTORY)

    def test_inventory_count_with_no_difference_is_recorded_without_movement(self):
        product = Product.objects.create(code="ITEM-8", name="Item", retail_price=Decimal("10"))
        StoreProduct.objects.create(store=self.store, product=product, on_hand_quantity=Decimal("3"))

        response = self.client.post(
            "/api/inventory-counts/record/",
            {
                "store": self.store.id,
                "product": product.id,
                "counted_quantity": "3",
                "reason": "Cycle count",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(InventoryCountLine.objects.get().difference_quantity, Decimal("0"))
        self.assertFalse(StockMovement.objects.filter(movement_type=StockMovement.MovementType.INVENTORY).exists())

    def test_transfer_dispatch_and_receipt_are_atomic_and_idempotent(self):
        destination = Store.objects.create(
            code="DEST",
            name="Destination",
            location="Destination",
            invoice_prefix="DEST",
        )
        first_product = Product.objects.create(code="ITEM-9", name="First item", retail_price=Decimal("10"))
        second_product = Product.objects.create(code="ITEM-10", name="Second item", retail_price=Decimal("20"))
        first_stock = StoreProduct.objects.create(
            store=self.store,
            product=first_product,
            on_hand_quantity=Decimal("5"),
            average_cost=Decimal("3"),
        )
        second_stock = StoreProduct.objects.create(
            store=self.store,
            product=second_product,
            on_hand_quantity=Decimal("4"),
            average_cost=Decimal("8"),
        )

        dispatch = self.client.post(
            "/api/stock-transfers/dispatch/",
            {
                "source_store": self.store.id,
                "destination_store": destination.id,
                "reason": "Restocking",
                "items": [
                    {"product": first_product.id, "quantity": "2"},
                    {"product": second_product.id, "quantity": "1"},
                ],
            },
            format="json",
        )

        self.assertEqual(dispatch.status_code, 201, dispatch.data)
        transfer = StockTransfer.objects.get(pk=dispatch.data["id"])
        self.assertEqual(transfer.status, StockTransfer.Status.IN_TRANSIT)
        first_stock.refresh_from_db()
        second_stock.refresh_from_db()
        self.assertEqual(first_stock.on_hand_quantity, Decimal("3"))
        self.assertEqual(second_stock.on_hand_quantity, Decimal("3"))
        self.assertEqual(StockMovement.objects.filter(transfer_item__transfer=transfer).count(), 2)
        self.assertFalse(StoreProduct.objects.filter(store=destination).exists())

        receive = self.client.post(f"/api/stock-transfers/{transfer.id}/receive/", format="json")

        self.assertEqual(receive.status_code, 200, receive.data)
        transfer.refresh_from_db()
        self.assertEqual(transfer.status, StockTransfer.Status.RECEIVED)
        self.assertEqual(
            StoreProduct.objects.get(store=destination, product=first_product).on_hand_quantity,
            Decimal("2"),
        )
        self.assertEqual(
            StoreProduct.objects.get(store=destination, product=second_product).on_hand_quantity,
            Decimal("1"),
        )
        self.assertEqual(StockMovement.objects.filter(transfer_item__transfer=transfer).count(), 4)

        duplicate_receive = self.client.post(f"/api/stock-transfers/{transfer.id}/receive/", format="json")

        self.assertEqual(duplicate_receive.status_code, 409)
        self.assertEqual(
            StoreProduct.objects.get(store=destination, product=first_product).on_hand_quantity,
            Decimal("2"),
        )

    def test_transfer_dispatch_allows_positive_stock_from_inactive_store_product(self):
        destination = Store.objects.create(
            code="DEST-INACTIVE",
            name="Destination inactive",
            location="Destination",
            invoice_prefix="DEST",
        )
        product = Product.objects.create(code="ITEM-INACTIVE-STOCK", name="Stocked item", retail_price=Decimal("10"))
        stock = StoreProduct.objects.create(
            store=self.store,
            product=product,
            on_hand_quantity=Decimal("320"),
            is_active=False,
        )

        availability = self.client.get("/api/product-availability/")
        product_row = next(row for row in availability.data["products"] if row["id"] == product.pk)
        source = next(row for row in product_row["locations"] if row["id"] == self.store.pk)
        self.assertFalse(source["assigned"])
        self.assertEqual(Decimal(source["stock"]), Decimal("320"))

        dispatch = self.client.post(
            "/api/stock-transfers/dispatch/",
            {
                "source_store": self.store.id,
                "destination_store": destination.id,
                "reason": "Transfer existing stock",
                "items": [{"product": product.id, "quantity": "10"}],
            },
            format="json",
        )

        self.assertEqual(dispatch.status_code, 201, dispatch.data)
        stock.refresh_from_db()
        self.assertEqual(stock.on_hand_quantity, Decimal("310"))

    def test_cash_credit_payment_requires_an_open_cash_session(self):
        customer = Customer.objects.create(name="Customer", credit_limit=Decimal("100"))
        sale = Sale.objects.create(
            store=self.store,
            sale_number="TEST-000001",
            customer=customer,
            cashier=self.user,
            sale_type=Sale.SaleType.RETAIL,
            status=Sale.Status.COMPLETED,
            sold_at=timezone.now(),
            subtotal=Decimal("20"),
            total_amount=Decimal("20"),
            credit_status=Sale.CreditStatus.OPEN,
        )

        response = self.client.post(
            "/api/payments/record/",
            {
                "store": self.store.id,
                "sale": sale.sale_number,
                "amount": "10",
                "method": "cash",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertFalse(Payment.objects.filter(sale=sale).exists())

    def test_credit_payment_accepts_frontend_confirmed_label(self):
        customer = Customer.objects.create(name="Customer", credit_limit=Decimal("100"))
        sale = Sale.objects.create(
            store=self.store,
            sale_number="TEST-UI-000001",
            customer=customer,
            cashier=self.user,
            sale_type=Sale.SaleType.RETAIL,
            status=Sale.Status.COMPLETED,
            sold_at=timezone.now(),
            subtotal=Decimal("20"),
            total_amount=Decimal("20"),
            credit_status=Sale.CreditStatus.OPEN,
        )
        self.open_cash_session()

        response = self.client.post(
            "/api/payments/record/",
            {
                "store": self.store.id,
                "sale": sale.sale_number,
                "amount": "10",
                "method": "cash",
                "reference": "—",
                "status": "Confirmé",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["status"], Payment.Status.CONFIRMED)

    def test_mobile_credit_payment_requires_a_reference(self):
        customer = Customer.objects.create(name="Customer", credit_limit=Decimal("100"))
        sale = Sale.objects.create(
            store=self.store,
            sale_number="TEST-UI-000002",
            customer=customer,
            cashier=self.user,
            sale_type=Sale.SaleType.RETAIL,
            status=Sale.Status.COMPLETED,
            sold_at=timezone.now(),
            subtotal=Decimal("20"),
            total_amount=Decimal("20"),
            credit_status=Sale.CreditStatus.OPEN,
        )

        response = self.client.post(
            "/api/payments/record/",
            {
                "store": self.store.id,
                "sale": sale.sale_number,
                "amount": "10",
                "method": Payment.Method.MVOLA,
                "reference": "—",
                "status": "À vérifier",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertFalse(Payment.objects.filter(sale=sale).exists())

    def test_payment_verification_is_a_one_way_audited_transition(self):
        customer = Customer.objects.create(name="Customer", credit_limit=Decimal("100"))
        sale = Sale.objects.create(
            store=self.store,
            sale_number="TEST-000002",
            customer=customer,
            cashier=self.user,
            sale_type=Sale.SaleType.RETAIL,
            status=Sale.Status.COMPLETED,
            sold_at=timezone.now(),
            subtotal=Decimal("20"),
            total_amount=Decimal("20"),
            credit_status=Sale.CreditStatus.OPEN,
        )
        payment = Payment.objects.create(
            store=self.store,
            direction=Payment.Direction.IN,
            method=Payment.Method.MVOLA,
            amount=Decimal("20"),
            status=Payment.Status.PENDING,
            paid_at=timezone.now(),
            customer=customer,
            sale=sale,
            recorded_by=self.user,
        )

        verified = self.client.patch(
            f"/api/payments/{payment.id}/",
            {"status": "confirmed"},
            format="json",
        )

        self.assertEqual(verified.status_code, 200, verified.data)
        payment.refresh_from_db()
        sale.refresh_from_db()
        self.assertEqual(payment.status, Payment.Status.CONFIRMED)
        self.assertEqual(payment.verified_by, self.user)
        self.assertEqual(sale.credit_status, Sale.CreditStatus.NONE)

        changed = self.client.patch(
            f"/api/payments/{payment.id}/",
            {"amount": "1", "status": "rejected"},
            format="json",
        )
        self.assertEqual(changed.status_code, 400)

        verified_again = self.client.patch(
            f"/api/payments/{payment.id}/",
            {"status": "rejected"},
            format="json",
        )
        self.assertEqual(verified_again.status_code, 409)

    def test_central_receipt_transfer_and_reception_preserve_total_stock(self):
        product = Product.objects.create(code="CENTRAL-1", name="Central item", retail_price=Decimal("40"))
        supplier = Supplier.objects.create(name="Central supplier", phone="0340000000")
        receipt = self.client.post("/api/central-warehouse/receipts/", {
            "supplier": supplier.pk,
            "supplier_invoice_number": "INV-CENTRAL-1",
            "shipping_cost": "10",
            "items": [{"product": product.pk, "quantity": "10", "unit_cost": "20"}],
        }, format="json")

        self.assertEqual(receipt.status_code, 201, receipt.data)
        self.assertEqual(CentralWarehouse.objects.count(), 1)
        self.assertEqual(CentralWarehouseReceipt.objects.count(), 1)
        stock = CentralWarehouseStock.objects.get(product=product)
        self.assertEqual(stock.on_hand_quantity, Decimal("10"))
        self.assertEqual(stock.average_cost, Decimal("20"))

        dispatched = self.client.post("/api/central-transfers/dispatch/", {
            "destination_store": self.store.pk,
            "reason": "Réassort test",
            "items": [{"product": product.pk, "quantity": "3"}],
        }, format="json")
        self.assertEqual(dispatched.status_code, 201, dispatched.data)
        stock.refresh_from_db()
        self.assertEqual(stock.on_hand_quantity, Decimal("7"))
        self.assertFalse(StoreProduct.objects.filter(store=self.store, product=product).exists())
        transfer = CentralStockTransfer.objects.get(pk=dispatched.data["id"])
        self.assertEqual(transfer.status, CentralStockTransfer.Status.IN_TRANSIT)
        self.assertEqual(CentralWarehouseMovement.objects.filter(transfer_item__transfer=transfer).count(), 1)
        self.assertEqual(CentralWarehouseMovement.objects.get(transfer_item__transfer=transfer).quantity_delta, Decimal("-3"))

        received = self.client.post(f"/api/central-transfers/{transfer.pk}/receive/")
        self.assertEqual(received.status_code, 200, received.data)
        transfer.refresh_from_db()
        stock.refresh_from_db()
        store_stock = StoreProduct.objects.get(store=self.store, product=product)
        self.assertEqual(transfer.status, CentralStockTransfer.Status.RECEIVED)
        self.assertEqual(store_stock.on_hand_quantity, Decimal("3"))
        self.assertEqual(stock.on_hand_quantity + store_stock.on_hand_quantity, Decimal("10"))
        self.assertEqual(StockMovement.objects.get(store=self.store, product=product).quantity_delta, Decimal("3"))

        duplicate_receive = self.client.post(f"/api/central-transfers/{transfer.pk}/receive/")
        self.assertEqual(duplicate_receive.status_code, 409)
        store_stock.refresh_from_db()
        self.assertEqual(store_stock.on_hand_quantity, Decimal("3"))
        self.assertFalse(Sale.objects.filter(store=self.store).exists())
        self.assertFalse(Purchase.objects.filter(store=self.store).exists())

        summary = self.client.get("/api/central-warehouse/")
        self.assertEqual(summary.status_code, 200, summary.data)
        self.assertEqual(Decimal(str(summary.data["quantity"])), Decimal("7"))
        self.assertEqual(Decimal(str(summary.data["in_transit_quantity"])), Decimal("0"))

    def test_central_permissions_and_store_assignment_are_enforced(self):
        store_b = Store.objects.create(code="CENTRAL-B", name="Central destination B", location="B", invoice_prefix="CENTB")
        product = Product.objects.create(code="CENTRAL-2", name="Restricted item", retail_price=Decimal("25"))
        warehouse = CentralWarehouse.objects.get(pk=1)
        CentralWarehouseStock.objects.create(warehouse=warehouse, product=product, on_hand_quantity=Decimal("5"))

        unprivileged = self.create_store_user("central-reader@example.test", [self.store], ["sales_view"])
        self.client.force_authenticate(unprivileged)
        self.assertEqual(self.client.get("/api/central-warehouse/").status_code, 403)
        self.assertEqual(self.client.get("/api/central-warehouse/stock/").status_code, 403)

        transfer_user = self.create_store_user(
            "central-operator@example.test", [self.store], ["central_transfer_create", "central_transfer_validate"],
        )
        self.client.force_authenticate(transfer_user)
        forbidden = self.client.post("/api/central-transfers/dispatch/", {
            "destination_store": store_b.pk,
            "reason": "Accès interdit",
            "items": [{"product": product.pk, "quantity": "2"}],
        }, format="json")
        self.assertEqual(forbidden.status_code, 403, forbidden.data)
        self.assertEqual(CentralWarehouseStock.objects.get(product=product).on_hand_quantity, Decimal("5"))
        self.assertFalse(CentralStockTransfer.objects.exists())

        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.get("/api/central-transfers/?store={}".format(store_b.pk)).status_code, 200)

    def test_store_receiver_can_list_and_confirm_only_its_central_transfers(self):
        store_b = Store.objects.create(code="CENTRAL-C", name="Central destination C", location="C", invoice_prefix="CENTC")
        product = Product.objects.create(code="CENTRAL-3", name="Reception item", retail_price=Decimal("25"))
        warehouse = CentralWarehouse.objects.get(pk=1)
        CentralWarehouseStock.objects.create(warehouse=warehouse, product=product, on_hand_quantity=Decimal("5"))

        own_transfer = self.client.post("/api/central-transfers/dispatch/", {
            "destination_store": self.store.pk,
            "reason": "Réception boutique",
            "items": [{"product": product.pk, "quantity": "2"}],
        }, format="json")
        other_transfer = self.client.post("/api/central-transfers/dispatch/", {
            "destination_store": store_b.pk,
            "reason": "Autre boutique",
            "items": [{"product": product.pk, "quantity": "1"}],
        }, format="json")
        self.assertEqual(own_transfer.status_code, 201, own_transfer.data)
        self.assertEqual(other_transfer.status_code, 201, other_transfer.data)

        receiver = self.create_store_user(
            "central-receiver@example.test",
            [self.store],
            ["central_transfer_receive"],
        )
        self.client.force_authenticate(receiver)

        incoming = self.client.get(f"/api/central-transfers/?store={self.store.pk}")
        self.assertEqual(incoming.status_code, 200, incoming.data)
        self.assertEqual([row["id"] for row in incoming.data], [own_transfer.data["id"]])
        self.assertEqual(
            self.client.get(f"/api/central-transfers/?store={store_b.pk}").status_code,
            403,
        )

        received = self.client.post(f"/api/central-transfers/{own_transfer.data['id']}/receive/")
        self.assertEqual(received.status_code, 200, received.data)
        self.assertEqual(StoreProduct.objects.get(store=self.store, product=product).on_hand_quantity, Decimal("2"))

    def test_product_availability_preserves_zero_stock_and_rejects_hiding_positive_stock(self):
        product = Product.objects.create(code="AVAILABLE-1", name="Available item", retail_price=Decimal("10"))
        assigned = self.client.put("/api/product-availability/", {
            "product": product.pk, "location_type": "store", "location_id": self.store.pk, "assigned": True,
        }, format="json")
        self.assertEqual(assigned.status_code, 200, assigned.data)
        stock = StoreProduct.objects.get(store=self.store, product=product)
        self.assertTrue(stock.is_active)
        self.assertEqual(stock.on_hand_quantity, Decimal("0"))

        availability = self.client.get("/api/product-availability/")
        product_row = next(row for row in availability.data["products"] if row["id"] == product.pk)
        store_location = next(row for row in product_row["locations"] if row["type"] == "store")
        self.assertTrue(store_location["assigned"])
        self.assertEqual(Decimal(store_location["stock"]), Decimal("0"))

        stock.on_hand_quantity = Decimal("2")
        stock.save(update_fields=["on_hand_quantity"])
        unassign = self.client.put("/api/product-availability/", {
            "product": product.pk, "location_type": "store", "location_id": self.store.pk, "assigned": False,
        }, format="json")
        self.assertEqual(unassign.status_code, 400, unassign.data)
        stock.refresh_from_db()
        self.assertTrue(stock.is_active)
        self.assertEqual(stock.on_hand_quantity, Decimal("2"))

    def test_central_manual_adjustment_is_noncommercial_and_cannot_go_negative(self):
        product = Product.objects.create(code="ADJUST-1", name="Adjustment item", retail_price=Decimal("20"))
        self.client.put("/api/product-availability/", {
            "product": product.pk, "location_type": "central", "location_id": 1, "assigned": True,
        }, format="json")
        response = self.client.post("/api/central-warehouse/adjust/", {
            "product": product.pk, "quantity_delta": "5", "reason": "Don reçu",
        }, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        stock = CentralWarehouseStock.objects.get(product=product)
        self.assertEqual(stock.on_hand_quantity, Decimal("5"))
        self.assertEqual(CentralWarehouseMovement.objects.get(product=product).movement_type, "adjustment")

        rejected = self.client.post("/api/central-warehouse/adjust/", {
            "product": product.pk, "quantity_delta": "-6", "reason": "Perte",
        }, format="json")
        self.assertEqual(rejected.status_code, 400, rejected.data)
        stock.refresh_from_db()
        self.assertEqual(stock.on_hand_quantity, Decimal("5"))
        self.assertFalse(Sale.objects.exists())
        self.assertFalse(Purchase.objects.exists())

    def test_store_to_central_transfer_updates_both_ledgers_without_sale_or_purchase(self):
        product = Product.objects.create(code="INBOUND-1", name="Inbound item", retail_price=Decimal("30"))
        StoreProduct.objects.create(
            store=self.store, product=product, on_hand_quantity=Decimal("8"), average_cost=Decimal("12"),
        )
        dispatched = self.client.post("/api/central-inbound-transfers/dispatch/", {
            "source_store": self.store.pk,
            "reason": "Regroupement du stock",
            "items": [{"product": product.pk, "quantity": "3"}],
        }, format="json")
        self.assertEqual(dispatched.status_code, 201, dispatched.data)
        transfer = CentralInboundTransfer.objects.get(pk=dispatched.data["id"])
        store_stock = StoreProduct.objects.get(store=self.store, product=product)
        self.assertEqual(store_stock.on_hand_quantity, Decimal("5"))
        self.assertEqual(StockMovement.objects.get(product=product).movement_type, "transfer_out")

        received = self.client.post(f"/api/central-inbound-transfers/{transfer.pk}/receive/", format="json")
        self.assertEqual(received.status_code, 200, received.data)
        transfer.refresh_from_db()
        central_stock = CentralWarehouseStock.objects.get(product=product)
        self.assertEqual(transfer.status, CentralInboundTransfer.Status.RECEIVED)
        self.assertEqual(central_stock.on_hand_quantity, Decimal("3"))
        self.assertEqual(CentralWarehouseMovement.objects.get(product=product).movement_type, "transfer_in")
        self.assertFalse(Sale.objects.exists())
        self.assertFalse(Purchase.objects.exists())

        duplicate = self.client.post(f"/api/central-inbound-transfers/{transfer.pk}/receive/", format="json")
        self.assertEqual(duplicate.status_code, 409)
        central_stock.refresh_from_db()
        self.assertEqual(central_stock.on_hand_quantity, Decimal("3"))
