'use strict';
const $ = s => document.querySelector(s);
const KEY = 'b1-wortschatz', DAY = 864e5, ROUND = 20;
const GAPS = [0, 1, 3, 7, 16, 35]; // days until a word returns, by box

const words = WORDS.map(([topic, de, forms, en, ex, exEn, ctx]) => {
  const m = de.match(/^(der|die|das) (\p{Lu}.*)$/u);
  return { topic, de, forms, en, ex, exEn, ctx, art: m && m[1], noun: m && m[2], find: fold(de + ' ' + forms + ' ' + en) };
});

let saved = { box: {}, topic: '', dir: 'de' };
try { saved = Object.assign(saved, JSON.parse(localStorage.getItem(KEY))); } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} };

function fold(s) { // lets "uber" or "ueber" find "über"
  return s.toLowerCase().replace(/ß/g, 'ss').replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u')
    .normalize('NFD').replace(/\p{M}/gu, '');
}
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const inSet = (w, set) => set === '' || (set === 'basic' ? !!TOPICS[w.topic].basic
  : set === 'b1' ? !TOPICS[w.topic].basic : w.topic === +set);
const inTopic = () => words.filter(w => inSet(w, saved.topic));
const shuffle = a => {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const german = w => w.art ? `<span class="${w.art}">${w.art}</span> ${esc(w.noun)}` : esc(w.de);
function forms(w) {
  if (!w.forms) return '';
  if (!w.art) return esc(w.forms);
  return w.forms.startsWith('die ') ? 'Plural: ' + esc(w.forms) : w.forms[0].toUpperCase() + w.forms.slice(1);
}
const canSpeak = 'speechSynthesis' in window;
const sayBtn = (text, label = 'Listen') => canSpeak
  ? `<button class="say" data-say="${esc(text)}" aria-label="Listen: ${esc(text)}">${label}</button>` : '';
function speak(text) {
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'de-DE'; u.rate = .9;
  const v = speechSynthesis.getVoices().find(v => v.lang.startsWith('de'));
  if (v) u.voice = v;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}

/* Flashcards */
let queue = [], open = false, total = 0;
function newRound() {
  const now = Date.now(), pool = inTopic();
  const due = shuffle(pool.filter(w => saved.box[w.de] && saved.box[w.de][1] <= now));
  const fresh = shuffle(pool.filter(w => !saved.box[w.de]));
  queue = due.concat(fresh).slice(0, ROUND);
  total = queue.length; open = false;
  drawCard();
}
function drawCard(turned) {
  const pool = inTopic(), learned = pool.filter(w => saved.box[w.de]?.[0] > 0).length;
  const area = $('#card-area'), w = queue[0];
  const status = left => `<div class="status"><span>${left}</span><span>${learned} of ${pool.length} learned</span></div>`;
  if (!w) {
    const more = pool.some(w => !saved.box[w.de] || saved.box[w.de][1] <= Date.now());
    area.innerHTML = status(total ? 'Round finished' : 'Nothing due') + `<div class="card"><p class="word">${more ? 'Gut gemacht!' : 'Alles gelernt!'}</p>
      <p class="hint">${more ? 'More words are waiting in this topic.' : 'Nothing is due in this topic today. Pick another topic, or come back tomorrow.'}</p></div>` +
      (more ? '<div class="actions"><button class="btn primary" data-act="round">Next round</button></div>' : '');
    return;
  }
  const deFirst = saved.dir === 'de';
  let body;
  if (!open) {
    body = deFirst ? `<p class="word" lang="de">${german(w)}</p>${sayBtn(w.de)}` : `<p class="word">${esc(w.en)}</p>`;
    body += '<p class="hint">Tap to turn over</p>';
  } else {
    body = `<p class="word" lang="de">${german(w)}</p>
      ${w.forms ? `<p class="forms muted">${forms(w)}</p>` : ''}
      <p class="meaning">${esc(w.en)}</p>
      <div class="example"><p lang="de">${esc(w.ex)}</p><p class="muted">${esc(w.exEn)}</p></div>
      <p class="context">Context: ${esc(w.ctx)}</p>${sayBtn(w.de + '. ' + w.ex)}`;
  }
  area.innerHTML = status(`${queue.length} left in this round`) +
    `<div class="card ${open ? '' : 'front'} ${turned ? 'turn' : ''}">${body}</div><div class="actions">` +
    (open ? '<button class="btn" data-act="again">Again</button><button class="btn primary" data-act="good">I knew it</button>'
          : '<button class="btn primary" data-act="turn">Turn over</button>') +
    `</div><p class="keys">${open ? 'Press 1 for Again, 2 for I knew it' : 'Press Space to turn over'}</p>`;
}
function turn() { if (queue[0] && !open) { open = true; drawCard(true); } }
function grade(good) {
  if (!open) return;
  const w = queue.shift(), box = good ? Math.min((saved.box[w.de]?.[0] || 0) + 1, 5) : 0;
  saved.box[w.de] = [box, Date.now() + GAPS[box] * DAY];
  if (!good) queue.splice(Math.min(4, queue.length), 0, w); // see it again a few cards later
  save(); open = false; drawCard();
}

/* der / die / das */
let noun = null, picked = '', score = [0, 0];
function nextNoun() {
  const pool = inTopic().filter(w => w.art && w.forms !== 'plural only' && w !== noun);
  noun = pool[Math.random() * pool.length | 0] || null; picked = '';
  drawArticle();
}
function drawArticle() {
  const area = $('#article-area');
  if (!noun) {
    area.innerHTML = '<div class="card"><p class="word">No nouns here</p><p class="hint">This topic has none to practise. Choose another one.</p></div>';
    return;
  }
  area.innerHTML = `<div class="status"><span>Which article?</span><span>${score[0]} of ${score[1]} correct</span></div>
    <div class="card"><p class="word" lang="de">${picked ? german(noun) : esc(noun.noun)}</p>` +
    (picked ? `<p class="forms muted">${forms(noun)}</p>` : '') +
    `<p class="meaning">${esc(noun.en)}</p>` +
    (picked ? `<div class="example"><p lang="de">${esc(noun.ex)}</p><p class="muted">${esc(noun.exEn)}</p></div>
      <p class="hint" role="status">${picked === noun.art ? 'Richtig!' : `Not quite. It is ${esc(noun.de)}.`}</p>` : '') +
    '</div><div class="actions">' + ['der', 'die', 'das'].map(a =>
      `<button class="btn ${picked && a === noun.art ? 'right' : picked === a ? 'wrong' : ''}" data-art="${a}" ${picked ? 'disabled' : ''}><span class="${a}">${a}</span></button>`).join('') +
    '</div>' + (picked ? '<div class="actions"><button class="btn primary" data-act="noun">Next noun</button></div>' : '') +
    `<p class="keys">${picked ? 'Press Space for the next noun' : 'Press 1, 2 or 3'}</p>`;
}
function pick(a) {
  if (!noun || picked) return;
  picked = a; score[1]++; if (a === noun.art) score[0]++;
  drawArticle();
}

/* Word list */
function drawList() {
  const q = fold($('#search').value.trim());
  const hits = inTopic().filter(w => !q || w.find.includes(q));
  $('#count').textContent = hits.length ? `${hits.length} ${hits.length === 1 ? "word" : "words"}` : 'No words found. Try a shorter search or all topics.';
  $('#list').innerHTML = TOPICS.map((t, i) => {
    const ws = hits.filter(w => w.topic === i);
    return ws.length ? `<h2><span lang="de">${esc(t.de)}</span> <small>${esc(t.en)}</small></h2><ul>` + ws.map(w =>
      `<li><div><p class="de" lang="de">${german(w)}</p>${w.forms ? `<p class="plural">${forms(w)}</p>` : ''}
      <p>${esc(w.en)}</p><p class="ex" lang="de">${esc(w.ex)}</p><p class="muted">${esc(w.exEn)}</p>
      <p class="context">Context: ${esc(w.ctx)}</p></div>${sayBtn(w.de + '. ' + w.ex)}</li>`).join('') + '</ul>' : '';
  }).join('');
}

/* Navigation and events */
let view = '';
function show() {
  view = ['cards', 'articles', 'list'].find(v => location.hash === '#' + v) || 'cards';
  document.querySelectorAll('[data-view]').forEach(e => e.hidden = e.dataset.view !== view);
  document.querySelectorAll('[data-for]').forEach(e => e.hidden = e.dataset.for !== view);
  document.querySelectorAll('nav a').forEach(a =>
    a.hash === '#' + view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  refresh();
}
function refresh() {
  if (view === 'list') drawList();
  else if (view === 'articles') nextNoun();
  else newRound();
}
const option = (value, name) => `<option value="${value}">${esc(name)} (${words.filter(w => inSet(w, value)).length})</option>`;
const group = (label, value, all, basic) => `<optgroup label="${label}">${option(value, all)}${TOPICS.map((t, i) =>
  !!t.basic === basic ? option(String(i), t.en) : '').join('')}</optgroup>`;
$('#topic').innerHTML = option('', 'All words') + group('B1', 'b1', 'All B1 words', false) +
  group('A1–A2 basics', 'basic', 'All A1–A2 words', true);
$('#topic').value = saved.topic;
if ($('#topic').selectedIndex < 0) $('#topic').value = saved.topic = '';
$('#dir').value = saved.dir;
$('#topic').onchange = e => { saved.topic = e.target.value; save(); refresh(); };
$('#dir').onchange = e => { saved.dir = e.target.value; save(); open = false; drawCard(); };
let timer;
$('#search').oninput = () => { clearTimeout(timer); timer = setTimeout(drawList, 120); };
$('#reset').onclick = () => {
  if (confirm('Forget all learned words and start again?')) { saved.box = {}; score = [0, 0]; save(); refresh(); }
};
document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b?.dataset.say) return speak(b.dataset.say);
  if (b?.dataset.art) return pick(b.dataset.art);
  const act = b?.dataset.act;
  if (act === 'turn' || (!b && e.target.closest('.card.front'))) turn();
  else if (act === 'good') grade(true);
  else if (act === 'again') grade(false);
  else if (act === 'round') newRound();
  else if (act === 'noun') nextNoun();
});
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.target.closest('input, select, button, a')) return;
  if (view === 'cards') {
    if (e.key === ' ') { e.preventDefault(); turn(); }
    else if (e.key === '1') grade(false);
    else if (e.key === '2') grade(true);
  } else if (view === 'articles') {
    if (e.key === ' ') { e.preventDefault(); if (picked) nextNoun(); }
    else if ('123'.includes(e.key)) pick(['der', 'die', 'das'][e.key - 1]);
  }
});
addEventListener('hashchange', show);
show();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
