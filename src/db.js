const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');

const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const dbPath = path.join(DATA_DIR, 'news.sqlite');
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      login TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'editor',  -- 'owner' | 'editor'
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      sort_order INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS news (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      excerpt TEXT DEFAULT '',
      content TEXT DEFAULT '',
      cover_image TEXT DEFAULT '',
      category_id INTEGER,
      author_id INTEGER,
      status TEXT NOT NULL DEFAULT 'draft',   -- 'draft' | 'published'
      is_breaking INTEGER NOT NULL DEFAULT 0, -- срочная новость
      views INTEGER NOT NULL DEFAULT 0,
      published_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
      FOREIGN KEY (author_id)   REFERENCES admins(id)     ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_news_status_pub ON news(status, published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_news_category   ON news(category_id);

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
  `);

  // default settings
  const defaults = {
    site_name: 'Цифровая редакция',
    site_tagline: 'Новости без лишнего',
    logo_text: 'ЦР',
    logo_image: '',
    social_vk: '',
    social_tg: '',
    social_ok: '',
    social_x: '',
    vk_access_token: '',
    vk_group_id: '',
    tg_bot_token: '',
    tg_chat_id: '',
    autopost_enabled: '1',
  };
  const getS = db.prepare('SELECT value FROM settings WHERE key = ?');
  const setS = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(defaults)) {
    if (!getS.get(k)) setS.run(k, v);
  }

  // default categories (only if no categories)
  const catCount = db.prepare('SELECT COUNT(*) AS c FROM categories').get().c;
  if (catCount === 0) {
    const insertCat = db.prepare(
      'INSERT INTO categories (name, slug, sort_order) VALUES (?, ?, ?)'
    );
    const defaultCats = [
      ['Политика', 'politika', 1],
      ['Общество', 'obshestvo', 2],
      ['Технологии', 'tech', 3],
      ['Экономика', 'economy', 4],
      ['Мир', 'world', 5],
    ];
    defaultCats.forEach((c) => insertCat.run(...c));
  }

  // seed admin if no admins
  const adminCount = db.prepare('SELECT COUNT(*) AS c FROM admins').get().c;
  if (adminCount === 0) {
    const login = process.env.INITIAL_ADMIN_LOGIN || 'admin';
    const password = process.env.INITIAL_ADMIN_PASSWORD || 'admin123';
    const hash = bcrypt.hashSync(password, 10);
    db.prepare(
      'INSERT INTO admins (login, password_hash, role) VALUES (?, ?, ?)'
    ).run(login, hash, 'owner');
    console.log(
      `[db] Created initial admin: login="${login}" password="${password}" (change it in admin panel!)`
    );
  }
}

module.exports = { db, initDb };
