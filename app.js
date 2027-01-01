'use strict';
const $ = s => document.querySelector(s);
const KEY = 'b1-wortschatz', DAY = 864e5, ROUND = 20, RIGHTS = 3; // a missed word must be known this many times in a row
const GAPS = [0, 1, 3, 7, 16, 35]; // days until a word returns, by box

const words = WORDS.map(([topic, de, forms, en, ex, exEn, ctx]) => {
  const m = de.match(/^(der|die|das) (\p{Lu}.*)$/u);
  return { topic, de, forms, en, ex, exEn, ctx, art: m && m[1], noun: m && m[2], find: fold(de + ' ' + forms + ' ' + en) };
});

let saved = { box: {}, topic: '', dir: 'de' };
try { saved = Object.assign(saved, JSON.parse(localStorage.getItem(KEY))); } catch {}
if (!saved.missed) { // first visit since this list exists: start it with the words still being missed
  saved.missed = {};
  for (const [de, [box]] of Object.entries(saved.box)) if (box === 0) saved.missed[de] = 1;
}
saved.heard ||= {}; // how many times each word was played to the end on the Listen page
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} };

function fold(s) { // lets "uber" or "ueber" find "über"
  return s.toLowerCase().replace(/ß/g, 'ss').replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u')
    .normalize('NFD').replace(/\p{M}/gu, '');
}
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const inSet = (w, set) => set === '' || (set === 'basic' ? !!TOPICS[w.topic].basic
  : set === 'b1' ? !TOPICS[w.topic].basic : w.topic === +set);
const inTopic = () => words.filter(w => inSet(w, saved.topic));
// known: answered right and not due yet; repeat: missed, or due again; new: never practised
function stateOf(w) {
  const b = saved.box[w.de];
  return !b ? 'new' : b[0] > 0 && b[1] > Date.now() ? 'known' : 'repeat';
}
const STATES = { '': 'All', known: 'Known', repeat: 'To repeat', new: 'New' };
let state = ''; // which of these the cards and the list are limited to, or 'missed' for the Didn't know list
let atLeast = 1; // Didn't know list: only words missed this many times
const missed = () => inTopic().filter(w => saved.missed[w.de] >= atLeast);
function drawStats() {
  const n = { '': 0, known: 0, repeat: 0, new: 0 };
  for (const w of inTopic()) { n['']++; n[stateOf(w)]++; }
  $('#stats').innerHTML = Object.entries(STATES).map(([s, name]) =>
    `<button data-state="${s}" aria-pressed="${s === state}"><strong>${n[s]}</strong> <span>${name}</span></button>`).join('');
}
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
function utter(text, lang) {
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang === 'de' ? 'de-DE' : 'en-GB'; u.rate = .9;
  const v = speechSynthesis.getVoices().find(v => v.lang.toLowerCase().startsWith(lang));
  if (v) u.voice = v;
  return u;
}
function speak(text) { speechSynthesis.cancel(); speechSynthesis.speak(utter(text, 'de')); }

