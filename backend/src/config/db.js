const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', '..', 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'hotel.db');
const rawDb = new DatabaseSync(DB_PATH);

// Configuration pragmas pour SQLite natif
try { rawDb.exec('PRAGMA journal_mode = WAL;'); } catch (e) {}
try { rawDb.exec('PRAGMA foreign_keys = ON;'); } catch (e) {}

// Wrapper d'émulation d'API compatible better-sqlite3
const db = {
  exec(sql) {
    return rawDb.exec(sql);
  },
  pragma(sql) {
    try {
      return rawDb.exec(`PRAGMA ${sql};`);
    } catch (e) {
      return null;
    }
  },
  prepare(sql) {
    const stmt = rawDb.prepare(sql);
    return {
      get(...params) {
        return stmt.get(...params);
      },
      all(...params) {
        return stmt.all(...params);
      },
      run(...params) {
        const result = stmt.run(...params);
        return {
          changes: result.changes ?? 0,
          lastInsertRowid: result.lastInsertRowid ?? 0
        };
      }
    };
  },
  transaction(fn) {
    return (...args) => {
      rawDb.exec('BEGIN TRANSACTION;');
      try {
        const res = fn(...args);
        rawDb.exec('COMMIT;');
        return res;
      } catch (err) {
        rawDb.exec('ROLLBACK;');
        throw err;
      }
    };
  },
  backup(targetPath) {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    try { rawDb.exec('PRAGMA wal_checkpoint(TRUNCATE);') } catch (e) {}
    fs.copyFileSync(DB_PATH, targetPath);
    return targetPath;
  },
  restore(sourcePath) {
    if (!fs.existsSync(sourcePath)) throw new Error('Fichier de sauvegarde introuvable');
    try { rawDb.close() } catch (e) {}
    fs.copyFileSync(sourcePath, DB_PATH);
    try { fs.unlinkSync(DB_PATH + '-wal') } catch (e) {}
    try { fs.unlinkSync(DB_PATH + '-shm') } catch (e) {}
    return DB_PATH;
  },
  getPath() {
    return DB_PATH;
  }
};

module.exports = db;

