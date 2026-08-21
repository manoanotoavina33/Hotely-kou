const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', (req, res) => {
  const today = new Date().toISOString().slice(0, 10);

  const chambres = db.prepare(`SELECT statut, COUNT(*) AS c FROM chambres GROUP BY statut`).all();
  const totalChambres = db.prepare(`SELECT COUNT(*) AS c FROM chambres`).get().c;

  const arriveesAujourdhui = db.prepare(`
    SELECT COUNT(*) AS c FROM reservations WHERE date(date_arrivee) = date(?) AND statut IN ('Réservée','Confirmée')
  `).get(today).c;

  const departsAujourdhui = db.prepare(`
    SELECT COUNT(*) AS c FROM reservations WHERE date(date_depart) = date(?) AND statut = 'CheckIn'
  `).get(today).c;

  const encaisseAujourdhui = db.prepare(`
    SELECT COALESCE(SUM(montant),0) AS t FROM paiements WHERE date(date_paiement) = date(?)
  `).get(today).t;

  const facturesImpayees = db.prepare(`
    SELECT COUNT(*) AS c, COALESCE(SUM(montant_net),0) AS total FROM factures WHERE statut != 'Payée'
  `).get();

  const reservationsActives = db.prepare(`
    SELECT COUNT(*) AS c FROM reservations WHERE statut IN ('Réservée','Confirmée','CheckIn')
  `).get().c;

  res.json({
    totalChambres,
    chambresParStatut: chambres,
    arriveesAujourdhui,
    departsAujourdhui,
    encaisseAujourdhui,
    facturesImpayees,
    reservationsActives,
  });
});

module.exports = router;
