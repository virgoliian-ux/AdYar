'use strict';
const API = '../api/index.php';
const view = document.getElementById('view');
const state = { channels: [], posts: [], draft: { repeat: 'none', ts: null } };

/* ---------- کاربر: ایتا یا حالت توسعه ---------- */
function eitaaUserId() {
  // TODO: با مستندات SDK ایتا تطبیق بده (initData برای اعتبارسنجی سمت سرور)
  const u = window.Eitaa?.WebApp?.initDataUnsafe?.user?.id;
  if (u) return String(u);
  try {
    let id = localStorage.getItem('adyar_dev_id');
    if (!id) { id = 'dev-' + Math.random().toString(36).slice(2, 8); localStorage.setItem('adyar_dev_id', id); }
    return id;
  } catch { return 'dev-anon'; }
}

async function api(route, { method = 'GET', body, query = '' } = {}) {
  const res = await fetch(`${API}?route=${route}${query}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Eitaa-User': eitaaUserId() },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'خطا در ارتباط با سرور');
  return data;
}

/* ---------- ابزارها ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fa = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { weekday: 'long', day: 'numeric', month: 'long' });
const faFull = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const faTime = new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' });
const REPEAT = { none: 'یک‌بار', daily: 'هر روز', weekly: 'هر هفته' };
const STATUS = { pending: 'در صف', sent: 'ارسال شد', failed: 'ناموفق' };

let toastTimer;
function toast(msg, bad = false) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.className = '', 2800);
}

function toLocalInput(d) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
function quickTimes() {
  const now = new Date(), at = (addDays, h) => { const d = new Date(now); d.setDate(d.getDate() + addDays); d.setHours(h, 0, 0, 0); return d; };
  const list = [];
  if (now.getHours() < 20) list.push(['امشب ۲۱:۰۰', at(0, 21)]);
  list.push(['فردا ۸ صبح', at(1, 8)], ['فردا ۲۰:۰۰', at(1, 20)]);
  return list;
}

/* ---------- صفحه‌ها ---------- */
async function showPosts() {
  view.innerHTML = '<p class="hint">در حال بارگذاری…</p>';
  try { state.posts = await api('posts'); } catch (e) { return fail(e); }
  if (!state.posts.length) {
    view.innerHTML = `<div class="empty-state"><p>هنوز پستی زمان‌بندی نکرده‌ای.</p><p><a href="#new">اولین پست را بساز</a></p></div>`;
    return;
  }
  const groups = {};
  [...state.posts].sort((a, b) => a.scheduled_at - b.scheduled_at).forEach(p => {
    (groups[fa.format(new Date(p.scheduled_at * 1000))] ??= []).push(p);
  });
  view.innerHTML = Object.entries(groups).map(([day, items]) => `
    <div class="day">${day}</div>
    ${items.map(p => `
      <article class="post">
        <div class="meta"><span>${esc(p.channel_title)} · ${faTime.format(new Date(p.scheduled_at * 1000))}</span>
          <span class="badge ${p.status}">${STATUS[p.status]}</span></div>
        <div class="txt">${esc(p.text)}</div>
        <div class="meta"><span>${REPEAT[p.repeat]}</span>
          <button class="del" data-id="${p.id}">حذف</button></div>
        ${p.error ? `<div class="err">${esc(p.error)}</div>` : ''}
      </article>`).join('')}`).join('');
}

function showNew() {
  if (!state.channels.length) {
    api('channels').then(c => { state.channels = c; renderNew(); }).catch(fail);
    return;
  }
  renderNew();
}
function renderNew() {
  if (!state.channels.length) {
    view.innerHTML = `<div class="empty-state"><p>برای زمان‌بندی پست، اول یک کانال اضافه کن.</p><p><a href="#channels">افزودن کانال</a></p></div>`;
    return;
  }
  const d = state.draft;
  view.innerHTML = `
    <label for="ch">کانال یا گروه</label>
    <select id="ch">${state.channels.map(c => `<option value="${c.id}">${esc(c.title)}</option>`).join('')}</select>

    <label for="txt">متن پست</label>
    <textarea id="txt" maxlength="4000" placeholder="متن پست را بنویس…"></textarea>
    <div class="hint"><span id="cnt">۰</span> از ۴۰۰۰ نویسه</div>
    <div class="row" id="ai" style="margin-top:8px">
      <button type="button" class="chip ai" data-m="rewrite">✨ بازنویسی</button>
      <button type="button" class="chip ai" data-m="shorten">کوتاه‌تر</button>
      <button type="button" class="chip ai" data-m="generate">از روی موضوع بنویس</button>
      <button type="button" class="chip" id="undo" hidden>برگردان</button>
    </div>
    <div class="hint" id="aihint">برای «از روی موضوع بنویس»، فقط موضوع را در کادر بالا بنویس.</div>

    <div class="preview"><div class="hint">پیش‌نمایش در کانال</div>
      <div class="bubble empty" id="pv">متن پست اینجا نمایش داده می‌شود</div></div>

    <label>زمان ارسال</label>
    <div class="row" id="chips">${quickTimes().map(([l, dt], i) => `<button type="button" class="chip" data-i="${i}">${l}</button>`).join('')}</div>
    <input type="datetime-local" id="when" style="margin-top:8px" aria-label="زمان دلخواه">
    <div class="hint" id="whenfa">زمانی انتخاب نشده</div>

    <label>تکرار</label>
    <div class="seg" id="rep">${Object.entries(REPEAT).map(([k, v]) => `<button type="button" data-k="${k}" class="${k === d.repeat ? 'on' : ''}">${v}</button>`).join('')}</div>

    <button class="btn" id="go">زمان‌بندی پست</button>`;

  const txt = view.querySelector('#txt'), pv = view.querySelector('#pv'), when = view.querySelector('#when');
  const whenfa = view.querySelector('#whenfa'), quick = quickTimes();
  const setWhen = dt => { when.value = toLocalInput(dt); syncWhen(); };
  const syncWhen = () => {
    const dt = new Date(when.value);
    d.ts = isNaN(dt) ? null : Math.floor(dt.getTime() / 1000);
    whenfa.textContent = d.ts ? faFull.format(dt) : 'زمانی انتخاب نشده';
    view.querySelectorAll('#chips .chip').forEach((c, i) => c.classList.toggle('on', d.ts && Math.floor(quick[i][1].getTime() / 1000) === d.ts));
  };
  txt.addEventListener('input', () => {
    view.querySelector('#cnt').textContent = txt.value.length.toLocaleString('fa-IR');
    pv.textContent = txt.value || 'متن پست اینجا نمایش داده می‌شود';
    pv.classList.toggle('empty', !txt.value);
  });
  let prev = null;
  view.querySelector('#ai').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'undo') { txt.value = prev; prev = null; b.hidden = true; txt.dispatchEvent(new Event('input')); return; }
    if (!txt.value.trim()) return toast('اول متن یا موضوع را بنویس', true);
    const label = b.textContent; b.disabled = true; b.textContent = 'در حال نوشتن…';
    try {
      const r = await api('ai', { method: 'POST', body: { text: txt.value, mode: b.dataset.m } });
      prev = txt.value; txt.value = r.text; txt.dispatchEvent(new Event('input'));
      view.querySelector('#undo').hidden = false;
      view.querySelector('#aihint').textContent = `${r.remaining.toLocaleString('fa-IR')} درخواست هوش مصنوعی برای امروز باقی مانده`;
    } catch (err) { toast(err.message, true); }
    finally { b.disabled = false; b.textContent = label; }
  };
  view.querySelector('#chips').onclick = e => { const b = e.target.closest('.chip'); if (b) setWhen(quick[b.dataset.i][1]); };
  when.addEventListener('input', syncWhen);
  view.querySelector('#rep').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    d.repeat = b.dataset.k;
    view.querySelectorAll('#rep button').forEach(x => x.classList.toggle('on', x === b));
  };
  view.querySelector('#go').onclick = async ev => {
    const btn = ev.currentTarget;
    if (!txt.value.trim()) return toast('متن پست خالی است', true);
    if (!d.ts || d.ts <= Date.now() / 1000) return toast('زمان ارسال باید در آینده باشد', true);
    btn.disabled = true;
    try {
      await api('posts', { method: 'POST', body: { channel_id: +view.querySelector('#ch').value, text: txt.value.trim(), scheduled_at: d.ts, repeat: d.repeat } });
      state.draft = { repeat: 'none', ts: null };
      toast('پست زمان‌بندی شد');
      location.hash = '#posts';
    } catch (e) { toast(e.message, true); btn.disabled = false; }
  };
}

async function showChannels() {
  view.innerHTML = '<p class="hint">در حال بارگذاری…</p>';
  try { state.channels = await api('channels'); } catch (e) { return fail(e); }
  view.innerHTML = `
    <h2>کانال‌های من</h2>
    ${state.channels.length ? state.channels.map(c => `<div class="post"><strong>${esc(c.title)}</strong><div class="meta"><span dir="ltr">${esc(c.chat_id)}</span></div></div>`).join('')
      : '<p class="hint">هنوز کانالی اضافه نشده.</p>'}
    <h2>افزودن کانال</h2>
    <label for="t">نام نمایشی</label><input id="t" placeholder="مثلاً کانال اخبار">
    <label for="c">شناسه کانال یا گروه</label><input id="c" dir="ltr" placeholder="@mychannel">
    <label for="k">توکن بات ایتایار</label><input id="k" dir="ltr" type="password" autocomplete="off">
    <div class="hint">بات باید در کانال یا گروه شما ادمین باشد. توکن را از ایتایار بگیرید.</div>
    <button class="btn" id="add">افزودن کانال</button>`;
  view.querySelector('#add').onclick = async ev => {
    const body = { title: view.querySelector('#t').value, chat_id: view.querySelector('#c').value, bot_token: view.querySelector('#k').value };
    if (!body.title.trim() || !body.chat_id.trim() || !body.bot_token.trim()) return toast('همه فیلدها را پر کن', true);
    ev.currentTarget.disabled = true;
    try { await api('channels', { method: 'POST', body }); toast('کانال اضافه شد'); showChannels(); }
    catch (e) { toast(e.message, true); ev.currentTarget.disabled = false; }
  };
}

function fail(e) {
  view.innerHTML = `<div class="empty-state"><p>${esc(e.message)}</p><p><a href="">تلاش دوباره</a></p></div>`;
}

/* حذف با تأیید دومرحله‌ای، بدون confirm() */
view.addEventListener('click', async e => {
  const b = e.target.closest('.del'); if (!b) return;
  if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = 'مطمئنی؟ دوباره بزن'; return; }
  try { await api('posts', { method: 'DELETE', query: '&id=' + b.dataset.id }); toast('حذف شد'); showPosts(); }
  catch (err) { toast(err.message, true); }
});

/* ---------- مسیریابی ---------- */
const routes = { posts: showPosts, new: showNew, channels: showChannels };
function route() {
  const k = (location.hash || '#posts').slice(1);
  const name = routes[k] ? k : 'posts';
  document.querySelectorAll('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === name));
  routes[name]();
}
addEventListener('hashchange', route);
route();
try { window.Eitaa?.WebApp?.ready?.(); } catch {}
