# Kiff

**Le réseau social qui vous ressemble.** Publiez vos moments, racontez votre journée en stories, réagissez et restez proches de ceux qui comptent.

Kiff est un réseau social pensé pour l’Afrique et sa diaspora. Ce dépôt contient l’interface web (`front/`) et l’API (`back/`) : une page d’accueil animée, l’inscription et la connexion, puis l’application connectée (fil, amis, loops, événements, photos, profil).

> **Statut : front et API branchés.** Données sur Neon (PostgreSQL), photos et vidéos sur Cloudinary, connexion par email ou Google.
> Configuration de l’API et guide des clés : [back/README.md](back/README.md).

---

## Fonctionnalités

### Page d’accueil
- Hero en « film » animé : une histoire en 4 plans (la rencontre, le partage, les réactions, l’app), avec barre de progression, lecture et pause.
- Réseau 3D en arrière-plan (Three.js), défilement fluide (Lenis), animations au scroll (GSAP, Motion).
- Mode clair et mode sombre. Par défaut, le site suit le réglage de l’appareil.

### Compte
- Inscription en 2 étapes avec validation (âge minimum de 13 ans, mot de passe robuste, vérification de l’email).
- Connexion par email ou nom d’utilisateur, ou avec Google.
- **Compte démo** (`npm run db:seed` dans `back/`) pour visiter l’application.

### Application connectée
| Section | Ce qu’on peut faire |
|---|---|
| **Fil** | Publier (texte et jusqu’à 4 photos), modifier, supprimer ; 6 réactions ; commentaires (ajouter, modifier, supprimer) ; enregistrer ; filtres « Mes publications » et « Enregistrés » |
| **Stories** | Ajouter une photo visible 24 h, visionneuse plein écran, stories vues ou non vues |
| **Amis** | Demandes reçues (accepter, refuser), suggestions, demandes envoyées, recherche, retirer un ami |
| **Loops** | Vidéos courtes en plein écran (import MP4, WebM, MOV), j’aime au double-clic, enregistrer, modifier la légende |
| **Événements** | Créer, modifier et supprimer ; répondre « Je participe » ou « Intéressé·e » ; onglets à venir, les miens, passés |
| **Photos** | Album personnel, photos des amis, visionneuse plein écran (clavier et glissement), téléchargement |
| **Profil** | Photo, couverture, bio, ville, travail et études, langues, centres d’intérêt ; visibilité par information (Public, Amis, Moi) ; jauge de complétion |
| **Signalements** | Signaler un compte, une publication, un commentaire ou un loop, ou signaler un problème technique |

### Qualité
- Accessibilité : navigation au clavier, modales avec focus piégé, libellés ARIA, respect de `prefers-reduced-motion`.
- Responsive, du mobile (barre de navigation en bas) au grand écran (3 colonnes).
- Code découpé par page (chargement à la demande).

---

## Stack

- **React 19** + **Vite 8**, React Router 7
- **Tailwind CSS 4** (thèmes par variables CSS)
- **Motion**, **GSAP**, **Lenis**, **Three.js** / React Three Fiber
- **React Hook Form** + **Zod** pour les formulaires
- `@react-oauth/google` pour la connexion Google

API : **NestJS 12**, **Drizzle** sur **Neon**, fichiers sur **Cloudinary**, emails via **Brevo**, déploiement sur **Render**. Détails dans [back/README.md](back/README.md).

---

## Démarrer

Prérequis : Node.js 20 ou plus récent.

```bash
# API (voir back/README.md pour les clés)
cd back
npm install
npm run db:migrate && npm run db:seed
npm run start:dev

# Front, dans un autre terminal
cd front
npm install
cp .env.example .env   # facultatif : Google, URL de l'API
npm run dev
```

Ouvrez http://localhost:5173. Sur la page **Se connecter**, cliquez sur **Essayer** pour entrer avec le compte démo (`demo@kiff.app` / `KiffDemo2026`).

| Script | Rôle |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm run build` | Build de production dans `front/dist` |
| `npm run preview` | Prévisualiser le build |
| `npm run lint` | ESLint |

### Variables d’environnement (`front/.env`)

Toutes ces valeurs sont **publiques**, car elles sont lues par le navigateur. N’y mettez jamais de secret.

| Variable | Rôle |
|---|---|
| `VITE_API_URL` | URL de l’API (par défaut `http://localhost:3000/api/v1`) |
| `VITE_GOOGLE_CLIENT_ID` | ID client OAuth Google (sinon le bouton Google est désactivé) |
| `VITE_DEMO_MODE` | `true` pour afficher le bouton du compte démo dans un build. Toujours affiché avec `npm run dev`. |

---

## Structure

```
front/src/
├── pages/            Landing, Login, Register, Home, Friends, Loops, Events, Photos, Profile
├── components/
│   ├── landing/      Sections de la page d'accueil (dont HeroFilm)
│   ├── app/          Cadre de l'application connectée (AppShell)
│   ├── feed/         Publications, commentaires, réactions, stories
│   ├── profile/      Éditeur de profil
│   ├── auth/         Mise en page et boutons de connexion
│   ├── report/       Signalements
│   └── ui/           Modal, Menu, Toaster, ThemeToggle…
└── lib/
    ├── store.js      État de l'application et actions, via l'API
    ├── auth.js, api.js, session.js
    └── theme.js, images.js, mediaDb.js…
```

Toutes les actions de l’application (publier, réagir, ajouter un ami…) passent par `lib/store.js`, qui appelle l’API (`POST /posts`, `PATCH /users/me`, etc.). Les photos choisies sont envoyées sur Cloudinary via `POST /media` avant publication.

---

## Sécurité

- L’access token reste en mémoire et n’est jamais stocké dans `localStorage`. Le refresh token est dans un cookie `httpOnly` posé par l’API, renouvelé à chaque usage.
- Le fichier `.env` est ignoré par Git ; utilisez `.env.example` comme modèle.
- Le compte démo et ses identifiants sont visibles dans le code : ne lancez pas `db:seed` en production et laissez `VITE_DEMO_MODE` vide.

---

## Feuille de route

- [x] Page d’accueil, thèmes clair et sombre
- [x] Inscription, connexion et Google
- [x] Fil, stories, amis, loops, événements, photos, profil
- [x] Signalements
- [x] API NestJS, base Neon, stockage Cloudinary
- [ ] Messagerie et appels
- [ ] Notifications en temps réel
- [ ] Application mobile

---

## Crédits

Photos de démonstration : [Unsplash](https://unsplash.com). Les personnes des données de démonstration sont fictives.
