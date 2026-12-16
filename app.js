'use strict';

/* =========================================================
 * セキュTL — 情報セキュリティマネジメント 暗記タイムライン
 * ========================================================= */

const STORE_KEY = 'secutl:v1';
const BATCH = 12;          // 1回の追加描画枚数
const VIEW_THRESHOLD = 0.6; // 何割見えたら view +1 とするか

/* ---------- 語調ごとのリプ主 ---------- */
const TONES = {
  teacher:  { name: 'セキュ先生',       handle: 'secu_sensei',  icon: '👩‍🏫' },
  gal:      { name: 'ギャルのみゆ',     handle: 'miyu_gal_sec', icon: '💅' },
  cynic:    { name: '皮肉屋エンジニア', handle: 'hiniku_eng',   icon: '😏' },
  hotblood: { name: '熱血セキュ太',     handle: 'nekketsu_sec', icon: '🔥' },
  kansai:   { name: 'なにわのセキュおじ', handle: 'naniwa_sec',  icon: '🐙' },
  butler:   { name: '執事セバスチャン', handle: 'butler_seb',   icon: '🎩' },
  chuuni:   { name: '漆黒の守護者',     handle: 'shikkoku_xx',  icon: '🦇' },
  granny:   { name: 'セキュばあちゃん', handle: 'secu_baachan', icon: '👵' },
  robot:    { name: 'セキュBOT',        handle: 'secu_bot',     icon: '🤖' },
};
const DEFAULT_TONE = { name: '名無しのセキュリティ民', handle: 'anon', icon: '👤' };

/* ---------- 投稿者（カード本体）---------- */
const AVATARS = ['🦊','🐼','🐧','🦉','🐸','🐙','🦄','🐯','🐨','🐹','🐰','🦁','🐮','🐷','🐵','🦖','🐳','🦋','🐝','🍄','🌵','🍙','🍣','🍩','🧁','🎃','👾','🤖','👻','🧸','🪐','🌙','⚡','🌈','🍀','🎧','🛸','🧊','🐿️','🦔','🦦','🦥','🐢','🦩','🐬','🦭','🦜','🐞','🍓','🥑'];
const NAMES = [
  ['受験生A', 'juken_a'], ['セキュマネ勉強中', 'sg_benkyo'], ['情シスの新人', 'joshis_new'],
  ['朝活セキュ', 'asakatsu_sg'], ['通勤電車で暗記', 'tsukin_anki'], ['過去問ゾンビ', 'kakomon_zombie'],
  ['合格したい人', 'gokaku_shitai'], ['IPA信者', 'ipa_fan'], ['総務のひと', 'somu_hito'],
  ['夜型受験生', 'yorugata_sg'], ['リスク保有系女子', 'risk_hoyu'], ['ゼロトラスト太郎', 'zerotrust_taro'],
];

/* ---------- 保存 ---------- */
function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const s = raw ? JSON.parse(raw) : {};
    return { views: s.views || {}, memos: s.memos || {}, listed: s.listed || {} };
  } catch {
    return { views: {}, memos: {}, listed: {} };
  }
}
let state = loadState();
let saveTimer = 0;
function save(immediate) {
  clearTimeout(saveTimer);
  const run = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch {} };
  if (immediate) run(); else saveTimer = setTimeout(run, 400);
}
window.addEventListener('pagehide', () => save(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) save(true); });

/* ---------- ユーティリティ ---------- */
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  // 似たID（c001, c002…）でもバラけるように撹拌
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function fmtCount(n) {
  if (!n) return '';
  if (n < 10000) return n.toLocaleString('ja-JP');
  if (n < 100000000) return (Math.floor(n / 1000) / 10).toString().replace(/\.0$/, '') + '万';
  return (Math.floor(n / 10000000) / 10).toString().replace(/\.0$/, '') + '億';
}
function fmtAgo(ts) {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return `${Math.floor(s)}秒`;
  if (s < 3600) return `${Math.floor(s / 60)}分`;
  if (s < 86400) return `${Math.floor(s / 3600)}時間`;
  const d = new Date(ts);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}
