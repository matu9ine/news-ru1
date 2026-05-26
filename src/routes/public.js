const express = require('express');
const { db } = require('../db');
const { escapeHtml, formatDateRu, stripHtml } = require('../utils');
const { getAllSettings } = require('../settings');
const { layout } = require('../views/layout');

const router = express.Router();

// ---------- helpers ----------
function getPublishedNews({ where = [], params = [], limit = 20, offset = 0 } = {}) {
  const clause = ['n.status = ?', ...where];
  const allParams = ['published', ...params];
  const sql = `
    SELECT n.id, n.title, n.slug, n.excerpt, n.cover_image, n.is_breaking,
           n.published_at, c.name AS category_name, c.slug AS category_slug
      FROM news n
      LEFT JOIN categories c ON c.id = n.category_id
     WHERE ${clause.join(' AND ')}
     ORDER BY n.published_at DESC
     LIMIT ? OFFSET ?`;
  return db.prepare(sql).all(...allParams, limit, offset);
}

function renderFeedItem(n) {
  return `
  <article class="feed-item">
    <a class="feed-link" href="/news/${escapeHtml(n.slug)}">
      ${n.cover_image ? `<div class="feed-thumb"><img loading="lazy" src="${escapeHtml(n.cover_image)}" alt=""/></div>` : ''}
      <div class="feed-body">
        <h3 class="feed-title">${escapeHtml(n.title)}</h3>
        <p class="feed-excerpt">${escapeHtml(n.excerpt || '')}</p>
        <div class="feed-meta">
          ${n.category_name ? `<span class="feed-cat">${escapeHtml(n.category_name)}</span>` : ''}
          <time>${escapeHtml(formatDateRu(n.published_at))}</time>
        </div>
      </div>
    </a>
  </article>`;
}

// ---------- HOMEPAGE ----------
router.get('/', (req, res) => {
  const breaking = db
    .prepare(
      `SELECT title, slug FROM news WHERE status='published' AND is_breaking=1 ORDER BY published_at DESC LIMIT 5`
    )
    .all();

  const items = getPublishedNews({ limit: 20 });
  const hero = items[0];
  const rest = items.slice(1);

  const popular = db
    .prepare(
      `SELECT title, slug, views FROM news WHERE status='published' ORDER BY views DESC, published_at DESC LIMIT 5`
    )
    .all();

  const cats = db
    .prepare('SELECT * FROM categories ORDER BY sort_order ASC, name ASC')
    .all();

  const catBlocks = cats.map((c) => {
    const news = db
      .prepare(
        `SELECT title, slug, published_at FROM news
         WHERE status='published' AND category_id = ? ORDER BY published_at DESC LIMIT 3`
      )
      .all(c.id);
    if (news.length === 0) return '';
    return `
    <section class="cat-card">
      <div class="cat-card-head">
        <h3><a href="/category/${escapeHtml(c.slug)}">${escapeHtml(c.name)}</a></h3>
      </div>
      <ul class="cat-card-list">
        ${news.map(n => `
          <li>
            <a href="/news/${escapeHtml(n.slug)}">${escapeHtml(n.title)}</a>
            <time>${escapeHtml(formatDateRu(n.published_at))}</time>
          </li>
        `).join('')}
      </ul>
    </section>`;
  }).join('');

  const breakingBar = breaking.length
    ? `<div class="breaking-bar"><div class="container breaking-inner">
        <span class="breaking-label">Срочно</span>
        <div class="breaking-track">
          ${breaking.map(b => `<a href="/news/${escapeHtml(b.slug)}">${escapeHtml(b.title)}</a>`).join('<span class="dot">•</span>')}
        </div>
      </div></div>`
    : '';

  const heroBlock = hero
    ? `
    <section class="hero">
      <a class="hero-link" href="/news/${escapeHtml(hero.slug)}">
        <div class="hero-media">
          ${hero.cover_image
            ? `<img src="${escapeHtml(hero.cover_image)}" alt="${escapeHtml(hero.title)}"/>`
            : `<div class="hero-placeholder"></div>`}
        </div>
        <div class="hero-body">
          ${hero.category_name ? `<span class="hero-cat">${escapeHtml(hero.category_name)}</span>` : ''}
          <h1 class="hero-title">${escapeHtml(hero.title)}</h1>
          <p class="hero-excerpt">${escapeHtml(hero.excerpt || '')}</p>
          <time class="hero-date">${escapeHtml(formatDateRu(hero.published_at))}</time>
        </div>
      </a>
    </section>`
    : `<section class="empty-state"><h1>Пока нет новостей</h1><p>Скоро здесь появятся публикации.</p></section>`;

  const body = `
  ${breakingBar}
  <div class="container home-layout">
    <div class="home-main">
      ${heroBlock}
      <section class="feed">
        <h2 class="section-title">Лента новостей</h2>
        <div class="feed-list">
          ${rest.map(renderFeedItem).join('') || '<p class="muted">Здесь скоро появятся новые материалы.</p>'}
        </div>
      </section>
      ${catBlocks ? `<section class="cat-cards"><h2 class="section-title">По рубрикам</h2><div class="cat-cards-grid">${catBlocks}</div></section>` : ''}
    </div>
    <aside class="home-aside">
      <section class="popular">
        <h2 class="section-title">Популярное</h2>
        <ol class="popular-list">
          ${popular.map(p => `<li><a href="/news/${escapeHtml(p.slug)}">${escapeHtml(p.title)}</a></li>`).join('') || '<li class="muted">Пока пусто</li>'}
        </ol>
      </section>
    </aside>
  </div>`;

  res.send(layout({ title: '', body }));
});

