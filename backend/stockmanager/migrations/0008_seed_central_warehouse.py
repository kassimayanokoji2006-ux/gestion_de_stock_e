from django.db import migrations


def create_single_central_warehouse(apps, schema_editor):
    CentralWarehouse = apps.get_model("stockmanager", "CentralWarehouse")
    CentralWarehouse.objects.using(schema_editor.connection.alias).get_or_create(
        pk=1,
        defaults={"name": "Dépôt central"},
    )


class Migration(migrations.Migration):
    dependencies = [("stockmanager", "0007_alter_businesssettings_options_centralstocktransfer_and_more")]

    operations = [migrations.RunPython(create_single_central_warehouse, migrations.RunPython.noop)]
