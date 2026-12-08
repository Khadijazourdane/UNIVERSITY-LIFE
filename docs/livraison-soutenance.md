# Candidat de livraison · University Life S5

Le candidat local `integration/finale-s5` dérive de `90f1383`. Il conserve `113024a`, le merge d’intégration précédent et ses dix résolutions. Les neuf fichiers manuels de `fix/admin-accounts-completion` ont été repris depuis leur sauvegarde locale avant les nouveaux travaux.

## Contributions et proposition de Pull Request

| Membre | Référence récupérée | Intégration |
| --- | --- | --- |
| Manar | `ed812c0`, PR nº 17 fusionnée dans `origin/main` à `68e14d3` | Espace étudiant et protections du candidat intégré. [PR Manar](https://github.com/Khadijazourdane/UNIVERSITY-LIFE/pull/17) |
| Laila | `9f8efcf`, PR nº 14 ouverte | Espace professeur, notes, présences et PDF privés, déjà dans l’ascendance de `113024a`. [PR Laila](https://github.com/Khadijazourdane/UNIVERSITY-LIFE/pull/14) |
| Khadija | `026ab82`, PR nº 16 ouverte en brouillon | Auth et Push, déjà dans l’ascendance de `113024a`. [PR Khadija](https://github.com/Khadijazourdane/UNIVERSITY-LIFE/pull/16) |
| Ghizlane | `3cb0e61` déjà intégré, puis `d41f682`, `406ba7d` et `b7a38b8` | Raccord admin et délai de connexion de `d41f682` repris. Le seed du candidat exige déjà un secret fourni localement et bloque les bases distantes. `406ba7d` a le même patch-id que le Lot 1 `9625e7a`. `b7a38b8` restaure les registres générés. Le verrou et les fichiers générés du candidat ont été conservés. [Branche Ghizlane](https://github.com/Khadijazourdane/UNIVERSITY-LIFE/tree/fix/db-s5) |

**Titre proposé —** Intégrer University Life S5 et stabiliser la livraison des trois rôles

La contribution réunit les espaces étudiant, professeur et administrateur sur le client de session commun. Elle inclut la création et l’édition de comptes avec révocation lors d’un changement d’adresse, les écrans de planning déjà prévus, les annonces ciblées et les notifications transactionnelles sur les opérations confirmées. Elle conserve l’accès privé aux PDF, ajoute le profil d’hébergement derrière une seule origine HTTPS et fournit une recette instrumentée sur PostgreSQL local.

Les quatre conflits documentés entre Auth/Push et professeur concernent `.gitignore`, `backend/src/app.js`, `lib/app.dart` et `test/features/auth/auth_integration_test.dart`. Le merge historique conserve les exclusions privées, les routeurs Push et PDF signés, les injections Flutter et les assertions de session. Les autres résolutions restent dans le même commit d’intégration. La reprise sélective de Ghizlane n’a pas nécessité de fusion Git supplémentaire.

La PR d’intégration vise `main`. Après publication autorisée, faire relire son diff en tenant compte des PR nº 14 et nº 16 déjà présentes dans l’ascendance locale. Après décision de l’équipe, les lier à la PR d’intégration puis éviter une seconde publication des mêmes changements. La PR nº 17 est déjà intégrée dans la base.

## Installer et exécuter la démonstration locale

1. Depuis un clone neuf, ouvrir la branche publiée ou la copie autorisée du candidat. Vérifier Flutter/Dart et Node.js 22.16 ou une version 22 LTS ultérieure. Sous Windows, activer le mode développeur si Flutter rencontre un refus de créer les liens de plugins. Exécuter `flutter pub get --enforce-lockfile` à la racine et `npm ci` dans `backend`.
2. Préparer une base locale vide de démonstration ou réutiliser la base locale explicitement autorisée. Pour une nouvelle base locale, préparer le rôle applicatif et appliquer les migrations officielles 001 à 007 dans l’ordre en s’arrêtant à la première erreur. `005_role_applicatif.sql` exige que le rôle `university_life_app` existe déjà. La recette actuelle emploie le profil `.env.demo-push-review` et vérifie l’hôte, le port, la base et le rôle. Le seed de démonstration local peut être lancé sur une base dédiée avec `SEED_PASSWORD` et `node --env-file=.env scripts/seed-demo-s5.js` depuis `backend`. Conserver sept comptes fictifs et les groupes des trois filières.
3. Dans deux terminaux, renseigner uniquement les chemins de la clé et du certificat locaux. Démarrer Express sur `127.0.0.1:3024` avec `AUTH_WEB_ORIGINS=https://localhost:8457`. Construire Flutter Web avec `flutter build web --release --dart-define=API_BASE_URL=https://localhost:3024`. Dans `backend`, exécuter `node scripts/serve-flutter-web.js`, puis ouvrir `https://localhost:8457/` avec le certificat approuvé par Chrome. Le certificat renouvelé couvre `localhost` et `127.0.0.1` et expire le 2 janvier 2027 à 13 h 41, heure de Casablanca. Continuer à vérifier la chaîne TLS.
4. Admin crée les comptes fictifs nécessaires, affecte un professeur au module et au groupe S5, ajoute une séance datée et un créneau hebdomadaire. Les deux concepts se configurent séparément. À la première connexion avec un compte temporaire, changer le mot de passe avant d’ouvrir le métier.
5. Professeur ADIA relève les absences, saisit puis publie une note, dépose un support PDF. Étudiant ADIA consulte le planning, la note, l’absence, ouvre le support puis demande une attestation. L’admin dépose le PDF d’attestation. L’étudiant revient à sa liste, reçoit la notification interne et ouvre le PDF.
6. Utiliser un étudiant IL pour vérifier que les ressources ADIA sont absentes. Montrer un créneau SISE avec le compte SISE. Démontrer le changement de rôle par déconnexion. Firebase en arrière-plan et Brevo restent des preuves distinctes de ce scénario local.

### Android ARM64 et HTTPS USB

Depuis la racine avec le build local, laisser Express actif sur le port 3024. Activer le débogage USB sur le téléphone et accepter la clé de ce PC.

```powershell
adb devices -l
$ulDevice = Read-Host 'Numéro ADB du téléphone'
adb -s $ulDevice shell getprop ro.product.cpu.abi
adb -s $ulDevice reverse tcp:3024 tcp:3024
adb -s $ulDevice install -r build/app/outputs/flutter-apk/app-arm64-v8a-debug.apk
adb -s $ulDevice shell am start -n com.example.university_life/.MainActivity
```

L’APK local annonce `arm64-v8a`, Android API minimum 24 et cible 36. Il utilise le certificat public pour `https://127.0.0.1:3024` uniquement en debug. L’empreinte SHA256 de ce build est `83b31935a2bf2c45209a069138f4056f232501286818bc1a3817320c49e38b2d`. Aucun téléphone physique n’était connecté lors de la vérification ADB. L’APK distant se construit avec l’URL réellement provisionnée selon le [guide de déploiement](deploiement-gratuit.md).

## Contrats et sécurité

- `GET/POST /api/admin/seances`, `PUT/DELETE /api/admin/seances/:id` réutilisent `date`, `startTime`, `endTime`, `room`, `teacherId`, `groupId` et `assignmentId`. Le professeur et le groupe doivent correspondre à l’affectation. Une séance pointée reste protégée contre l’édition et la suppression.
- Les mêmes méthodes sur `/api/admin/emplois-du-temps` utilisent `day`, `startTime`, `endTime`, `room`, `groupId` et `assignmentId`. Une écriture identique est reconnue sans nouvelle notification. Un changement affecte les groupes et professeurs concernés. Aucune synchronisation entre un créneau récurrent et une séance datée n’est présumée.
- `GET/POST /api/admin/notifications` utilise `title`, `message` et `groupId` facultatif. Une annonce sans groupe cible les étudiants. Notes publiées, support PDF, planning, annonce et attestation déclenchent la notification interne dans la transaction métier, puis un envoi Firebase générique. Le fournisseur peut échouer sans annuler le résultat. Les deux acceptations concurrentes d’une même attestation et les deux publications du même brouillon produisent une notification unique. Deux nouveaux dépôts ou deux nouvelles annonces identiques demeurent deux créations distinctes, faute de clé d’idempotence convenue. Il n’existe pas de file durable d’envoi après arrêt du processus.
- `PUT /api/admin/etudiants/:id` et `PUT /api/admin/professeurs/:id` modifient les champs existants des formulaires. Changer l’adresse révoque les anciens liens et sessions. La suppression d’un compte attend une politique confirmée. Le profil étudiant entraîne des cascades vers notes, absences et demandes. Le profil professeur peut être référencé par des affectations, des PDF et des séances.
- Le serveur envoie des réponses Auth HTTPS. Les contrôles de groupe précèdent la remise des PDF. Les sessions mémoire sont invalidées par un redémarrage et les opérations déjà validées dans PostgreSQL persistent. Le scénario de test vérifie le même PDF, les notes et les notifications après reconnexion.

## Résultats de recette

| Contrôle | Résultat |
| --- | --- |
| Suites Node et Flutter | **162/162** Node, **124/124** Flutter, analyse Flutter sans problème signalé. |
| PostgreSQL réel | **12/12** Auth, **5/5** Push et **1/1** parcours métier complet. |
| Navigateur Chrome | Connexion, restauration et déconnexion des trois rôles. Lecture du planning étudiant et de la liste admin des séances, deux réponses 200. Le certificat temporairement approuvé a été retiré en fin de recette. |
| Dépendances et builds | `npm audit --omit=dev` indique zéro vulnérabilité. Builds Web et ARM64 réussis. La résolution Flutter a produit le graphe de paquets, puis Windows a refusé le lien de plugin desktop. Les tests et builds ci-dessus ont été exécutés avec `--no-pub` à partir du graphe résolu dans le worktree. |
| FCM et e-mail | La recette Web précédente confirme la réception FCM par le service worker et l’appel d’affichage. Le bandeau et le clic restent sans preuve sous Windows. La réception SMTP et le changement de mot de passe historiques sont conservés. Les nouveaux adaptateurs de déploiement sont vérifiés avec des fournisseurs simulés. |
| Publication | Les migrations 001 à 007 sont présentes sur `origin/main` et inchangées dans le candidat. L’index est vide. Le contrôle de chemins privés et de motifs de secrets n’a trouvé aucune correspondance. |

## Audit Neon en lecture seule

Le propriétaire reste réservé à cette vérification. Les accès étaient indisponibles lors de la recette. Le script a été validé en lecture seule sur le schéma PostgreSQL local. Utiliser `psql` 17 ou plus et entrer le secret dans une variable d’environnement locale par le canal sécurisé. Garder le terminal distinct du serveur Express.

```powershell
$env:PGHOST = 'ep-young-frost-bgentwuc.c-9.eu-central-1.aws.neon.tech'
$env:PGPORT = '5432'
$env:PGDATABASE = 'neondb'
$env:PGUSER = 'neondb_owner'
$env:PGSSLMODE = 'verify-full'
$env:PGSSLROOTCERT = 'system'
$env:PGCHANNELBINDING = 'require'
$env:PGOPTIONS = '-c default_transaction_read_only=on'
psql -w -X -f backend/scripts/audit-neon-readonly.sql
Remove-Item Env:PGPASSWORD
```

Comparer la sortie à l’inventaire local à partir de la présence des structures des migrations 002 à 007. L’état du schéma ne suffit pas à prouver la date d’application des migrations en l’absence d’un registre. Vérifier les privilèges du rôle applicatif, les tailles et les données agrégées ADIA, IL et SISE. Préparer ensuite une sauvegarde chiffrée dans un emplacement contrôlé, soumettre le plan de mise à niveau et attendre la décision avant la moindre écriture. Utiliser pour Express uniquement un profil ignoré `backend/.env.neon-app` avec le rôle dédié, les quatre paramètres PostgreSQL définis localement et `PGSSLMODE=verify-full`.

## Revenir à la version de démonstration précédente

Conserver le worktree précédent et ses profils. En cas de problème, arrêter uniquement les processus du candidat sur 3024 et 8457, puis relancer le build de recette précédent avec ses propres ports et son profil PostgreSQL local. Les deux worktrees gardent des espaces de fichiers séparés. Les sauvegardes des modifications sont dans `build/livraison-finale/sauvegarde`, hors de la branche. Le retour arrière cloud est décrit dans le guide de déploiement.
