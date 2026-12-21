# Kiff API

API REST de Kiff : NestJS 12, base PostgreSQL sur **Neon**, photos et vidéos sur **Cloudinary**, connexion par email et **Google**.

Le front (`../front`) l'utilise pour tout : fil, stories, amis, loops, événements, photos, profil, signalements.

---

## Démarrer

Prérequis : Node.js 20 ou plus récent.

```bash
cd back
npm install
cp .env.example .env      # puis remplir (voir « Clés et comptes »)
npm run db:migrate        # crée les tables sur Neon
npm run db:seed           # compte démo + données de démonstration
npm run start:dev         # http://localhost:3000/api/v1
```

Dans un autre terminal : `cd front && npm run dev`, puis ouvrez http://localhost:5173 et cliquez sur **Essayer** (compte démo `demo@kiff.app` / `KiffDemo2026`).

Sans compte Neon, `DATABASE_URL=pglite:./.data/pglite` lance un PostgreSQL embarqué (développement seulement). Sans clés Cloudinary, les fichiers vont dans `./uploads`.

| Script | Rôle |
|---|---|
| `npm run start:dev` | API en mode watch |
| `npm run build` puis `npm run start:prod` | Build et lancement de production |
| `npm test` | Tests unitaires (dont le pilote Cloudinary) |
| `npm run test:e2e` | Tests de bout en bout : tous les CRUD, sur un PostgreSQL en mémoire |
| `npm run db:generate -- --name=<changement>` | Nouvelle migration après une modification de `src/db/schema.ts` |
| `npm run db:migrate` | Applique les migrations (URL directe Neon) |
| `npm run db:seed` / `npm run db:seed -- --reset` | Données de démo (jamais en production) |
| `npm run db:studio` | Explorer la base dans le navigateur |
| `npm run check:storage` | Vérifie vos clés Cloudinary : envoi, lecture publique, suppression |
| `node scripts/smoke.mjs` | Parcours complet contre une API lancée (compte démo) |

---

## Clés et comptes

Toutes les valeurs vont dans `back/.env` (secrets, jamais committé) et, pour celles marquées « front », aussi dans `front/.env` (valeurs publiques).

### 1. Neon (base de données) : déjà relié

`neon init` a écrit `DATABASE_URL` et `DATABASE_URL_UNPOOLED` dans `back/.env.local` : l'API les lit en priorité. Pour un autre environnement :

