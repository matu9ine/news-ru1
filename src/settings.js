const { db } = require('./db');

function getAllSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const out = {};
  rows.forEach((r) => (out[r.key] = r.value));
  return out;
}

function getSetting(key) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : '';
}

function setSetting(key, value) {
  const exists = db
    .prepare('SELECT 1 FROM settings WHERE key = ?')
    .get(key);
  if (exists) {
    db.prepare('UPDATE settings SET value = ? WHERE key = ?').run(
      value ?? '',
      key
    );
  } else {
    db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run(
      key,
      value ?? ''
    );
  }
}

function setSettings(obj) {
  const trx = db.transaction((entries) => {
    for (const [k, v] of entries) setSetting(k, v);
  });
  trx(Object.entries(obj));
}

module.exports = { getAllSettings, getSetting, setSetting, setSettings };
