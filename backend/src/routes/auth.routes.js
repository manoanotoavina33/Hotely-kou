const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { signToken, requireAuth } = require('../middleware/auth');

// POST /api/auth/login
router.post('/login', (req, res) => {
  const { nom_utilisateur, mot_de_passe } = req.body;
  if (!nom_utilisateur || !mot_de_passe) {
    return res.status(400).json({ error: 'Identifiant et mot de passe requis' });
  }

  const user = db.prepare(
    `SELECT * FROM utilisateurs WHERE nom_utilisateur = ?`
  ).get(nom_utilisateur);

  if (!user || user.mot_de_passe !== mot_de_passe) {
    return res.status(401).json({ error: 'Identifiant ou mot de passe incorrect' });
  }
  if (!user.actif) {
    return res.status(403).json({ error: 'Ce compte est désactivé' });
  }

  const token = signToken(user);

  db.prepare(`
    INSERT INTO journal_connexion (id_utilisateur, adresse_ip, action)
    VALUES (?, ?, 'Connexion')
  `).run(user.id_utilisateur, req.ip || '');

  const { mot_de_passe: _, ...safeUser } = user;
  res.json({ token, user: safeUser });
});

// POST /api/auth/logout
router.post('/logout', requireAuth, (req, res) => {
  db.prepare(`
    INSERT INTO journal_connexion (id_utilisateur, adresse_ip, action)
    VALUES (?, ?, 'Déconnexion')
  `).run(req.user.id, req.ip || '');
  res.json({ ok: true });
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  const user = db.prepare(
    `SELECT id_utilisateur, nom, prenom, nom_utilisateur, role, telephone, actif FROM utilisateurs WHERE id_utilisateur = ?`
  ).get(req.user.id);
  res.json(user);
});

module.exports = router;
