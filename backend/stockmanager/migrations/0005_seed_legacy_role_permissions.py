from django.db import migrations


def seed_role_permissions(apps, schema_editor):
    User = apps.get_model("stockmanager", "User")
    ContentType = apps.get_model("contenttypes", "ContentType")
    Permission = apps.get_model("auth", "Permission")
    alias = schema_editor.connection.alias
    role_permissions = {
        "manager": ["sales_view", "sales_create", "sales_history", "sales_detail", "sales_cancel", "sales_stats", "products_manage", "stock_view", "stock_manage", "purchases_manage", "cash_manage", "customers_view", "customers_manage", "expenses_manage", "reports_view", "dashboard_view", "users_manage", "stores_manage", "view_purchase_costs", "discount_approve", "below_cost_approve", "credit_approve", "cash_force_close"],
        "cashier": ["sales_view", "sales_create", "sales_history", "sales_detail", "cash_manage", "customers_view", "dashboard_view"],
        "storekeeper": ["stock_view", "stock_manage", "products_manage", "purchases_manage", "dashboard_view"],
        "accountant": ["purchases_manage", "customers_view", "customers_manage", "expenses_manage", "reports_view", "view_purchase_costs", "dashboard_view"],
    }
    types = {
        model: ContentType.objects.using(alias).get_or_create(app_label="stockmanager", model=model)[0]
        for model in ("businesssettings", "sale")
    }
    permission_map = {}
    for codes in role_permissions.values():
        for code in codes:
            model = "sale" if code.startswith("sales_") else "businesssettings"
            permission_map[code], _ = Permission.objects.using(alias).get_or_create(
                content_type_id=types[model].pk,
                codename=code,
                defaults={"name": code.replace("_", " ").capitalize()},
            )
    for user in User.objects.using(alias).exclude(role="owner").iterator():
        codes = role_permissions.get(user.role, [])
        if codes:
            user.user_permissions.add(*[permission_map[code] for code in codes])


class Migration(migrations.Migration):
    dependencies = [("stockmanager", "0004_alter_businesssettings_options_alter_sale_options_and_more")]

    operations = [migrations.RunPython(seed_role_permissions, migrations.RunPython.noop)]
