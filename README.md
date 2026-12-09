# University Life

Application Flutter pour le semestre S5 des filières ADIA, IL et SISE.
Les trois espaces partagent une API Express et une authentification PostgreSQL.

## Démarrage local

1. Utiliser un SDK Flutter compatible avec le projet, Node.js 22.16 ou plus
   récent et une base PostgreSQL de développement. Vérifier le SDK avec
   `flutter doctor -v` et résoudre les paquets avec `flutter pub get`.
2. Dans `backend/`, installer les dépendances avec `npm ci`. Partir de
   `.env.example` pour configurer PostgreSQL, HTTPS et les éventuelles
   origines Web. Appliquer uniquement les migrations approuvées à la base
   de développement et utiliser un rôle applicatif dédié. Vérifier la
   connexion avec `npm run db:check`, puis lancer `npm start`.
3. Depuis la racine, lancer Flutter avec
   `flutter run --dart-define=API_BASE_URL=https://hote-api:3001`, en
   remplaçant l’hôte par celui couvert par le certificat et visible du
   téléphone ou du navigateur. La procédure pour approuver un certificat
   local en debug est décrite dans le guide d’architecture.

Pour le Web, configurer l’origine HTTPS du frontend dans `AUTH_WEB_ORIGINS`
et garder le frontend et l’API sur le même site. Pour Android, fournir un
certificat approuvé par le client. Garder les fichiers d’environnement,
les clés privées et les identifiants de déploiement hors Git.

## Tests et compilations

```powershell
flutter analyze
flutter test
flutter build apk --debug --dart-define=API_BASE_URL=https://hote-api:3001
flutter build web --dart-define=API_BASE_URL=https://hote-api:3001
```

Depuis `backend/`, utiliser `npm test` et `npm audit`. La commande
`npm run test:auth:postgres` attend une fixture Auth isolée préparée selon
le guide backend. Les écritures d’essai sont réservées aux bases de test.

- [Architecture Flutter et configuration HTTPS](docs/architecture.md)
- [Installation du backend et tests PostgreSQL](backend/README.md)
- [Client HTTP commun et exemples](docs/lot-1-session-http.md)
- [Finalisation Auth et dépendances par lot](docs/finalisation-auth.md)
- [Livraison locale et vérifications Neon](docs/livraison-soutenance.md)
- [Matrice de conformité et preuves](docs/matrice-livraison.md)
- [Déploiement Internet gratuit](docs/deploiement-gratuit.md)
- [Livraison du 11 décembre et retour arrière](docs/livraison-11-decembre.md)
