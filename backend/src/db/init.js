const fs = require('fs');
const path = require('path');
const db = require('../config/db');

function migrateFactures() {
  try {
    const info = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='factures'").get();
    if (!info || info.sql.includes("'Annulée'")) return;
    db.exec(`
      CREATE TABLE factures_new (
        id_facture INTEGER PRIMARY KEY AUTOINCREMENT,
        num_facture TEXT NOT NULL UNIQUE,
        id_reservation INTEGER NOT NULL,
        date_facture TEXT NOT NULL DEFAULT (datetime('now')),
        montant_total REAL NOT NULL DEFAULT 0,
        remise REAL NOT NULL DEFAULT 0,
        montant_net REAL NOT NULL DEFAULT 0,
        statut TEXT NOT NULL DEFAULT 'Impayée' CHECK (statut IN ('Payée','Impayée','Partielle','Annulée')),
        FOREIGN KEY (id_reservation) REFERENCES reservations(id_reservation) ON DELETE RESTRICT
      );
      INSERT INTO factures_new SELECT * FROM factures;
      DROP TABLE factures;
      ALTER TABLE factures_new RENAME TO factures;
    `);
    console.log('✔ Migration factures effectuée');
  } catch (e) {
    console.error('Erreur migration factures:', e.message);
  }
}

function initSchema() {
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  db.exec(schema);
  try {
    db.exec(`ALTER TABLE parametre_hotel ADD COLUMN logo TEXT;`);
  } catch (e) {
    // La colonne existe déjà
  }
  migrateFactures();
  console.log('✔ Schéma initialisé');
}

function seedIfEmpty() {
  const userCount = db.prepare('SELECT COUNT(*) AS c FROM utilisateurs').get().c;
  if (userCount > 0) {
    console.log('ℹ Données déjà présentes, seed ignoré');
    return;
  }

  console.log('→ Peuplement des données initiales…');

  db.prepare(`
    INSERT INTO utilisateurs (nom, prenom, nom_utilisateur, mot_de_passe, role, telephone, actif)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `).run('Admin', 'Système', 'admin', 'admin123', 'Administrateur', '000 00 000 00');

  db.prepare(`
    INSERT INTO parametre_hotel (nom_hotel, adresse, telephone, email, site_web, devise, nif, stat, slogan, rcs, message_facture)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'Mon Hôtel', 'Adresse à renseigner', '', '', '', 'Ar', '', '', 'Votre confort, notre priorité',
    '', 'Merci de votre confiance, à bientôt !'
  );

  const insertType = db.prepare(`
    INSERT INTO types_chambre (libelle, capacite, prix_nuit, description) VALUES (?, ?, ?, ?)
  `);
  const types = [
    ['Standard', 2, 50000, 'Chambre double confortable avec douche et TV.'],
    ['Supérieure', 2, 80000, 'Chambre spacieuse avec grand lit double et mini-bar.'],
    ['Suite Junior', 3, 120000, 'Suite élégante avec coin salon et baignoire.'],
    ['Suite Présidentielle', 4, 250000, 'Suite de luxe haut de gamme avec terrasse privative.'],
  ];
  const typeIds = types.map(t => insertType.run(...t).lastInsertRowid);

  const insertChambre = db.prepare(`
    INSERT INTO chambres (num_chambre, id_type, etage, statut, observation) VALUES (?, ?, ?, 'Libre', ?)
  `);
  const chambres = [
    ['101', typeIds[0], 1, ''], ['102', typeIds[0], 1, ''], ['103', typeIds[0], 1, ''],
    ['201', typeIds[1], 2, ''], ['202', typeIds[1], 2, ''],
    ['301', typeIds[2], 3, ''],
    ['401', typeIds[3], 4, 'Vue panoramique'],
  ];
  chambres.forEach(c => insertChambre.run(...c));

  const insertService = db.prepare(`
    INSERT INTO services (nom_service, prix, description) VALUES (?, ?, ?)
  `);
  [
    ['Petit-déjeuner', 15000, 'Buffet petit-déjeuner par personne'],
    ['Blanchisserie', 10000, 'Service de blanchisserie'],
    ['Mini-bar', 20000, 'Consommation mini-bar'],
    ['Transfert aéroport', 60000, 'Navette aéroport aller-retour'],
  ].forEach(s => insertService.run(...s));

  console.log('✔ Données initiales créées (utilisateur admin / admin123)');
}

initSchema();
seedIfEmpty();
