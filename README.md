# Gestion Hôtel — Application de gestion hôtelière

Réécriture moderne de l'application Access `Hotel1.accdb` : gestion des chambres, clients (physiques/moraux), réservations, caisse, facturation (ticket + A4), utilisateurs et paramètres de l'hôtel.

## Stack technique

- **Backend** : Node.js + Express + [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) (SQLite embarqué, fichier local)
- **Frontend** : React 18 + TypeScript + Vite
- **PDF** : [pdfkit](http://pdfkit.org/) — génère un ticket de caisse (format thermique 58mm) et une facture A4 professionnelle
- **Auth** : simple (identifiant/mot de passe en clair, comme demandé), token JWT côté client pour les appels API

Architecture pensée pour être facilement enveloppée dans **Electron** par la suite (le frontend est un SPA statique, le backend est un serveur Node autonome — Electron peut lancer les deux, ou n'utiliser que le frontend en pointant sur un backend embarqué).

## Structure du projet

```
hotel-app/
├── backend/                 # API Node/Express
│   ├── server.js            # point d'entrée
│   ├── src/
│   │   ├── config/db.js     # connexion SQLite
│   │   ├── db/
│   │   │   ├── schema.sql   # schéma complet
│   │   │   └── init.js      # initialisation + données de démo
│   │   ├── middleware/auth.js
│   │   ├── routes/          # une route par entité métier
│   │   ├── pdf/              # génération ticket.js et factureA4.js
│   │   └── utils/reference.js
│   └── data/hotel.db        # créé automatiquement au premier lancement
└── frontend/                 # SPA React
    └── src/
        ├── api/client.ts     # client API + téléchargement PDF
        ├── types/            # types TypeScript (miroir du schéma)
        ├── context/AuthContext.tsx
        ├── components/       # Layout, Modal, badges, etc.
        └── pages/             # une page par module métier
```

## Démarrage rapide

### 1. Backend

```bash
cd backend
npm install
npm start
```

Le serveur démarre sur `http://localhost:4000`. Au premier lancement, la base `data/hotel.db` est créée automatiquement avec :
- un utilisateur administrateur : **`admin` / `admin123`**
- 4 types de chambres, 7 chambres, 4 services, les paramètres hôtel par défaut

> ⚠️ Pensez à changer le mot de passe admin depuis l'écran Utilisateurs après la première connexion.

### 2. Frontend

Dans un second terminal :

```bash
cd frontend
npm install
npm run dev
```

L'application s'ouvre sur `http://localhost:5173` (le proxy Vite redirige automatiquement `/api/*` vers le backend sur le port 4000).

### 3. Build de production

```bash
cd frontend
npm run build      # génère frontend/dist (fichiers statiques)
```

Le dossier `dist/` peut être servi par n'importe quel serveur statique, ou chargé directement dans Electron (`loadFile`).

## Fonctionnalités couvertes

| Module | Détails |
|---|---|
| **Chambres** | CRUD chambres + types de chambre (avec tarif/nuit et capacité), statuts (Libre/Réservée/Occupée/Maintenance) |
| **Clients** | Physiques et moraux (avec entreprise, responsable, NIF, STAT), recherche |
| **Réservations** | Vérification de disponibilité en temps réel, ajout de services, cycle de vie complet (Réservée → Confirmée → Check-in → Check-out / Annulée) |
| **Caisse** | Encaissement des paiements (espèces, carte, mobile money, virement, chèque), acompte/solde/total, résumé du jour par mode de paiement |
| **Facturation** | Génération de facture depuis une réservation, remise, calcul auto du statut (Payée/Partielle/Impayée), export PDF **ticket** et **A4** |
| **Utilisateurs** | Rôles (Administrateur, Réceptionniste, Caissier), activation/désactivation |
| **Paramètres hôtel** | Coordonnées, informations légales (NIF/STAT/RCS), devise, message de facture — tout modifiable |

## Notes de conception

- Le check-out est bloqué tant que le solde n'est pas réglé (garde-fou métier).
- Une chambre ne peut pas être réservée deux fois sur des périodes qui se chevauchent (vérifié en base à la création et à la modification).
- Les montants sont calculés automatiquement (nuits × prix chambre + services), mais restent recalculables si la réservation est modifiée.
- La devise est paramétrable (par défaut `Ar` pour Ariary, à adapter dans Paramètres).

## Prochaine étape : Electron

Pour empaqueter en application de bureau :
1. Copier `backend/` tel quel (il n'a besoin que de Node — `better-sqlite3` est natif, pensez à `electron-rebuild` si besoin).
2. Lancer le serveur Express depuis le processus principal Electron (`child_process` ou import direct).
3. Charger `frontend/dist/index.html` dans la `BrowserWindow`.
4. Remplacer le `localStorage` du token par un stockage équivalent si vous activez le mode contexte isolé strict (sinon `localStorage` fonctionne nativement dans Electron).
