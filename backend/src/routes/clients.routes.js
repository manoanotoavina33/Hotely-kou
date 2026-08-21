const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

// GET /api/clients?search=&type=
router.get('/', (req, res) => {
  const { search, type } = req.query;
  let sql = `SELECT * FROM clients WHERE 1=1`;
  const params = [];
  if (type) {
    sql += ` AND type_client = ?`;
    params.push(type);
  }
  if (search) {
    sql += ` AND (nom LIKE ? OR prenom LIKE ? OR entreprise LIKE ? OR telephone LIKE ? OR email LIKE ?)`;
    const s = `%${search}%`;
    params.push(s, s, s, s, s);
  }
  sql += ` ORDER BY nom, prenom`;
  res.json(db.prepare(sql).all(...params));
});

// GET /api/clients/:id
router.get('/:id', (req, res) => {
  const row = db.prepare(`SELECT * FROM clients WHERE id_client = ?`).get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Client introuvable' });
  res.json(row);
});

// GET /api/clients/:id/reservations
router.get('/:id/reservations', (req, res) => {
  const rows = db.prepare(`
    SELECT r.*, c.num_chambre FROM reservations r
    JOIN chambres c ON c.id_chambre = r.id_chambre
    WHERE r.id_client = ? ORDER BY r.date_arrivee DESC
  `).all(req.params.id);
  res.json(rows);
});

// POST /api/clients
router.post('/', (req, res) => {
  const { type_client, nom, prenom, entreprise, responsable, telephone, email, adresse, nif, stat } = req.body;
  if (!type_client || !nom) {
    return res.status(400).json({ error: 'Type et nom sont obligatoires' });
  }
  if (type_client === 'Morale' && !entreprise) {
    return res.status(400).json({ error: "Le nom de l'entreprise est obligatoire pour un client moral" });
  }
  const info = db.prepare(`
    INSERT INTO clients (type_client, nom, prenom, entreprise, responsable, telephone, email, adresse, nif, stat)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(type_client, nom, prenom || '', entreprise || '', responsable || '', telephone || '', email || '', adresse || '', nif || '', stat || '');
  res.status(201).json({ id_client: info.lastInsertRowid });
});

// PUT /api/clients/:id
router.put('/:id', (req, res) => {
  const existing = db.prepare(`SELECT * FROM clients WHERE id_client = ?`).get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Client introuvable' });
  const b = req.body;
  db.prepare(`
    UPDATE clients SET type_client=?, nom=?, prenom=?, entreprise=?, responsable=?, telephone=?, email=?, adresse=?, nif=?, stat=?
    WHERE id_client=?
  `).run(
    b.type_client ?? existing.type_client, b.nom ?? existing.nom, b.prenom ?? existing.prenom,
    b.entreprise ?? existing.entreprise, b.responsable ?? existing.responsable, b.telephone ?? existing.telephone,
    b.email ?? existing.email, b.adresse ?? existing.adresse, b.nif ?? existing.nif, b.stat ?? existing.stat,
    req.params.id
  );
  res.json({ ok: true });
});

// DELETE /api/clients/:id
router.delete('/:id', (req, res) => {
  const usage = db.prepare(`SELECT COUNT(*) AS c FROM reservations WHERE id_client = ?`).get(req.params.id);
  if (usage.c > 0) {
    return res.status(409).json({ error: 'Ce client a des réservations, suppression impossible' });
  }
  db.prepare(`DELETE FROM clients WHERE id_client = ?`).run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
