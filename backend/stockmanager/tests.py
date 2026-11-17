from decimal import Decimal

from django.utils import timezone
from rest_framework.test import APITestCase

from .models import (
    CashMovement,
    CashSession,
    Customer,
    InventoryCount,
    InventoryCountLine,
    Payment,
    Product,
    Purchase,
    Sale,
    SaleItem,
    StockMovement,
    StockTransfer,
    Store,
    StoreProduct,
    Supplier,
    User,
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

    def open_cash_session(self, opening_amount="100"):
        response = self.client.post(
            "/api/cash-sessions/open/",
            {"store": self.store.id, "opening_amount": opening_amount},
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        return CashSession.objects.get(pk=response.data["id"])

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
        stock.refresh_from_db()
        self.assertEqual(stock.on_hand_quantity, Decimal("3"))
        self.assertEqual(SaleItem.objects.count(), 1)
        movement = StockMovement.objects.get(movement_type=StockMovement.MovementType.SALE)
        self.assertEqual(movement.quantity_delta, Decimal("-2"))
        payment = Payment.objects.get(sale_id=response.data["id"])
        self.assertEqual(payment.amount, Decimal("20"))
        self.assertEqual(Decimal(response.data["change_amount"]), Decimal("5"))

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

    def test_cash_purchase_requires_an_open_cash_session(self):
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

        self.assertEqual(response.status_code, 400)
        self.assertFalse(Purchase.objects.exists())
        stock.refresh_from_db()
        self.assertEqual(stock.on_hand_quantity, Decimal("2"))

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
