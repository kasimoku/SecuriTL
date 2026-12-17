'use strict';

/* =========================================================
 * SecuriTL — 情報セキュリティマネジメント 暗記タイムライン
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
// 1アカウント＝1アイコン（リプ主の絵文字とは重ならないようにしている）
const AUTHORS = [
  { name: '受験生A',           handle: 'juken_a',        icon: '🦊' },
  { name: 'セキュマネ勉強中',   handle: 'sg_benkyo',      icon: '🐧' },
  { name: '情シスの新人',       handle: 'joshis_new',     icon: '🐣' },
  { name: '朝活セキュ',         handle: 'asakatsu_sg',    icon: '🌅' },
  { name: '通勤電車で暗記',     handle: 'tsukin_anki',    icon: '🚃' },
  { name: '過去問ゾンビ',       handle: 'kakomon_zombie', icon: '🧟' },
  { name: '合格したい人',       handle: 'gokaku_shitai',  icon: '🌸' },
  { name: 'IPA信者',            handle: 'ipa_fan',        icon: '🦉' },
  { name: '総務のひと',         handle: 'somu_hito',      icon: '🐼' },
  { name: '夜型受験生',         handle: 'yorugata_sg',    icon: '🌙' },
  { name: 'リスク保有系女子',   handle: 'risk_hoyu',      icon: '🦩' },
  { name: 'ゼロトラスト太郎',   handle: 'zerotrust_taro', icon: '🛡️' },
];

// 試験と関係ない雑談ポスト用のアカウント。カードの "author" にキーを書くとこちらが使われる
const EXTRA_AUTHORS = {
  kusonemui: { name: 'kuso-nemui3世',          handle: 'kuso_nemui_3rd',   icon: '😪' },
  sushi:     { name: '寿司食うンゴwww（勝鬨）', handle: 'sushi_kachidoki',  icon: '🍣' },
  teiji:     { name: '定時で帰りたい侍',       handle: 'teiji_samurai',    icon: '🏯' },
  futon:     { name: '布団から出られない',     handle: 'futon_deraren',    icon: '🛏️' },
  genkai:    { name: '限界社畜',               handle: 'genkai_shachiku',  icon: '🫠' },
  neko:      { name: '猫のしもべ',             handle: 'neko_no_shimobe',  icon: '🐈' },
  cupmen:    { name: '深夜のカップ麺',         handle: 'shinya_cupmen',    icon: '🍜' },
  oshi:      { name: '推し活しかしてない',     handle: 'oshikatsu_only',   icon: '🪩' },
  kintore:   { name: '筋トレ教祖',             handle: 'kintore_kyouso',   icon: '💪' },
  tenki:     { name: '天気の話しかしない人',   handle: 'tenki_no_hanashi', icon: '☔' },
  goji:      { name: '誤字王',                 handle: 'goji_king',        icon: '👑' },
  ojisan:    { name: '謎のおじさん',           handle: 'nazo_no_ojisan',   icon: '🥸' },
};

/* ---------- 保存 ---------- */
function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const s = raw ? JSON.parse(raw) : {};
    return { views: s.views || {}, memos: s.memos || {}, listed: s.listed || {}, favs: s.favs || {}, replyFavs: s.replyFavs || {}, posts: s.posts || [] };
  } catch {
    return { views: {}, memos: {}, listed: {}, favs: {}, replyFavs: {}, posts: [] };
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
const norm = (s) => String(s).normalize('NFKC').toLowerCase();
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
// 自分で投稿したカードの投稿者
const ME = { name: '自分', handle: 'me', icon: '🫵' };
const MY_CATEGORY = 'マイカード';
const isMine = (card) => card.author === 'me';

function authorOf(card) {
  if (isMine(card)) return ME;
  // author は雑談アカウントのキー、または元の12アカウントのハンドル（juken_a など）
  return EXTRA_AUTHORS[card.author]
    || AUTHORS.find((a) => a.handle === card.author)
    || AUTHORS[hash(card.id) % AUTHORS.length];
}
const memosOf = (id) => state.memos[id] || [];
// ファボ数 = 出題頻度に応じた初期値（cards.json の likes）＋ 自分のファボ
const likeCount = (card) => (card.likes || 0) + (state.favs[card.id] ? 1 : 0);
// リプのファボ。キーは「カードID:r番号」（cards.json のリプ）か「カードID:mメモID」（自分メモ）
const replyKey = (cardId, i) => `${cardId}:r${i}`;
const memoKey = (cardId, memoId) => `${cardId}:m${memoId}`;
// 既存リプの初期ファボ数は、親カードのファボ数の1〜5割くらいを ID から決め打ちで割り振る
const replyBaseLikes = (card, key) => key.includes(':r')
  ? Math.round((card.likes || 0) * (0.1 + (hash(key) % 41) / 100))
  : 0;
const replyLikeCount = (card, key) => replyBaseLikes(card, key) + (state.replyFavs[key] ? 1 : 0);
const replyCount = (card) => (card.replies?.length || 0) + memosOf(card.id).length;

/* ---------- 絞り込み（ハッシュタグ・検索） ---------- */
const filter = { tag: '', terms: [] };
const searchIndex = new Map(); // id -> 正規化済みの検索対象文字列

function indexCard(card) {
  const memoText = memosOf(card.id).map((m) => m.text).join(' ');
  const replyText = (card.replies || []).map((r) => r.text).join(' ');
  searchIndex.set(card.id, norm(`${card.text} #${card.category} ${replyText} ${memoText}`));
}
function matches(card) {
  if (filter.tag && card.category !== filter.tag) return false;
  if (!filter.terms.length) return true;
  const hay = searchIndex.get(card.id) || '';
  return filter.terms.every((t) => hay.includes(t));
}
const isFiltering = () => !!(filter.tag || filter.terms.length);

// 本文中の検索語をハイライト（エスケープした上で <mark> を挿入）
function highlight(raw) {
  if (!filter.terms.length) return esc(raw);
  // 1文字ずつ正規化し、正規化後の位置 → 元の文字の位置 の対応表を作る
  // （「…」→「...」のように NFKC で長さが変わる文字があってもズレない）
  const chars = Array.from(String(raw));
  let lower = '';
  const origin = [];
  chars.forEach((c, i) => {
    const n = norm(c);
    lower += n;
    for (let k = 0; k < n.length; k++) origin.push(i);
  });
  const marks = new Array(chars.length).fill(false);
  for (const t of filter.terms) {
    let i = lower.indexOf(t);
    while (i !== -1) {
      for (let k = i; k < i + t.length; k++) marks[origin[k]] = true;
      i = lower.indexOf(t, i + t.length);
    }
  }
  let out = '';
  let open = false;
  chars.forEach((c, i) => {
    if (marks[i] && !open) { out += '<mark>'; open = true; }
    if (!marks[i] && open) { out += '</mark>'; open = false; }
    out += esc(c);
  });
  return open ? out + '</mark>' : out;
}

/* ---------- アイコン ---------- */
const ICON = {
  reply: '<svg viewBox="0 0 24 24"><path d="M1.75 10c0-4.42 3.58-8 8-8h4.36c4.48 0 8.11 3.63 8.11 8.11 0 2.95-1.6 5.66-4.19 7.08l-8.03 4.4v-3.6h-.07c-4.49.1-8.18-3.51-8.18-7.99Zm8-6c-3.32 0-6 2.69-6 6 0 3.37 2.77 6.08 6.13 6.01l.35-.01h1.77v2.24l5.06-2.77c1.94-1.07 3.16-3.11 3.16-5.36A6.11 6.11 0 0 0 14.11 4H9.75Z"/></svg>',
  listin: '<svg viewBox="0 0 24 24"><path d="M12 2.59 17.7 8.3l-1.41 1.41L13 6.41V16h-2V6.41L7.7 9.71 6.3 8.3 12 2.59ZM21 15l-.02 3.51c0 1.38-1.12 2.49-2.5 2.49H5.5A2.5 2.5 0 0 1 3 18.5V15h2v3.5c0 .28.22.5.5.5h12.98c.28 0 .5-.22.5-.5L19 15h2Z"/></svg>',
  unlist: '<svg viewBox="0 0 24 24"><path d="M12 16.41 6.3 10.7l1.4-1.41L11 12.59V3h2v9.59l3.3-3.3 1.4 1.41L12 16.41ZM21 15l-.02 3.51c0 1.38-1.12 2.49-2.5 2.49H5.5A2.5 2.5 0 0 1 3 18.5V15h2v3.5c0 .28.22.5.5.5h12.98c.28 0 .5-.22.5-.5L19 15h2Z"/></svg>',
  fav: '<svg viewBox="0 0 24 24"><path d="m12 2.5 2.9 6.06 6.6.8-4.86 4.56 1.24 6.58L12 17.27 6.12 20.5l1.24-6.58L2.5 9.36l6.6-.8L12 2.5Zm0 4.62-1.57 3.28-3.6.44 2.65 2.48-.68 3.58L12 15.15l3.2 1.75-.68-3.58 2.65-2.48-3.6-.44L12 7.12Z"/></svg>',
  favOn: '<svg viewBox="0 0 24 24"><path d="m12 2.5 2.9 6.06 6.6.8-4.86 4.56 1.24 6.58L12 17.27 6.12 20.5l1.24-6.58L2.5 9.36l6.6-.8L12 2.5Z"/></svg>',
  views: '<svg viewBox="0 0 24 24"><path d="M8.75 21V3h2v18h-2ZM18 21V8.5h2V21h-2ZM4 21l.004-10h2L6 21H4Zm9.248 0v-7h2v7h-2Z"/></svg>',
  verified: '<svg class="verified" viewBox="0 0 22 22"><path d="M20.4 11c0-1.4-.9-2.7-2.2-3.2.4-1.3.1-2.8-.9-3.8s-2.5-1.3-3.8-.9C13 1.8 11.7.9 10.3.9S7.7 1.8 7.2 3.1c-1.3-.4-2.8-.1-3.8.9S2.1 6.5 2.5 7.8C1.2 8.3.3 9.6.3 11s.9 2.7 2.2 3.2c-.4 1.3-.1 2.8.9 3.8s2.5 1.3 3.8.9c.5 1.3 1.8 2.2 3.2 2.2s2.7-.9 3.2-2.2c1.3.4 2.8.1 3.8-.9s1.3-2.5.9-3.8c1.3-.5 2.1-1.8 2.1-3.2Zm-11 4.6-3.8-3.8 1.4-1.4 2.4 2.4 5.6-6.1 1.5 1.3-7.1 7.6Z"/></svg>',
};

function favBtnHTML(card) {
  const on = !!state.favs[card.id];
  return `<button class="act fav${on ? ' on' : ''}" data-act="fav" data-fav="${card.id}" aria-label="${on ? 'ファボを取り消す' : 'ファボ'}" aria-pressed="${on}">
      <span class="ico">${on ? ICON.favOn : ICON.fav}</span><span class="num">${fmtCount(likeCount(card))}</span>
    </button>`;
}
// カードに添付された画像（ファイル名に空白や全角文字があるので URL エンコードする）
const mediaHTML = (card) => card.image
  ? `<div class="post-media"><img src="${esc(encodeURI(card.image))}" alt="" loading="lazy" decoding="async"></div>`
  : '';
const tagHTML = (cat) => `<span class="post-tag" data-tag="${esc(cat)}" role="link">#${esc(cat)}</span>`;

// リプのキーから、親カード・リプ本文・リプ主を引く（消えたメモなどは null）
function resolveReply(key) {
  const m = /^(.+):([rm])(.+)$/.exec(key);
  if (!m) return null;
  const card = cardMap.get(m[1]);
  if (!card) return null;
  if (m[2] === 'r') {
    const r = card.replies?.[Number(m[3])];
    if (!r) return null;
    const t = TONES[r.tone] || { ...DEFAULT_TONE, name: r.tone || DEFAULT_TONE.name };
    return { card, key, text: r.text, name: t.name, handle: t.handle, icon: t.icon, verified: r.tone === 'teacher' };
  }
  const memo = memosOf(card.id).find((x) => x.id === m[3]);
  if (!memo) return null;
  return { card, key, text: memo.text, name: '自分メモ', handle: 'me', icon: '🫵', memo };
}
const isReplyKey = (id) => !cardMap.has(id) && /:[rm]/.test(id);

// リプ1件の HTML（リプ欄とファボ一覧で共用）
function replyArticleHTML(r, { inFolder = false } = {}) {
  const a = authorOf(r.card);
  const meta = r.memo ? `@me · ${fmtAgo(r.memo.ts)}` : `@${esc(r.handle)}`;
  const del = r.memo && !inFolder ? `<button class="memo-del" data-del="${r.memo.id}" aria-label="メモを削除">削除</button>` : '';
  return `
      <article class="post${r.memo ? ' mine' : ''}${inFolder ? ' reply-post' : ''}" data-id="${r.card.id}" data-rkey="${r.key}">
        <div class="avatar">${r.icon}</div>
        <div class="post-body">
          <div class="post-head">
            <span class="post-name">${esc(r.name)}</span>${r.verified ? ICON.verified : ''}
            <span class="post-meta">${meta}</span>
            ${del}
          </div>
          <div class="reply-to">返信先: <span>@${esc(a.handle)}</span>さん</div>
          <p class="post-text">${highlight(r.text)}</p>
          ${inFolder ? `<div class="reply-parent">${highlight(r.card.text)}</div>` : ''}
          ${replyFavBtnHTML(r.card, r.key)}
        </div>
      </article>`;
}

function replyFavBtnHTML(card, key) {
  const on = !!state.replyFavs[key];
  return `<div class="actions reply-actions">
      <button class="act fav${on ? ' on' : ''}" data-act="rfav" data-rfav="${key}" aria-label="${on ? 'ファボを取り消す' : 'ファボ'}" aria-pressed="${on}">
        <span class="ico">${on ? ICON.favOn : ICON.fav}</span><span class="num">${fmtCount(replyLikeCount(card, key))}</span>
      </button>
    </div>`;
}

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
        <span class="post-meta">@${esc(a.handle)} · ${isMine(card) ? fmtAgo(card.ts) + ' · ' : ''}${tagHTML(card.category)}</span>
      </div>
      <p class="post-text">${highlight(card.text)}</p>
      ${mediaHTML(card)}
      ${card.isQuestion && replyCount(card) ? '<span class="q-chip">💬 リプ欄に回答あり</span>' : ''}
      <div class="actions">
        <button class="act reply${mine ? ' has-memo' : ''}" data-act="reply" aria-label="リプライ">
          <span class="ico">${ICON.reply}</span><span class="num" data-rc="${card.id}">${fmtCount(rc)}</span>
        </button>
        <button class="act listin${listed ? ' on' : ''}" data-act="${listed ? 'unlist' : 'listin'}" aria-label="${listed ? 'リストから外す' : 'リスイン'}">
          <span class="ico">${listed ? ICON.unlist : ICON.listin}</span><span class="num">${listed ? '外す' : ''}</span>
        </button>
        ${favBtnHTML(card)}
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

function refreshFav(id, pop) {
  const on = !!state.favs[id];
  const card = cardMap.get(id);
  document.querySelectorAll(`[data-fav="${id}"]`).forEach((b) => {
    if (card) b.querySelector('.num').textContent = fmtCount(likeCount(card));
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', on ? 'ファボを取り消す' : 'ファボ');
    b.querySelector('.ico').innerHTML = on ? ICON.favOn : ICON.fav;
    if (pop && on) {
      b.classList.remove('pop');
      void b.offsetWidth; // アニメーションを再生し直す
      b.classList.add('pop');
    }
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
const homeEmpty = $('#home-empty');

const timelineCards = () => cards.filter((c) => !state.listed[c.id] && matches(c));

function refillQueue() {
  const pool = timelineCards();
  if (!pool.length) return false;
  // 直前に表示したカードが連続しないようにする
  const lastId = timeline.querySelector('.post:last-of-type')?.dataset?.id;
  const next = shuffle(pool);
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
    if (state.listed[card.id] || !matches(card)) continue;
    const el = makePost(card);
    timeline.appendChild(el);
    viewObserver.observe(el);
    added++;
  }
  updateHomeEmpty();
}

// 絞り込み条件が変わったらタイムラインを作り直す
function resetTimeline() {
  timeline.querySelectorAll('.post').forEach((p) => viewObserver.unobserve(p));
  timeline.innerHTML = '';
  queue = [];
  round = 0;
  appendBatch();
}

function updateHomeEmpty() {
  const n = timelineCards().length;
  sentinel.style.display = n ? '' : 'none';
  if (n) {
    homeEmpty.innerHTML = '';
  } else if (isFiltering()) {
    homeEmpty.innerHTML = `<div class="empty"><h2>見つかりませんでした 🔍</h2><p>${esc(filterLabel())} に一致するカードはタイムラインにありません。</p></div>`;
  } else {
    homeEmpty.innerHTML = '<div class="empty"><h2>全部リスインしました 🎉</h2><p>リストからカードを外すと、またタイムラインに流れてきます。</p></div>';
  }
  if (currentView === 'home') updateHeader();
}

const moreObserver = new IntersectionObserver((entries) => {
  if (currentView === 'home' && entries.some((e) => e.isIntersecting)) appendBatch();
}, { rootMargin: '800px 0px' });

/* ---------- フォルダ（リスト・ファボ） ---------- */
const listline = $('#listline');
const favline = $('#favline');
const FOLDERS = {
  list: {
    el: listline, store: () => state.listed, opts: { listed: true },
    empty: '<h2>リストはまだ空です</h2><p>カードの <b>リスイン</b>（↑のアイコン）を押すと、タイムラインから外れてここに移動します。</p>',
  },
  fav: {
    el: favline, store: () => state.favs, opts: {},
    empty: '<h2>ファボはまだありません</h2><p>カードの ☆ を押すとここに集まります。タイムラインからは消えません。</p>',
  },
};

// ファボ一覧はカードとリプが混ざる（リプはキー「カードID:r0」などで入っている）
function folderIds(kind) {
  const store = FOLDERS[kind].store();
  const ids = Object.keys(store).filter((id) => cardMap.has(id));
  if (kind === 'fav') ids.push(...Object.keys(state.replyFavs).filter((k) => resolveReply(k)));
  const ts = (id) => store[id] ?? state.replyFavs[id];
  return ids.sort((a, b) => ts(b) - ts(a));
}

// 絞り込み: リプは親カードのハッシュタグと、リプ本文で判定する
function entryMatches(id) {
  if (!isReplyKey(id)) return matches(cardMap.get(id));
  const r = resolveReply(id);
  if (filter.tag && r.card.category !== filter.tag) return false;
  const hay = norm(r.text);
  return filter.terms.every((t) => hay.includes(t));
}

function renderFolder(kind) {
  const f = FOLDERS[kind];
  const all = folderIds(kind);
  const shown = all.filter(entryMatches);
  f.el.innerHTML = '';
  if (!all.length) {
    f.el.innerHTML = `<div class="empty">${f.empty}</div>`;
  } else if (!shown.length) {
    f.el.innerHTML = `<div class="empty"><h2>見つかりませんでした 🔍</h2><p>${esc(filterLabel())} に一致するカードはありません。</p></div>`;
  }
  for (const id of shown) {
    if (isReplyKey(id)) {
      f.el.insertAdjacentHTML('beforeend', replyArticleHTML(resolveReply(id), { inFolder: true }));
      continue;
    }
    const card = cardMap.get(id);
    f.el.appendChild(makePost(card, { ...f.opts, listed: !!state.listed[id] }));
  }
  updateHeader();
}

function updateBadges() {
  const set = (el, n) => { el.hidden = n === 0; el.textContent = n > 99 ? '99+' : String(n); };
  set($('#list-badge'), folderIds('list').length);
  set($('#fav-badge'), folderIds('fav').length);
}

function animateOut(el, done) {
  el.style.maxHeight = el.offsetHeight + 'px';
  el.classList.add('removing');
  setTimeout(() => {
    el.classList.add('collapsing');
    setTimeout(() => { el.remove(); done && done(); }, 350);
  }, 200);
}

/* ---------- リスイン ---------- */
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
  syncFolderButtons(id);
  updateBadges();
  updateHomeEmpty();
  toast('リストに追加しました', '元に戻す', () => undoListIn(id, anchor));
}

function undoListIn(id, anchor) {
  delete state.listed[id];
  save(true);
  const card = cardMap.get(id);
  if (card && matches(card)) {
    const p = makePost(card);
    p.dataset.viewed = '1'; // 直前に見ていたカードなので再カウントしない
    if (anchor && anchor.isConnected) timeline.insertBefore(p, anchor);
    else timeline.appendChild(p);
  }
  if (currentView === 'list') renderFolder('list');
  syncFolderButtons(id);
  updateBadges();
  updateHomeEmpty();
  if (threadCard?.id === id) renderThread();
}

function unlist(id, el) {
  delete state.listed[id];
  save(true);
  if (el) animateOut(el, () => { if (!listline.querySelector('.post')) renderFolder('list'); });
  else if (currentView === 'list') renderFolder('list');
  // タイムラインに戻ったカードは、残りのキューのどこかに差し込む
  const card = cardMap.get(id);
  if (card) queue.splice(Math.floor(Math.random() * (queue.length + 1)), 0, card);
  syncFolderButtons(id);
  updateBadges();
  updateHomeEmpty();
  if (!timeline.querySelector('.post')) appendBatch();
  toast('タイムラインに戻しました');
}

// ファボ一覧に表示中のカードのリスインボタンを最新状態にする
function syncFolderButtons(id) {
  const card = cardMap.get(id);
  if (!card) return;
  favline.querySelectorAll(`.post[data-id="${id}"]:not([data-rkey])`).forEach((p) => {
    p.innerHTML = postHTML(card, { listed: !!state.listed[id] });
  });
}

/* ---------- ファボ ---------- */
function toggleFav(id, el) {
  if (state.favs[id]) {
    delete state.favs[id];
    // ファボ一覧で取り消したら一覧から消す（タイムラインには影響しない）
    if (el && el.parentNode === favline) {
      animateOut(el, () => { if (!favline.querySelector('.post')) renderFolder('fav'); });
    }
  } else {
    state.favs[id] = Date.now();
  }
  save(true);
  refreshFav(id, true);
  updateBadges();
  if (currentView === 'fav') updateHeader();
}

/* ---------- ヘッダー（検索・ハッシュタグ） ---------- */
let currentView = 'home';
const VIEW_META = {
  home: { title: 'ホーム', logo: '🔐' },
  list: { title: 'リスト', logo: '📂' },
  fav:  { title: 'ファボ', logo: '⭐' },
};
const searchInput = $('#search');
const searchClear = $('#search-clear');
const tagbar = $('#tagbar');

function filterLabel() {
  const parts = [];
  if (filter.tag) parts.push(`#${filter.tag}`);
  if (filter.terms.length) parts.push(`「${searchInput.value.trim()}」`);
  return parts.join(' ');
}

function updateHeader() {
  const meta = VIEW_META[currentView];
  $('#view-title').textContent = meta.title;
  $('#view-logo').textContent = meta.logo;
  let text;
  if (currentView === 'home') {
    const n = timelineCards().length;
    text = isFiltering() ? `${filterLabel()} · ${n}枚` : `情報セキュリティマネジメント 科目A · ${n}枚`;
  } else {
    const all = folderIds(currentView);
    const n = all.filter(entryMatches).length;
    text = isFiltering() ? `${filterLabel()} · ${n} / ${all.length}件` : `${all.length}件`;
  }
  $('#view-count').textContent = text;
}

function renderTagbar() {
  const counts = new Map();
  for (const c of cards) counts.set(c.category, (counts.get(c.category) || 0) + 1);
  const chips = [`<button class="tag-chip${filter.tag ? '' : ' active'}" data-chip="">すべて</button>`];
  for (const [cat, n] of counts) {
    chips.push(`<button class="tag-chip${filter.tag === cat ? ' active' : ''}" data-chip="${esc(cat)}">#${esc(cat)}<span class="n">${n}</span></button>`);
  }
  tagbar.innerHTML = chips.join('');
}

function applyFilter() {
  renderTagbar();
  if (currentView === 'home') resetTimeline();
  else renderFolder(currentView);
  // 他の画面は切り替え時に作り直す
  stale = new Set(['home', 'list', 'fav'].filter((v) => v !== currentView));
  window.scrollTo(0, 0);
  showTopbar();
  updateHeader();
  // 選択中のタグが見えるようにスクロール
  tagbar.querySelector('.tag-chip.active')?.scrollIntoView({ inline: 'center', block: 'nearest' });
}
let stale = new Set();

function setTag(tag) {
  filter.tag = filter.tag === tag ? '' : tag; // 同じタグをもう一度押したら解除
  applyFilter();
}

tagbar.addEventListener('click', (e) => {
  const chip = e.target.closest('[data-chip]');
  if (chip) setTag(chip.dataset.chip);
});

let searchTimer = 0;
searchInput.addEventListener('input', () => {
  searchClear.hidden = !searchInput.value;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    const terms = norm(searchInput.value).split(/\s+/).filter(Boolean);
    if (terms.join(' ') === filter.terms.join(' ')) return;
    filter.terms = terms;
    applyFilter();
  }, 250);
});
searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') searchInput.blur(); // スマホのキーボードを閉じる
});
searchClear.addEventListener('click', () => {
  searchInput.value = '';
  searchClear.hidden = true;
  if (filter.terms.length) { filter.terms = []; applyFilter(); }
  searchInput.focus();
});

