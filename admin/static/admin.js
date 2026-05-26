/* ============================================================
   Админ-панель — SPA
   ============================================================ */

const app = document.getElementById('app');
let currentAdmin = null;

// ---------- helpers ----------
async function api(path, opts = {}) {
  const res = await fetch('/api' + path, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
    body: opts.body && typeof opts.body !== 'string' ? JSON.stringify(opts.body) : opts.body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Ошибка запроса');
  return data;
}

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = 'toast' + (type ? ` toast-${type}` : '');
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })
       + ' ' + d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

// ---------- Router ----------
const routes = [
  { pattern: /^\/admin\/?$/,                handler: () => navigate('/admin/news') },
  { pattern: /^\/admin\/login$/,            handler: renderLogin, public: true },
  { pattern: /^\/admin\/news$/,             handler: renderNewsList },
  { pattern: /^\/admin\/news\/new$/,        handler: () => renderNewsEdit(null) },
  { pattern: /^\/admin\/news\/edit\/(\d+)$/, handler: (m) => renderNewsEdit(Number(m[1])) },
  { pattern: /^\/admin\/categories$/,       handler: renderCategories },
  { pattern: /^\/admin\/admins$/,           handler: renderAdmins },
  { pattern: /^\/admin\/settings$/,         handler: renderSettings },
];

function navigate(path, replace = false) {
  if (replace) history.replaceState({}, '', path);
  else history.pushState({}, '', path);
  route();
}

async function route() {
  const path = location.pathname;
  const match = routes.find(r => r.pattern.exec(path));
  if (!match) { app.innerHTML = '<div style="padding:40px;text-align:center">Страница не найдена</div>'; return; }

  if (!match.public) {
    if (!currentAdmin) {
      try {
        const me = await api('/auth/me');
        currentAdmin = me.admin;
      } catch (_) {}
    }
    if (!currentAdmin) { navigate('/admin/login', true); return; }
  }

  const m = match.pattern.exec(path);
  match.handler(m);
}

window.addEventListener('popstate', route);
document.addEventListener('click', (e) => {
  const link = e.target.closest('a[data-link]');
  if (link) {
    e.preventDefault();
    navigate(link.getAttribute('href'));
  }
});

// ---------- LAYOUT ----------
function renderLayout(activeKey, content) {
  app.innerHTML = `
    <div class="layout">
      <aside class="sidebar">
        <div class="sidebar-brand"><span class="dot">●</span> Админка</div>
        <nav class="sidebar-nav">
          <a href="/admin/news"       data-link class="${activeKey==='news' ? 'is-active' : ''}">Новости</a>
          <a href="/admin/categories" data-link class="${activeKey==='categories' ? 'is-active' : ''}">Рубрики</a>
          <a href="/admin/admins"     data-link class="${activeKey==='admins' ? 'is-active' : ''}">Администраторы</a>
          <a href="/admin/settings"   data-link class="${activeKey==='settings' ? 'is-active' : ''}">Настройки</a>
        </nav>
        <div class="sidebar-user">
          <span><strong>${esc(currentAdmin?.login || '')}</strong> · ${esc(currentAdmin?.role || '')}</span>
          <a href="/" target="_blank" class="view-site">Открыть сайт ↗</a>
          <a href="#" id="logoutBtn">Выйти</a>
        </div>
      </aside>
      <main class="main">${content}</main>
    </div>`;
  document.getElementById('logoutBtn')?.addEventListener('click', async (e) => {
    e.preventDefault();
    await api('/auth/logout', { method: 'POST' });
    currentAdmin = null;
    navigate('/admin/login');
  });
}

// ---------- LOGIN ----------
function renderLogin() {
  if (currentAdmin) { navigate('/admin/news', true); return; }
  app.innerHTML = `
    <div class="login-wrap">
      <form class="login-card" id="loginForm">
        <h1>Вход в админку</h1>
        <div class="sub">Введите логин и пароль администратора</div>
        <div id="loginError"></div>
        <div class="field">
          <label>Логин</label>
          <input class="input" name="login" required autofocus/>
        </div>
        <div class="field">
          <label>Пароль</label>
          <input class="input" type="password" name="password" required/>
        </div>
        <button class="btn" type="submit" style="width:100%;justify-content:center">Войти</button>
      </form>
    </div>`;
  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const err = document.getElementById('loginError');
    err.innerHTML = '';
    try {
      const data = await api('/auth/login', {
        method: 'POST',
        body: { login: fd.get('login'), password: fd.get('password') },
      });
      currentAdmin = data.admin;
      navigate('/admin/news');
    } catch (ex) {
      err.innerHTML = `<div class="alert alert-error">${esc(ex.message)}</div>`;
    }
  });
}

