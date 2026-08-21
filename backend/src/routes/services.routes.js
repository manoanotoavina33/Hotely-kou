const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', (req, res) => {
  res.json(db.prepare(`SELECT * FROM services ORDER BY nom_service`).all());
});

router.post('/', requireRole('Administrateur'), (req, res) => {
  const { nom_service, prix, description } = req.body;
  if (!nom_service) return res.status(400).json({ error: 'Nom du service obligatoire' });
  const info = db.prepare(`
    INSERT INTO services (nom_service, prix, description) VALUES (?, ?, ?)
  `).run(nom_service, prix || 0, description || '');
  res.status(201).json({ id_service: info.lastInsertRowid });
});

router.put('/:id', requireRole('Administrateur'), (req, res) => {
  const existing = db.prepare(`SELECT * FROM services WHERE id_service = ?`).get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Service introuvable' });
  const b = req.body;
  db.prepare(`UPDATE services SET nom_service=?, prix=?, description=? WHERE id_service=?`)
    .run(b.nom_service ?? existing.nom_service, b.prix ?? existing.prix, b.description ?? existing.description, req.params.id);
  res.json({ ok: true });
});

router.delete('/:id', requireRole('Administrateur'), (req, res) => {
  db.prepare(`DELETE FROM services WHERE id_service = ?`).run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
