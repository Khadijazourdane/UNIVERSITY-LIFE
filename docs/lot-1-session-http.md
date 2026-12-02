# University Life — Lot 1, client HTTP et session commune

Le 2 décembre 2026, le travail se trouve sur `fix/session-http`, créée depuis
`origin/main` au commit `49e107004f31327dbfaa5fa68831f23cbeb37b4b`. Le worktree
`lot1-session-http` isole la contribution prévue pour publication. Le dossier
de travail initial, ses modifications et les rapports d’audit sont préservés.
La branche est destinée à une Pull Request vers `main`.

## Diagnostic et solution

Le client Auth utilisait déjà un Bearer par origine en stockage sécurisé natif
et le cookie HttpOnly du navigateur. Le Dio du professeur ne recevait pas la
session. L’administration utilisait le port 3000 et les chemins `/admin/…`.
L’étudiant créait ses propres clients et consommait des réponses fictives.
Express authentifiait admin et professeur, mais leurs routeurs ne bénéficiaient
pas du parsing de cookies ni de la protection des écritures Web.

`UniversityLifeApp` met `SessionHttpClient` à disposition via Provider.
Auth et le client métier partagent l’instance Dio construite à partir de
`API_BASE_URL`, la confiance TLS et le même stockage natif. Le client métier
exige une session active et des chemins qui commencent par `/`. Il rejette
les URL absolues, les autorités, les fragments et les redirections. Le Web
passe par Fetch avec `credentials: include` et `redirect: error`. Le
navigateur transmet le cookie HttpOnly de l’API. Le marqueur Web de
fermeture locale contient uniquement un indicateur. Le jeton du cookie
reste inaccessible au code Flutter Web.

Les appels JSON retournent le corps typé et un 204 vide se termine sans
objet à décoder. `FormData` transmet le multipart avec sa frontière et
`downloadPdf` retourne les octets d’une réponse `application/pdf`. Les
erreurs exposent `ApiException.kind`, `statusCode` et, si le format est
reconnu, `code`. Une réponse 401 invalide seulement la session encore
active qui a initié la requête. L’invalidation passe par le fournisseur Auth
et attend la fin d’une opération déjà en cours. Elle efface le stockage
local sans rejouer la requête ou rappeler `/me`. Une réponse reçue après
un changement de session ne peut pas livrer son résultat au nouveau compte.
Les 403 et les erreurs réseau conservent la session.

## Contrat Express

- `AUTH_WEB_ORIGINS` contient les origines HTTPS exactes des frontends.
  Admin et professeur acceptent leurs prévols CORS avec credentials. Les
  routes étudiant conservent le CORS public de `CORS_ORIGINS` et acceptent
  les credentials des origines Web Auth. En Web, prévoir la même origine
  ou deux origines d’un même site pour que le cookie `SameSite=Lax` soit
  transmis.
- Les écritures Web protégées exigent l’origine configurée et
  `X-Session-Transport: cookie`. Le client natif ajoute
  `X-Session-Transport: bearer` et le Bearer. Le serveur accepte aussi la
  forme native existante avec Bearer seul. L’authentification continuera
  d’exiger HTTPS, y compris en cas de terminaison par un proxy configuré.
- Auth et les erreurs de session/rôle gardent
  `{ "error": { "code": "…", "message": "…" } }`. Les erreurs de validation
  admin et professeur gardent `{ "error": "…", "code": "…" }`.
  Le parseur global et Multer gardent leur forme `{ "error": "…" }`.
  Les succès, les codes HTTP métier et la limitation Auth sont conservés.
- Dans l’application Express, Auth reçoit son propre parseur JSON. Cela
  rétablit le format Auth pour les erreurs de parsing sur ses routes. Les
  autres routes conservent les statuts et le format de leur parseur.

## Raccordement par membre