function fmtFull(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function authorOf(card) {
  const [name, handle] = NAMES[hash(card.id) % NAMES.length];
  return { name, handle, icon: AVATARS[hash('icon:' + card.id) % AVATARS.length] };
}
const memosOf = (id) => state.memos[id] || [];
const replyCount = (card) => (card.replies?.length || 0) + memosOf(card.id).length;

/* ---------- アイコン ---------- */
const ICON = {
  reply: '<svg viewBox="0 0 24 24"><path d="M1.75 10c0-4.42 3.58-8 8-8h4.36c4.48 0 8.11 3.63 8.11 8.11 0 2.95-1.6 5.66-4.19 7.08l-8.03 4.4v-3.6h-.07c-4.49.1-8.18-3.51-8.18-7.99Zm8-6c-3.32 0-6 2.69-6 6 0 3.37 2.77 6.08 6.13 6.01l.35-.01h1.77v2.24l5.06-2.77c1.94-1.07 3.16-3.11 3.16-5.36A6.11 6.11 0 0 0 14.11 4H9.75Z"/></svg>',
  listin: '<svg viewBox="0 0 24 24"><path d="M12 2.59 17.7 8.3l-1.41 1.41L13 6.41V16h-2V6.41L7.7 9.71 6.3 8.3 12 2.59ZM21 15l-.02 3.51c0 1.38-1.12 2.49-2.5 2.49H5.5A2.5 2.5 0 0 1 3 18.5V15h2v3.5c0 .28.22.5.5.5h12.98c.28 0 .5-.22.5-.5L19 15h2Z"/></svg>',
  unlist: '<svg viewBox="0 0 24 24"><path d="M12 16.41 6.3 10.7l1.4-1.41L11 12.59V3h2v9.59l3.3-3.3 1.4 1.41L12 16.41ZM21 15l-.02 3.51c0 1.38-1.12 2.49-2.5 2.49H5.5A2.5 2.5 0 0 1 3 18.5V15h2v3.5c0 .28.22.5.5.5h12.98c.28 0 .5-.22.5-.5L19 15h2Z"/></svg>',
  views: '<svg viewBox="0 0 24 24"><path d="M8.75 21V3h2v18h-2ZM18 21V8.5h2V21h-2ZM4 21l.004-10h2L6 21H4Zm9.248 0v-7h2v7h-2Z"/></svg>',
  verified: '<svg class="verified" viewBox="0 0 22 22"><path d="M20.4 11c0-1.4-.9-2.7-2.2-3.2.4-1.3.1-2.8-.9-3.8s-2.5-1.3-3.8-.9C13 1.8 11.7.9 10.3.9S7.7 1.8 7.2 3.1c-1.3-.4-2.8-.1-3.8.9S2.1 6.5 2.5 7.8C1.2 8.3.3 9.6.3 11s.9 2.7 2.2 3.2c-.4 1.3-.1 2.8.9 3.8s2.5 1.3 3.8.9c.5 1.3 1.8 2.2 3.2 2.2s2.7-.9 3.2-2.2c1.3.4 2.8.1 3.8-.9s1.3-2.5.9-3.8c1.3-.5 2.1-1.8 2.1-3.2Zm-11 4.6-3.8-3.8 1.4-1.4 2.4 2.4 5.6-6.1 1.5 1.3-7.1 7.6Z"/></svg>',
};

/* ---------- 描画: カード ---------- */
function postHTML(card, { listed = false } = {}) {
  const a = authorOf(card);
  const views = state.views[card.id] || 0;
  const rc = replyCount(card);
  const mine = memosOf(card.id).length > 0;
  return `
    <div class="avatar">${a.icon}</div>
    <div class="post-body">
      <div class="post-head">
        <span class="post-name">${esc(a.name)}</span>
        <span class="post-meta">@${esc(a.handle)} · <span class="post-tag">#${esc(card.category)}</span></span>
      </div>
      <p class="post-text">${esc(card.text)}</p>
      ${card.isQuestion ? '<span class="q-chip">💬 リプ欄に回答あり</span>' : ''}
      <div class="actions">
        <button class="act reply${mine ? ' has-memo' : ''}" data-act="reply" aria-label="リプライ">
          <span class="ico">${ICON.reply}</span><span class="num" data-rc="${card.id}">${fmtCount(rc)}</span>
        </button>
        <button class="act listin${listed ? ' on' : ''}" data-act="${listed ? 'unlist' : 'listin'}" aria-label="${listed ? 'リストから外す' : 'リスイン'}">
          <span class="ico">${listed ? ICON.unlist : ICON.listin}</span><span class="num">${listed ? '外す' : ''}</span>
        </button>
        <span class="act views" aria-label="表示回数">
          <span class="ico">${ICON.views}</span><span class="num" data-vc="${card.id}">${fmtCount(views)}</span>
        </span>
      </div>
    </div>`;
}

function makePost(card, opts) {
  const el = document.createElement('article');
  el.className = 'post';
  el.dataset.id = card.id;
  el.innerHTML = postHTML(card, opts);
  return el;
}

function refreshCounts(id) {
  const card = cardMap.get(id);
  if (!card) return;
  const v = fmtCount(state.views[id] || 0);
  document.querySelectorAll(`[data-vc="${id}"]`).forEach((n) => { n.textContent = v; });
  const r = fmtCount(replyCount(card));
  const mine = memosOf(id).length > 0;
  document.querySelectorAll(`[data-rc="${id}"]`).forEach((n) => {
    n.textContent = r;
    n.closest('.act')?.classList.toggle('has-memo', mine);
  });
}

/* ---------- view カウント ---------- */
const viewObserver = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    const el = e.target;
    if (el.dataset.viewed) continue;
    el.dataset.viewed = '1';
    viewObserver.unobserve(el);
    const id = el.dataset.id;
    state.views[id] = (state.views[id] || 0) + 1;
    save();
    refreshCounts(id);
  }
}, { threshold: VIEW_THRESHOLD });