// ---------- NEWS LIST ----------
async function renderNewsList() {
  renderLayout('news', `
    <div class="main-header">
      <h1>Новости</h1>
      <a class="btn" href="/admin/news/new" data-link>+ Новая новость</a>
    </div>
    <div class="card" style="padding:12px 16px">
      <div class="grid-form-2" style="grid-template-columns: 1fr 200px 150px; gap:12px; align-items:end">
        <div class="field" style="margin:0"><label>Поиск</label><input class="input" id="nf_q" placeholder="По заголовку или тексту"/></div>
        <div class="field" style="margin:0"><label>Статус</label>
          <select class="select" id="nf_status">
            <option value="">Все</option>
            <option value="published">Опубликованы</option>
            <option value="draft">Черновики</option>
          </select>
        </div>
        <div class="field" style="margin:0"><label>Рубрика</label>
          <select class="select" id="nf_cat"><option value="">Все</option></select>
        </div>
      </div>
    </div>
    <div id="newsListBox"></div>
  `);

  const cats = (await api('/categories')).items;
  const catSel = document.getElementById('nf_cat');
  cats.forEach(c => {
    const o = document.createElement('option');
    o.value = c.id; o.textContent = c.name;
    catSel.appendChild(o);
  });

  const box = document.getElementById('newsListBox');
  async function load() {
    const q = document.getElementById('nf_q').value.trim();
    const status = document.getElementById('nf_status').value;
    const cat = document.getElementById('nf_cat').value;
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (status) params.set('status', status);
    if (cat) params.set('category_id', cat);
    params.set('limit', 100);
    box.innerHTML = `<div class="card" style="text-align:center;color:var(--muted)">Загрузка…</div>`;
    const data = await api('/news?' + params.toString());
    if (!data.items.length) {
      box.innerHTML = `<div class="card" style="text-align:center;color:var(--muted)">
        Пока ни одной новости. <a href="/admin/news/new" data-link>Создайте первую →</a>
      </div>`;
      return;
    }
    box.innerHTML = `
      <div class="table-wrap">
        <table class="table">
          <thead><tr>
            <th>Заголовок</th><th>Рубрика</th><th>Статус</th><th>Дата</th><th>Просмотры</th><th></th>
          </tr></thead>
          <tbody>
            ${data.items.map(n => `
              <tr>
                <td>
                  <div><strong>${esc(n.title)}</strong></div>
                  <div class="hint">/${esc(n.slug)}${n.is_breaking ? ' · <span class="badge badge-breaking">Срочно</span>' : ''}</div>
                </td>
                <td>${esc(n.category_name || '—')}</td>
                <td>${n.status === 'published'
                  ? '<span class="badge badge-published">Опубликовано</span>'
                  : '<span class="badge badge-draft">Черновик</span>'}</td>
                <td>${esc(formatDate(n.published_at || n.created_at))}</td>
                <td>${n.views}</td>
                <td class="row-actions">
                  ${n.status === 'published'
                    ? `<a class="btn btn-ghost btn-sm" target="_blank" href="/news/${esc(n.slug)}">↗</a>`
                    : ''}
                  <a class="btn btn-ghost btn-sm" href="/admin/news/edit/${n.id}" data-link>Редактировать</a>
                  <button class="btn btn-danger btn-sm" data-del="${n.id}">Удалить</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>`;
    box.querySelectorAll('[data-del]').forEach(b => {
      b.addEventListener('click', async () => {
        if (!confirm('Удалить новость?')) return;
        try {
          await api('/news/' + b.dataset.del, { method: 'DELETE' });
          toast('Удалено', 'success');
          load();
        } catch (e) { toast(e.message, 'error'); }
      });
    });
  }

  ['nf_q', 'nf_status', 'nf_cat'].forEach(id => {
    document.getElementById(id).addEventListener('input', debounce(load, 250));
  });
  load();
}

function debounce(fn, wait) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), wait); };
}

// ---------- NEWS EDIT ----------
async function renderNewsEdit(id) {
  const isNew = id === null;
  renderLayout('news', `
    <div class="main-header">
      <h1>${isNew ? 'Новая новость' : 'Редактирование новости'}</h1>
      <a class="btn btn-ghost" href="/admin/news" data-link>← К списку</a>
    </div>
    <form id="newsForm" class="grid-2">
      <div>
        <div class="card">
          <div class="field">
            <label>Заголовок *</label>
            <input class="input" name="title" required maxlength="255"/>
          </div>
          <div class="field">
            <label>Краткое описание (2 строки)</label>
            <textarea class="textarea" name="excerpt" maxlength="400" rows="2"></textarea>
            <div class="hint">Если оставить пустым — возьмём первые 200 символов текста.</div>
          </div>
          <div class="field">
            <label>Содержимое *</label>
            <div class="editor">
              <div class="editor-toolbar" id="editorToolbar"></div>
              <div class="editor-content" id="editorContent" contenteditable="true" data-placeholder="Начните писать..."></div>
            </div>
          </div>
        </div>
      </div>

      <aside>
        <div class="card">
          <h2>Публикация</h2>
          <div class="field">
            <label>Статус</label>
            <select class="select" name="status">
              <option value="draft">Черновик</option>
              <option value="published">Опубликовано</option>
            </select>
          </div>
          <div class="check-row">
            <input type="checkbox" id="is_breaking" name="is_breaking"/>
            <label for="is_breaking" style="margin:0;color:var(--text)">Срочная новость</label>
          </div>
          <div class="form-actions">
            <button class="btn" type="submit">Сохранить</button>
            ${isNew ? '' : `<button type="button" class="btn btn-danger" id="deleteBtn">Удалить</button>`}
          </div>
          <div id="autopostInfo" class="hint" style="margin-top:10px"></div>
        </div>

        <div class="card">
          <h2>Обложка</h2>
          <div class="cover-preview" id="coverPreview">Нет изображения</div>
          <input type="file" id="coverFile" accept="image/*" style="display:none"/>
          <div class="form-actions">
            <button type="button" class="btn btn-ghost btn-sm" id="uploadCoverBtn">Загрузить</button>
            <button type="button" class="btn btn-ghost btn-sm" id="clearCoverBtn">Убрать</button>
          </div>
          <input type="hidden" name="cover_image"/>
          <div class="hint" style="margin-top:6px">Или укажите URL вручную:</div>
          <input class="input" id="coverUrl" placeholder="https://..."/>
        </div>

        <div class="card">
          <h2>Параметры</h2>
          <div class="field">
            <label>Рубрика</label>
            <select class="select" name="category_id">
              <option value="">— не выбрана —</option>
            </select>
          </div>
          <div class="field">
            <label>URL (slug)</label>
            <input class="input" name="slug" placeholder="авто из заголовка"/>
            <div class="hint">Оставьте пустым для автогенерации.</div>
          </div>
          <div class="field">
            <label>Дата публикации</label>
            <input class="input" type="datetime-local" name="published_at"/>
          </div>
        </div>
      </aside>
    </form>
  `);

  const form = document.getElementById('newsForm');
  const editor = document.getElementById('editorContent');
  setupEditor(editor, document.getElementById('editorToolbar'));

  // load categories
  const cats = (await api('/categories')).items;
  const catSel = form.querySelector('[name=category_id]');
  cats.forEach(c => {
    const o = document.createElement('option');
    o.value = c.id; o.textContent = c.name;
    catSel.appendChild(o);
  });

  // load news if edit
  let current = null;
  if (!isNew) {
    try {
      current = await api('/news/' + id);
      form.title.value = current.title;
      form.excerpt.value = current.excerpt || '';
      editor.innerHTML = current.content || '';
      form.status.value = current.status;
      form.is_breaking.checked = !!current.is_breaking;
      form.cover_image.value = current.cover_image || '';
      form.slug.value = current.slug || '';
      if (current.category_id) form.category_id.value = current.category_id;
      if (current.published_at) {
        form.published_at.value = toDatetimeLocal(current.published_at);
      }
      updateCoverPreview(form.cover_image.value);
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  // cover handlers
  const coverFile = document.getElementById('coverFile');
  document.getElementById('uploadCoverBtn').addEventListener('click', () => coverFile.click());
  coverFile.addEventListener('change', async () => {
    if (!coverFile.files[0]) return;
    try {
      const url = await uploadFile(coverFile.files[0]);
      form.cover_image.value = url;
      updateCoverPreview(url);
      toast('Обложка загружена', 'success');
    } catch (e) { toast(e.message, 'error'); }
  });
  document.getElementById('clearCoverBtn').addEventListener('click', () => {
    form.cover_image.value = '';
    document.getElementById('coverUrl').value = '';
    updateCoverPreview('');
  });
  const coverUrlInput = document.getElementById('coverUrl');
  coverUrlInput.value = form.cover_image.value || '';
  coverUrlInput.addEventListener('input', () => {
    form.cover_image.value = coverUrlInput.value.trim();
    updateCoverPreview(form.cover_image.value);
  });

  function updateCoverPreview(url) {
    const box = document.getElementById('coverPreview');
    if (url) box.innerHTML = `<img src="${esc(url)}" alt=""/>`;
    else box.textContent = 'Нет изображения';
  }

  // delete
  document.getElementById('deleteBtn')?.addEventListener('click', async () => {
    if (!confirm('Удалить новость?')) return;
    try {
      await api('/news/' + id, { method: 'DELETE' });
      toast('Удалено', 'success');
      navigate('/admin/news');
    } catch (e) { toast(e.message, 'error'); }
  });

  // submit
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const payload = {
      title: fd.get('title'),
      slug: fd.get('slug'),
      excerpt: fd.get('excerpt'),
      content: editor.innerHTML,
      cover_image: fd.get('cover_image'),
      category_id: fd.get('category_id') || null,
      status: fd.get('status'),
      is_breaking: form.is_breaking.checked ? 1 : 0,
      published_at: fd.get('published_at') ? new Date(fd.get('published_at')).toISOString() : null,
    };
    try {
      let result;
      if (isNew) {
        result = await api('/news', { method: 'POST', body: payload });
      } else {
        result = await api('/news/' + id, { method: 'PUT', body: payload });
      }
      if (result.autopost) {
        const info = document.getElementById('autopostInfo');
        const parts = [];
        if (result.autopost.vk) {
          parts.push('VK: ' + (result.autopost.vk.ok ? 'отправлено'
            : result.autopost.vk.skipped ? 'пропущено (не настроено)' : 'ошибка — ' + (result.autopost.vk.error || '')));
        }
        if (result.autopost.tg) {
          parts.push('Telegram: ' + (result.autopost.tg.ok ? 'отправлено'
            : result.autopost.tg.skipped ? 'пропущено (не настроено)' : 'ошибка — ' + (result.autopost.tg.error || '')));
        }
        info.innerHTML = 'Автопостинг: ' + parts.join(' · ');
      }
      toast('Сохранено', 'success');
      if (isNew) navigate('/admin/news/edit/' + result.id, true);
    } catch (ex) { toast(ex.message, 'error'); }
  });
}

function toDatetimeLocal(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

async function uploadFile(file) {
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch('/api/upload', { method: 'POST', body: fd });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Ошибка загрузки');
  return data.url;
}

// ---------- WYSIWYG EDITOR ----------
function setupEditor(contentEl, toolbarEl) {
  const buttons = [
    { cmd: 'bold', label: 'Ж', title: 'Жирный', style: 'font-weight:700' },
    { cmd: 'italic', label: 'К', title: 'Курсив', style: 'font-style:italic' },
    { cmd: 'underline', label: 'П', title: 'Подчёркнутый', style: 'text-decoration:underline' },
    { sep: true },
    { cmd: 'formatBlock', arg: 'H2', label: 'H2', title: 'Заголовок 2' },
    { cmd: 'formatBlock', arg: 'H3', label: 'H3', title: 'Заголовок 3' },
    { cmd: 'formatBlock', arg: 'P',  label: '¶', title: 'Абзац' },
    { cmd: 'formatBlock', arg: 'BLOCKQUOTE', label: '“”', title: 'Цитата' },
    { sep: true },
    { cmd: 'insertUnorderedList', label: '• UL', title: 'Маркированный список' },
    { cmd: 'insertOrderedList',   label: '1. OL', title: 'Нумерованный список' },
    { sep: true },
    { action: 'link',    label: '🔗', title: 'Вставить ссылку' },
    { action: 'unlink',  label: '⤫',  title: 'Убрать ссылку' },
    { action: 'image',   label: '🖼',  title: 'Вставить изображение' },
    { sep: true },
    { cmd: 'removeFormat', label: 'Clear', title: 'Очистить форматирование' },
  ];

  buttons.forEach(b => {
    if (b.sep) {
      const s = document.createElement('span');
      s.className = 'sep';
      toolbarEl.appendChild(s);
      return;
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.innerHTML = b.label;
    btn.title = b.title || '';
    if (b.style) btn.style.cssText += ';' + b.style;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      contentEl.focus();
      handleEditorAction(b, contentEl);
    });
    toolbarEl.appendChild(btn);
  });

  // Handle paste — strip unwanted formatting
  contentEl.addEventListener('paste', (e) => {
    e.preventDefault();
    const text = (e.clipboardData || window.clipboardData).getData('text/plain');
    document.execCommand('insertText', false, text);
  });
}

async function handleEditorAction(btn, contentEl) {
  if (btn.action === 'link') {
    const url = prompt('URL ссылки:', 'https://');
    if (url) document.execCommand('createLink', false, url);
    return;
  }
  if (btn.action === 'unlink') {
    document.execCommand('unlink');
    return;
  }
  if (btn.action === 'image') {
    // Ask: upload or URL
    const choice = confirm('Нажмите «ОК» чтобы загрузить с компьютера, «Отмена» чтобы ввести URL.');
    if (choice) {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.addEventListener('change', async () => {
        if (!input.files[0]) return;
        try {
          const url = await uploadFile(input.files[0]);
          insertImage(url, contentEl);
        } catch (e) { toast(e.message, 'error'); }
      });
      input.click();
    } else {
      const url = prompt('URL изображения:');
      if (url) insertImage(url, contentEl);
    }
    return;
  }
  if (btn.cmd === 'formatBlock') {
    document.execCommand('formatBlock', false, btn.arg);
  } else if (btn.cmd) {
    document.execCommand(btn.cmd, false, btn.arg || null);
  }
}

function insertImage(url, contentEl) {
  contentEl.focus();
  document.execCommand('insertHTML', false, `<img src="${url}" alt=""/>`);
}

// ---------- CATEGORIES ----------
async function renderCategories() {
  renderLayout('categories', `
    <div class="main-header">
      <h1>Рубрики</h1>
    </div>
    <div class="card">
      <h2>Новая рубрика</h2>
      <form id="catForm" class="grid-form-2" style="grid-template-columns:1fr 1fr 120px auto; align-items:end">
        <div class="field" style="margin:0"><label>Название *</label><input class="input" name="name" required/></div>
        <div class="field" style="margin:0"><label>URL (slug)</label><input class="input" name="slug" placeholder="авто"/></div>
        <div class="field" style="margin:0"><label>Порядок</label><input class="input" type="number" name="sort_order" value="0"/></div>
        <button class="btn" type="submit" style="height:38px">Добавить</button>
      </form>
    </div>
    <div id="catList"></div>
  `);

  async function load() {
    const list = document.getElementById('catList');
    const data = await api('/categories');
    if (!data.items.length) {
      list.innerHTML = `<div class="card" style="text-align:center;color:var(--muted)">Пока нет рубрик</div>`;
      return;
    }
    list.innerHTML = `
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Название</th><th>Slug</th><th>Порядок</th><th></th></tr></thead>
          <tbody>
            ${data.items.map(c => `
              <tr data-id="${c.id}">
                <td><input class="input" value="${esc(c.name)}" data-f="name"/></td>
                <td><input class="input" value="${esc(c.slug)}" data-f="slug"/></td>
                <td><input class="input" type="number" value="${c.sort_order}" data-f="sort_order" style="width:80px"/></td>
                <td class="row-actions">
                  <button class="btn btn-ghost btn-sm" data-act="save">Сохранить</button>
                  <button class="btn btn-danger btn-sm" data-act="del">Удалить</button>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;

    list.querySelectorAll('tr[data-id]').forEach(tr => {
      const id = tr.dataset.id;
      tr.querySelector('[data-act=save]').addEventListener('click', async () => {
        const payload = {};
        tr.querySelectorAll('[data-f]').forEach(i => payload[i.dataset.f] = i.value);
        try { await api('/categories/' + id, { method: 'PUT', body: payload }); toast('Сохранено', 'success'); load(); }
        catch (e) { toast(e.message, 'error'); }
      });
      tr.querySelector('[data-act=del]').addEventListener('click', async () => {
        if (!confirm('Удалить рубрику?')) return;
        try { await api('/categories/' + id, { method: 'DELETE' }); toast('Удалено', 'success'); load(); }
        catch (e) { toast(e.message, 'error'); }
      });
    });
  }

  document.getElementById('catForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/categories', {
        method: 'POST',
        body: { name: fd.get('name'), slug: fd.get('slug'), sort_order: fd.get('sort_order') },
      });
      toast('Добавлено', 'success');
      e.target.reset();
      load();
    } catch (ex) { toast(ex.message, 'error'); }
  });

  load();
}

// ---------- ADMINS ----------
async function renderAdmins() {
  const isOwner = currentAdmin?.role === 'owner';

  renderLayout('admins', `
    <div class="main-header">
      <h1>Администраторы</h1>
    </div>
    ${!isOwner ? '<div class="alert alert-info">Управление доступно только владельцу (role=owner).</div>' : ''}
    ${isOwner ? `
    <div class="card">
      <h2>Новый администратор</h2>
      <form id="admForm" class="grid-form-2" style="grid-template-columns:1fr 1fr 160px auto; align-items:end">
        <div class="field" style="margin:0"><label>Логин *</label><input class="input" name="login" required/></div>
        <div class="field" style="margin:0"><label>Пароль *</label><input class="input" type="text" name="password" required/></div>
        <div class="field" style="margin:0"><label>Роль</label>
          <select class="select" name="role">
            <option value="editor">Редактор</option>
            <option value="owner">Владелец</option>
          </select>
        </div>
        <button class="btn" type="submit" style="height:38px">Добавить</button>
      </form>
    </div>` : ''}
    <div id="admList"></div>
  `);

  if (!isOwner) return;

  async function load() {
    const list = document.getElementById('admList');
    try {
      const data = await api('/admins');
      list.innerHTML = `
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Логин</th><th>Роль</th><th>Новый пароль</th><th>Создан</th><th></th></tr></thead>
          <tbody>
            ${data.items.map(a => `
              <tr data-id="${a.id}">
                <td><input class="input" value="${esc(a.login)}" data-f="login"/></td>
                <td>
                  <select class="select" data-f="role">
                    <option value="editor" ${a.role==='editor'?'selected':''}>Редактор</option>
                    <option value="owner" ${a.role==='owner'?'selected':''}>Владелец</option>
                  </select>
                </td>
                <td><input class="input" type="text" placeholder="не менять" data-f="password"/></td>
                <td>${esc(formatDate(a.created_at))}</td>
                <td class="row-actions">
                  <button class="btn btn-ghost btn-sm" data-act="save">Сохранить</button>
                  ${a.id !== currentAdmin.id
                    ? `<button class="btn btn-danger btn-sm" data-act="del">Удалить</button>`
                    : '<span class="hint">вы</span>'}
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
      list.querySelectorAll('tr[data-id]').forEach(tr => {
        const id = tr.dataset.id;
        tr.querySelector('[data-act=save]').addEventListener('click', async () => {
          const payload = {};
          tr.querySelectorAll('[data-f]').forEach(i => { if (i.value) payload[i.dataset.f] = i.value; });
          try { await api('/admins/' + id, { method: 'PUT', body: payload }); toast('Сохранено', 'success'); load(); }
          catch (e) { toast(e.message, 'error'); }
        });
        tr.querySelector('[data-act=del]')?.addEventListener('click', async () => {
          if (!confirm('Удалить администратора?')) return;
          try { await api('/admins/' + id, { method: 'DELETE' }); toast('Удалено', 'success'); load(); }
          catch (e) { toast(e.message, 'error'); }
        });
      });
    } catch (e) { list.innerHTML = `<div class="alert alert-error">${esc(e.message)}</div>`; }
  }

  document.getElementById('admForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/admins', {
        method: 'POST',
        body: { login: fd.get('login'), password: fd.get('password'), role: fd.get('role') },
      });
      toast('Добавлено', 'success');
      e.target.reset();
      load();
    } catch (ex) { toast(ex.message, 'error'); }
  });

  load();
}

// ---------- SETTINGS ----------
async function renderSettings() {
  renderLayout('settings', `
    <div class="main-header">
      <h1>Настройки сайта</h1>
    </div>
    <form id="settingsForm">
      <div class="card">
        <h2>Общее</h2>
        <div class="grid-form-2">
          <div class="field"><label>Название сайта</label><input class="input" name="site_name"/></div>
          <div class="field"><label>Текст логотипа</label><input class="input" name="logo_text"/></div>
        </div>
        <div class="field"><label>Слоган</label><input class="input" name="site_tagline"/></div>
        <div class="field">
          <label>Логотип (URL изображения)</label>
          <input class="input" name="logo_image" id="logoImageInput" placeholder="/uploads/..."/>
          <div class="form-actions" style="margin-top:6px">
            <input type="file" id="logoFile" accept="image/*" style="display:none"/>
            <button type="button" class="btn btn-ghost btn-sm" id="uploadLogoBtn">Загрузить файл</button>
          </div>
        </div>
      </div>

      <div class="card">
        <h2>Соцсети</h2>
        <div class="grid-form-2">
          <div class="field"><label>ВКонтакте</label><input class="input" name="social_vk" placeholder="https://vk.com/..."/></div>
          <div class="field"><label>Telegram</label><input class="input" name="social_tg" placeholder="https://t.me/..."/></div>
          <div class="field"><label>Одноклассники</label><input class="input" name="social_ok" placeholder="https://ok.ru/..."/></div>
          <div class="field"><label>X (Twitter)</label><input class="input" name="social_x" placeholder="https://x.com/..."/></div>
        </div>
      </div>

      <div class="card">
        <h2>Автопостинг</h2>
        <div class="check-row">
          <input type="checkbox" id="autopost_enabled" name="autopost_enabled"/>
          <label for="autopost_enabled" style="margin:0;color:var(--text)">Включить автопостинг при публикации</label>
        </div>
        <h3 style="margin-top:14px;font-size:14px">ВКонтакте</h3>
        <div class="grid-form-2">
          <div class="field"><label>Access Token</label><input class="input" name="vk_access_token" placeholder="vk1.a...."/></div>
          <div class="field"><label>Group ID</label><input class="input" name="vk_group_id" placeholder="123456789"/></div>
        </div>
        <div class="hint">Токен с правами wall (группа). Group ID — числовой, без минуса.</div>

        <h3 style="margin-top:14px;font-size:14px">Telegram</h3>
        <div class="grid-form-2">
          <div class="field"><label>Bot Token</label><input class="input" name="tg_bot_token" placeholder="123:ABC..."/></div>
          <div class="field"><label>Chat ID</label><input class="input" name="tg_chat_id" placeholder="@channel или -100..."/></div>
        </div>
        <div class="hint">Бот должен быть админом канала. Chat ID — @username канала или числовой идентификатор.</div>
      </div>

      <div class="form-actions" style="margin-top:12px">
        <button class="btn" type="submit">Сохранить настройки</button>
      </div>
    </form>
  `);

  const form = document.getElementById('settingsForm');
  const s = await api('/settings');

  Object.keys(s).forEach(k => {
    const el = form.querySelector(`[name="${k}"]`);
    if (!el) return;
    if (el.type === 'checkbox') el.checked = s[k] === '1';
    else el.value = s[k] || '';
  });

  // logo upload
  const logoFile = document.getElementById('logoFile');
  document.getElementById('uploadLogoBtn').addEventListener('click', () => logoFile.click());
  logoFile.addEventListener('change', async () => {
    if (!logoFile.files[0]) return;
    try {
      const url = await uploadFile(logoFile.files[0]);
      document.getElementById('logoImageInput').value = url;
      toast('Логотип загружен', 'success');
    } catch (e) { toast(e.message, 'error'); }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {};
    form.querySelectorAll('[name]').forEach(el => {
      if (el.type === 'checkbox') payload[el.name] = el.checked ? '1' : '0';
      else payload[el.name] = el.value;
    });
    try {
      await api('/settings', { method: 'PUT', body: payload });
      toast('Настройки сохранены', 'success');
    } catch (ex) { toast(ex.message, 'error'); }
  });
}

// ---------- boot ----------
(async function boot() {
  try {
    const me = await api('/auth/me');
    currentAdmin = me.admin;
  } catch (_) {}
  if (location.pathname === '/admin' || location.pathname === '/admin/') {
    navigate(currentAdmin ? '/admin/news' : '/admin/login', true);
  } else {
    route();
  }
})();
