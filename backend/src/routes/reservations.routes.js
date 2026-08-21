const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { generateReservationRef } = require('../utils/reference');

router.use(requireAuth);

function nbNuits(arrivee, depart) {
  const a = new Date(arrivee);
  const d = new Date(depart);
  const diff = Math.round((d - a) / (1000 * 60 * 60 * 24));
  return Math.max(diff, 1);
}

function chambreEstLibrePourDates(id_chambre, date_arrivee, date_depart, excludeReservationId = null) {
  let sql = `
    SELECT COUNT(*) AS c FROM reservations
    WHERE id_chambre = ? AND statut NOT IN ('Annulée', 'CheckOut')
    AND date(date_arrivee) < date(?) AND date(date_depart) > date(?)
  `;
  const params = [id_chambre, date_depart, date_arrivee];
  if (excludeReservationId) {
    sql += ` AND id_reservation != ?`;
    params.push(excludeReservationId);
  }
  return db.prepare(sql).get(...params).c === 0;
}

// GET /api/reservations?statut=&search=
router.get('/', (req, res) => {
  const { statut, search } = req.query;
  let sql = `
    SELECT r.*, ch.num_chambre, t.libelle AS type_libelle,
      cl.nom AS client_nom, cl.prenom AS client_prenom, cl.entreprise AS client_entreprise, cl.type_client
    FROM reservations r
    JOIN chambres ch ON ch.id_chambre = r.id_chambre
    JOIN types_chambre t ON t.id_type = ch.id_type
    JOIN clients cl ON cl.id_client = r.id_client
    WHERE 1=1
  `;
  const params = [];
  if (statut) { sql += ` AND r.statut = ?`; params.push(statut); }
  if (search) {
    sql += ` AND (r.reference LIKE ? OR cl.nom LIKE ? OR cl.prenom LIKE ? OR ch.num_chambre LIKE ?)`;
    const s = `%${search}%`;
    params.push(s, s, s, s);
  }
  sql += ` ORDER BY r.date_arrivee DESC`;
  res.json(db.prepare(sql).all(...params));
});

// GET /api/reservations/:id  (détail complet incl. services + paiements)
router.get('/:id', (req, res) => {
  const reservation = db.prepare(`
    SELECT r.*, ch.num_chambre, t.libelle AS type_libelle, t.prix_nuit,
      cl.nom AS client_nom, cl.prenom AS client_prenom, cl.entreprise AS client_entreprise,
      cl.type_client, cl.telephone AS client_telephone, cl.email AS client_email, cl.nif AS client_nif
    FROM reservations r
    JOIN chambres ch ON ch.id_chambre = r.id_chambre
    JOIN types_chambre t ON t.id_type = ch.id_type
    JOIN clients cl ON cl.id_client = r.id_client
    WHERE r.id_reservation = ?
  `).get(req.params.id);
  if (!reservation) return res.status(404).json({ error: 'Réservation introuvable' });

  const services = db.prepare(`
    SELECT rs.*, s.nom_service FROM reservation_services rs
    JOIN services s ON s.id_service = rs.id_service
    WHERE rs.id_reservation = ?
  `).all(req.params.id);

  const paiements = db.prepare(`
    SELECT * FROM paiements WHERE id_reservation = ? ORDER BY date_paiement
  `).all(req.params.id);

  const totalPaye = paiements.reduce((s, p) => s + p.montant, 0);

  res.json({ ...reservation, services, paiements, total_paye: totalPaye, solde: reservation.montant_total - totalPaye });
});