// 下スクロールでヘッダーを隠し、上スクロールで出す
const topbar = $('#topbar');
let lastY = 0;
function showTopbar() { topbar.classList.remove('hidden'); }
window.addEventListener('scroll', () => {
  const y = window.scrollY;
  if (document.activeElement === searchInput || y < 120) showTopbar();
  else if (y > lastY + 6) topbar.classList.add('hidden');
  else if (y < lastY - 6) showTopbar();
  lastY = y;
}, { passive: true });

/* ---------- 画面切り替え ---------- */
const scrollPos = { home: 0, list: 0, fav: 0 };
function switchView(name) {
  if (name === currentView) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  scrollPos[currentView] = window.scrollY;
  currentView = name;
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${name}`));
  document.querySelectorAll('.nav-btn[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
  if (name === 'home') {
    if (stale.has('home')) { stale.delete('home'); resetTimeline(); scrollPos.home = 0; }
  } else {
    renderFolder(name);
    if (stale.has(name)) { stale.delete(name); scrollPos[name] = 0; }
  }
  updateHeader();
  showTopbar();
  window.scrollTo(0, scrollPos[name] || 0);
}
document.querySelectorAll('.nav-btn[data-view]').forEach((b) => b.addEventListener('click', () => switchView(b.dataset.view)));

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
        ${isMine(card) ? '<button class="memo-del card-del" data-act="delete" aria-label="このカードを削除">削除</button>' : ''}
      </div>
      <p class="post-text">${highlight(card.text)} ${tagHTML(card.category)}</p>
      ${mediaHTML(card)}
      <div class="stamp">${card.isQuestion ? '❓ 疑問形' : '❗ 断定形'} · <b data-vc="${card.id}">${fmtCount(views) || 0}</b> 件の表示</div>
      <div class="actions">
        <span class="act reply"><span class="ico">${ICON.reply}</span><span class="num" data-rc="${card.id}">${fmtCount(replyCount(card))}</span></span>
        <button class="act listin${listed ? ' on' : ''}" data-act="${listed ? 'unlist' : 'listin'}" aria-label="${listed ? 'リストから外す' : 'リスイン'}">
          <span class="ico">${listed ? ICON.unlist : ICON.listin}</span><span class="num">${listed ? '外す' : 'リスイン'}</span>
        </button>
        ${favBtnHTML(card)}
      </div>
    </div>`;

  const frag = [];
  (card.replies || []).forEach((_, i) => frag.push(replyArticleHTML(resolveReply(replyKey(card.id, i)))));
  for (const m of memosOf(card.id)) frag.push(replyArticleHTML(resolveReply(memoKey(card.id, m.id))));
  frag.push('<div class="thread-end">下の入力欄から、自分用のメモをリプとして残せます ✍️</div>');
  threadReplies.innerHTML = frag.join('');
}