/* Flashcards */
let queue = [], open = false, total = 0;
let again = [], quick = false; // words missed this round, shown once more at its end
// Up to half a round is words to repeat, longest waiting first, spread among new ones.
function mixed(repeat, fresh) {
  repeat.sort((a, b) => saved.box[a.de][1] - saved.box[b.de][1]);
  const n = Math.max(ROUND / 2, ROUND - fresh.length);
  const old = repeat.slice(0, n);
  return shuffle(old.concat(fresh.slice(0, ROUND - old.length)));
}
function newRound() {
  const pool = inTopic(), of = s => shuffle(pool.filter(w => stateOf(w) === s));
  queue = (state === 'missed' ? shuffle(missed()).sort((a, b) => // not known yet first, then most often missed
      (stateOf(a) === 'known') - (stateOf(b) === 'known') || saved.missed[b.de] - saved.missed[a.de])
    : state ? of(state) : mixed(of('repeat'), of('new'))).slice(0, ROUND);
  total = queue.length; open = false; again = []; quick = false;
  drawCard();
}
function drawCard(turned) {
  drawStats();
  const area = $('#card-area'), w = queue[0];
  const status = left => `<div class="status"><span>${left}${state === 'missed' ? ', only words you didn’t know' : ''}</span>
    <a href="#${state === 'missed' ? 'missed' : 'list'}">See as a list</a></div>`;
  if (!w) {
    const more = state === 'missed' ? missed().length > 0 : inTopic().some(w => state ? stateOf(w) === state : stateOf(w) !== 'known');
    const [head, hint] = more ? ['Gut gemacht!', 'There are more words to practise here.']
      : state === 'missed' ? ['Nothing here yet', 'Words you answer with “I didn’t know” are collected here.']
      : state === 'known' ? ['No known words yet', 'Words you answer with “I knew it” appear here.']
      : state === 'repeat' ? ['Nothing to repeat', 'Words you miss, and words due for review, appear here.']
      : state === 'new' ? ['No new words left', 'You have practised every word in this topic.']
      : ['Alles gelernt!', 'Nothing is due in this topic today. Pick another topic, or come back tomorrow.'];
    area.innerHTML = status(total ? 'Round finished' : '') + `<div class="card"><p class="word">${head}</p><p class="hint">${hint}</p></div>` +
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
      <p class="context">Tip: ${esc(w.ctx)}</p>${sayBtn(w.de + '. ' + w.ex)}`;
  }
  area.innerHTML = status(quick ? `Quick repeat: ${queue.length} left` : `${queue.length} left in this round`) +
    `<div class="card ${open ? '' : 'front'} ${turned ? 'turn' : ''}">${body}</div><div class="actions">` +
    (open ? '<button class="btn" data-act="again">I didn’t know</button><button class="btn primary" data-act="good">I knew it</button>'
          : '<button class="btn primary" data-act="turn">Turn over</button>') +
    `</div><p class="keys">${open ? 'Press 1 for I didn’t know, 2 for I knew it' : 'Press Space to turn over'}</p>`;
}
function turn() { if (queue[0] && !open) { open = true; drawCard(true); } }
function grade(good) {
  if (!open) return;
  const w = queue.shift(), early = good && (quick || stateOf(w) === 'known');
  if (!early) { // extra practice of a known word, or a quick repeat, changes nothing
    const [old, , rights = 0] = saved.box[w.de] || [];
    if (!good) saved.box[w.de] = [0, Date.now(), 0];
    else if (old === 0 && rights + 1 < RIGHTS) saved.box[w.de] = [0, Date.now(), rights + 1];
    else {
      const box = Math.min((old || 0) + 1, 5);
      saved.box[w.de] = [box, Date.now() + GAPS[box] * DAY];
    }
  }
  if (!good) saved.missed[w.de] = (saved.missed[w.de] || 0) + 1;
  if (!good && !quick) again.push(w);
  if (!queue.length && again.length) { queue = again; again = []; quick = true; }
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
const item = (w, extra = '', button = '') => `<li><div><p class="de" lang="de">${german(w)}${state && view === 'list' ? '' : mark(w)}${saved.heard[w.de] ? ' <small class="mark" lang="en">Heard</small>' : ''}</p>
  ${w.forms ? `<p class="plural">${forms(w)}</p>` : ''}<p>${esc(w.en)}</p><p class="ex" lang="de">${esc(w.ex)}</p>
  <p class="muted">${esc(w.exEn)}</p><p class="context">Tip: ${esc(w.ctx)}</p>${extra}</div>
  <div class="tools">${sayBtn(w.de + '. ' + w.ex)}${button}</div></li>`;
const mark = w => stateOf(w) === 'new' ? '' : ` <small class="mark" lang="en">${STATES[stateOf(w)]}</small>`;
function drawList() {
  drawStats();
  const q = fold($('#search').value.trim());
  const hits = inTopic().filter(w => (!state || stateOf(w) === state) && (!q || w.find.includes(q)));
  $('#count').textContent = hits.length ? `${hits.length} ${hits.length === 1 ? "word" : "words"}` : q ? 'No words found. Try a shorter search, all topics or “All” above.'
    : state === 'known' ? 'No known words yet. Words you answer with “I knew it” appear here.'
    : state === 'repeat' ? 'Nothing to repeat right now.' : 'No new words left in this topic.';
  $('#practise').hidden = !hits.length || !!q;
  $('#list').innerHTML = TOPICS.map((t, i) => {
    const ws = hits.filter(w => w.topic === i);
    return ws.length ? `<h2><span lang="de">${esc(t.de)}</span> <small>${esc(t.en)}</small></h2><ul class="words">` +
      ws.map(w => item(w)).join('') + '</ul>' : '';
  }).join('');
}

/* Didn't know: every word answered with "I didn't know", until it is removed */
function drawMissed() {
  const ws = missed().sort((a, b) => saved.missed[b.de] - saved.missed[a.de]);
  $('#missed-area').innerHTML = ws.length ? `<div class="status"><p>${ws.length} ${ws.length === 1 ? 'word' : 'words'} you didn’t know, most missed first</p></div>
    <div class="actions wide"><button class="btn primary" data-act="practise-missed">Practise only these words</button>
    <button class="btn" data-act="listen-missed">Listen to them</button></div><ul class="words">` + ws.map(w =>
      item(w, `<p class="context">Missed ${saved.missed[w.de] === 1 ? 'once' : saved.missed[w.de] + ' times'}</p>`,
        `<button class="say" data-remove="${esc(w.de)}" aria-label="Remove ${esc(w.de)} from this list">Remove</button>`)).join('') + '</ul>'
    : atLeast > 1 ? `<div class="card"><p class="word">No words</p><p class="hint">You haven’t missed any word here ${atLeast} times or more.</p></div>`
    : `<div class="card"><p class="word">Nothing here yet</p><p class="hint">When you answer a flashcard with “I didn’t know”, the word is added to this list${saved.topic ? '. Other topics may already have some' : ''}.</p></div>`;
}

/* Listen: says word, meaning and example, then goes on to the next word */
let track = [], at = 0, step = 0, playing = false, run = 0, current, lock;
const wait = ms => new Promise(done => setTimeout(done, ms));
const spoken = s => s.replace(/\([mf]\.\)/g, '').replace(/\s*\.\.\.\s*/g, ', ').replace(/;/g, ',').trim();
const say = (text, lang) => new Promise(done => {
  current = utter(spoken(text), lang); // kept in a variable: browsers may drop an unreferenced one before it ends
  current.onend = current.onerror = done;
  setTimeout(done, 5000 + text.length * 200); // some phones never report the end
  speechSynthesis.speak(current);
});
const listenPool = () => state === 'missed' ? missed() : inTopic().filter(w => !state || stateOf(w) === state);
function newTrack() {
  stop();
  const want = $('#heard').value; // not heard yet first, then least heard
  track = shuffle(listenPool().filter(w => !want || !!saved.heard[w.de] === (want === 'yes')))
    .sort((a, b) => (saved.heard[a.de] || 0) - (saved.heard[b.de] || 0));
  at = step = 0;
  drawListen();
}
async function play() {
  if (!track.length || !canSpeak) return;
  const mine = ++run, live = () => mine === run;
  playing = true;
  speechSynthesis.cancel();
  navigator.wakeLock?.request('screen').then(l => live() ? lock = l : l.release(), () => {});
  while (live()) {
    const w = track[at], parts = [[w.de, 'de', 700], [w.en, 'en', 700], [w.ex, 'de', saved.exEn ? 700 : 1500]];
    if (saved.exEn) parts.push([w.exEn, 'en', 1500]);
    for (let i = 0; i < parts.length; i++) {
      step = i + 1; drawListen();
      await say(parts[i][0], parts[i][1]);
      if (!live()) return;
      if (i === parts.length - 1) { saved.heard[w.de] = (saved.heard[w.de] || 0) + 1; save(); }
      await wait(parts[i][2]);
      if (!live()) return;
    }
    if (at === track.length - 1) return newTrack();
    at++;
  }
}
function stop() {
  run++; playing = false;
  if (canSpeak) speechSynthesis.cancel();
  lock?.release(); lock = null;
}
function move(by) {
  const go = playing;
  stop(); at = (at + by + track.length) % track.length; step = 0;
  go ? play() : drawListen();
}
function togglePlay() { if (playing) { stop(); drawListen(); } else play(); }
function drawListen() {
  drawStats();
  const w = track[at], area = $('#listen-area');
  $('#ex-en').checked = !!saved.exEn;
  if (!canSpeak || !w) {
    area.innerHTML = `<div class="card"><p class="word">${w ? 'No sound here' : 'No words here'}</p><p class="hint">${w
      ? 'This browser can’t read text aloud. Try Chrome, Edge or Safari.'
      : $('#heard').value === 'no' ? 'You have heard every word here. Choose “All words” to hear them again.'
      : $('#heard').value === 'yes' ? 'Words you play to the end appear here.'
      : 'Choose another topic or another group of words.'}</p></div>`;
    return;
  }
  const pool = listenPool(), times = saved.heard[w.de];
  const voices = speechSynthesis.getVoices(), noGerman = voices.length && !voices.some(v => v.lang.toLowerCase().startsWith('de'));
  const part = (n, html) => `<div class="part ${playing && step < n ? 'later' : ''} ${playing && step === n ? 'now' : ''}">${html}</div>`;
  area.innerHTML = `<div class="status"><span>Word ${at + 1} of ${track.length}${state === 'missed' ? ', only words you didn’t know' : ''}</span><span>${pool.filter(w => saved.heard[w.de]).length} of ${pool.length} heard</span></div>
    <div class="card">${part(1, `<p class="word" lang="de">${german(w)}</p>${w.forms ? `<p class="forms muted">${forms(w)}</p>` : ''}`)}
      ${part(2, `<p class="meaning">${esc(w.en)}</p>`)}
      <div class="example">${part(3, `<p lang="de">${esc(w.ex)}</p>`)}${part(saved.exEn ? 4 : 3, `<p class="muted">${esc(w.exEn)}</p>`)}</div>
      <p class="context">${times ? `Heard ${times === 1 ? 'once' : times + ' times'}` : 'Not heard yet'}</p></div>
    <div class="actions"><button class="btn" data-act="prev">Previous</button>
      <button class="btn primary" data-act="play">${playing ? 'Pause' : 'Play'}</button>
      <button class="btn" data-act="next">Next</button></div>
    ${noGerman ? '<p class="muted">Your device has no German voice yet, so words may sound wrong. Add German in its text-to-speech settings.</p>' : ''}
    <p class="keys">Press Space to play or pause, arrow keys to change word</p>`;
}

/* Navigation and events */
let view = '';
function show() {
  view = ['cards', 'listen', 'missed', 'articles', 'list'].find(v => location.hash === '#' + v) || 'cards';
  document.querySelectorAll('[data-view]').forEach(e => e.hidden = e.dataset.view !== view);
  document.querySelectorAll('[data-for]').forEach(e => e.hidden = e.dataset.for !== view);
  document.querySelectorAll('nav a').forEach(a =>
    a.hash === '#' + view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('#stats').hidden = view === 'articles' || view === 'missed';
  if (view === 'list' && state === 'missed') state = '';
  refresh();
}
function refresh() {
  if (playing) stop();
  if (view === 'list') drawList();
  else if (view === 'missed') drawMissed();
  else if (view === 'listen') newTrack();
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
$('#times').onchange = e => { atLeast = +e.target.value; drawMissed(); };
$('#ex-en').onchange = e => { saved.exEn = e.target.checked; save(); if (playing) { stop(); play(); } else drawListen(); };
$('#heard').onchange = newTrack;
let timer;
$('#search').oninput = () => { clearTimeout(timer); timer = setTimeout(drawList, 120); };
$('#reset').onclick = () => {
  if (confirm('Forget all learned, missed and heard words and start again?')) { saved.box = {}; saved.missed = {}; saved.heard = {}; state = ''; score = [0, 0]; save(); refresh(); }
};
document.addEventListener('click', e => {
  if (e.target.closest('nav a') && state === 'missed') { state = ''; if (view === 'cards' || view === 'listen') refresh(); }
  const b = e.target.closest('button');
  if (b?.dataset.say) return speak(b.dataset.say);
  if (b?.dataset.state !== undefined) {
    state = b.dataset.state; refresh();
    if (!e.detail) $(`#stats [data-state="${state}"]`).focus(); // keep keyboard users in place
    return;
  }
  if (b?.dataset.remove) { delete saved.missed[b.dataset.remove]; save(); return drawMissed(); }
  if (b?.dataset.art) return pick(b.dataset.art);
  const act = b?.dataset.act;
  if (act === 'turn' || (!b && e.target.closest('.card.front'))) turn();
  else if (act === 'good') grade(true);
  else if (act === 'again') grade(false);
  else if (act === 'round') newRound();
  else if (act === 'noun') nextNoun();
  else if (act === 'play') togglePlay();
  else if (act === 'prev') move(-1);
  else if (act === 'next') move(1);
  else if (act === 'listen-missed') { state = 'missed'; location.hash = '#listen'; }
  else if (act === 'practise-missed') { state = 'missed'; location.hash = '#cards'; }
});
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.target.closest('input, select, a') || (e.key === ' ' && e.target.closest('button'))) return;
  if (view === 'cards') {
    if (e.key === ' ') { e.preventDefault(); turn(); }
    else if (e.key === '1') grade(false);
    else if (e.key === '2') grade(true);
  } else if (view === 'listen' && track.length) {
    if (e.key === ' ') { e.preventDefault(); togglePlay(); }
    else if (e.key === 'ArrowRight') move(1);
    else if (e.key === 'ArrowLeft') move(-1);
  } else if (view === 'articles') {
    if (e.key === ' ') { e.preventDefault(); if (picked) nextNoun(); }
    else if ('123'.includes(e.key)) pick(['der', 'die', 'das'][e.key - 1]);
  }
});
addEventListener('hashchange', show);
show();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