Un écran ou le point d’injection d’un service récupère le client de
l’application. Le service reçoit cette même instance par constructeur et
ne ferme pas son transport. Éviter de lire le client lors de l’initialisation
d’un écran public, avant que la configuration HTTPS ou la session soit disponible.

```dart
import 'package:provider/provider.dart';
import 'package:university_life/core/network/session_http_client.dart';

// Dans un contexte Flutter sous UniversityLifeApp.
final api = context.read<SessionHttpClient>();
```

Pour des tests isolés, le constructeur accepte `client: ApiClient`,
`currentSession: () => session` et `onSessionInvalidated: callback`.
Le paramètre `tokenStore` désigne le stockage du Bearer natif. En production,
l’application configure le client de plateforme, injecte le stockage adapté
et relie le callback à `AuthProvider.invalidateSession`. Les méthodes à
appeler sont `get<T>(path)`, `post<T>(path, data: …)`,
`put<T>(path, data: …)`, `delete(path)` et `downloadPdf(path)`.

Le fichier [session_http.dart](examples/session_http.dart) se compile dans
le projet et présente les appels suivants.

| Membre | Branchement | Exemple exécutable |
| --- | --- | --- |
| Laila | Faire passer `SessionHttpClient` dans l’injection des services. Remplacer les accès au Dio de `TeacherApiHelper` et conserver les modèles de retour. | `teacherModules(api)`, GET `/api/teacher/modules`. `uploadCoursePdf(api, …)`, POST `/api/teacher/courses` avec `file`, `title` et `assignmentId`, type `application/pdf`. |
| Ghizlane | Injecter le client dans `AdminApi` et mettre à jour les préfixes des services vers `/api/admin`. Garder la validation des formulaires dans le module. | `createFiliere(api, name: …)`, POST `/api/admin/filieres`, renvoie l’objet créé. Le DELETE du référentiel répond 204. |
| Manar | Injecter le client dans les services qui construisent actuellement leur Dio. Relier ensuite les réponses aux contrats métier validés avec l’équipe. | `studentGrades(api)`, GET `/api/student/grades`, données de démonstration. `studentSamplePdf(api)` vérifie la lecture binaire du PDF d’exemple public. |
| Laila et Manar | Pour un futur PDF privé, passer le chemin relatif produit par le contrat backend au client de session. Le backend devra vérifier les droits de la session sur le document et envoyer `Content-Type: application/pdf`. | `downloadAuthorizedPdf(api, relativePath)` documente le mécanisme. Le serveur audité n’expose aucune route de téléchargement PDF privée. |

## Vérifications et résultats

| Vérification | Résultat |
| --- | --- |
| `npm test` | **83/83**. Les 80 tests existants passent. Trois nouveaux tests HTTP vérifient la lecture cookie, la lisibilité d’un 401, le CSRF des écritures, les prévols et le CORS étudiant. |
| `npm run test:auth:postgres` | **4/4** dans la fixture Auth PostgreSQL isolée. Le test d’indisponibilité Auth répond à nouveau avec le contrat attendu. |
| Essai Flutter natif sur l’hôte | **1/1**. Connexion d’un professeur fictif, Bearer sur GET modules avec PostgreSQL, révocation puis 401 et effacement du stockage de test. Le même adaptateur IO sert Android. |
| Compilation et essai Flutter Web dans Chrome | Six contrôles réussis entre deux origines HTTPS du même site. Connexion cookie et GET professeur SQL, zéro requête sur le serveur de redirection, PDF public lu en octets, dépôt de PDF professeur 201 puis suppression 204, création admin 201 puis suppression 204, 403 sans déconnexion et GET notes de démonstration étudiant. |
| `npm run db:check` | Connexion et `SELECT 1` réussis sur la fixture isolée. |
| `flutter test --no-pub tool/auth_live_test.dart` avec URL et certificat de test | **1/1**. Les trois rôles, la restauration, la déconnexion, la révocation et le changement de mot de passe sont vérifiés avec Express et PostgreSQL. |
| `flutter test --no-pub` | **75 réussis, 1 échec préexistant**. Le cas de navigation professeur construit son ancien client sans `API_BASE_URL`. Rejoué seul avec la variable, il passe (**1/1**). |
| `flutter analyze --no-pub` | Un avertissement préexistant pour un import inutilisé dans `lib/features/admin/attestations/screens/attestations_screen.dart:3`. |
| Analyse Flutter finale ciblée | Aucune anomalie dans l’assemblage Flutter, le client réseau et les exemples Dart. |
| APK debug x86_64 sur `UL_Auth_API_36` | Compilation et installation réussies. Connexion professeur fictive, puis GET modules en 200 avec Bearer sur PostgreSQL. Le 403 de rôle conserve la session. Après arrêt et relance de Flutter, `/api/auth/me` répond 200 et le GET modules fonctionne. Déconnexion explicite en 204. Après une nouvelle connexion, une révocation côté API entraîne 401, invalidation d’Auth et effacement du stockage sécurisé. |