1. https://console.neon.tech, puis votre projet, puis **Connect**.
2. Copiez la chaîne **Pooled** dans `DATABASE_URL` (l'application) et la chaîne **Direct** dans `DATABASE_URL_UNPOOLED` (les migrations).

> **Région.** Le projet actuel est à `us-east-2` (Ohio). Depuis l'Afrique ou l'Europe, chaque requête SQL prend environ 200 ms, d'où 1 à 5 s par appel d'API en local. En production, hébergez l'API **dans la même région** que la base (quelques millisecondes par requête). Pour un public africain ou européen, créez plutôt le projet Neon en `aws-eu-central-1` (Francfort) et l'API à côté.

> Le driver `pg` affiche un avertissement sur `sslmode=require`. Pour le faire disparaître, remplacez `sslmode=require` par `sslmode=verify-full` dans les deux URL.

### 2. `JWT_SECRET`

Déjà généré dans `.env`. Pour un autre environnement :

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"
```

Un secret différent par environnement. Le changer déconnecte tout le monde.

### 3. Google : `GOOGLE_CLIENT_ID` (back) et `VITE_GOOGLE_CLIENT_ID` (front)

Même valeur des deux côtés. Aucun secret client n'est nécessaire : l'API vérifie l'ID token avec les clés publiques de Google.

1. https://console.cloud.google.com : créez (ou choisissez) un projet.
2. **Google Auth Platform**, puis **Branding** : nom de l'app (Kiff), email d'assistance, logo, domaine.
3. **Audience** : type **External**. Tant que l'app est en mode « Testing », ajoutez vos comptes Google de test.
4. **Clients**, puis **Create client** : type **Web application**.
5. **Authorized JavaScript origins** : `http://localhost:5173` et, plus tard, `https://votre-domaine`. Aucune URI de redirection n'est nécessaire.
6. Copiez le **Client ID** (`xxxx.apps.googleusercontent.com`).

### 4. Cloudinary (photos et vidéos) : `CLOUDINARY_*`

Obligatoire en production (l'API refuse de démarrer sans). Les fichiers passent par l'API, qui vérifie leur type réel et leur taille, puis les envoie à Cloudinary avec une requête signée : aucun « upload preset » ni règle CORS à configurer.

Offre gratuite : 25 crédits par mois (1 crédit = 1 Go stocké, ou 1 Go de bande passante, ou 1 000 transformations), 10 Mo maximum par image et 100 Mo par vidéo.

1. Créez un compte sur https://cloudinary.com et ouvrez https://console.cloudinary.com.
2. Roue des paramètres (**Settings**), puis **API Keys** :
   - **Cloud name** (en haut de la page) dans `CLOUDINARY_CLOUD_NAME` ;
   - **API Key** dans `CLOUDINARY_API_KEY` ;
   - **API Secret** (cliquez sur l'œil pour l'afficher) dans `CLOUDINARY_API_SECRET`. Ne le mettez jamais dans le front.
3. `CLOUDINARY_FOLDER` (par défaut `kiff`) : dossier des fichiers de Kiff dans la **Media Library**.
4. Vérifiez : `npm run check:storage` doit afficher `1/3 upload OK`, `2/3 public read OK`, `3/3 delete OK`.

Organisation des fichiers : `<CLOUDINARY_FOLDER>/images/<userId>/<uuid>` et `<CLOUDINARY_FOLDER>/videos/<userId>/<uuid>`. Les images sont servies avec `f_auto,q_auto` : Cloudinary choisit le format (WebP, AVIF) et la qualité selon le navigateur. Les vidéos (MP4, WebM, MOV d'iPhone en HEVC compris) sont converties par Cloudinary en MP4 H.264 juste après l'envoi (`vc_h264,q_auto`, en arrière-plan) : elles se lisent dans tous les navigateurs. Un fichier supprimé ou remplacé dans Kiff est aussi supprimé de Cloudinary (avec invalidation du cache CDN).

### 5. Brevo (emails de vérification) : `BREVO_API_KEY`, `EMAIL_FROM_ADDRESS`, `EMAIL_FROM_NAME`

Sans clé, les emails (lien de vérification compris) sont écrits dans les logs de l'API. Offre gratuite : 300 emails par jour, sans carte bancaire. L'API passe par l'API HTTPS de Brevo, pas par SMTP (Render bloque le SMTP sur l'offre gratuite).

1. Créez un compte sur https://www.brevo.com et confirmez votre email. Remplissez le profil demandé (nom, adresse) : Brevo bloque l'envoi tant qu'il n'est pas complet.
2. Expéditeur : roue des paramètres, puis **Expéditeurs, domaines et IP dédiées**, puis **Expéditeurs**, puis **Ajouter un expéditeur**. Nom `Kiff`, email : votre adresse. Cliquez sur le lien reçu pour la vérifier.
   - `EMAIL_FROM_ADDRESS` = cette adresse, `EMAIL_FROM_NAME=Kiff`.
   - Une adresse Gmail convient pour tester. Pour que les emails n'arrivent pas en spam, authentifiez ensuite votre propre domaine dans l'onglet **Domaines** (enregistrements DNS fournis par Brevo).
3. Clé : roue des paramètres, puis **SMTP & API**, onglet **Clés API**, puis **Générer une nouvelle clé API**. Nom `kiff-api`. Copiez la clé (`xkeysib-...`) dans `BREVO_API_KEY` : elle ne s'affiche qu'une fois.
4. Testez : inscrivez-vous sur le front avec une adresse à vous. L'email « Confirmez votre adresse » doit arriver. En cas d'échec, les logs de l'API affichent la réponse de Brevo (`Brevo answered 401` : mauvaise clé ; `400` avec « sender » : expéditeur non vérifié).

### 5 bis. Appels audio et vidéo (facultatif) : `TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL`

Les appels passent directement d'un navigateur à l'autre (WebRTC) ; l'API ne fait que les mettre en relation par le flux `/realtime`. Les serveurs STUN de Google suffisent sur la plupart des réseaux. Derrière certains réseaux mobiles ou d'entreprise, la connexion échoue (« La connexion de l'appel a échoué ») : il faut alors un relais TURN.

1. Créez un compte gratuit sur https://www.metered.ca (offre gratuite : 50 Go par mois), puis **TURN Server** et **Add Credential**.
2. `TURN_URLS` : les adresses affichées, séparées par des virgules (ex. `turn:global.relay.metered.ca:80,turns:global.relay.metered.ca:443?transport=tcp`), `TURN_USERNAME` et `TURN_CREDENTIAL` : l'identifiant et le mot de passe.
3. Sur Render : **Environment**, ajoutez les trois variables.

Les appels et la messagerie temps réel gardent leur état en mémoire : une seule instance de l'API (le cas sur l'offre gratuite de Render).

### 6. Déploiement sur Render

Le fichier [render.yaml](../render.yaml), à la racine du dépôt, décrit le service `kiff-api` : dossier `back/`, Node 26, région Ohio (celle de la base Neon), compilation, démarrage et vérification de santé sur `/api/v1/health`. Les migrations s'appliquent au démarrage. Le front est déployé sur Vercel (`front/vercel.json` renvoie toutes les pages vers `index.html` pour React Router).

1. Poussez le projet sur GitHub (les fichiers `.env` et `.env.local` restent sur votre PC : ils sont ignorés par git).
2. https://dashboard.render.com, puis **New**, puis **Blueprint**. Connectez GitHub et choisissez le dépôt.
3. Render demande les valeurs marquées `sync: false`. Collez-les **sans guillemets** :

| Variable | Où la trouver |
|---|---|
| `DATABASE_URL` | Neon, bouton **Connect**, chaîne « Pooled connection » (la même que dans `.env.local`) |
| `DATABASE_URL_UNPOOLED` | Neon, même fenêtre, case « Connection pooling » décochée |
| `FRONT_URL` | l'adresse du front sur Vercel, ex. `https://kiff.vercel.app` (sans `/` final) |
| `GOOGLE_CLIENT_ID` | le même qu'en local |
| `BREVO_API_KEY`, `EMAIL_FROM_ADDRESS` | section 5 |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | section 4 (obligatoires : le disque de Render est effacé à chaque déploiement) |

4. **Apply**. Le premier déploiement prend quelques minutes. `API_URL` est déduite automatiquement de l'adresse de l'API.
5. Vercel, projet du front, **Settings**, puis **Environment Variables** : `VITE_API_URL=https://kiff-api.onrender.com/api/v1` (l'adresse affichée par Render en haut du service, suivie de `/api/v1`). Puis **Deployments**, **Redeploy** : les `VITE_*` sont lues au build.
6. Google Cloud, puis **Clients**, puis `Kiff web` : ajoutez l'adresse du front dans **Origines JavaScript autorisées**.

À savoir :

- L'API refuse de démarrer en production sans Cloudinary (`CLOUDINARY_*`), avec un `FRONT_URL` en `localhost`, ou avec une clé Brevo sans expéditeur. Le message d'erreur s'affiche dans **Logs**.
- Offre gratuite de Render : le service s'endort après 15 minutes sans visite et met environ une minute à se réveiller.
- Front et API sur deux domaines différents : le cookie de session est « cross-site » (`COOKIE_SAMESITE=none`, `COOKIE_SECURE=true`). Safari bloque ces cookies : ses utilisateurs devront se reconnecter à chaque rechargement. Avec un nom de domaine à vous (`kiff.app` pour le front, `api.kiff.app` pour l'API), passez `COOKIE_SAMESITE=lax` et le problème disparaît.
- Plusieurs instances : mettez `MIGRATE_ON_START=false` et lancez `npm run db:migrate` à chaque déploiement.

---

## Ce que fait l'API

Préfixe : `/api/v1`. Toutes les routes exigent `Authorization: Bearer <accessToken>`, sauf `/health` et les routes publiques de `/auth`.

| Module | Routes |
|---|---|
| **Auth** | `POST /auth/register`, `GET /auth/verify-email?token=`, `POST /auth/resend-verification`, `POST /auth/login`, `POST /auth/google`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/logout-all` |
| **Profil** | `GET` / `PATCH` / `DELETE /users/me`, `GET /users/me/blocked`, `GET /users/search?q=`, `GET /users/:idOuPseudo`, `POST` / `DELETE /users/:idOuPseudo/block` |
| **Fichiers** | `POST /media` (multipart, champ `file`, `?kind=image\|video`) : JPEG, PNG, WebP et GIF jusqu'à 10 Mo ; MP4, WebM et MOV jusqu'à 60 Mo |
| **Publications** | `GET /posts?view=feed\|mine\|saved\|user&cursor=`, `POST /posts`, `GET` / `PATCH` / `DELETE /posts/:id`, `PUT` / `DELETE /posts/:id/reaction`, `PUT` / `DELETE /posts/:id/save` |
| **Commentaires** | `GET` / `POST /posts/:id/comments`, `PATCH` / `DELETE /posts/:id/comments/:commentId` |
| **Stories** (24 h) | `GET /stories`, `POST /stories`, `DELETE /stories/:id`, `PUT /stories/:id/view` |
| **Amis** | `GET /friends`, `GET /friends/suggestions`, `POST /friends/requests`, `DELETE /friends/requests/:userId`, `POST /friends/requests/:userId/accept`, `POST /friends/requests/:userId/decline`, `DELETE /friends/:userId` |
| **Loops** | `GET /loops?view=all\|mine\|saved`, `POST /loops`, `PATCH` / `DELETE /loops/:id`, `PUT` / `DELETE /loops/:id/like`, `PUT` / `DELETE /loops/:id/save`, `POST /loops/:id/view` |
| **Événements** | `GET /events?scope=all\|upcoming\|past`, `POST /events`, `GET` / `PATCH` / `DELETE /events/:id`, `PUT` / `DELETE /events/:id/rsvp` |
| **Album** | `GET /album?userId=`, `POST /album`, `DELETE /album/:id` |
| **Signalements** | `POST /reports` (compte, contenu, ou `PROBLEM` pour un problème technique) |
| **Messages** (entre amis) | `GET /messages` (conversations), `GET /messages/unread`, `GET /messages/:userId?cursor=`, `POST /messages/:userId` (texte et/ou photo), `PUT /messages/:userId/read` |
| **Appels** audio et vidéo | `GET /calls/ice-servers`, `POST /calls/signal` (invite, accept, decline, offer, answer, ice, end) |
| **Temps réel** | `GET /realtime` : flux Server-Sent Events (`message`, `read`, `call`, `ping` toutes les 25 s) |

### Sécurité

- **Mots de passe** : scrypt (`PasswordHasher`). Un email inconnu et un mauvais mot de passe donnent la même réponse, dans le même temps.
- **Sessions** : access token JWT de 15 min, gardé en mémoire par le front. Refresh token dans un cookie `httpOnly`, limité au chemin `/api/v1/auth`, stocké haché en base et renouvelé à chaque usage. Un refresh token réutilisé révoque toute la session ; la vérification de l'origine bloque le CSRF.
- **Google** : signature vérifiée avec les clés publiques de Google (JWKS), ainsi que l'émetteur, l'audience et l'expiration. Un compte existant est relié seulement si l'email est vérifié par le fournisseur.
- **Fichiers** : type détecté par les premiers octets (un script renommé en `.png` est refusé), taille limitée. Les posts, stories et autres contenus n'acceptent que des URL du compte Cloudinary de Kiff : aucune URL externe. Un fichier supprimé ou remplacé est effacé du stockage.
- **Accès** : seul l'auteur modifie ou supprime ses contenus. Les stories et l'album sont limités aux amis. Les visibilités du profil (Public, Amis, Moi) sont appliquées. Un membre bloqué disparaît partout, dans les deux sens.
- **Rate limiting** : 300 requêtes par minute et par utilisateur, 10 par minute et par IP sur la connexion. Aussi : Helmet, CORS limité à `FRONT_URL`, validation Zod de chaque entrée.

### Structure

```
back/
├── src/
│   ├── auth/       inscription, connexion, Google, refresh, vérification email
│   ├── users/      profil, recherche, blocage, suppression de compte
│   ├── posts/      publications, réactions, enregistrements, commentaires
│   ├── stories/  friends/  loops/  events/  album/  reports/
│   ├── media/      upload, détection du type, stockage Cloudinary (ou disque en dev)
│   ├── social/     amitiés et blocages (lus par les autres modules)
│   ├── db/         schéma Drizzle et connexion (Neon, ou PGlite en dev et en test)
│   └── config/     variables d'environnement validées au démarrage
├── drizzle/        migrations SQL (à committer)
├── scripts/        seed, check-storage, smoke
└── test/           tests e2e
```

### Tests

`npm run test:e2e` lance l'application complète sur un PostgreSQL en mémoire (PGlite, avec les vraies migrations). Les emails sont capturés, et les clés Google simulées avec une vraie signature RSA. 73 tests couvrent :

- **Auth** : inscription, validation, email, connexion, 401/403, rotation et vol du cookie, déconnexions, Google (création, liaison, jeton falsifié ou de mauvaise audience), rate limit.
- **Profil et amis** : profil, visibilités, changement de pseudo, recherche, demandes envoyées, croisées, acceptées et refusées, blocage, suppression de compte et de ses fichiers.
- **Publications** : CRUD, pagination, filtres, réactions, enregistrements, commentaires et leurs droits.
- **Fichiers** : upload d'images et de vidéos, faux fichiers, limites de taille.
- **Stories, loops, événements, album et signalements** : chaque CRUD et ses droits d'accès.

`npm test` contient les tests unitaires : le pilote Cloudinary (signature, upload, suppression, URL autorisées) et la détection des formats.

---

## Pistes suivantes

- Nettoyage planifié des fichiers envoyés mais jamais publiés (table `media`).
- Pagination « charger plus » dans le front (aujourd'hui : 100 publications et 50 loops au chargement).
- Notifications en temps réel (SSE ou WebSocket), messagerie.
- Observabilité : `npx @nestjs/observe link` relie l'API à NestJS Observe (rien n'est envoyé avant).
