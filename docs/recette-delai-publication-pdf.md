# Délai d’attente lors de la publication d’un PDF

La publication professeur `POST /api/teacher/courses` dispose de 60 secondes pour obtenir les en-têtes de réponse. Le service professeur fixe ce délai pour cette opération. Le client de session le transmet aux adaptateurs sans modifier la signature de `post`.

Sur le Web, le délai commence au lancement de `fetch` et son expiration annule la requête via `AbortController`. Sur Android, le transport Dio applique ce délai après l’envoi du corps, pendant l’attente des en-têtes. La lecture de la réponse garde les 15 secondes configurées. Les autres appels gardent leurs délais existants. Une expiration ne déclenche aucun renvoi automatique.

## Preuve de production antérieure à la correction

Le premier essai s’est arrêté dans Chrome à 25,778 secondes avec un statut réseau `0`. L’ancienne version, avec une réponse simulée retardée, a reproduit l’annulation à 25,015 secondes. L’étape responsable du retard initial en production reste indéterminée.

L’unique essai autorisé de 693 octets a donné HTTP 201 en 0,437545 seconde côté alwaysdata. Le cours nº 4 et la notification nº 3 pour le groupe ADIA ont été confirmés dans Neon. La lecture du PDF dans Supabase a renvoyé HTTP 200 avec l’empreinte attendue. Le contrôle a trouvé un seul cours et aucun nouvel objet sans référence. Les huit vérifications manuelles professeur et étudiant ont été confirmées en production par la personne qui a réalisé la recette, dont l’ouverture du PDF et la consultation de la notification interne.

Windows PowerShell 5.1 décodait le script de surveillance UTF-8 sans BOM avec l’encodage Windows par défaut. Le `é` du filtre exact sur le texte de la notification était altéré. La lecture explicite en UTF-8 reproduit la différence. La requête avec le texte correctement encodé a retrouvé la notification nº 3. Le script local utilise désormais le littéral JavaScript ASCII `\u00e9` et des paramètres SQL. Un test hors ligne sous PowerShell 5.1 confirme que les deux modes de lecture produisent le même message SQL.

## Résultats locaux

| Vérification | Résultat |
| --- | --- |
| `flutter analyze` | Aucun problème détecté. |
| Suite Flutter | 133 tests réussis, dont 5 nouveaux. |
| Express | 165 tests réussis. |
| PostgreSQL local | 12 tests Auth, 5 Push et 7 inter-rôles réussis. |
| Total des suites | 322 tests réussis, dont les 317 de référence. |
| Transport natif | Les tests sur boucle locale vérifient l’acceptation d’en-têtes retardés, l’annulation, le délai des autres appels et la lecture du corps. |
| Chrome, réponse simulée à 27,5 s | HTTP 201 en 27,520 s, un seul POST multipart, retour à la liste des supports. |
| Chrome, réponse simulée à 63 s | Annulation en 60,007 s, statut réseau `0`, un seul POST. |
| Chrome, restauration de session | Annulation en 10,008 s face à une réponse simulée à 12,5 s. |
| Compilations | Archive Web vérifiée et APK de recette ARM64 vérifié par `apksigner`. |

Chrome intercepte toutes les requêtes au chargement du build. Les scénarios utilisent des comptes et réponses fictifs. La validation Android repose sur les tests natifs et la compilation. L’essai sur un appareil reste à faire. Une expiration côté client peut précéder la fin d’une opération côté serveur. Avant une nouvelle publication manuelle, consulter la liste des cours.

Les livrables de cette branche sont regroupés dans le dossier de travail `livrables-11-decembre/pdf-delai-validation`. Le fichier `SHA256SUMS.txt` associe les empreintes à l’archive Web et à l’APK.
