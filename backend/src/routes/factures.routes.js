const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { generateFactureNum } = require('../utils/reference');
const { genererTicket } = require('../pdf/ticket');
const { genererFactureA4 } = require('../pdf/factureA4');

router.use(requireAuth);

function getReservationDetail(id_reservation) {
  const reservation = db.prepare(`
    SELECT r.*, ch.num_chambre, t.libelle AS type_libelle, t.prix_nuit,
      cl.nom AS client_nom, cl.prenom AS client_prenom, cl.entreprise AS client_entreprise,
      cl.type_client, cl.telephone AS client_telephone, cl.email AS client_email, cl.nif AS client_nif
    FROM reservations r
    JOIN chambres ch ON ch.id_chambre = r.id_chambre
    JOIN types_chambre t ON t.id_type = ch.id_type
    JOIN clients cl ON cl.id_client = r.id_client
    WHERE r.id_reservation = ?
  `).get(id_reservation);
  const services = db.prepare(`
    SELECT rs.*, s.nom_service FROM reservation_services rs
    JOIN services s ON s.id_service = rs.id_service WHERE rs.id_reservation = ?
  `).all(id_reservation);
  const paiements = db.prepare(`SELECT * FROM paiements WHERE id_reservation = ? ORDER BY date_paiement`).all(id_reservation);
  return { reservation, services, paiements };
}

// GET /api/factures?statut=
router.get('/', (req, res) => {
  const { statut } = req.query;
  let sql = `
    SELECT f.*, r.reference, ch.num_chambre, cl.nom AS client_nom, cl.prenom AS client_prenom, cl.entreprise AS client_entreprise, cl.type_client
    FROM factures f
    JOIN reservations r ON r.id_reservation = f.id_reservation
    JOIN chambres ch ON ch.id_chambre = r.id_chambre
    JOIN clients cl ON cl.id_client = r.id_client
    WHERE 1=1
  `;
  const params = [];
  if (statut) { sql += ` AND f.statut = ?`; params.push(statut); }
  sql += ` ORDER BY f.date_facture DESC`;
  res.json(db.prepare(sql).all(...params));
});

router.get('/:id', (req, res) => {
  const facture = db.prepare(`SELECT * FROM factures WHERE id_facture = ?`).get(req.params.id);
  if (!facture) return res.status(404).json({ error: 'Facture introuvable' });
  const { reservation, services, paiements } = getReservationDetail(facture.id_reservation);
  res.json({ ...facture, reservation, services, paiements });
});

// POST /api/factures  { id_reservation, remise }
router.post('/', (req, res) => {
  const { id_reservation, remise } = req.body;
  const reservation = db.prepare(`SELECT * FROM reservations WHERE id_reservation = ?`).get(id_reservation);
  if (!reservation) return res.status(404).json({ error: 'Réservation introuvable' });

  const existing = db.prepare(`SELECT * FROM factures WHERE id_reservation = ?`).get(id_reservation);
  if (existing) return res.status(409).json({ error: 'Une facture existe déjà pour cette réservation', id_facture: existing.id_facture });

  const totalPaye = db.prepare(`SELECT COALESCE(SUM(montant),0) AS t FROM paiements WHERE id_reservation = ?`).get(id_reservation).t;
  const r = Number(remise) || 0;
  const montantNet = reservation.montant_total - r;
  const statut = totalPaye >= montantNet ? 'Payée' : (totalPaye > 0 ? 'Partielle' : 'Impayée');

  const num_facture = generateFactureNum(db);
  const info = db.prepare(`
    INSERT INTO factures (num_facture, id_reservation, montant_total, remise, montant_net, statut)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(num_facture, id_reservation, reservation.montant_total, r, montantNet, statut);

  res.status(201).json({ id_facture: info.lastInsertRowid, num_facture });
});

// PUT /api/factures/:id  (mise à jour remise / statut)
router.put('/:id', requireRole('Administrateur', 'Caissier'), (req, res) => {
  const existing = db.prepare(`SELECT * FROM factures WHERE id_facture = ?`).get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Facture introuvable' });
  const remise = req.body.remise !== undefined ? Number(req.body.remise) : existing.remise;
  const montantNet = existing.montant_total - remise;
  const totalPaye = db.prepare(`SELECT COALESCE(SUM(montant),0) AS t FROM paiements WHERE id_reservation = ?`).get(existing.id_reservation).t;
  let statut = existing.statut;
  if (req.body.statut) {
    if (!['Payée', 'Impayée', 'Partielle', 'Annulée'].includes(req.body.statut)) {
      return res.status(400).json({ error: 'Statut invalide' });
    }
    statut = req.body.statut;
  } else if (statut !== 'Annulée') {
    statut = totalPaye >= montantNet ? 'Payée' : (totalPaye > 0 ? 'Partielle' : 'Impayée');
  }
  db.prepare(`UPDATE factures SET remise=?, montant_net=?, statut=? WHERE id_facture=?`).run(remise, montantNet, statut, req.params.id);
  res.json({ ok: true, statut, montant_net: montantNet });
});

// DELETE /api/factures/:id  (suppression)
router.delete('/:id', requireRole('Administrateur', 'Caissier'), (req, res) => {
  const existing = db.prepare(`SELECT * FROM factures WHERE id_facture = ?`).get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Facture introuvable' });
  db.prepare(`DELETE FROM factures WHERE id_facture = ?`).run(req.params.id);
  res.json({ ok: true });
});

// GET /api/factures/:id/document/ticket
router.get('/:id/document/ticket', async (req, res) => {
  try {
    const facture = db.prepare(`SELECT * FROM factures WHERE id_facture = ?`).get(req.params.id);
    if (!facture) return res.status(404).json({ error: 'Facture introuvable' });
    const hotel = db.prepare(`SELECT * FROM parametre_hotel LIMIT 1`).get() || {};
    const { reservation, paiements } = getReservationDetail(facture.id_reservation);
    const buffer = await genererTicket({ hotel, facture, reservation, paiements });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="Ticket-${facture.num_facture}.pdf"`);
    res.send(Buffer.from(buffer));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// GET /api/factures/:id/document/a4
router.get('/:id/document/a4', async (req, res) => {
  try {
    const facture = db.prepare(`SELECT * FROM factures WHERE id_facture = ?`).get(req.params.id);
    if (!facture) return res.status(404).json({ error: 'Facture introuvable' });
    const hotel = db.prepare(`SELECT * FROM parametre_hotel LIMIT 1`).get() || {};
    const { reservation, services, paiements } = getReservationDetail(facture.id_reservation);
    const buffer = await genererFactureA4({ hotel, facture, reservation, services, paiements });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="Facture-${facture.num_facture}.pdf"`);
    res.send(Buffer.from(buffer));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
