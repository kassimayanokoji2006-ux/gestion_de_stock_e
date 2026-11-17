# Gestion de stock

## Backend Django

Le backend utilise Django REST Framework et MySQL. Créez d'abord une base MySQL
`stockmanager` en `utf8mb4`, puis depuis PowerShell, à la racine du dépôt :

```powershell
cd backend
py -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

Les paramètres MySQL par défaut sont `127.0.0.1:3306`, base `stockmanager`,
utilisateur `root`, sans mot de passe. Ils peuvent être remplacés par les
variables `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` et `DB_PASSWORD`.
L'API est disponible sous `http://127.0.0.1:8000/api/`.

Les transferts de stock s'expédient avec `POST /api/stock-transfers/dispatch/`
et se réceptionnent avec `POST /api/stock-transfers/{id}/receive/`.
Un inventaire est enregistré avec `POST /api/inventory-counts/record/`.
Ces opérations mettent à jour le stock et son journal dans une transaction.
Les ventes, achats et paiements en espèces nécessitent une session de caisse
ouverte pour le magasin concerné.

Pour démarrer l'interface, dans un autre terminal :

```powershell
cd frontend
npm install
npm run dev
```

Vite transmet automatiquement les requêtes `/api` au backend local.

## Vérifications

Depuis `backend`, lancez les tests et contrôles Django :

```powershell
python manage.py test
python manage.py check
python manage.py makemigrations --check --dry-run
```
