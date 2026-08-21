const express = require('express');
const cors = require('cors');

require('./src/db/init'); // initialise le schéma + seed si besoin

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

app.use('/api/auth', require('./src/routes/auth.routes'));
app.use('/api/utilisateurs', require('./src/routes/utilisateurs.routes'));
app.use('/api/parametres', require('./src/routes/parametres.routes'));
app.use('/api/clients', require('./src/routes/clients.routes'));
app.use('/api/types-chambre', require('./src/routes/typesChambre.routes'));
app.use('/api/chambres', require('./src/routes/chambres.routes'));
app.use('/api/services', require('./src/routes/services.routes'));
app.use('/api/reservations', require('./src/routes/reservations.routes'));
app.use('/api/paiements', require('./src/routes/paiements.routes'));
app.use('/api/factures', require('./src/routes/factures.routes'));
app.use('/api/dashboard', require('./src/routes/dashboard.routes'));
app.use('/api/backup', require('./src/routes/backup.routes'));

let dataVersion = 0;

const _res = require('express').response;
const _origJson = _res.json;
_res.json = function (body) {
  if (
    this.req?.method &&
    !['GET', 'HEAD'].includes(this.req.method) &&
    this.statusCode >= 200 &&
    this.statusCode < 300
  ) {
    dataVersion++;
  }
  return _origJson.call(this, body);
};

app.get('/api/sync/version', (req, res) => {
  res.json({ version: dataVersion });
});

app.get('/api/health', (req, res) => res.json({ ok: true }));

// Gestion d'erreurs générique
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'Erreur serveur interne' });
});

const PORT = process.env.PORT || 4000;
const server = app.listen(PORT, () => {
  console.log(`✔ Serveur Hôtel démarré sur http://localhost:${PORT}`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.log(`ℹ Le port ${PORT} est déjà utilisé. Un serveur est déjà en cours d'exécution.`);
  } else {
    console.error('Erreur serveur:', err);
  }
});