// ---------- CATEGORY ----------
router.get('/category/:slug', (req, res) => {
  const cat = db.prepare('SELECT * FROM categories WHERE slug = ?').get(req.params.slug);
  if (!cat) return res.status(404).send('Рубрика не найдена');

  const items = getPublishedNews({
    where: ['n.category_id = ?'],
    params: [cat.id],
    limit: 50,
  });

  const body = `
  <div class="container">
    <header class="page-header">
      <h1>${escapeHtml(cat.name)}</h1>
      <p class="muted">Все материалы рубрики</p>
    </header>
    <section class="feed">
      <div class="feed-list">
        ${items.map(renderFeedItem).join('') || '<p class="muted">В рубрике пока нет публикаций.</p>'}
      </div>
    </section>
  </div>`;

  res.send(layout({ title: cat.name, activeSlug: cat.slug, body }));
});

// ---------- NEWS PAGE ----------
router.get('/news/:slug', (req, res) => {
  const n = db
    .prepare(
      `SELECT n.*, c.name AS category_name, c.slug AS category_slug
       FROM news n LEFT JOIN categories c ON c.id = n.category_id
       WHERE n.slug = ? AND n.status = 'published'`
    )
    .get(req.params.slug);
  if (!n) return res.status(404).send('Новость не найдена');

  // views++
  db.prepare('UPDATE news SET views = views + 1 WHERE id = ?').run(n.id);

  // related
  const related = n.category_id
    ? db.prepare(
        `SELECT title, slug, published_at FROM news
         WHERE status='published' AND category_id = ? AND id != ?
         ORDER BY published_at DESC LIMIT 5`
      ).all(n.category_id, n.id)
    : [];

  const settings = getAllSettings();
  const siteUrl = process.env.SITE_URL || `${req.protocol}://${req.get('host')}`;
  const canonical = `${siteUrl}/news/${n.slug}`;
  const ogImage = n.cover_image
    ? (n.cover_image.startsWith('http') ? n.cover_image : siteUrl + n.cover_image)
    : '';

  const schema = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: n.title,
    description: n.excerpt || stripHtml(n.content).slice(0, 160),
    datePublished: n.published_at,
    dateModified: n.updated_at,
    image: ogImage || undefined,
    articleSection: n.category_name || undefined,
    mainEntityOfPage: canonical,
    publisher: {
      '@type': 'Organization',
      name: settings.site_name || 'Новости',
    },
  });

  const body = `
  <div class="container article-container">
    <a href="javascript:history.back()" class="back-link">← Назад</a>
    <article class="article">
      <header class="article-head">
        ${n.category_name ? `<a href="/category/${escapeHtml(n.category_slug)}" class="article-cat">${escapeHtml(n.category_name)}</a>` : ''}
        <h1 class="article-title">${escapeHtml(n.title)}</h1>
        <div class="article-meta">
          <time>${escapeHtml(formatDateRu(n.published_at))}</time>
        </div>
      </header>
      ${n.cover_image ? `<figure class="article-cover"><img src="${escapeHtml(n.cover_image)}" alt="${escapeHtml(n.title)}"/></figure>` : ''}
      <div class="article-body">${n.content || ''}</div>
    </article>

    ${related.length ? `
    <section class="related">
      <h2 class="section-title">Читайте также</h2>
      <ul class="related-list">
        ${related.map(r => `
          <li><a href="/news/${escapeHtml(r.slug)}">${escapeHtml(r.title)}</a>
          <time>${escapeHtml(formatDateRu(r.published_at))}</time></li>`).join('')}
      </ul>
    </section>` : ''}
  </div>`;

  res.send(
    layout({
      title: n.title,
      description: n.excerpt || stripHtml(n.content).slice(0, 160),
      ogImage,
      canonical,
      activeSlug: n.category_slug || '',
      body,
      schema,
    })
  );
});

