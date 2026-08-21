const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth');

router.use(requireAuth);

// GET /api/chambres?statut=&id_type=
router.get('/', (req, res) => {
  const { statut, id_type } = req.query;
  let sql = `
    SELECT ch.*, t.libelle AS type_libelle, t.prix_nuit, t.capacite
    FROM chambres ch JOIN types_chambre t ON t.id_type = ch.id_type
    WHERE 1=1
  `;
  const params = [];
  if (statut) { sql += ` AND ch.statut = ?`; params.push(statut); }
  if (id_type) { sql += ` AND ch.id_type = ?`; params.push(id_type); }
  sql += ` ORDER BY ch.etage, ch.num_chambre`;
  res.json(db.prepare(sql).all(...params));
});

// GET /api/chambres/disponibles?date_arrivee=&date_depart=
router.get('/disponibles', (req, res) => {
  const { date_arrivee, date_depart } = req.query;
  if (!date_arrivee || !date_depart) {
    return res.status(400).json({ error: 'date_arrivee et date_depart requis' });
  }
  const rows = db.prepare(`
    SELECT ch.*, t.libelle AS type_libelle, t.prix_nuit, t.capacite
    FROM chambres ch
    JOIN types_chambre t ON t.id_type = ch.id_type
    WHERE ch.statut != 'Maintenance'
    AND ch.id_chambre NOT IN (
      SELECT r.id_chambre FROM reservations r
      WHERE r.statut NOT IN ('Annulée', 'CheckOut')
      AND date(r.date_arrivee) < date(?)
      AND date(r.date_depart) > date(?)
    )
    ORDER BY ch.etage, ch.num_chambre
  `).all(date_depart, date_arrivee);
  res.json(rows);
});

router.get('/:id', (req, res) => {
  const row = db.prepare(`
    SELECT ch.*, t.libelle AS type_libelle, t.prix_nuit, t.capacite
    FROM chambres ch JOIN types_chambre t ON t.id_type = ch.id_type
    WHERE ch.id_chambre = ?
  `).get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Chambre introuvable' });
  res.json(row);
});

router.post('/', requireRole('Administrateur'), (req, res) => {
  const { num_chambre, id_type, etage, statut, observation } = req.body;
  if (!num_chambre || !id_type) return res.status(400).json({ error: 'Numéro et type obligatoires' });
  try {
    const info = db.prepare(`
      INSERT INTO chambres (num_chambre, id_type, etage, statut, observation) VALUES (?, ?, ?, ?, ?)
    `).run(num_chambre, id_type, etage || 0, statut || 'Libre', observation || '');
    res.status(201).json({ id_chambre: info.lastInsertRowid });
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(409).json({ error: 'Ce numéro de chambre existe déjà' });
    res.status(500).json({ error: e.message });
  }
});

router.put('/:id', requireRole('Administrateur', 'Réceptionniste'), (req, res) => {
  const existing = db.prepare(`SELECT * FROM chambres WHERE id_chambre = ?`).get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Chambre introuvable' });
  const b = req.body;
  db.prepare(`
    UPDATE chambres SET num_chambre=?, id_type=?, etage=?, statut=?, observation=? WHERE id_chambre=?
  `).run(
    b.num_chambre ?? existing.num_chambre, b.id_type ?? existing.id_type, b.etage ?? existing.etage,
    b.statut ?? existing.statut, b.observation ?? existing.observation, req.params.id
  );
  res.json({ ok: true });
});

router.delete('/:id', requireRole('Administrateur'), (req, res) => {
  const usage = db.prepare(`SELECT COUNT(*) AS c FROM reservations WHERE id_chambre = ?`).get(req.params.id);
  if (usage.c > 0) return res.status(409).json({ error: 'Cette chambre a des réservations, suppression impossible' });
  db.prepare(`DELETE FROM chambres WHERE id_chambre = ?`).run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
