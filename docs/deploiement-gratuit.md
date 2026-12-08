# Déploiement Internet à 0 DH

Le montage conserve Express, Flutter, les sessions Web existantes et les migrations PostgreSQL 001–007. Une origine HTTPS Cloudflare sert le Web, le service worker et l’API. Firebase Hosting héberge les fichiers statiques. Render exécute Express. Neon héberge PostgreSQL. Supabase conserve les supports PDF dans un compartiment privé. Brevo envoie la récupération par HTTPS. Firebase Cloud Messaging conserve son rôle actuel.

## Offres vérifiées le 8 décembre 2026

| Service | Quota et limite de la recette gratuite |
| --- | --- |
| Render Free | 750 h d’instance par espace et par mois. Veille après 15 min, réveil d’environ une minute. Disque éphémère. Sortie SMTP sur 25, 465 et 587 bloquée. L’espace Hobby a 5 GB de trafic sortant inclus et 1 000 minutes de compilation. Sans moyen de paiement, prévoir la suspension au dépassement. [Free](https://render.com/docs/free) · [Offres](https://render.com/docs/new-workspace-plans) · [Trafic](https://render.com/docs/outbound-bandwidth) |
| Neon Free | 1 GB SQL, 100 CU-heures et 5 GB sortants par projet et par mois. Restauration sur six heures et mise en veille du calcul. [Offre](https://neon.com/blog/neon-free-plan-1-gb-per-project) · [FAQ](https://neon.com/faqs) |
| Firebase Spark | Hosting 10 GB de stockage et 360 MB/jour transférés. FCM gratuit. Les réécritures Hosting vers un backend dynamique ciblent Functions ou Cloud Run. La passerelle Worker permet de garder une origine commune avec Render et Spark. [Tarifs](https://firebase.google.com/pricing) · [Réécritures](https://firebase.google.com/docs/hosting/full-config) |
| Cloudflare Workers Free | 100 000 requêtes par jour, 10 ms CPU par requête. Le trafic Web et API passe par ce quota. [Limites](https://developers.cloudflare.com/workers/platform/limits/) |
| Supabase Free | 1 GB de stockage et 5 GB de trafic sortant non mis en cache, avec un quota séparé de 5 GB pour le trafic mis en cache. Les téléchargements privés transitent également par Render. [Stockage](https://supabase.com/docs/guides/storage/pricing) · [Trafic](https://supabase.com/kb/faqs/platform/egress-cost) |
| Brevo Free | 300 e-mails par jour. Expéditeur vérifié et conditions d’authentification du domaine applicables. [Offre](https://help.brevo.com/hc/en-us/articles/208589409-About-Brevo-s-pricing-plans) · [API](https://developers.brevo.com/reference/send-transac-email) · [Expéditeurs](https://developers.brevo.com/docs/getting-started-with-senders-and-domains) |

## Préparer les comptes et la base

1. Créer ou sélectionner exclusivement les offres gratuites, sans moyen de paiement ni passage à Blaze. Créer un site Firebase Hosting, un Worker sur `workers.dev`, un compartiment Supabase dédié **privé** et un expéditeur Brevo vérifié. Réserver les données de cette installation aux comptes et documents fictifs autorisés.
2. Auditer Neon en lecture seule avec la commande de [livraison](livraison-soutenance.md). Comparer migrations et données S5. Soumettre le plan de sauvegarde, migrations et droits à validation avant toute opération sur Neon.
3. Préparer un login `university_life_app` sans droits d’administration, sans propriété des tables et sans droit de créer des objets. Autoriser les lectures métier nécessaires et les écritures ciblées des comptes, profils, référentiels, planning, notes, absences, cours, attestations, notifications, récupérations et appareils. Autoriser `USAGE` uniquement sur les séquences nécessaires. La migration 005 contient des droits plus larges sur toutes les tables et les objets futurs. Les grants effectifs de l’hébergement doivent être recensés et approuvés séparément. L’identité propriétaire sert uniquement à l’audit ou aux opérations DBA approuvées. Renouveler le secret propriétaire via Neon après remise.
4. Sur Supabase, nommer le compartiment `university-life-courses`, désactiver Public, limiter le type à `application/pdf` si disponible et garder au moins 15 MiB par fichier. Réserver le projet de stockage à l’application. Utiliser la clé serveur `service_role` dans Render. Elle a des droits élevés dans le projet Supabase et reste hors des clients. Supabase est consulté uniquement après les contrôles Express. Les attestations sont stockées dans PostgreSQL via la migration 007. L’import approuvé de supports existants doit copier les objets privés par nom puis vérifier tailles, empreintes et téléchargement autorisé.

## Brancher Render et l’origine commune

Le fichier `render.yaml` définit un service Free et un déploiement manuel. Après autorisation de publication GitHub, sélectionner sa branche dans Render. Réserver le nom du Worker au préalable afin de connaître son origine finale.

| Variable Render | Valeur à configurer |
| --- | --- |
| `PGHOST`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` | Hôte et base Neon approuvés, rôle applicatif et son secret. |
| `PGSSLMODE`, `PGCHANNELBINDING` | `verify-full` et `prefer`. Node vérifie le CA et le nom du serveur. |
| `PUBLIC_APP_ORIGIN`, `AUTH_WEB_ORIGINS` | La même origine HTTPS du Worker, sans suffixe de chemin. |
| `DEPLOYMENT_GATEWAY_TOKEN` | Secret aléatoire de 32 octets, encodé en 64 caractères hexadécimaux. Même valeur que `GATEWAY_TOKEN` côté Worker. Saisir dans les coffres des fournisseurs. |
| `SUPABASE_STORAGE_URL`, `SUPABASE_STORAGE_BUCKET`, `SUPABASE_STORAGE_SERVICE_ROLE` | Origine `https://…supabase.co`, identifiant du compartiment privé et clé serveur. |
| `AUTH_RECOVERY_WEB_ORIGIN`, `AUTH_RECOVERY_MAIL_TRANSPORT` | Origine du Worker et `brevo`. |
| `AUTH_BREVO_API_KEY`, `AUTH_BREVO_FROM` | Clé privée et expéditeur vérifié. Désactiver la réécriture et le suivi des liens dans la configuration transactionnelle. |
| `PUSH_REVISION_KEY`, `FIREBASE_PROJECT_ID`, `GOOGLE_APPLICATION_CREDENTIALS` | Clé stable de 32 octets en hexadécimal, identifiant Firebase et chemin vers le fichier secret Render du compte de service FCM. Restreindre son autorisation à l’envoi FCM du projet de recette. |

Render fournit `PORT` et termine TLS. Laisser `TLS_CERT_FILE`, `TLS_KEY_FILE`, `TRUST_PROXY_IP` et `CORS_ORIGINS` vides. Seul `/health` est accessible directement sur le domaine Render. Devant Express, le Worker authentifié transmet l’adresse du client et l’origine publique. L’application utilise le cookie `__Host-ul_session`, Secure, HttpOnly et SameSite=Lax. Android utilise le Bearer via la même origine publiquement approuvée. Les PDF restent privés, y compris dans le proxy. Le lien enseignant signé à courte durée reste un accès temporaire à la possession du lien.

Depuis `deploy/gateway`, renseigner les deux origines fournisseurs et envoyer le secret par la commande interactive.

```powershell
npx wrangler login
npx wrangler secret put GATEWAY_TOKEN
npx wrangler deploy --var "RENDER_ORIGIN:https://VOTRE-SERVICE.onrender.com" --var "FIREBASE_HOSTING_ORIGIN:https://VOTRE-SITE.web.app"
```

## Compiler et publier après accord

Les deux fichiers de paramètres Flutter contiennent uniquement les paramètres Firebase publics de l’application, avec le projet et les valeurs distinctes Web/Android. Pour Web, placer la configuration publique de service worker dans `web/firebase-push-config.js` avant de compiler. Vérifier l’identifiant Android réel `com.example.university_life` dans Firebase. Les variables de service, les secrets d’envoi et le compte de service restent dans Render.

```powershell
.\deploy\build-remote.ps1 -ApiOrigin 'https://VOTRE-WORKER.VOTRE-ESPACE.workers.dev' -FirebaseWebPublicDefines 'C:\chemin\public-web.json' -FirebaseAndroidPublicDefines 'C:\chemin\public-android.json'
npx firebase-tools login
npx firebase-tools deploy --only hosting --project VOTRE_PROJET
```

L’APK `build/app/outputs/flutter-apk/app-arm64-v8a-release.apk` de ce dépôt emploie la signature de test Gradle. Distribuer uniquement à l’équipe de recette. Une vraie diffusion Android nécessite une clé de signature dédiée et sa conservation hors Git.

## Vérifier et revenir en arrière

1. Contrôler `/health` et le réveil du service. Vérifier qu’un appel API direct à Render retourne 403 et que l’URL du Worker présente un certificat public valide. Vérifier le cookie, les trois rôles et les refus d’accès avec des identités fictives autorisées.
2. Vérifier l’envoi Brevo avec une boîte contrôlée. Prouver la réception et la réinitialisation. Vérifier FCM avec les appareils attendus. Vérifier que la URL PDF directe Supabase est inaccessible sans autorisation, télécharger via Express et vérifier les empreintes après redémarrage. 
3. Un arrêt Render efface les sessions mémoire et les signatures temporaires de fichiers. Une nouvelle connexion est requise. PostgreSQL et les objets privés persistent. Les notifications internes persistent aussi. Le raccordement actuel tente l’envoi Firebase après commit. Une panne entre commit et envoi n’a pas de mécanisme de reprise automatique.
4. Pour revenir en arrière, sélectionner le précédent déploiement Render et la version Firebase Hosting précédente, puis restaurer la version du Worker associée. Vérifier la compatibilité des deux versions avec le schéma présent avant d’envisager un changement SQL. Sur une base existante, la restauration ou un changement de permissions exige une validation. La démonstration locale reste disponible en parallèle.

L’architecture et les adaptateurs sont préparés localement. Les limites et crédits s’appliquent par fournisseur. La vérification de bout en bout de l’hébergement dépend de la mise en service et des accès autorisés.
