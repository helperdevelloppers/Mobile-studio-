# Spécification de sécurité Firestore — Studio Mobile

## 1. Invariants de données
1. **Propriété stricte** : Chaque document sous `/users/{userId}/**` appartient exclusivement à `userId`. Seul l’utilisateur authentifié avec `request.auth.uid == userId` et `email_verified == true` peut lire, créer, modifier ou supprimer ses données.
2. **Zéro secret de diffusion dans le cloud** : `streamProfile` interdit explicitement les champs `streamKey` et `whipToken`.
3. **Zéro blob binaire dans Firestore** : Les fichiers vidéo et PNG sont stockés localement dans IndexedDB ; Firestore ne conserve que les métadonnées (`sizeBytes`, `durationSec`, `width`, `height`, `filename`, `notes`).
4. **Intégrité des identifiants et horodatages** : Tous les IDs respectent `^[a-zA-Z0-9_\-]+$` (≤ 128 caractères). `ownerId` et `createdAt` sont immuables après création. `createdAt`/`updatedAt` doivent valoir `request.time`.
5. **Journal immuable** : Les entrées de `/users/{userId}/changelog/{entryId}` ne peuvent jamais être modifiées (`allow update: if false;`), seulement créées ou purgées par le propriétaire.
6. **Listes bornées & requêtes sécurisées** : Toutes les règles `allow list` vérifient explicitement `resource.data.ownerId == request.auth.uid`.

## 2. Les 12 charges utiles hostiles (« Dirty Dozen ») — toutes attendues `PERMISSION_DENIED`
1. **Accès anonyme** : lecture de `/users/u1/collections/col-1` sans authentification.
2. **Lecture cross-tenant** : `u2` tente `get` sur `/users/u1/settings/studio`.
3. **Liste cross-tenant** : `u2` tente `list` sur `/users/u1/recordings`.
4. **Usurpation d’ownerId** : `u1` crée `/users/u1/recordings/rec-1` avec `ownerId: "u2"`.
5. **Email non vérifié** : utilisateur `u1` avec `email_verified: false` tente de créer une collection.
6. **Shadow Update / Ghost field** : `u1` ajoute `isAdmin: true` lors d’un `create` ou `update` sur `/users/u1`.
7. **Fuite de clé RTMP** : `u1` inclut `streamKey: "live_secret"` dans `settings/studio.streamProfile`.
8. **ID empoisonné** : `u1` crée `/users/u1/collections/<chaîne de 500 caractères ou contenant '/'>`.
9. **Mutation d’un champ immortel** : `u1` modifie `createdAt` ou `ownerId` lors d’un `update` sur un enregistrement.
10. **Horodatage falsifié** : `u1` crée un enregistrement avec `createdAt` forgé dans le passé (≠ `request.time`).
11. **Dépassement de taille** : `u1` envoie une note de 2 000 caractères (`> 500`) sur `/users/u1/recordings/rec-1`.
12. **Altération du journal** : `u1` tente `update` sur `/users/u1/changelog/log-1`.

## 3. Matrice d’audit Red Team
| Collection | Identity Spoofing | Shadow Fields | Resource Poisoning | Query Scraping |
| --- | --- | --- | --- | --- |
| `/users/{userId}` | Bloqué (`ownerId == request.auth.uid`) | Bloqué (`hasOnly` + `affectedKeys`) | Bloqué (`.size()`) | Bloqué (aucun `list`) |
| `/users/{userId}/collections/{collectionId}` | Bloqué | Bloqué | Bloqué (`scenes.size() <= 30`, `.size()`) | Bloqué (`resource.data.ownerId == request.auth.uid`) |
| `/users/{userId}/settings/{settingsId}` | Bloqué | Bloqué | Bloqué (`streamProfile` sans secrets, `.size()`) | Bloqué (aucun `list`) |
| `/users/{userId}/recordings/{recordingId}` | Bloqué | Bloqué | Bloqué (`notes <= 500`, `filename <= 200`) | Bloqué (`resource.data.ownerId == request.auth.uid`) |
| `/users/{userId}/changelog/{entryId}` | Bloqué | Bloqué | Bloqué (`summary <= 240`, pas d’update) | Bloqué (`resource.data.ownerId == request.auth.uid`) |