// ---------- SEARCH ----------
router.get('/search', (req, res) => {
  const q = String(req.query.q || '').trim();
  let items = [];
  if (q) {
    const like = `%${q}%`;
    items = db
      .prepare(
        `SELECT n.title, n.slug, n.excerpt, n.cover_image, n.published_at,
                c.name AS category_name, c.slug AS category_slug
           FROM news n LEFT JOIN categories c ON c.id = n.category_id
          WHERE n.status = 'published'
            AND (n.title LIKE ? OR n.excerpt LIKE ? OR n.content LIKE ?)
          ORDER BY n.published_at DESC
          LIMIT 100`
      )
      .all(like, like, like);
  }

  const body = `
  <div class="container">
    <header class="page-header">
      <h1>Поиск</h1>
    </header>
    <form class="search-form search-form-inline" action="/search" method="get" role="search">
      <input type="search" name="q" value="${escapeHtml(q)}" placeholder="Что ищем?" autofocus/>
      <button type="submit">Найти</button>
    </form>
    ${q ? `<p class="muted">Результаты по запросу «${escapeHtml(q)}»: ${items.length}</p>` : ''}
    <section class="feed">
      <div class="feed-list">
        ${items.map(renderFeedItem).join('') || (q ? '<p class="muted">Ничего не найдено.</p>' : '')}
      </div>
    </section>
  </div>`;

  res.send(layout({ title: q ? `Поиск: ${q}` : 'Поиск', body }));
});

// ---------- robots / sitemap ----------
router.get('/robots.txt', (req, res) => {
  const siteUrl = process.env.SITE_URL || `${req.protocol}://${req.get('host')}`;
  res.type('text/plain').send(
    `User-agent: *
Allow: /
Disallow: /admin
Disallow: /api
Sitemap: ${siteUrl}/sitemap.xml
`
  );
});

router.get('/sitemap.xml', (req, res) => {
  const siteUrl = process.env.SITE_URL || `${req.protocol}://${req.get('host')}`;
  const cats = db.prepare('SELECT slug FROM categories').all();
  const news = db
    .prepare("SELECT slug, updated_at FROM news WHERE status='published'")
    .all();

  const urls = [
    { loc: `${siteUrl}/`, priority: '1.0' },
    ...cats.map(c => ({ loc: `${siteUrl}/category/${c.slug}`, priority: '0.8' })),
    ...news.map(n => ({
      loc: `${siteUrl}/news/${n.slug}`,
      lastmod: n.updated_at,
      priority: '0.7',
    })),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url>
    <loc>${u.loc}</loc>
    ${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}
    <priority>${u.priority}</priority>
  </url>`).join('\n')}
</urlset>`;
  res.type('application/xml').send(xml);
});

module.exports = router;
