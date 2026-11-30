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

## Utilisation depuis plusieurs appareils

Pour retrouver les mêmes ventes, stocks et sessions de caisse sur un ordinateur
et un téléphone, hébergez le frontend, l'API Django et la base MySQL sur un
serveur accessible en permanence. Les appareils doivent utiliser le même
frontend et la même API ; l'ordinateur du magasin ne doit pas servir de serveur
si l'application doit rester disponible lorsqu'il est en panne.

En production, configurez au minimum `DJANGO_DEBUG=0`,
`DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, `DB_HOST`, `DB_PORT`, `DB_NAME`,
`DB_USER` et `DB_PASSWORD`. Si le frontend et l'API sont sur des origines
différentes, définissez également `CORS_ALLOWED_ORIGINS` avec l'origine HTTPS
du frontend et construisez le frontend avec `VITE_API_BASE_URL` pointant vers
l'API, par exemple `https://api.exemple.mg/api`. Avec un proxy HTTPS qui sert
le frontend et transmet `/api` à Django sur la même origine,
`VITE_API_BASE_URL=/api` suffit.

Exécutez les migrations sur le serveur et utilisez une base MySQL persistante
avec des sauvegardes. Ne rendez pas MySQL directement accessible depuis
Internet. Chaque appareil doit se connecter avec son propre navigateur ; le
panier reste local à l'appareil, tandis que les ventes, le stock et la caisse
sont synchronisés via le serveur.

## Vérifications

Depuis `backend`, lancez les tests et contrôles Django :

```powershell
python manage.py test
python manage.py check
python manage.py makemigrations --check --dry-run
```