/* ---------- タイムライン ---------- */
let cards = [];
let cardMap = new Map();
let queue = [];
let round = 0;
const timeline = $('#timeline');
const sentinel = $('#sentinel');

function activeCards() { return cards.filter((c) => !state.listed[c.id]); }

function refillQueue() {
  const pool = activeCards();
  if (!pool.length) return false;
  // 直前に表示したカードが連続しないようにする
  const lastId = timeline.lastElementChild?.dataset?.id;
  let next = shuffle(pool);
  if (next.length > 1 && next[0].id === lastId) next.push(next.shift());
  queue = next;
  round++;
  if (round > 1) {
    const sep = document.createElement('div');
    sep.className = 'round-sep';
    sep.textContent = `🔁 ${round}周目 — シャッフルしてもう一度`;
    timeline.appendChild(sep);
  }
  return true;
}

function appendBatch() {
  let added = 0;
  while (added < BATCH) {
    if (!queue.length && !refillQueue()) break;
    const card = queue.shift();
    if (state.listed[card.id]) continue;
    const el = makePost(card);
    timeline.appendChild(el);
    viewObserver.observe(el);
    added++;
  }
  updateHomeEmpty();
}

function updateHomeEmpty() {
  const empty = !activeCards().length;
  sentinel.style.display = empty ? 'none' : '';
  let box = $('#home-empty');
  if (empty && !box) {
    box = document.createElement('div');
    box.id = 'home-empty';
    box.className = 'empty';
    box.innerHTML = '<h2>全部リスインしました 🎉</h2><p>リストからカードを外すと、またタイムラインに流れてきます。</p>';
    timeline.after(box);
  } else if (!empty && box) {
    box.remove();
  }
  $('#home-sub').textContent = `情報セキュリティマネジメント 科目A · ${activeCards().length}枚`;
}

const moreObserver = new IntersectionObserver((entries) => {
  if (entries.some((e) => e.isIntersecting)) appendBatch();
}, { rootMargin: '800px 0px' });

/* ---------- リスト ---------- */
const listline = $('#listline');

function renderList() {
  const ids = Object.keys(state.listed).sort((a, b) => state.listed[b] - state.listed[a]);
  listline.innerHTML = '';
  const valid = ids.filter((id) => cardMap.has(id));
  if (!valid.length) {
    listline.innerHTML = '<div class="empty"><h2>リストはまだ空です</h2><p>タイムラインのカードで <b>リスイン</b>（↑のアイコン）を押すと、ここに移動します。</p></div>';
  }
  for (const id of valid) listline.appendChild(makePost(cardMap.get(id), { listed: true }));
  updateListBadge();
}

function updateListBadge() {
  const n = Object.keys(state.listed).filter((id) => cardMap.has(id)).length;
  const badge = $('#list-badge');
  badge.hidden = n === 0;
  badge.textContent = n > 99 ? '99+' : String(n);
  $('#list-sub').textContent = `${n}件`;
}

function animateOut(el, done) {
  el.style.maxHeight = el.offsetHeight + 'px';
  el.classList.add('removing');
  setTimeout(() => {
    el.classList.add('collapsing');
    setTimeout(() => { el.remove(); done && done(); }, 350);
  }, 200);
}

