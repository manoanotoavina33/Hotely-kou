const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', (req, res) => {
  res.json(db.prepare(`SELECT * FROM types_chambre ORDER BY prix_nuit`).all());
});

router.post('/', requireRole('Administrateur'), (req, res) => {
  const { libelle, capacite, prix_nuit, description } = req.body;
  if (!libelle) return res.status(400).json({ error: 'Libellé obligatoire' });
  const info = db.prepare(`
    INSERT INTO types_chambre (libelle, capacite, prix_nuit, description) VALUES (?, ?, ?, ?)
  `).run(libelle, capacite || 1, prix_nuit || 0, description || '');
  res.status(201).json({ id_type: info.lastInsertRowid });
});

router.put('/:id', requireRole('Administrateur'), (req, res) => {
  const existing = db.prepare(`SELECT * FROM types_chambre WHERE id_type = ?`).get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Type introuvable' });
  const b = req.body;
  db.prepare(`
    UPDATE types_chambre SET libelle=?, capacite=?, prix_nuit=?, description=? WHERE id_type=?
  `).run(b.libelle ?? existing.libelle, b.capacite ?? existing.capacite, b.prix_nuit ?? existing.prix_nuit, b.description ?? existing.description, req.params.id);
  res.json({ ok: true });
});

router.delete('/:id', requireRole('Administrateur'), (req, res) => {
  const usage = db.prepare(`SELECT COUNT(*) AS c FROM chambres WHERE id_type = ?`).get(req.params.id);
  if (usage.c > 0) return res.status(409).json({ error: 'Des chambres utilisent ce type' });
  db.prepare(`DELETE FROM types_chambre WHERE id_type = ?`).run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
