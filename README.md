# Цифровая редакция — новостной сайт

Новостной сайт на Node.js + Express + SQLite. Без конструкторов сайтов.
Публичная часть — серверный рендеринг HTML. Админка — SPA на ванильном JS.

## Стек
- Node.js + Express
- SQLite (better-sqlite3)
- Multer (загрузка файлов)
- bcryptjs (пароли)
- express-session (авторизация)
- WYSIWYG-редактор на contenteditable (без сторонних либ)

## Возможности

Публичная часть:
- Главная: hero-новость, лента, «срочные», «популярное», блоки по рубрикам
- Страница рубрики
- Страница новости (SEO: OpenGraph, schema.org NewsArticle)
- Поиск (полный + live-поиск в шапке)
- Адаптивный минималистичный дизайн
- robots.txt и sitemap.xml

Админка (`/admin`):
- Управление новостями (CRUD, черновик/опубликовано, WYSIWYG-редактор, загрузка обложки, slug, дата публикации)
- Управление рубриками
- Управление администраторами (роли owner/editor)
- Настройки сайта (название, логотип, соцсети, VK/Telegram токены)

Автопостинг:
- При публикации новости автоматически отправляет пост во ВКонтакте (wall.post) и Telegram (sendMessage)
- Пост: заголовок + ссылка на новость
- Настраивается в админке → Настройки → Автопостинг

## Установка

```bash
npm install
cp .env.example .env     # Windows (cmd): copy .env.example .env
npm start
```

Сайт: http://localhost:3000  
Админка: http://localhost:3000/admin

Первичный админ создаётся при первом запуске (если БД пустая).
Логин и пароль берутся из `.env`:

```
INITIAL_ADMIN_LOGIN=admin
INITIAL_ADMIN_PASSWORD=admin123
```

После первого входа смените пароль в разделе «Администраторы».

## Структура

```
server.js                 — точка входа
src/
  db.js                   — инициализация SQLite, миграции, сиды
  routes/
    api.js                — REST API (auth, news, categories, admins, settings, upload)
    public.js             — публичные страницы + robots/sitemap
    admin.js              — отдача SPA-оболочки админки
  views/layout.js         — layout + header/footer для публичной части
  settings.js             — работа с таблицей settings
  autopost.js             — VK + Telegram постинг
  utils.js                — slug, даты, экранирование
public/static/            — CSS/JS/favicon публичной части
admin/                    — SPA админки (index.html + admin.css + admin.js)
uploads/                  — загруженные изображения (создаётся автоматически)
data/news.sqlite          — база (создаётся автоматически)
```

## Настройка автопостинга

**ВКонтакте:**
1. Получите VK Access Token группы с правом `wall` (через vkhost.github.io или Implicit Flow).
2. Зайдите в Админка → Настройки → Автопостинг → ВКонтакте.
3. Заполните `Access Token` и `Group ID` (число без минуса).

**Telegram:**
1. Создайте бота через @BotFather, получите токен.
2. Добавьте бота админом в канал.
3. Узнайте chat_id канала: либо `@username_канала`, либо числовой `-100...`.
4. Заполните в админке.

Если поля пустые — автопостинг в соответствующую сеть просто пропускается без ошибок.

## Замечания
- Первые новости не созданы — добавьте их через админку.
- SEO: `<title>`, description, OpenGraph и schema.org `NewsArticle` — есть.
- robots.txt и sitemap.xml — по адресам `/robots.txt` и `/sitemap.xml`.
# news-ru1
