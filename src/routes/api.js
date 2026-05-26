const express = require('express');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const multer = require('multer');

const { db } = require('../db');
const { makeSlug, stripHtml } = require('../utils');
const { getAllSettings, setSettings } = require('../settings');
const { autopost } = require('../autopost');

const router = express.Router();

// ========== MULTER: uploads ==========
const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const base = Date.now() + '-' + Math.round(Math.random() * 1e6);
    cb(null, base + ext);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (/^image\//i.test(file.mimetype)) cb(null, true);
    else cb(new Error('Допустимы только изображения'));
  },
});

// ========== AUTH middleware ==========
function requireAuth(req, res, next) {
  if (req.session && req.session.admin) return next();
  return res.status(401).json({ error: 'Требуется авторизация' });
}

function requireOwner(req, res, next) {
  if (req.session?.admin?.role === 'owner') return next();
  return res.status(403).json({ error: 'Недостаточно прав' });
}

// ========== AUTH ==========
router.post('/auth/login', (req, res) => {
  const { login, password } = req.body || {};
  if (!login || !password) return res.status(400).json({ error: 'Введите логин и пароль' });

  const admin = db.prepare('SELECT * FROM admins WHERE login = ?').get(login);
  if (!admin) return res.status(401).json({ error: 'Неверный логин или пароль' });
  if (!bcrypt.compareSync(password, admin.password_hash))
    return res.status(401).json({ error: 'Неверный логин или пароль' });

  req.session.admin = { id: admin.id, login: admin.login, role: admin.role };
  res.json({ ok: true, admin: req.session.admin });
});

router.post('/auth/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

router.get('/auth/me', (req, res) => {
  res.json({ admin: req.session?.admin || null });
});

// ========== PUBLIC: news search / list (for live-search on site) ==========
router.get('/public/search', (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.json({ items: [] });
  const like = `%${q}%`;
  const items = db
    .prepare(
      `SELECT n.id, n.title, n.slug, n.excerpt, n.published_at, c.name AS category_name, c.slug AS category_slug
         FROM news n LEFT JOIN categories c ON c.id = n.category_id
        WHERE n.status = 'published' AND (n.title LIKE ? OR n.excerpt LIKE ? OR n.content LIKE ?)
        ORDER BY n.published_at DESC
        LIMIT 20`
    )
    .all(like, like, like);
  res.json({ items });
});

// ========== CATEGORIES ==========
router.get('/categories', (req, res) => {
  const rows = db
    .prepare('SELECT * FROM categories ORDER BY sort_order ASC, name ASC')
    .all();
  res.json({ items: rows });
});

router.post('/categories', requireAuth, (req, res) => {
  const { name, slug, sort_order } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Название обязательно' });
  const finalSlug = (slug && slug.trim()) || makeSlug(name) || `cat-${Date.now()}`;
  try {
    const info = db
      .prepare(
        'INSERT INTO categories (name, slug, sort_order) VALUES (?, ?, ?)'
      )
      .run(name.trim(), finalSlug, Number(sort_order) || 0);
    res.json({ ok: true, id: info.lastInsertRowid });
  } catch (e) {
    if (String(e).includes('UNIQUE'))
      return res.status(400).json({ error: 'Такой slug уже есть' });
    res.status(500).json({ error: e.message });
  }
});

router.put('/categories/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const { name, slug, sort_order } = req.body || {};
  const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Рубрика не найдена' });
  const finalSlug = (slug && slug.trim()) || existing.slug;
  try {
    db.prepare(
      'UPDATE categories SET name = ?, slug = ?, sort_order = ? WHERE id = ?'
    ).run(
      (name || existing.name).trim(),
      finalSlug,
      Number(sort_order ?? existing.sort_order) || 0,
      id
    );
    res.json({ ok: true });
  } catch (e) {
    if (String(e).includes('UNIQUE'))
      return res.status(400).json({ error: 'Такой slug уже есть' });
    res.status(500).json({ error: e.message });
  }
});

