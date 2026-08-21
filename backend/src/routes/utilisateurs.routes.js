const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth');

router.use(requireAuth);

// GET /api/utilisateurs
router.get('/', requireRole('Administrateur'), (req, res) => {
  const rows = db.prepare(`
    SELECT id_utilisateur, nom, prenom, nom_utilisateur, role, telephone, actif, date_creation
    FROM utilisateurs ORDER BY nom, prenom
  `).all();
  res.json(rows);
});

// GET /api/utilisateurs/:id
router.get('/:id', requireRole('Administrateur'), (req, res) => {
  const row = db.prepare(`
    SELECT id_utilisateur, nom, prenom, nom_utilisateur, role, telephone, actif FROM utilisateurs WHERE id_utilisateur = ?
  `).get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Utilisateur introuvable' });
  res.json(row);
});

// POST /api/utilisateurs
router.post('/', requireRole('Administrateur'), (req, res) => {
  const { nom, prenom, nom_utilisateur, mot_de_passe, role, telephone, actif } = req.body;
  if (!nom || !prenom || !nom_utilisateur || !mot_de_passe || !role) {
    return res.status(400).json({ error: 'Champs obligatoires manquants' });
  }
  try {
    const info = db.prepare(`
      INSERT INTO utilisateurs (nom, prenom, nom_utilisateur, mot_de_passe, role, telephone, actif)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(nom, prenom, nom_utilisateur, mot_de_passe, role, telephone || '', actif === undefined ? 1 : (actif ? 1 : 0));
    res.status(201).json({ id_utilisateur: info.lastInsertRowid });
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) {
      return res.status(409).json({ error: "Ce nom d'utilisateur existe déjà" });
    }
    res.status(500).json({ error: e.message });
  }
});

// PUT /api/utilisateurs/:id
router.put('/:id', requireRole('Administrateur'), (req, res) => {
  const { nom, prenom, nom_utilisateur, mot_de_passe, role, telephone, actif } = req.body;
  const existing = db.prepare(`SELECT * FROM utilisateurs WHERE id_utilisateur = ?`).get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Utilisateur introuvable' });

  try {
    db.prepare(`
      UPDATE utilisateurs SET nom=?, prenom=?, nom_utilisateur=?, mot_de_passe=?, role=?, telephone=?, actif=?
      WHERE id_utilisateur=?
    `).run(
      nom ?? existing.nom,
      prenom ?? existing.prenom,
      nom_utilisateur ?? existing.nom_utilisateur,
      mot_de_passe || existing.mot_de_passe,
      role ?? existing.role,
      telephone ?? existing.telephone,
      actif === undefined ? existing.actif : (actif ? 1 : 0),
      req.params.id
    );
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// DELETE /api/utilisateurs/:id
router.delete('/:id', requireRole('Administrateur'), (req, res) => {
  if (Number(req.params.id) === req.user.id) {
    return res.status(400).json({ error: 'Impossible de supprimer votre propre compte' });
  }
  db.prepare(`DELETE FROM utilisateurs WHERE id_utilisateur = ?`).run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
