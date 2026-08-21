const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth');

router.use(requireAuth);

// GET /api/paiements/:id
router.get('/:id', (req, res) => {
  const p = db.prepare(`SELECT * FROM paiements WHERE id_paiement = ?`).get(req.params.id);
  if (!p) return res.status(404).json({ error: 'Paiement introuvable' });
  res.json(p);
});

// GET /api/paiements?date=&mode=
router.get('/', (req, res) => {
  const { date, mode } = req.query;
  let sql = `
    SELECT p.*, r.reference AS reference_resa, ch.num_chambre, cl.nom AS client_nom, cl.prenom AS client_prenom, cl.entreprise AS client_entreprise,
      f.id_facture, f.num_facture, f.statut AS facture_statut
    FROM paiements p
    JOIN reservations r ON r.id_reservation = p.id_reservation
    JOIN chambres ch ON ch.id_chambre = r.id_chambre
    JOIN clients cl ON cl.id_client = r.id_client
    LEFT JOIN factures f ON f.id_reservation = p.id_reservation
    WHERE 1=1
  `;
  const params = [];
  if (date) { sql += ` AND date(p.date_paiement) = date(?)`; params.push(date); }
  if (mode) { sql += ` AND p.mode_paiement = ?`; params.push(mode); }
  sql += ` ORDER BY p.date_paiement DESC`;
  res.json(db.prepare(sql).all(...params));
});

// GET /api/paiements/caisse/resume?date=  (résumé caisse du jour)
router.get('/caisse/resume', (req, res) => {
  const date = req.query.date || new Date().toISOString().slice(0, 10);
  const rows = db.prepare(`
    SELECT mode_paiement, COALESCE(SUM(montant), 0) AS total, COUNT(*) AS nb
    FROM paiements WHERE date(date_paiement) = date(?)
    GROUP BY mode_paiement
  `).all(date);
  const total = rows.reduce((s, r) => s + r.total, 0);
  res.json({ date, parMode: rows, total });
});

// POST /api/paiements
router.post('/', (req, res) => {
  const { id_reservation, montant, mode_paiement, type_paiement, reference } = req.body;
  if (!id_reservation || !montant || !mode_paiement || !type_paiement) {
    return res.status(400).json({ error: 'Champs obligatoires manquants' });
  }
  if (montant <= 0) return res.status(400).json({ error: 'Le montant doit être positif' });

  const reservation = db.prepare(`SELECT * FROM reservations WHERE id_reservation = ?`).get(id_reservation);
  if (!reservation) return res.status(404).json({ error: 'Réservation introuvable' });

  const totalPaye = db.prepare(`
    SELECT COALESCE(SUM(montant), 0) AS t FROM paiements WHERE id_reservation = ?
  `).get(id_reservation).t;

  const solde = reservation.montant_total - totalPaye;
  if (montant > solde + 0.01) {
    return res.status(400).json({ error: `Le montant dépasse le solde dû (${solde.toLocaleString()})` });
  }

  const info = db.prepare(`
    INSERT INTO paiements (id_reservation, montant, mode_paiement, type_paiement, reference, id_utilisateur)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id_reservation, montant, mode_paiement, type_paiement, reference || '', req.user.id);

  const totalPayeApres = db.prepare(`
    SELECT COALESCE(SUM(montant), 0) AS t FROM paiements WHERE id_reservation = ?
  `).get(id_reservation).t;

  const facture = db.prepare(`SELECT * FROM factures WHERE id_reservation = ?`).get(id_reservation);
  if (facture && facture.statut !== 'Annulée') {
    const montantNet = facture.montant_total - facture.remise;
    const nouveauStatut = totalPayeApres >= montantNet ? 'Payée' : (totalPayeApres > 0 ? 'Partielle' : 'Impayée');
    db.prepare(`UPDATE factures SET statut=? WHERE id_facture=?`).run(nouveauStatut, facture.id_facture);
  }

  res.status(201).json({ id_paiement: info.lastInsertRowid, solde_restant: solde - montant });
});

// DELETE /api/paiements/:id  (annulation d'un paiement erroné, admin/caissier)
router.delete('/:id', requireRole('Administrateur', 'Caissier'), (req, res) => {
  const existing = db.prepare(`SELECT * FROM paiements WHERE id_paiement = ?`).get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Paiement introuvable' });
  db.prepare(`DELETE FROM paiements WHERE id_paiement = ?`).run(req.params.id);
  db.prepare(`DELETE FROM factures WHERE id_reservation = ?`).run(existing.id_reservation);
  res.json({ ok: true });
});

// PUT /api/paiements/:id  (modification d'un paiement, admin/caissier)
router.put('/:id', requireRole('Administrateur', 'Caissier'), (req, res) => {
  const { montant, mode_paiement, type_paiement, reference } = req.body;
  const existing = db.prepare(`SELECT * FROM paiements WHERE id_paiement = ?`).get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Paiement introuvable' });
  if (!montant || montant <= 0) return res.status(400).json({ error: 'Montant invalide' });
  if (!mode_paiement || !type_paiement) return res.status(400).json({ error: 'Mode et type obligatoires' });

  const reservation = db.prepare(`SELECT * FROM reservations WHERE id_reservation = ?`).get(existing.id_reservation);
  if (!reservation) return res.status(404).json({ error: 'Réservation introuvable' });

  const totalPaye = db.prepare(`
    SELECT COALESCE(SUM(montant), 0) AS t FROM paiements WHERE id_reservation = ?
  `).get(existing.id_reservation).t;

  const autrePaiements = totalPaye - existing.montant;
  const nouveauTotal = autrePaiements + montant;
  const solde = reservation.montant_total - nouveauTotal;
  if (solde < -0.01) {
    return res.status(400).json({ error: `Le montant dépasse le solde dû (${(reservation.montant_total - autrePaiements).toLocaleString()})` });
  }

  db.prepare(`
    UPDATE paiements SET montant=?, mode_paiement=?, type_paiement=?, reference=? WHERE id_paiement=?
  `).run(montant, mode_paiement, type_paiement, reference || '', req.params.id);

  const totalPayeApres = db.prepare(`
    SELECT COALESCE(SUM(montant), 0) AS t FROM paiements WHERE id_reservation = ?
  `).get(existing.id_reservation).t;

  const facture = db.prepare(`SELECT * FROM factures WHERE id_reservation = ?`).get(existing.id_reservation);
  if (facture && facture.statut !== 'Annulée') {
    const montantNet = facture.montant_total - facture.remise;
    const nouveauStatut = totalPayeApres >= montantNet ? 'Payée' : (totalPayeApres > 0 ? 'Partielle' : 'Impayée');
    db.prepare(`UPDATE factures SET statut=? WHERE id_facture=?`).run(nouveauStatut, facture.id_facture);
  }

  res.json({ ok: true });
});

module.exports = router;