Les sept régressions historiques de `npm test` et l’échec PostgreSQL
venaient de la réécriture du gestionnaire d’erreurs lors de l’intégration.
Les textes d’erreur Auth et JSON français ont été restaurés. Le handler
conserve le statut et le code fiables, journalise la catégorie en cas
d’erreur inattendue et transmet une erreur neutre à Express si la réponse
avait déjà commencé. Les corps bruts, paramètres et messages du pilote
ne se retrouvent ni dans les réponses ni dans ces journaux. Les tests Node
existants ont été conservés.

Les tests métier réels ont réutilisé un cluster explicitement isolé sur
boucle locale. Le rôle d’exécution a des droits ciblés, et les écritures
de validation portent sur des données fictives de cette base. La suite
Flutter Auth sur l’hôte utilise un stockage simulé. L’essai sur l’émulateur
utilise le stockage sécurisé Android et une entrée temporaire absente du
commit. L’APK approuve le certificat public local via le réglage debug
existant. Le contrôle des parcours des écrans métier suit le raccordement
des services de chaque espace.

Les vérifications Flutter ont utilisé le SDK 3.47.9 et Dart 3.13.7.
La résolution des paquets de test et la génération des plugins Android ont
eu lieu dans une copie temporaire. Le verrou et les fichiers générés des
dossiers de travail sont exclus de la publication.

## Limites et fichiers à publier

Les services et écrans des trois membres n’ont pas été modifiés. Le client
est disponible à leur point d’injection. Aucune nouvelle route métier ni
migration n’a été créée. Les endpoints étudiant et les fichiers existants
sous `/uploads` restent publics. Le contrôle de propriété, les données
étudiantes SQL et le téléchargement PDF privé relèvent du raccordement
métier. Le changement obligatoire du mot de passe, la récupération et le
push relèvent du Lot 2.

| Fichiers | Changement |
| --- | --- |
| `lib/app.dart`, `lib/core/network/session_http_client.dart` | Composition du client et API des services. |
| `lib/core/network/auth_platform_web.dart`, `lib/core/network/api_exception.dart` | Fetch sécurisé et normalisation des erreurs. |
| `lib/features/auth/providers/auth_provider.dart` | Invalidation locale liée à la session et sérialisation des opérations. |
| `backend/src/app.js`, `backend/src/middleware/authenticate.js`, `backend/src/middleware/csrf-protection.js`, `backend/src/middleware/error-handler.js` | Montage du transport et du CORS, protections, restauration du contrat d’erreur. |
| `backend/test/business-session.http.test.js`, `test/core/network/session_http_client_test.dart`, `test/features/auth/auth_integration_test.dart` | Tests de régression du transport et des transitions de session. |
| `docs/architecture.md`, `docs/lot-1-session-http.md`, `docs/examples/session_http.dart` | Guide, rapport et exemples à transmettre. |