threadMain.addEventListener('click', (e) => {
  if (!threadCard) return;
  const id = threadCard.id;
  const tag = e.target.closest('[data-tag]');
  if (tag) {
    closeThread();
    setTag(tag.dataset.tag);
    return;
  }
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;
  if (act === 'fav') { toggleFav(id, null); if (currentView === 'fav') renderFolder('fav'); return; }
  if (act === 'delete') { deleteMyCard(id); return; }
  if (act === 'listin') listIn(id, null);
  else if (act === 'unlist') unlist(id, null);
  renderThread();
});

function toggleReplyFav(key, el) {
  const r = resolveReply(key);
  if (!r) return;
  if (state.replyFavs[key]) {
    delete state.replyFavs[key];
    // ファボ一覧で取り消したら一覧から消す
    if (el && el.parentNode === favline) {
      animateOut(el, () => { if (!favline.querySelector('.post')) renderFolder('fav'); });
    }
  } else {
    state.replyFavs[key] = Date.now();
  }
  save(true);
  const on = !!state.replyFavs[key];
  document.querySelectorAll(`[data-rfav="${key}"]`).forEach((btn) => {
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on ? 'ファボを取り消す' : 'ファボ');
    btn.querySelector('.ico').innerHTML = on ? ICON.favOn : ICON.fav;
    btn.querySelector('.num').textContent = fmtCount(replyLikeCount(r.card, key));
    btn.classList.remove('pop');
    if (on) { void btn.offsetWidth; btn.classList.add('pop'); }
  });
  updateBadges();
  if (currentView === 'fav') updateHeader();
}

