const jwt = require('jsonwebtoken');

const SECRET = 'hotel-local-secret-key-2026'; // application locale, pas d'exposition réseau

function signToken(user) {
  return jwt.sign(
    { id: user.id_utilisateur, nom_utilisateur: user.nom_utilisateur, role: user.role, nom: user.nom, prenom: user.prenom },
    SECRET,
    { expiresIn: '12h' }
  );
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Non authentifié' });
  try {
    req.user = jwt.verify(token, SECRET);
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Session invalide ou expirée' });
  }
}

/** Restreint l'accès à certains rôles. Usage: requireRole('Administrateur') */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Non authentifié' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Accès refusé pour ce rôle' });
    }
    next();
  };
}

module.exports = { signToken, requireAuth, requireRole, SECRET };