function listIn(id, el) {
  state.listed[id] = Date.now();
  save(true);
  const anchor = el && el.parentNode === timeline ? el.nextElementSibling : null;
  // タイムライン上の同じカードをすべて取り除く
  timeline.querySelectorAll(`.post[data-id="${id}"]`).forEach((p) => {
    viewObserver.unobserve(p);
    if (p === el) animateOut(p); else p.remove();
  });
  queue = queue.filter((c) => c.id !== id);
  updateListBadge();
  updateHomeEmpty();
  toast('リストに追加しました', '元に戻す', () => undoListIn(id, anchor));
}

function undoListIn(id, anchor) {
  delete state.listed[id];
  save(true);
  const card = cardMap.get(id);
  if (card) {
    const p = makePost(card);
    p.dataset.viewed = '1'; // 直前に見ていたカードなので再カウントしない
    if (anchor && anchor.isConnected) timeline.insertBefore(p, anchor);
    else timeline.appendChild(p);
  }
  if (currentView === 'list') renderList();
  updateListBadge();
  updateHomeEmpty();
  if (threadCard?.id === id) renderThread();
}

function unlist(id, el) {
  delete state.listed[id];
  save(true);
  if (el) animateOut(el, () => { if (!listline.querySelector('.post')) renderList(); });
  else if (currentView === 'list') renderList();
  // タイムラインに戻ったカードは、残りのキューのどこかに差し込む
  const card = cardMap.get(id);
  if (card) queue.splice(Math.floor(Math.random() * (queue.length + 1)), 0, card);
  updateListBadge();
  updateHomeEmpty();
  if (!timeline.querySelector('.post')) appendBatch();
  toast('タイムラインに戻しました');
}