threadReplies.addEventListener('click', (e) => {
  if (!threadCard) return;
  const rfav = e.target.closest('[data-rfav]');
  if (rfav) { toggleReplyFav(rfav.dataset.rfav, null); if (currentView === 'fav') renderFolder('fav'); return; }
  const del = e.target.closest('[data-del]');
  if (!del) return;
  if (!confirm('このメモを削除しますか？')) return;
  const id = threadCard.id;
  state.memos[id] = memosOf(id).filter((m) => m.id !== del.dataset.del);
  if (!state.memos[id].length) delete state.memos[id];
  delete state.replyFavs[memoKey(id, del.dataset.del)];
  updateBadges();
  if (currentView === 'fav') renderFolder('fav');
  save(true);
  indexCard(threadCard);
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
  indexCard(threadCard); // メモの内容も検索対象にする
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
  const post = e.target.closest('.post');
  if (!post) return;
  const id = post.dataset.id;
  const tag = e.target.closest('[data-tag]');
  if (tag) { setTag(tag.dataset.tag); return; }
  const btn = e.target.closest('[data-act]');
  if (!btn) { openThread(id); return; } // カード本体タップでもリプ欄を開く
  if (btn.dataset.act === 'rfav') { toggleReplyFav(btn.dataset.rfav, post); return; }
  const act = btn.dataset.act;
  if (act === 'reply') openThread(id);
  else if (act === 'listin') listIn(id, post);
  else if (act === 'unlist') unlist(id, post);
  else if (act === 'fav') toggleFav(id, post);
}
timeline.addEventListener('click', onPostClick);
listline.addEventListener('click', onPostClick);
favline.addEventListener('click', onPostClick);

/* ---------- 投稿（自分のカード） ---------- */
const compose = $('#compose');
const composeForm = $('#compose-form');
const composeText = $('#compose-text');
const composeAnswer = $('#compose-answer');
const composeCat = $('#compose-cat');
const composeCount = $('#compose-count');
const composeSubmit = $('#compose-submit');
const composeType = $('#compose-type');
const MAX_LEN = 140;
const looksLikeQuestion = (t) => /[?？]/.test(t);

function openCompose() {
  // カテゴリの選択肢（マイカード＋既存カテゴリ。雑談も選べる）
  const cats = [MY_CATEGORY, ...new Set(cards.map((c) => c.category).filter((c) => c !== MY_CATEGORY))];
  const preset = filter.tag && cats.includes(filter.tag) ? filter.tag : MY_CATEGORY;
  composeCat.innerHTML = cats.map((c) => `<option${c === preset ? ' selected' : ''}>${esc(c)}</option>`).join('');
  updateCompose();
  compose.classList.add('open');
  compose.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  history.pushState({ compose: true }, '');
  setTimeout(() => composeText.focus(), 50);
}
function closeCompose(fromPop) {
  if (!compose.classList.contains('open')) return;
  compose.classList.remove('open');
  compose.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
  composeText.blur(); composeAnswer.blur();
  if (!fromPop && history.state?.compose) history.back();
}
window.addEventListener('popstate', () => closeCompose(true));
$('#compose-close').addEventListener('click', () => closeCompose());
$('#nav-compose').addEventListener('click', openCompose);

function updateCompose() {
  const t = composeText.value.trim();
  const len = Array.from(composeText.value).length;
  composeCount.textContent = MAX_LEN - len;
  composeCount.classList.toggle('over', len > MAX_LEN);
  composeType.textContent = t ? (looksLikeQuestion(t) ? '❓ 疑問形として投稿' : '❗ 断定形として投稿') : '';
  composeSubmit.disabled = !t || len > MAX_LEN;
  composeText.style.height = 'auto';
  composeText.style.height = Math.min(composeText.scrollHeight, 220) + 'px';
}
composeText.addEventListener('input', updateCompose);

composeForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = composeText.value.trim();
  if (!text || Array.from(text).length > MAX_LEN) return;
  const ts = Date.now();
  const card = {
    id: 'u' + ts.toString(36) + Math.random().toString(36).slice(2, 5),
    category: composeCat.value || MY_CATEGORY,
    author: 'me', ts, text, isQuestion: looksLikeQuestion(text), likes: 0, replies: [],
  };
  // 答え・解説は自分メモのリプとして付ける
  const answer = composeAnswer.value.trim();
  if (answer) state.memos[card.id] = [{ id: ts.toString(36) + 'a', text: answer, ts }];
  state.posts.push(card);
  save(true);
  cards.push(card);
  cardMap.set(card.id, card);
  indexCard(card);
  composeText.value = ''; composeAnswer.value = '';
  updateCompose();
  closeCompose();
  renderTagbar();
  // ホームの先頭に出す（絞り込み中で条件に合わなければ出さない）
  if (currentView !== 'home') switchView('home');
  if (matches(card)) {
    const el = makePost(card);
    timeline.prepend(el);
    viewObserver.observe(el);
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
  updateHomeEmpty();
  updateHeader();
  toast('カードをポストしました');
});

