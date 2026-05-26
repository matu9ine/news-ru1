const { escapeHtml } = require('../utils');
const { getAllSettings } = require('../settings');
const { db } = require('../db');

function renderHeader({ activeSlug = '', settings }) {
  const cats = db
    .prepare('SELECT name, slug FROM categories ORDER BY sort_order ASC, name ASC')
    .all();

  const today = new Date();
  const months = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
  const dateStr = `${today.getDate()} ${months[today.getMonth()]} ${today.getFullYear()}`;

  const siteName = escapeHtml(settings.site_name || 'Новости');
  const logoText = escapeHtml(settings.logo_text || siteName);
  const logoImg = settings.logo_image
    ? `<img src="${escapeHtml(settings.logo_image)}" alt="${siteName}" />`
    : `<span class="logo-text">${logoText}</span>`;

  return `
<header class="site-header" id="siteHeader">
  <div class="container header-inner">
    <a href="/" class="logo" aria-label="${siteName}">${logoImg}</a>
    <nav class="nav" aria-label="Главное меню">
      <button class="nav-burger" id="navBurger" aria-label="Меню" aria-expanded="false">
        <span></span><span></span><span></span>
      </button>
      <ul class="nav-list" id="navList">
        ${cats.map(c => `
          <li><a class="nav-link ${activeSlug === c.slug ? 'is-active' : ''}" href="/category/${escapeHtml(c.slug)}">${escapeHtml(c.name)}</a></li>
        `).join('')}
      </ul>
    </nav>
    <div class="header-right">
      <span class="header-date">${dateStr}</span>
      <button class="search-toggle" id="searchToggle" aria-label="Поиск">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
      </button>
    </div>
  </div>
  <div class="search-panel" id="searchPanel">
    <div class="container">
      <form class="search-form" action="/search" method="get" role="search">
        <input type="search" name="q" id="searchInput" placeholder="Поиск по новостям..." autocomplete="off" />
        <button type="submit">Найти</button>
      </form>
      <div class="search-live" id="searchLive" hidden></div>
    </div>
  </div>
</header>`;
}

function renderFooter({ settings }) {
  const siteName = escapeHtml(settings.site_name || 'Новости');
  const year = new Date().getFullYear();
  const socials = [];
  if (settings.social_vk) socials.push(['ВКонтакте', settings.social_vk]);
  if (settings.social_tg) socials.push(['Telegram', settings.social_tg]);
  if (settings.social_ok) socials.push(['Одноклассники', settings.social_ok]);
  if (settings.social_x) socials.push(['X', settings.social_x]);

  return `
<footer class="site-footer">
  <div class="container footer-inner">
    <div class="footer-col">
      <div class="footer-logo">${siteName}</div>
      <div class="footer-tagline">${escapeHtml(settings.site_tagline || '')}</div>
    </div>
    <div class="footer-col">
      <div class="footer-title">Соцсети</div>
      <ul class="footer-socials">
        ${socials.map(([n, u]) => `<li><a href="${escapeHtml(u)}" target="_blank" rel="noopener">${escapeHtml(n)}</a></li>`).join('')}
        ${socials.length === 0 ? '<li class="muted">Ещё не добавлены</li>' : ''}
      </ul>
    </div>
    <div class="footer-col">
      <div class="footer-title">Навигация</div>
      <ul class="footer-links">
        <li><a href="/">Главная</a></li>
        <li><a href="/search">Поиск</a></li>
        <li><a href="/admin">Админ</a></li>
      </ul>
    </div>
  </div>
  <div class="container footer-bottom">
    © ${year} ${siteName}
  </div>
</footer>`;
}

function layout({
  title,
  description = '',
  ogImage = '',
  canonical = '',
  activeSlug = '',
  body,
  extraHead = '',
  schema = '',
}) {
  const settings = getAllSettings();
  const siteName = settings.site_name || 'Новости';
  const fullTitle = title ? `${title} — ${siteName}` : siteName;
  const desc = description || settings.site_tagline || 'Новостной сайт';

  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${escapeHtml(fullTitle)}</title>
<meta name="description" content="${escapeHtml(desc)}"/>
${canonical ? `<link rel="canonical" href="${escapeHtml(canonical)}"/>` : ''}
<meta property="og:type" content="article"/>
<meta property="og:site_name" content="${escapeHtml(siteName)}"/>
<meta property="og:title" content="${escapeHtml(fullTitle)}"/>
<meta property="og:description" content="${escapeHtml(desc)}"/>
${ogImage ? `<meta property="og:image" content="${escapeHtml(ogImage)}"/>` : ''}
<meta name="twitter:card" content="summary_large_image"/>
<link rel="icon" type="image/svg+xml" href="/static/favicon.svg"/>
<link rel="stylesheet" href="/static/style.css"/>
${extraHead}
${schema ? `<script type="application/ld+json">${schema}</script>` : ''}
</head>
<body>
${renderHeader({ activeSlug, settings })}
<main class="site-main">
${body}
</main>
${renderFooter({ settings })}
<script src="/static/app.js" defer></script>
</body>
</html>`;
}

module.exports = { layout };