router.delete('/categories/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ========== NEWS ==========
router.get('/news', requireAuth, (req, res) => {
  const { status, category_id, q, page = 1, limit = 20 } = req.query;
  const where = [];
  const params = [];
  if (status) { where.push('n.status = ?'); params.push(status); }
  if (category_id) { where.push('n.category_id = ?'); params.push(Number(category_id)); }
  if (q) {
    where.push('(n.title LIKE ? OR n.excerpt LIKE ? OR n.content LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const pageNum = Math.max(1, Number(page));
  const lim = Math.min(100, Math.max(1, Number(limit)));
  const offset = (pageNum - 1) * lim;

  const items = db
    .prepare(
      `SELECT n.*, c.name AS category_name, c.slug AS category_slug, a.login AS author_login
         FROM news n
         LEFT JOIN categories c ON c.id = n.category_id
         LEFT JOIN admins a ON a.id = n.author_id
         ${whereSql}
         ORDER BY COALESCE(n.published_at, n.created_at) DESC
         LIMIT ? OFFSET ?`
    )
    .all(...params, lim, offset);

  const total = db
    .prepare(`SELECT COUNT(*) AS c FROM news n ${whereSql}`)
    .get(...params).c;

  res.json({ items, total, page: pageNum, limit: lim });
});

router.get('/news/:id', requireAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM news WHERE id = ?').get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: 'Новость не найдена' });
  res.json(row);
});

function ensureUniqueSlug(base, excludeId = null) {
  let slug = base || `news-${Date.now()}`;
  let i = 2;
  while (true) {
    const row = excludeId
      ? db.prepare('SELECT id FROM news WHERE slug = ? AND id != ?').get(slug, excludeId)
      : db.prepare('SELECT id FROM news WHERE slug = ?').get(slug);
    if (!row) return slug;
    slug = `${base}-${i++}`;
  }
}

router.post('/news', requireAuth, async (req, res) => {
  const {
    title, slug, excerpt, content, cover_image,
    category_id, status, is_breaking, published_at,
  } = req.body || {};
  if (!title || !title.trim()) return res.status(400).json({ error: 'Заголовок обязателен' });

  const baseSlug = (slug && slug.trim()) || makeSlug(title);
  const finalSlug = ensureUniqueSlug(baseSlug);

  const finalExcerpt = (excerpt && excerpt.trim()) ||
    stripHtml(content || '').slice(0, 200);

  const now = new Date().toISOString();
  const pubAt = status === 'published'
    ? (published_at || now)
    : (published_at || null);

  const info = db
    .prepare(
      `INSERT INTO news (title, slug, excerpt, content, cover_image, category_id, author_id,
                         status, is_breaking, published_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      title.trim(),
      finalSlug,
      finalExcerpt,
      content || '',
      cover_image || '',
      category_id ? Number(category_id) : null,
      req.session.admin.id,
      status === 'published' ? 'published' : 'draft',
      is_breaking ? 1 : 0,
      pubAt,
      now,
      now
    );

  const created = db.prepare('SELECT * FROM news WHERE id = ?').get(info.lastInsertRowid);

  // autopost on publish
  let autopostResult = null;
  if (created.status === 'published') {
    const siteUrl = process.env.SITE_URL || `${req.protocol}://${req.get('host')}`;
    try {
      autopostResult = await autopost(created, siteUrl);
    } catch (e) {
      autopostResult = { error: e.message };
    }
  }

  res.json({ ok: true, id: created.id, autopost: autopostResult });
});

router.put('/news/:id', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM news WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Новость не найдена' });

  const {
    title, slug, excerpt, content, cover_image,
    category_id, status, is_breaking, published_at,
  } = req.body || {};

  const newTitle = (title ?? existing.title).trim();
  const baseSlug = (slug && slug.trim()) || existing.slug || makeSlug(newTitle);
  const finalSlug = ensureUniqueSlug(baseSlug, id);

  const newContent = content ?? existing.content;
  const finalExcerpt =
    (excerpt && excerpt.trim()) ||
    existing.excerpt ||
    stripHtml(newContent || '').slice(0, 200);

  const newStatus = status || existing.status;
  const wasPublished = existing.status === 'published';
  const nowPublished = newStatus === 'published';

  const now = new Date().toISOString();
  const pubAt = nowPublished
    ? (published_at || existing.published_at || now)
    : (published_at ?? existing.published_at);

  db.prepare(
    `UPDATE news SET title = ?, slug = ?, excerpt = ?, content = ?, cover_image = ?,
                     category_id = ?, status = ?, is_breaking = ?, published_at = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    newTitle,
    finalSlug,
    finalExcerpt,
    newContent,
    cover_image ?? existing.cover_image,
    category_id !== undefined ? (category_id ? Number(category_id) : null) : existing.category_id,
    newStatus,
    is_breaking !== undefined ? (is_breaking ? 1 : 0) : existing.is_breaking,
    pubAt,
    now,
    id
  );

  let autopostResult = null;
  // autopost if transitioning draft -> published
  if (!wasPublished && nowPublished) {
    const updated = db.prepare('SELECT * FROM news WHERE id = ?').get(id);
    const siteUrl = process.env.SITE_URL || `${req.protocol}://${req.get('host')}`;
    try {
      autopostResult = await autopost(updated, siteUrl);
    } catch (e) {
      autopostResult = { error: e.message };
    }
  }

  res.json({ ok: true, autopost: autopostResult });
});

router.delete('/news/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM news WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ========== UPLOADS ==========
router.post('/upload', requireAuth, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Файл не получен' });
  res.json({ ok: true, url: '/uploads/' + req.file.filename });
});

// ========== SETTINGS ==========
router.get('/settings', requireAuth, (req, res) => {
  res.json(getAllSettings());
});

router.put('/settings', requireAuth, (req, res) => {
  const allowed = [
    'site_name', 'site_tagline', 'logo_text', 'logo_image',
    'social_vk', 'social_tg', 'social_ok', 'social_x',
    'vk_access_token', 'vk_group_id',
    'tg_bot_token', 'tg_chat_id',
    'autopost_enabled',
  ];
  const payload = {};
  for (const k of allowed) {
    if (k in (req.body || {})) payload[k] = String(req.body[k] ?? '');
  }
  setSettings(payload);
  res.json({ ok: true, settings: getAllSettings() });
});

// ========== ADMINS ==========
router.get('/admins', requireAuth, requireOwner, (req, res) => {
  const rows = db
    .prepare('SELECT id, login, role, created_at FROM admins ORDER BY id ASC')
    .all();
  res.json({ items: rows });
});

router.post('/admins', requireAuth, requireOwner, (req, res) => {
  const { login, password, role } = req.body || {};
  if (!login || !password)
    return res.status(400).json({ error: 'Логин и пароль обязательны' });
  const hash = bcrypt.hashSync(password, 10);
  try {
    const info = db
      .prepare(
        'INSERT INTO admins (login, password_hash, role) VALUES (?, ?, ?)'
      )
      .run(login.trim(), hash, role === 'owner' ? 'owner' : 'editor');
    res.json({ ok: true, id: info.lastInsertRowid });
  } catch (e) {
    if (String(e).includes('UNIQUE'))
      return res.status(400).json({ error: 'Такой логин уже используется' });
    res.status(500).json({ error: e.message });
  }
});

router.put('/admins/:id', requireAuth, requireOwner, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM admins WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Администратор не найден' });
  const { login, password, role } = req.body || {};

  const fields = [];
  const params = [];
  if (login && login.trim()) { fields.push('login = ?'); params.push(login.trim()); }
  if (password) { fields.push('password_hash = ?'); params.push(bcrypt.hashSync(password, 10)); }
  if (role) { fields.push('role = ?'); params.push(role === 'owner' ? 'owner' : 'editor'); }
  if (!fields.length) return res.json({ ok: true });
  params.push(id);
  try {
    db.prepare(`UPDATE admins SET ${fields.join(', ')} WHERE id = ?`).run(...params);
    res.json({ ok: true });
  } catch (e) {
    if (String(e).includes('UNIQUE'))
      return res.status(400).json({ error: 'Такой логин уже используется' });
    res.status(500).json({ error: e.message });
  }
});

router.delete('/admins/:id', requireAuth, requireOwner, (req, res) => {
  const id = Number(req.params.id);
  if (id === req.session.admin.id)
    return res.status(400).json({ error: 'Нельзя удалить самого себя' });
  const ownersLeft = db
    .prepare("SELECT COUNT(*) AS c FROM admins WHERE role = 'owner' AND id != ?")
    .get(id).c;
  const victim = db.prepare('SELECT role FROM admins WHERE id = ?').get(id);
  if (victim && victim.role === 'owner' && ownersLeft === 0)
    return res.status(400).json({ error: 'Должен остаться хотя бы один владелец' });
  db.prepare('DELETE FROM admins WHERE id = ?').run(id);
  res.json({ ok: true });
});

module.exports = router;