function deleteMyCard(id) {
  if (!confirm('このカードを削除しますか？（メモ・ファボ・view数も消えます）')) return;
  state.posts = state.posts.filter((c) => c.id !== id);
  for (const k of ['views', 'memos', 'listed', 'favs']) delete state[k][id];
  for (const k of Object.keys(state.replyFavs)) if (k.startsWith(id + ':')) delete state.replyFavs[k];
  save(true);
  cards = cards.filter((c) => c.id !== id);
  cardMap.delete(id);
  searchIndex.delete(id);
  queue = queue.filter((c) => c.id !== id);
  document.querySelectorAll(`.post[data-id="${id}"]`).forEach((p) => { viewObserver.unobserve(p); p.remove(); });
  closeThread();
  updateBadges();
  // 絞り込み中のタグのカードがなくなったら絞り込みを解除
  if (filter.tag && !cards.some((c) => c.category === filter.tag)) { filter.tag = ''; applyFilter(); }
  renderTagbar();
  if (currentView !== 'home') renderFolder(currentView);
  updateHomeEmpty();
  updateHeader();
  toast('カードを削除しました');
}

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
  cards = cards.concat(state.posts);
  cardMap = new Map(cards.map((c) => [c.id, c]));
  cards.forEach(indexCard);
  renderTagbar();
  updateBadges();
  appendBatch();
  updateHeader();
  moreObserver.observe(sentinel);
}
boot();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
