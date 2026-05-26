const { getAllSettings } = require('./settings');
const { stripHtml } = require('./utils');

async function postToVK({ title, url, image }) {
  const s = getAllSettings();
  const token = (s.vk_access_token || '').trim();
  const groupId = (s.vk_group_id || '').trim();
  if (!token || !groupId) return { ok: false, skipped: true, reason: 'vk not configured' };

  const message = `${title}\n\n${url}`;
  const params = new URLSearchParams({
    owner_id: groupId.startsWith('-') ? groupId : `-${groupId}`,
    from_group: '1',
    message,
    attachments: url,
    access_token: token,
    v: '5.199',
  });

  try {
    const resp = await fetch(`https://api.vk.com/method/wall.post?${params.toString()}`);
    const data = await resp.json();
    if (data.error) return { ok: false, error: data.error.error_msg };
    return { ok: true, id: data.response?.post_id };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function postToTelegram({ title, url, image }) {
  const s = getAllSettings();
  const token = (s.tg_bot_token || '').trim();
  const chatId = (s.tg_chat_id || '').trim();
  if (!token || !chatId) return { ok: false, skipped: true, reason: 'tg not configured' };

  const text = `<b>${escapeTg(title)}</b>\n\n${url}`;
  const body = {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: false,
  };

  try {
    const resp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await resp.json();
    if (!data.ok) return { ok: false, error: data.description };
    return { ok: true, id: data.result?.message_id };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function escapeTg(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function autopost(news, siteUrl) {
  const s = getAllSettings();
  if (s.autopost_enabled !== '1') return { vk: { skipped: true }, tg: { skipped: true } };

  const url = `${siteUrl.replace(/\/$/, '')}/news/${news.slug}`;
  const payload = { title: news.title, url, image: news.cover_image };
  const [vk, tg] = await Promise.all([postToVK(payload), postToTelegram(payload)]);
  return { vk, tg };
}

module.exports = { autopost, postToVK, postToTelegram };
