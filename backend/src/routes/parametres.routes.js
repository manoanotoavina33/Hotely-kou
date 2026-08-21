const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth');

// GET /api/parametres (accessible publiquement pour afficher le nom/logo)
router.get('/', (req, res) => {
  const row = db.prepare(`SELECT * FROM parametre_hotel LIMIT 1`).get();
  res.json(row || {});
});

router.use(requireAuth);

// PUT /api/parametres
router.put('/', requireRole('Administrateur'), (req, res) => {
  const {
    nom_hotel, adresse, telephone, email, site_web,
    devise, nif, stat, slogan, rcs, logo, message_facture
  } = req.body;

  const existing = db.prepare(`SELECT * FROM parametre_hotel LIMIT 1`).get();

  if (!existing) {
    const info = db.prepare(`
      INSERT INTO parametre_hotel (nom_hotel, adresse, telephone, email, site_web, devise, nif, stat, slogan, rcs, logo, message_facture)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(nom_hotel, adresse, telephone, email, site_web, devise, nif, stat, slogan, rcs, logo, message_facture);
    return res.status(201).json({ id_hotel: info.lastInsertRowid });
  }

  db.prepare(`
    UPDATE parametre_hotel SET
      nom_hotel=?, adresse=?, telephone=?, email=?, site_web=?,
      devise=?, nif=?, stat=?, slogan=?, rcs=?, logo=?, message_facture=?
    WHERE id_hotel=?
  `).run(
    nom_hotel ?? existing.nom_hotel,
    adresse ?? existing.adresse,
    telephone ?? existing.telephone,
    email ?? existing.email,
    site_web ?? existing.site_web,
    devise ?? existing.devise,
    nif ?? existing.nif,
    stat ?? existing.stat,
    slogan ?? existing.slogan,
    rcs ?? existing.rcs,
    logo !== undefined ? logo : existing.logo,
    message_facture ?? existing.message_facture,
    existing.id_hotel
  );
  res.json({ ok: true });
});

module.exports = router;