/* ---------- 画面切り替え ---------- */
let currentView = 'home';
const scrollPos = { home: 0, list: 0 };
function switchView(name) {
  if (name === currentView) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  scrollPos[currentView] = window.scrollY;
  currentView = name;
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${name}`));
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
  if (name === 'list') renderList();
  window.scrollTo(0, scrollPos[name] || 0);
}
document.querySelectorAll('.nav-btn').forEach((b) => b.addEventListener('click', () => switchView(b.dataset.view)));

/* ---------- リプ欄 ---------- */
const thread = $('#thread');
const threadMain = $('#thread-main');
const threadReplies = $('#thread-replies');
const composer = $('#composer');
const input = $('#composer-input');
const submitBtn = $('#composer-submit');
let threadCard = null;

function openThread(id) {
  const card = cardMap.get(id);
  if (!card) return;
  threadCard = card;
  renderThread();
  $('#thread-scroll').scrollTop = 0;
  thread.classList.add('open');
  thread.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  history.pushState({ thread: id }, '');
}

function closeThread(fromPop) {
  if (!thread.classList.contains('open')) return;
  thread.classList.remove('open');
  thread.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
  input.blur();
  threadCard = null;
  if (!fromPop && history.state?.thread) history.back();
}
window.addEventListener('popstate', () => closeThread(true));
$('#thread-back').addEventListener('click', () => closeThread());

function renderThread() {
  const card = threadCard;
  const a = authorOf(card);
  const listed = !!state.listed[card.id];
  const views = state.views[card.id] || 0;
  threadMain.innerHTML = `
    <div class="main-post" data-id="${card.id}">
      <div class="who">
        <div class="avatar avatar-lg">${a.icon}</div>
        <div class="names">
          <span class="post-name">${esc(a.name)}</span>
          <span class="post-meta">@${esc(a.handle)}</span>
        </div>
      </div>
      <p class="post-text">${esc(card.text)} <span class="post-tag">#${esc(card.category)}</span></p>
      <div class="stamp">${card.isQuestion ? '❓ 疑問形' : '❗ 断定形'} · <b data-vc="${card.id}">${fmtCount(views) || 0}</b> 件の表示</div>
      <div class="actions">
        <span class="act reply"><span class="ico">${ICON.reply}</span><span class="num" data-rc="${card.id}">${fmtCount(replyCount(card))}</span></span>
        <button class="act listin${listed ? ' on' : ''}" data-act="${listed ? 'unlist' : 'listin'}" aria-label="${listed ? 'リストから外す' : 'リスイン'}">
          <span class="ico">${listed ? ICON.unlist : ICON.listin}</span><span class="num">${listed ? 'リストから外す' : 'リスイン'}</span>
        </button>
      </div>
    </div>`;

  const replyTo = `<div class="reply-to">返信先: <span>@${esc(a.handle)}</span>さん</div>`;
  const frag = [];
  for (const r of card.replies || []) {
    const t = TONES[r.tone] || { ...DEFAULT_TONE, name: r.tone || DEFAULT_TONE.name };
    frag.push(`
      <article class="post">
        <div class="avatar">${t.icon}</div>
        <div class="post-body">
          <div class="post-head">
            <span class="post-name">${esc(t.name)}</span>${r.tone === 'teacher' ? ICON.verified : ''}
            <span class="post-meta">@${esc(t.handle)}</span>
          </div>
          ${replyTo}
          <p class="post-text">${esc(r.text)}</p>
        </div>
      </article>`);
  }
  for (const m of memosOf(card.id)) {
    frag.push(`
      <article class="post mine">
        <div class="avatar">🫵</div>
        <div class="post-body">
          <div class="post-head">
            <span class="post-name">自分メモ</span>
            <span class="post-meta">@me · ${fmtAgo(m.ts)}</span>
            <button class="memo-del" data-del="${m.id}" aria-label="メモを削除">削除</button>
          </div>
          ${replyTo}
          <p class="post-text">${esc(m.text)}</p>
        </div>
      </article>`);
  }
  frag.push('<div class="thread-end">下の入力欄から、自分用のメモをリプとして残せます ✍️</div>');
  threadReplies.innerHTML = frag.join('');
}

threadMain.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-act]');
  if (!btn || !threadCard) return;
  const id = threadCard.id;
  if (btn.dataset.act === 'listin') {
    listIn(id, null);
  } else if (btn.dataset.act === 'unlist') {
    unlist(id, null);
  }
  renderThread();
});

threadReplies.addEventListener('click', (e) => {
  const del = e.target.closest('[data-del]');
  if (!del || !threadCard) return;
  if (!confirm('このメモを削除しますか？')) return;
  const id = threadCard.id;
  state.memos[id] = memosOf(id).filter((m) => m.id !== del.dataset.del);
  if (!state.memos[id].length) delete state.memos[id];
  save(true);
  renderThread();
  refreshCounts(id);
});

function autosize() {
  input.style.height = 'auto';
  input.style.height = Math.min(input.scrollHeight, 140) + 'px';
  submitBtn.disabled = !input.value.trim();
}
input.addEventListener('input', autosize);

composer.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text || !threadCard) return;
  const id = threadCard.id;
  const memo = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text, ts: Date.now() };
  state.memos[id] = [...memosOf(id), memo];
  save(true);
  input.value = '';
  autosize();
  renderThread();
  refreshCounts(id);
  const sc = $('#thread-scroll');
  sc.scrollTo({ top: sc.scrollHeight, behavior: 'smooth' });
  toast('メモをポストしました');
});

/* ---------- カード上のボタン ---------- */
function onPostClick(e) {
  const btn = e.target.closest('[data-act]');
  const post = e.target.closest('.post');
  if (!post) return;
  const id = post.dataset.id;
  if (!btn) { openThread(id); return; } // カード本体タップでもリプ欄を開く
  const act = btn.dataset.act;
  if (act === 'reply') openThread(id);
  else if (act === 'listin') listIn(id, post);
  else if (act === 'unlist') unlist(id, post);
}
timeline.addEventListener('click', onPostClick);
listline.addEventListener('click', onPostClick);

/* ---------- トースト ---------- */
let toastTimer = 0;
function toast(msg, actionLabel, action) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${actionLabel ? `<button type="button">${esc(actionLabel)}</button>` : ''}`;
  if (actionLabel) {
    t.querySelector('button').onclick = () => { t.classList.remove('show'); action(); };
  }
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), actionLabel ? 4000 : 2000);
}

/* ---------- 起動 ---------- */
async function boot() {
  try {
    const res = await fetch('cards.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.status);
    cards = await res.json();
  } catch (err) {
    timeline.innerHTML = `<div class="empty"><h2>カードを読み込めませんでした</h2><p>cards.json の取得に失敗しました（${esc(err.message)}）。<br>ローカルで開く場合は簡易サーバー経由で開いてください。</p></div>`;
    sentinel.style.display = 'none';
    return;
  }
  cardMap = new Map(cards.map((c) => [c.id, c]));
  updateListBadge();
  appendBatch();
  moreObserver.observe(sentinel);
}
boot();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