// POST /api/reservations
router.post('/', (req, res) => {
  const { id_client, id_chambre, date_arrivee, date_depart, nb_personne, canal_reservation, remarque, services } = req.body;
  if (!id_client || !id_chambre || !date_arrivee || !date_depart) {
    return res.status(400).json({ error: 'Client, chambre et dates sont obligatoires' });
  }
  if (new Date(date_depart) <= new Date(date_arrivee)) {
    return res.status(400).json({ error: 'La date de départ doit être après la date d\'arrivée' });
  }
  if (!chambreEstLibrePourDates(id_chambre, date_arrivee, date_depart)) {
    return res.status(409).json({ error: 'Cette chambre est déjà réservée sur cette période' });
  }

  const chambre = db.prepare(`
    SELECT ch.*, t.prix_nuit FROM chambres ch JOIN types_chambre t ON t.id_type = ch.id_type WHERE ch.id_chambre = ?
  `).get(id_chambre);
  if (!chambre) return res.status(404).json({ error: 'Chambre introuvable' });

  const nuits = nbNuits(date_arrivee, date_depart);
  let montantTotal = nuits * chambre.prix_nuit;

  const tx = db.transaction(() => {
    const reference = generateReservationRef(db);
    const info = db.prepare(`
      INSERT INTO reservations
        (reference, id_client, id_chambre, date_arrivee, date_depart, nb_personne, canal_reservation, statut, remarque, montant_total, id_utilisateur)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'Réservée', ?, ?, ?)
    `).run(reference, id_client, id_chambre, date_arrivee, date_depart, nb_personne || 1, canal_reservation || 'Direct', remarque || '', montantTotal, req.user.id);

    const id_reservation = info.lastInsertRowid;

    if (Array.isArray(services)) {
      for (const s of services) {
        const svc = db.prepare(`SELECT * FROM services WHERE id_service = ?`).get(s.id_service);
        if (!svc) continue;
        const qte = s.quantite || 1;
        db.prepare(`
          INSERT INTO reservation_services (id_reservation, id_service, quantite, prix_unitaire) VALUES (?, ?, ?, ?)
        `).run(id_reservation, s.id_service, qte, svc.prix);
        montantTotal += svc.prix * qte;
      }
      db.prepare(`UPDATE reservations SET montant_total = ? WHERE id_reservation = ?`).run(montantTotal, id_reservation);
    }

    db.prepare(`UPDATE chambres SET statut = 'Réservée' WHERE id_chambre = ?`).run(id_chambre);

    return { id_reservation, reference, montant_total: montantTotal };
  });

  try {
    const result = tx();
    res.status(201).json(result);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// PUT /api/reservations/:id
router.put('/:id', (req, res) => {
  const existing = db.prepare(`SELECT * FROM reservations WHERE id_reservation = ?`).get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Réservation introuvable' });
  if (['CheckOut', 'Annulée'].includes(existing.statut)) {
    return res.status(400).json({ error: 'Cette réservation ne peut plus être modifiée' });
  }

  const b = req.body;
  const date_arrivee = b.date_arrivee ?? existing.date_arrivee;
  const date_depart = b.date_depart ?? existing.date_depart;
  const id_chambre = b.id_chambre ?? existing.id_chambre;

  if (!chambreEstLibrePourDates(id_chambre, date_arrivee, date_depart, existing.id_reservation)) {
    return res.status(409).json({ error: 'Cette chambre est déjà réservée sur cette période' });
  }

  const chambre = db.prepare(`
    SELECT ch.*, t.prix_nuit FROM chambres ch JOIN types_chambre t ON t.id_type = ch.id_type WHERE ch.id_chambre = ?
  `).get(id_chambre);
  const nuits = nbNuits(date_arrivee, date_depart);

  const servicesTotal = db.prepare(`
    SELECT COALESCE(SUM(quantite * prix_unitaire), 0) AS t FROM reservation_services WHERE id_reservation = ?
  `).get(req.params.id).t;

  const montantTotal = nuits * chambre.prix_nuit + servicesTotal;

  db.prepare(`
    UPDATE reservations SET id_client=?, id_chambre=?, date_arrivee=?, date_depart=?, nb_personne=?, canal_reservation=?, remarque=?, montant_total=?
    WHERE id_reservation=?
  `).run(
    b.id_client ?? existing.id_client, id_chambre, date_arrivee, date_depart,
    b.nb_personne ?? existing.nb_personne, b.canal_reservation ?? existing.canal_reservation,
    b.remarque ?? existing.remarque, montantTotal, req.params.id
  );

  if (existing.id_chambre !== Number(id_chambre)) {
    db.prepare(`UPDATE chambres SET statut = 'Libre' WHERE id_chambre = ?`).run(existing.id_chambre);
    db.prepare(`UPDATE chambres SET statut = 'Réservée' WHERE id_chambre = ?`).run(id_chambre);
  }

  res.json({ ok: true, montant_total: montantTotal });
});

// POST /api/reservations/:id/services  (ajouter un service consommé)
router.post('/:id/services', (req, res) => {
  const { id_service, quantite } = req.body;
  const reservation = db.prepare(`SELECT * FROM reservations WHERE id_reservation = ?`).get(req.params.id);
  if (!reservation) return res.status(404).json({ error: 'Réservation introuvable' });
  const svc = db.prepare(`SELECT * FROM services WHERE id_service = ?`).get(id_service);
  if (!svc) return res.status(404).json({ error: 'Service introuvable' });

  const qte = quantite || 1;
  db.prepare(`
    INSERT INTO reservation_services (id_reservation, id_service, quantite, prix_unitaire) VALUES (?, ?, ?, ?)
  `).run(req.params.id, id_service, qte, svc.prix);

  db.prepare(`
    UPDATE reservations SET montant_total = montant_total + ? WHERE id_reservation = ?
  `).run(svc.prix * qte, req.params.id);

  res.status(201).json({ ok: true });
});

// DELETE /api/reservations/:id/services/:idResService
router.delete('/:id/services/:idResService', (req, res) => {
  const rs = db.prepare(`SELECT * FROM reservation_services WHERE id_res_service = ?`).get(req.params.idResService);
  if (!rs) return res.status(404).json({ error: 'Ligne introuvable' });
  db.prepare(`DELETE FROM reservation_services WHERE id_res_service = ?`).run(req.params.idResService);
  db.prepare(`
    UPDATE reservations SET montant_total = montant_total - ? WHERE id_reservation = ?
  `).run(rs.quantite * rs.prix_unitaire, req.params.id);
  res.json({ ok: true });
});

// POST /api/reservations/:id/checkin
router.post('/:id/checkin', (req, res) => {
  const reservation = db.prepare(`SELECT * FROM reservations WHERE id_reservation = ?`).get(req.params.id);
  if (!reservation) return res.status(404).json({ error: 'Réservation introuvable' });
  if (!['Réservée', 'Confirmée'].includes(reservation.statut)) {
    return res.status(400).json({ error: 'Seule une réservation confirmée peut faire l\'objet d\'un check-in' });
  }
  db.prepare(`
    UPDATE reservations SET statut = 'CheckIn', date_checkin = datetime('now') WHERE id_reservation = ?
  `).run(req.params.id);
  db.prepare(`UPDATE chambres SET statut = 'Occupée' WHERE id_chambre = ?`).run(reservation.id_chambre);
  res.json({ ok: true });
});

// POST /api/reservations/:id/checkout
router.post('/:id/checkout', (req, res) => {
  const reservation = db.prepare(`SELECT * FROM reservations WHERE id_reservation = ?`).get(req.params.id);
  if (!reservation) return res.status(404).json({ error: 'Réservation introuvable' });
  if (reservation.statut !== 'CheckIn') {
    return res.status(400).json({ error: 'Le client doit avoir fait son check-in au préalable' });
  }
  const totalPaye = db.prepare(`
    SELECT COALESCE(SUM(montant), 0) AS t FROM paiements WHERE id_reservation = ?
  `).get(req.params.id).t;

  if (totalPaye < reservation.montant_total && !req.body.credit) {
    return res.status(400).json({
      error: `Solde impayé de ${(reservation.montant_total - totalPaye).toLocaleString()} restant. Encaissez avant le check-out ou choisissez le mode crédit.`
    });
  }

  db.prepare(`
    UPDATE reservations SET statut = 'CheckOut', date_checkout = datetime('now') WHERE id_reservation = ?
  `).run(req.params.id);
  db.prepare(`UPDATE chambres SET statut = 'Libre' WHERE id_chambre = ?`).run(reservation.id_chambre);
  res.json({ ok: true });
});

// POST /api/reservations/:id/annuler
router.post('/:id/annuler', (req, res) => {
  const reservation = db.prepare(`SELECT * FROM reservations WHERE id_reservation = ?`).get(req.params.id);
  if (!reservation) return res.status(404).json({ error: 'Réservation introuvable' });
  if (['CheckIn', 'CheckOut'].includes(reservation.statut)) {
    return res.status(400).json({ error: 'Impossible d\'annuler un séjour déjà commencé' });
  }
  db.prepare(`UPDATE reservations SET statut = 'Annulée' WHERE id_reservation = ?`).run(req.params.id);
  db.prepare(`UPDATE chambres SET statut = 'Libre' WHERE id_chambre = ?`).run(reservation.id_chambre);
  res.json({ ok: true });
});

// POST /api/reservations/:id/undo-checkout  (annulation d'un check-out erroné)
router.post('/:id/undo-checkout', (req, res) => {
  const reservation = db.prepare(`SELECT * FROM reservations WHERE id_reservation = ?`).get(req.params.id);
  if (!reservation) return res.status(404).json({ error: 'Réservation introuvable' });
  if (reservation.statut !== 'CheckOut') {
    return res.status(400).json({ error: 'Seule une réservation en check-out peut être rétablie' });
  }
  db.prepare(`
    UPDATE reservations SET statut = 'CheckIn', date_checkout = NULL WHERE id_reservation = ?
  `).run(req.params.id);
  db.prepare(`UPDATE chambres SET statut = 'Occupée' WHERE id_chambre = ?`).run(reservation.id_chambre);
  res.json({ ok: true });
});

// POST /api/reservations/:id/confirmer
router.post('/:id/confirmer', (req, res) => {
  const reservation = db.prepare(`SELECT * FROM reservations WHERE id_reservation = ?`).get(req.params.id);
  if (!reservation) return res.status(404).json({ error: 'Réservation introuvable' });
  if (reservation.statut !== 'Réservée') return res.status(400).json({ error: 'Statut invalide pour confirmation' });
  db.prepare(`UPDATE reservations SET statut = 'Confirmée' WHERE id_reservation = ?`).run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
