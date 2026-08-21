-- ============================================================
-- Schéma base de données Hôtel - SQLite
-- ============================================================
PRAGMA foreign_keys = ON;

-- Utilisateurs de l'application
CREATE TABLE IF NOT EXISTS utilisateurs (
  id_utilisateur   INTEGER PRIMARY KEY AUTOINCREMENT,
  nom              TEXT NOT NULL,
  prenom           TEXT NOT NULL,
  nom_utilisateur  TEXT NOT NULL UNIQUE,
  mot_de_passe     TEXT NOT NULL,
  role             TEXT NOT NULL CHECK (role IN ('Administrateur','Réceptionniste','Caissier')),
  telephone        TEXT,
  actif            INTEGER NOT NULL DEFAULT 1,
  date_creation    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Types de chambres (avec tarif de base, absent de l'ancien modèle)
CREATE TABLE IF NOT EXISTS types_chambre (
  id_type      INTEGER PRIMARY KEY AUTOINCREMENT,
  libelle      TEXT NOT NULL,
  capacite     INTEGER NOT NULL DEFAULT 1,
  prix_nuit    REAL NOT NULL DEFAULT 0,
  description  TEXT
);

-- Chambres
CREATE TABLE IF NOT EXISTS chambres (
  id_chambre    INTEGER PRIMARY KEY AUTOINCREMENT,
  num_chambre   TEXT NOT NULL UNIQUE,
  id_type       INTEGER NOT NULL,
  etage         INTEGER NOT NULL DEFAULT 0,
  statut        TEXT NOT NULL DEFAULT 'Libre' CHECK (statut IN ('Libre','Réservée','Occupée','Maintenance')),
  observation   TEXT,
  FOREIGN KEY (id_type) REFERENCES types_chambre(id_type) ON DELETE RESTRICT
);

-- Clients (physiques et moraux)
CREATE TABLE IF NOT EXISTS clients (
  id_client     INTEGER PRIMARY KEY AUTOINCREMENT,
  type_client   TEXT NOT NULL CHECK (type_client IN ('Physique','Morale')),
  nom           TEXT NOT NULL,
  prenom        TEXT,
  entreprise    TEXT,
  responsable   TEXT,
  telephone     TEXT,
  email         TEXT,
  adresse       TEXT,
  nif           TEXT,
  stat          TEXT,
  date_creation TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Services additionnels (mini-bar, blanchisserie, spa, etc.)
CREATE TABLE IF NOT EXISTS services (
  id_service   INTEGER PRIMARY KEY AUTOINCREMENT,
  nom_service  TEXT NOT NULL,
  prix         REAL NOT NULL DEFAULT 0,
  description  TEXT
);

-- Réservations
CREATE TABLE IF NOT EXISTS reservations (
  id_reservation     INTEGER PRIMARY KEY AUTOINCREMENT,
  reference          TEXT NOT NULL UNIQUE,
  id_client          INTEGER NOT NULL,
  id_chambre         INTEGER NOT NULL,
  date_reservation   TEXT NOT NULL DEFAULT (datetime('now')),
  date_arrivee       TEXT NOT NULL,
  date_depart        TEXT NOT NULL,
  nb_personne        INTEGER NOT NULL DEFAULT 1,
  canal_reservation  TEXT DEFAULT 'Direct',
  statut             TEXT NOT NULL DEFAULT 'Réservée' CHECK (statut IN ('Réservée','Confirmée','CheckIn','CheckOut','Annulée')),
  remarque           TEXT,
  montant_total      REAL NOT NULL DEFAULT 0,
  date_checkin       TEXT,
  date_checkout      TEXT,
  id_utilisateur     INTEGER,
  FOREIGN KEY (id_client) REFERENCES clients(id_client) ON DELETE RESTRICT,
  FOREIGN KEY (id_chambre) REFERENCES chambres(id_chambre) ON DELETE RESTRICT,
  FOREIGN KEY (id_utilisateur) REFERENCES utilisateurs(id_utilisateur) ON DELETE SET NULL
);

-- Services consommés par réservation (table de liaison)
CREATE TABLE IF NOT EXISTS reservation_services (
  id_res_service  INTEGER PRIMARY KEY AUTOINCREMENT,
  id_reservation  INTEGER NOT NULL,
  id_service      INTEGER NOT NULL,
  quantite        INTEGER NOT NULL DEFAULT 1,
  prix_unitaire   REAL NOT NULL,
  FOREIGN KEY (id_reservation) REFERENCES reservations(id_reservation) ON DELETE CASCADE,
  FOREIGN KEY (id_service) REFERENCES services(id_service) ON DELETE RESTRICT
);

-- Paiements (caisse)
CREATE TABLE IF NOT EXISTS paiements (
  id_paiement     INTEGER PRIMARY KEY AUTOINCREMENT,
  id_reservation  INTEGER NOT NULL,
  date_paiement   TEXT NOT NULL DEFAULT (datetime('now')),
  montant         REAL NOT NULL,
  mode_paiement   TEXT NOT NULL CHECK (mode_paiement IN ('Espèces','Carte','Mobile Money','Virement','Chèque')),
  type_paiement   TEXT NOT NULL CHECK (type_paiement IN ('Acompte','Solde','Total')),
  reference       TEXT,
  id_utilisateur  INTEGER,
  FOREIGN KEY (id_reservation) REFERENCES reservations(id_reservation) ON DELETE RESTRICT,
  FOREIGN KEY (id_utilisateur) REFERENCES utilisateurs(id_utilisateur) ON DELETE SET NULL
);

-- Factures
CREATE TABLE IF NOT EXISTS factures (
  id_facture      INTEGER PRIMARY KEY AUTOINCREMENT,
  num_facture     TEXT NOT NULL UNIQUE,
  id_reservation  INTEGER NOT NULL,
  date_facture    TEXT NOT NULL DEFAULT (datetime('now')),
  montant_total   REAL NOT NULL DEFAULT 0,
  remise          REAL NOT NULL DEFAULT 0,
  montant_net     REAL NOT NULL DEFAULT 0,
  statut          TEXT NOT NULL DEFAULT 'Impayée' CHECK (statut IN ('Payée','Impayée','Partielle','Annulée')),
  FOREIGN KEY (id_reservation) REFERENCES reservations(id_reservation) ON DELETE RESTRICT
);

-- Paramètres de l'hôtel (ligne unique)
CREATE TABLE IF NOT EXISTS parametre_hotel (
  id_hotel         INTEGER PRIMARY KEY AUTOINCREMENT,
  nom_hotel        TEXT NOT NULL DEFAULT 'Mon Hôtel',
  adresse          TEXT,
  telephone        TEXT,
  email            TEXT,
  site_web         TEXT,
  devise           TEXT NOT NULL DEFAULT 'Ar',
  nif              TEXT,
  stat             TEXT,
  slogan           TEXT,
  rcs              TEXT,
  logo             TEXT,
  message_facture  TEXT DEFAULT 'Merci de votre confiance !'
);

-- Journal de connexion
CREATE TABLE IF NOT EXISTS journal_connexion (
  id_journal        INTEGER PRIMARY KEY AUTOINCREMENT,
  id_utilisateur    INTEGER NOT NULL,
  date_connexion    TEXT NOT NULL DEFAULT (datetime('now')),
  date_deconnexion  TEXT,
  adresse_ip        TEXT,
  action             TEXT,
  FOREIGN KEY (id_utilisateur) REFERENCES utilisateurs(id_utilisateur) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_reservations_client ON reservations(id_client);
CREATE INDEX IF NOT EXISTS idx_reservations_chambre ON reservations(id_chambre);
CREATE INDEX IF NOT EXISTS idx_reservations_statut ON reservations(statut);
CREATE INDEX IF NOT EXISTS idx_paiements_reservation ON paiements(id_reservation);
CREATE INDEX IF NOT EXISTS idx_factures_reservation ON factures(id_reservation);
CREATE INDEX IF NOT EXISTS idx_chambres_statut ON chambres(statut);
