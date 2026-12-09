
# Livraison du 11 décembre 2026

Candidat local `integration/livraison-2026-12-11`, basé sur `f5d27e5a642c3cafe3b442c5b44c91dc620d0577`. Le backend, le Web et l’APK ciblent l’infrastructure existante. Le manifeste de livraison relie ces fichiers à l’arbre validé.

| Service | Destination |
| --- | --- |
| API Express | `https://university-life-s5.alwaysdata.net` |
| Web et URL API des clients | `https://university-life-gateway.university-life-s5.workers.dev` |
| Base et stockage PDF | Neon avec le rôle applicatif existant et Supabase Storage privé |
| Notifications et récupération | Firebase FCM et Brevo, avec les accès déjà configurés |

## Construire la même version

Depuis la racine du worktree, restaurer le verrou Flutter avec `flutter pub get --enforce-lockfile`. Pour le backend, ouvrir `backend` puis exécuter `npm ci`. Exécuter `npm test`, `flutter analyze --no-pub` et `flutter test --no-pub`. Les suites PostgreSQL utilisent leurs profils privés locaux `.env.auth-test` et `.env.demo-push-review` et le certificat HTTPS local. Vérifier que les deux hôtes de ces profils sont `127.0.0.1` et que les ports sont respectivement `55495` et `55508`. Les destinations et rôles sont aussi contrôlés par les suites.

```powershell
.\deploy\build-remote.ps1 -ApiOrigin 'https://university-life-gateway.university-life-s5.workers.dev' -FirebaseWebPublicDefines $WebFirebasePublic -FirebaseAndroidPublicDefines $AndroidFirebasePublic -NoPub
$env:WRANGLER_SEND_METRICS = 'false'
npx.cmd --yes wrangler@4.172.1 deploy --dry-run --config deploy/gateway/wrangler.static.toml --var 'BACKEND_ORIGIN:https://university-life-s5.alwaysdata.net'
```

Les deux chemins Firebase pointent vers des JSON locaux contenant uniquement la configuration publique de chaque application. La compilation Web place le fichier de configuration du service worker et `_headers` dans `build/web`. Wrangler charge ce répertoire via `ASSETS`, avec le Worker prioritaire pour `/api`, `/api/*` et `/health`. La signature actuelle de l’APK ARM64 est la signature de recette Gradle. Vérifier l’APK avec `apksigner verify --verbose --print-certs` et conserver la même clé pour les mises à jour de cette recette.

## Publication GitHub après validation

1. Relire les changements du worktree et comparer les empreintes au manifeste. Faire un `git fetch origin` et vérifier que `origin/main` correspond toujours à la base. En cas de nouveau commit, intégrer sur un candidat séparé et reconstruire avant publication.
2. Indexer explicitement les fichiers du manifeste de changements. Contrôler `git diff --cached --check` et `git diff --cached --name-status`. Garder les artefacts, les profils locaux et les identifiants hors de l’index.
3. Commiter la branche `integration/livraison-2026-12-11`, publier cette branche et ouvrir une PR vers `main` avec les résultats de tests, les empreintes et les limites de recette. La fusion reste une décision séparée.

## Mettre à jour alwaysdata après validation

1. Dans **Web → Sites**, relever le dossier et la commande du site Node actuellement en service. Garder ce dossier et l’archive `university-life-backend-a22f28a.zip` pour le retour arrière. Vérifier l’empreinte SHA-256 du nouveau ZIP, le transférer par SCP et l’extraire dans un dossier de release distinct.
2. Dans le nouveau dossier `backend`, exécuter `npm ci --omit=dev` avec Node 22. Raccorder le profil `.env` existant par un lien vers son chemin absolu privé, sur le même compte SSH, ou reprendre les variables déjà renseignées dans le panneau. Vérifier que les chemins privés référencés par la configuration pointent vers les mêmes fichiers. Exécuter `npm run db:check` pour le seul test de lecture `SELECT 1`.
3. Pointer le site vers le nouveau dossier. Garder le type Node.js 22 et la commande opérationnelle `sh -c 'exec env HOST="$IP" node --env-file-if-exists=.env src/server.js'`. alwaysdata fournit `IP` et `PORT`. Le redémarrage termine les sessions conservées dans la mémoire du processus Express. [Configuration des sites alwaysdata](https://help.alwaysdata.com/en/docs/web-hosting/sites/)
4. Avant la mise à jour du Web, vérifier `/health` à `200` chez alwaysdata et via Cloudflare, `/api/auth/me` direct à `403` et `/api/auth/me` via la passerelle à `401 SESSION_INVALID` sans session. Les migrations 001–007 sont compatibles avec le candidat. Le changement de version ne requiert aucune migration.

## Mettre à jour Cloudflare après validation

Depuis le même worktree et avec le build Web vérifié, relire la liste des déploiements actifs. Le point de retour relevé lors de la préparation est `191f0c7e-a7f9-4bf2-b46f-421ebe3289f4` à 100 %. Conserver `GATEWAY_TOKEN` sur le Worker et `DEPLOYMENT_GATEWAY_TOKEN` sur alwaysdata. Les variables existantes du Worker sont préservées par `keep_vars`. [Variables et secrets Wrangler](https://developers.cloudflare.com/workers/wrangler/configuration/)

```powershell
npx.cmd --yes wrangler@4.172.1 deployments list --config deploy/gateway/wrangler.static.toml
npx.cmd --yes wrangler@4.172.1 deploy --config deploy/gateway/wrangler.static.toml --var 'BACKEND_ORIGIN:https://university-life-s5.alwaysdata.net'
```

Rejouer les sondes, vérifier l’écran de connexion, les fichiers Firebase servis et le tableau de bord avec les comptes de recette autorisés et un navigateur neuf. Les recettes hébergées avec écritures, l’envoi d’un e-mail réel et la réinitialisation des sept comptes sont des opérations distinctes.

## Retour arrière

Si le backend échoue aux sondes, remettre dans alwaysdata le dossier et la commande du site consignés avant le basculement. Réutiliser son profil privé. Si le Web ou la passerelle échoue, rétablir dans Cloudflare **Deployments → Rollback** la version active constatée juste avant la mise à jour. Si le point de retour est inchangé, sélectionner `191f0c7e-a7f9-4bf2-b46f-421ebe3289f4`. Après le retour des deux composants, vérifier les quatre sondes et ouvrir un nouvel onglet de connexion. Aucun retour de schéma PostgreSQL n’est requis pour cette version. [Retour arrière Cloudflare](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)
