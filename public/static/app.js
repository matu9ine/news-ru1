// Публичный JS: бургер, раскрывающийся поиск, live search
(function () {
  // burger
  const burger = document.getElementById('navBurger');
  const navList = document.getElementById('navList');
  if (burger && navList) {
    burger.addEventListener('click', () => {
      const open = navList.classList.toggle('is-open');
      burger.setAttribute('aria-expanded', String(open));
    });
  }

  // search toggle
  const toggle = document.getElementById('searchToggle');
  const panel = document.getElementById('searchPanel');
  const input = document.getElementById('searchInput');
  const live = document.getElementById('searchLive');
  if (toggle && panel) {
    toggle.addEventListener('click', () => {
      const open = panel.classList.toggle('is-open');
      if (open && input) setTimeout(() => input.focus(), 80);
      if (!open && live) { live.hidden = true; live.innerHTML = ''; }
    });
  }

  // live search
  let lastReq = 0;
  if (input && live) {
    const handler = debounce(async () => {
      const q = input.value.trim();
      if (!q) { live.hidden = true; live.innerHTML = ''; return; }
      const reqId = ++lastReq;
      try {
        const resp = await fetch('/api/public/search?q=' + encodeURIComponent(q));
        if (!resp.ok) return;
        const data = await resp.json();
        if (reqId !== lastReq) return;
        const items = data.items || [];
        if (items.length === 0) {
          live.hidden = false;
          live.innerHTML = '<div class="search-live-empty">Ничего не найдено</div>';
          return;
        }
        live.hidden = false;
        live.innerHTML = items.slice(0, 8).map(n => {
          const cat = n.category_name ? ` · ${escapeHtml(n.category_name)}` : '';
          return `<a href="/news/${escapeHtml(n.slug)}"><strong>${escapeHtml(n.title)}</strong><span class="muted" style="display:block;font-size:12px;margin-top:2px">${cat}</span></a>`;
        }).join('');
      } catch (_) {}
    }, 200);
    input.addEventListener('input', handler);
  }

  function debounce(fn, wait) {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(null, args), wait);
    };
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
})();
