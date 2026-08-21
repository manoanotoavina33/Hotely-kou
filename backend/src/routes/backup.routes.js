const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const db = require('../config/db');

router.get('/export', (req, res) => {
  try {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const backupName = `backup_${timestamp}.db`;
    const backupDir = path.join(db.getPath(), '..');
    const backupPath = path.join(backupDir, backupName);
    db.backup(backupPath);
    res.download(backupPath, backupName, (err) => {
      try { fs.unlinkSync(backupPath) } catch (e) {}
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Erreur lors de la sauvegarde' });
  }
});

router.post('/import', express.raw({ type: 'application/octet-stream', limit: '100mb' }), (req, res) => {
  try {
    const tempPath = db.getPath() + '.import';
    fs.writeFileSync(tempPath, req.body);
    db.restore(tempPath);
    try { fs.unlinkSync(tempPath) } catch (e) {}
    res.json({ ok: true, restart: true });
    setTimeout(() => process.exit(42), 200);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Erreur lors de l\'importation' });
  }
});

module.exports = router;
