import { connect } from './backend.js';
import { signIn } from './session.js';
import { esc } from './book.js';
import { PARTS, EXTRAS, SHARED, problemsFor } from './cab.js';
import { sensorMap, groupReports } from './sensor-map.js';
import { lagMeter } from './lag.js';

const $ = (s) => document.querySelector(s);
let device = localStorage.device || (localStorage.device = crypto.randomUUID());
let pin = sessionStorage.pin || null;
let backend, cab, side = '1P', listSide = '1P', parts = [], data = { open: [] };

async function call(fn, args) {
  const { data: d, error } = await backend.rpc(fn, args);
  if (error) throw new Error(error.message);
  return d;
}

let timer;
function toast(msg) {
  $('#toast').textContent = msg;
  $('#toast').classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => $('#toast').classList.remove('show'), 3500);
}

const PIN_MSG = { bad_pin: 'Wrong passphrase', locked: 'Too many wrong tries. Try again in 10 minutes' };
// the database sends UTC: show the phone's own date and time
const when = (t) => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const openFor = (id) => data.open.filter((r) => r.part === id);
const STATUS = { seen: 'Seen', management: 'Communicated to management', followed_up: 'Followed up' };
// shortcut: remembered per browser only; the database is what stops a phone counting twice
const counted = new Set(JSON.parse(localStorage.meToo || '[]'));

/** When it was reported, how far the mods got, and who else has it. */
function progress(rows, fixed) {
  const r = rows[0], more = Math.max(...rows.map((x) => x.metoo ?? 0));
  return `<time>${fixed ? `Resolved ${when(r.fixed_at)}` : when(r.at)}</time>
    ${!fixed && r.status ? `<span class="status">${STATUS[r.status]}</span>` : ''}
    ${!fixed && more ? `<small>${more} other ${more === 1 ? 'player has' : 'players have'} this too</small>` : ''}`;
}

/** Players add themselves to an open problem; mods move it along. */
function actions(rows, fixed) {
  const r = rows[0], ids = rows.map((x) => x.id).join(',');
  if (!pin) {
    if (fixed) return '';
    const done = rows.every((x) => counted.has(x.id));
    return `<div class="acts me"><button type="button" data-metoo="${ids}"${done ? ' disabled' : ''}>${done ? 'You added yours' : 'I have this problem too'}</button></div>`;
  }
  const many = rows.length > 1;
  return `${fixed ? '' : `<div class="acts" role="group" aria-label="Status">${Object.entries(STATUS).map(([key, label]) => `<button type="button" data-status="${key}" data-ids="${ids}" aria-pressed="${r.status === key}">${label}</button>`).join('')}</div>`}
    <div class="acts">
      <button type="button" data-fix="${ids}" data-to="${!fixed}">${many ? (fixed ? 'Open all again' : 'All resolved') : (fixed ? 'Open again' : 'Resolved')}</button>
      ${fixed ? '' : `<button type="button" class="danger" data-block="${r.who}" data-to="${!r.blocked}">${r.blocked ? 'Unblock sender' : 'Block sender'}</button>`}
    </div>`;
}

// each arrow belongs to one side, whichever side the list is showing
const fullName = (id) => (SHARED.includes(id) ? id : `${{ 'blue arrow': '1P', 'red arrow': '2P' }[id] ?? side} ${id}`);

// the lists name their parts: the side they are on, and a red mark for an open report
function draw() {
  const btn = (id, text) => `<button type="button" class="${openFor(fullName(id)).length ? 'bad' : ''}" data-part="${id}">${text}${openFor(fullName(id)).length ? ' •' : ''}</button>`;
  const cap = (id) => id[0].toUpperCase() + id.slice(1);
  $('#groups').innerHTML = [
    ['Buttons', PARTS.filter((p) => p.id.startsWith('button')).map((p) => btn(p.id, p.id.slice(7))), ''],
    ['Touch sensors', PARTS.filter((p) => p.id.startsWith('sensor')).map((p) => p.id.slice(7)).sort().map((n) => btn(`sensor ${n}`, n)), ''],
    ['Everything else', EXTRAS.map((id) => btn(id, cap(id))), 'wide'],
  ].map(([h, items, kind]) => `<h3>${h}</h3><div class="grid ${kind}">${items.join('')}</div>`).join('');
  document.querySelectorAll('[data-side]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.side === side));
}

function item(r, fixed) {
  const mod = pin ? `
    ${r.note ? `<p>${esc(r.note)}</p>` : ''}
    <small>${r.name ? esc(r.name) : 'Anonymous'}</small>` : '';
  const body = `<div class="facts"><span>${esc(r.problem)}</span>${progress([r], fixed)}</div>`;
  return `<li><button type="button" class="show" data-show="${esc(r.part)}">${esc(r.part)}<i>Show on cab</i></button>${body}${mod}${actions([r], fixed)}</li>`;
}

// the map's name for a part: "A1" for a sensor, "button 3" for a button
const padId = (part) => part.slice(3).replace('sensor ', '');
const onMap = (r) => / (sensor|button) /.test(r.part);
const tally = (rows) => rows.filter(onMap).reduce((m, r) => m.set(padId(r.part), (m.get(padId(r.part)) ?? 0) + 1), new Map());

/** One send of sensors is one card. Mods also get the sender and the buttons to resolve or block. */
function card(rows, fixed) {
  const r = rows[0];
  if (!isSensor(r.part)) return item(r, fixed);
  const mod = !!pin;
  const sorted = [...rows].sort((a, b) => padId(a.part).localeCompare(padId(b.part)));
  const side = r.part.slice(0, 2), title = `${side} · ${rows.length} ${rows.length === 1 ? 'sensor' : 'sensors'}`;
  const verb = fixed ? 'Open again' : 'Resolved';
  return `<li>
    <button type="button" class="show" data-show="${esc(sorted.map((x) => x.part).join(','))}">${title}<i>Show on cab</i></button>
    <div class="facts">
      <span>${esc(r.problem)}</span>${progress(rows, fixed)}
      <div class="tags">${sorted.map((x) => (mod
        ? `<button type="button" data-fix="${x.id}" data-to="${!fixed}" data-sensor="${esc(x.part)}" aria-label="${verb}: ${esc(x.part)}">${padId(x.part)}</button>`
        : `<b data-sensor="${esc(x.part)}">${padId(x.part)}</b>`)).join('')}</div>
    </div>${mod ? `
    ${r.note ? `<p>${esc(r.note)}</p>` : ''}
    <small>${r.name ? esc(r.name) : 'Anonymous'}${rows.length > 1 ? ` · tap a sensor to ${fixed ? 'reopen' : 'resolve'} just that one` : ''}</small>` : ''}${actions(rows, fixed)}</li>`;
}

/** Every open report on one side laid over its screen and buttons: the worst ones stand out. */
function health(s, rows) {
  const n = tally(rows);
  return `<figure data-map="${s}">${sensorMap(n)}<figcaption>${n.size ? `${s} · ${n.size} ${n.size === 1 ? 'part' : 'parts'} marked` : `${s} screen and buttons are fine`}</figcaption></figure>`;
}

/** Light one sensor up: on the map and on the cab. Nothing to light clears it. */
function light(tag) {
  document.querySelectorAll('.map .on').forEach((p) => p.classList.remove('on'));
  const name = tag?.dataset.sensor;
  if (name) {
    const pad = `polygon[data-s="${padId(name)}"]`;
    document.querySelector(`#health [data-map="${name.slice(0, 2)}"] ${pad}`)?.classList.add('on');
  }
  cab?.select(name ?? picked);
}
// a mouse or keyboard lights a tag on the way in and out; a finger lights it and it stays
let finger = false, armed = null;
const tagOf = (e) => e.target.closest?.('[data-sensor]');
document.addEventListener('pointerdown', (e) => { finger = e.pointerType === 'touch'; }, true);
document.addEventListener('pointerover', (e) => { if (tagOf(e)) light(tagOf(e)); });
document.addEventListener('pointerout', (e) => { if (e.pointerType !== 'touch' && tagOf(e)) light(); });
document.addEventListener('focusin', (e) => { if (tagOf(e)) light(tagOf(e)); });
document.addEventListener('focusout', (e) => { if (!finger && tagOf(e)) light(); });

/** A number or status that just changed gives one small bump. */
function pop(el) {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) el?.animate([{ transform: 'scale(1.2)' }, { transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.23, 1, .32, 1)' });
}
let entering;
/** Let the cards arrive for this opening only. */
function enterList() {
  clearTimeout(entering);
  $('#list').classList.add('enter');
  entering = setTimeout(() => $('#list').classList.remove('enter'), 500);
}

function mark() {
  cab?.mark(data.open.map((r) => r.part));
}

function render() {
  draw();
  mark();
  armed = null;
  cab?.select(picked);
  // each side has its own button and list; a shared part is in both
  const mine = (rows, s) => (rows ?? []).filter((r) => SHARED.includes(r.part) || r.part.startsWith(`${s} `));
  document.querySelectorAll('[data-list]').forEach((b) => {
    const n = mine(data.open, b.dataset.list).length;
    const badge = b.querySelector('b');
    if (badge.textContent !== String(n)) pop(badge);
    badge.textContent = n;
    b.classList.toggle('bad', n > 0);
  });
  const open = mine(data.open, listSide), fixed = mine(data.fixed, listSide);
  document.querySelectorAll('#list [data-list]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.list === listSide));
  $('#health').innerHTML = health(listSide, open);
  $('#open').innerHTML = groupReports(open).map((g) => card(g, false)).join('') || `<li class="empty">Nothing reported on ${listSide}.</li>`;
  $('#fixed-wrap').hidden = !fixed.length;
  $('#fixed').innerHTML = groupReports(fixed).map((g) => card(g, true)).join('');
  $('#mod').textContent = pin ? 'Log out' : 'Mod log in';
}

function logout(msg) {
  pin = null;
  sessionStorage.removeItem('pin');
  sessionStorage.removeItem('role');
  if (msg) toast(msg);
}

async function load() {
  let d = await call('cab_reports_list', { p_pin: pin });
  if (d.error) { logout(PIN_MSG[d.error]); d = await call('cab_reports_list', { p_pin: null }); }
  data = d;
  $('#down').hidden = true;
  render();
}
const reload = () => load().catch(() => { $('#down').hidden = false; });

const sheet = () => document.querySelector('dialog[open]');
/** How much of the screen the open sheet covers: [from the right, from the bottom]. */
function covered() {
  const d = sheet(), wide = matchMedia('(min-width: 900px)').matches;
  if (d) return wide ? [d.offsetWidth, 0] : [0, d.offsetHeight];
  // no sheet on a phone: lift the 3D cab clear of the bottom panel (less the header's 70px). The flat cab has its own margins.
  return [0, wide || $('#stage').classList.contains('flat') ? 0 : Math.max(0, $('.dock').offsetHeight - 70)];
}
/** Keep the cab clear of whatever sheet is open. */
function makeRoom() {
  cab?.shift(...covered());
}
let waiting;
function open(id) {
  clearTimeout(waiting);
  $('#to-list').hidden = true;
  sheet()?.close();
  $(id).showModal();
  makeRoom();
}
/** Phones likely to struggle with 3D start flat. shortcut: a guess from what the browser tells; the 2D/3D button overrides it. */
function slow() {
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return !gl || navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2 || !!navigator.connection?.saveData;
}
const flat = localStorage.cabView ? localStorage.cabView === '2d' : slow();
/** That guess can miss: if the 3D cab then stutters, offer the flat one. "No thanks" is remembered. */
function watchLag() {
  if (localStorage.slowNo || $('#stage').classList.contains('flat')) return;
  const tick = lagMeter(() => { $('#slow').hidden = false; makeRoom(); });
  const loop = (now) => {
    tick(document.hidden ? null : now);
    if ($('#slow').hidden) requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
$('#slow-no').addEventListener('click', () => {
  localStorage.slowNo = '1';
  $('#slow').hidden = true;
  makeRoom();
});

function setView(name) {
  $('#to-list').hidden = true;
  document.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === name));
  hint();
}
/** One line that says what to do next. */
function hint() {
  const view = document.querySelector('[data-view][aria-pressed=true]')?.dataset.view;
  $('#how').textContent = picked.length ? 'Tap more broken ones, or tap Report.'
    : view === '1P' || view === '2P' ? `Now tap what's broken on ${view}.`
    : "Tap the screen or button that's broken.";
}
function wholeCab() {
  setView('all');
  cab?.view('all');
}

// sensors are picked several at a time, one side per report, then sent together
let picked = [];
const isSensor = (name) => name.includes(' sensor ');
function showPicked() {
  $('#pickbar').hidden = !picked.length;
  $('#actions').hidden = picked.length > 0;
  $('#picked').textContent = `${picked.length} ${picked.length === 1 ? 'sensor' : 'sensors'} picked`;
  hint();
  cab?.select(picked);
}
function pick(name) {
  if (picked.length && !picked[0].startsWith(name.slice(0, 2))) picked = [];
  if (!picked.length) {
    side = name.slice(0, 2);
    setView(side);
    cab?.face(side);
  }
  picked = picked.includes(name) ? picked.filter((p) => p !== name) : [...picked, name];
  showPicked();
}
/** A tap on the cab or on one of its pins. */
function tap(name) {
  if (isSensor(name)) return pick(name);
  if (picked.length) return toast('Send or cancel your sensor report first');
  report(name);
}
$('#pick-no').addEventListener('click', () => { picked = []; showPicked(); });
$('#pick-go').addEventListener('click', () => report(...picked));

/** The report sheet for one part or a group of sensors, with the cab turned to face it. */
function report(...names) {
  // opened from the parts list: offer the way back
  $('#to-parts').hidden = !$('#parts').open;
  parts = names;
  if (!SHARED.includes(names[0])) side = names[0].slice(0, 2);
  if (!isSensor(names[0]) && picked.length) { picked = []; showPicked(); }
  draw();
  const f = $('#form');
  f.reset();
  f.name.value = localStorage.reportName || '';
  $('#problems').querySelectorAll('.pick').forEach((p) => p.remove());
  const choices = problemsFor(parts[0]);
  $('#problems').insertAdjacentHTML('beforeend', choices.map((p) => `<label class="pick"><input type="radio" name="problem" value="${p}"${choices.length === 1 ? ' checked' : ''}><span>${p}</span></label>`).join(''));
  f.querySelector('.err').textContent = '';
  $('#dlg-h').textContent = parts.length === 1 ? `Report ${parts[0]}` : `Report ${side} sensors ${parts.map((p) => p.split(' ').pop()).join(', ')}`;
  const had = parts.flatMap(openFor);
  $('#already').hidden = !had.length;
  $('#already').textContent = had.length ? `Already reported: ${[...new Set(had.map((r) => r.problem.toLowerCase()))].join(', ')}. Send yours if it adds something.` : '';
  setView(null);
  sheet()?.close();
  clearTimeout(waiting);
  const zoom = parts.length === 1 ? cab?.focus(parts[0]) : cab?.frame(parts);
  cab?.select(parts);
  // a button gets its close-up first, then the form
  if (zoom) waiting = setTimeout(() => open('#dlg'), zoom);
  else open('#dlg');
}

addEventListener('resize', makeRoom); // a turned phone moves the controls

document.querySelectorAll('dialog').forEach((d) => {
  d.addEventListener('close', () => {
    cab?.select(picked); // closed without sending: the picks stay
    armed = null;
    // done with a report: back to the whole cab. Sensors still picked keep their close-up.
    if (d.id === 'dlg' && !sheet()) picked.length ? setView(side) : wholeCab();
    makeRoom();
  });
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); // a tap outside
});


document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-mode], #to-parts, #to-list, [data-view], [data-side], [data-part], [data-show], [data-fix], [data-block], [data-metoo], [data-status], [data-close], [data-list], #mod, #parts-btn');
  if (!el) return;
  if (el.hasAttribute('data-close')) return el.closest('dialog').close();
  if (el.dataset.mode) {
    if ((el.dataset.mode === '2d') === $('#stage').classList.contains('flat')) return;
    localStorage.cabView = el.dataset.mode;
    return location.reload();
  }
  if (el.id === 'to-parts') { wholeCab(); return open('#parts'); }
  if (el.id === 'to-list') { render(); open('#list'); return cab?.ring(listSide, ...covered()); }
  if (el.id === 'parts-btn') return open('#parts');
  if (el.dataset.list) {
    listSide = side = el.dataset.list;
    if (picked.length) { picked = []; showPicked(); }
    render();
    enterList();
    open('#list');
    $('#list').scrollTop = 0;
    setView(null);
    return cab?.ring(listSide, ...covered());
  }
  if (el.dataset.view) { setView(el.dataset.view); if (el.dataset.view.endsWith('P')) { side = el.dataset.view; draw(); } return cab?.view(el.dataset.view); }
  if (el.dataset.side) { side = el.dataset.side; return draw(); }
  if (el.dataset.part) return report(fullName(el.dataset.part));
  if (el.dataset.show) {
    $('#list').close();
    setView(null);
    const shown = el.dataset.show.split(',');
    if (shown.length > 1) cab?.frame(shown);
    else cab?.focus(shown[0]);
    cab?.select(shown);
    $('#to-list').hidden = false;
    return setTimeout(() => cab?.select(null), 3000);
  }
  if (el.id === 'mod') {
    if (pin) { logout(); return reload(); }
    $('#gate').hidden = false;
    return $('#gate').pin.focus();
  }
  // on a phone there is no hover: the first tap on a tag shows the sensor, the second changes it
  if (finger && el.dataset.sensor && armed !== el) { armed = el; return light(el); }
  el.disabled = true;
  try {
    let res = 'ok';
    if (el.dataset.metoo) {
      const id = await signIn(backend);
      if (id) device = localStorage.device = id;
      const ids = el.dataset.metoo.split(',').map(Number);
      toast(await call('me_too', { p_ids: ids, p_device: device }) === 'ok' ? 'Counted. Thank you!' : 'You already reported this');
      ids.forEach((n) => counted.add(n));
      localStorage.meToo = JSON.stringify([...counted]);
    } else if (el.dataset.status) {
      // tapping the status that is on takes it off
      res = await call('set_report_status', { p_pin: pin, p_ids: el.dataset.ids.split(',').map(Number), p_status: el.getAttribute('aria-pressed') === 'true' ? null : el.dataset.status });
    } else if (el.dataset.fix) {
      // a whole group is fixed one row at a time; stop at the first refusal
      for (const id of el.dataset.fix.split(',')) {
        res = await call('fix_report', { p_pin: pin, p_id: Number(id), p_fixed: el.dataset.to === 'true' });
        if (res !== 'ok') break;
      }
    } else res = await call('block_id', { p_pin: pin, p_id: el.dataset.block, p_block: el.dataset.to === 'true' });
    if (res !== 'ok') logout(PIN_MSG[res]);
  } catch (err) { toast(err.message); }
  await reload();
  if (el.dataset.status) pop(document.querySelector(`[data-ids="${el.dataset.ids}"]`)?.closest('li').querySelector('.status'));
});

$('#form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, err = f.querySelector('.err'), send = f.querySelector('[type=submit]');
  const problem = f.querySelector('[name=problem]:checked')?.value;
  if (!problem) return (err.textContent = 'Pick what is wrong');
  send.disabled = true;
  err.textContent = '';
  try {
    const id = await signIn(backend);
    if (id) device = localStorage.device = id;
    const name = f.elements.name.value.trim();
    await call('send_report', { p_part: parts.join(','), p_problem: problem, p_note: f.note.value, p_name: name, p_device: device });
    localStorage.reportName = name;
    if (isSensor(parts[0])) { picked = []; showPicked(); }
    $('#dlg').close();
    toast('Report sent. Thank you!');
    await reload();
  } catch (x) {
    err.textContent = x.message;
  } finally {
    send.disabled = false;
  }
});

$('#gate').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, err = f.querySelector('.err');
  const res = await call('check_pin', { p_pin: f.pin.value }).catch((x) => x.message);
  if (res !== 'staff' && res !== 'owner') return (err.textContent = PIN_MSG[res] ?? res);
  pin = sessionStorage.pin = f.pin.value;
  sessionStorage.role = res;
  f.reset();
  f.hidden = true;
  err.textContent = '';
  reload();
});

draw();
const handlers = {
  onPick: (p) => tap(p.side ? `${p.side} ${p.id}` : p.id),
  onPin: tap,
  // null: the player dragged or zoomed away from the named views
  onView: (name) => { if (name) side = name; setView(name); draw(); },
};
const mount2d = () => {
  $('#stage').classList.add('flat');
  $('#stage').setAttribute('aria-label', 'Drawing of the cab. Tap a part to report it. The Pick from a list button lists the same parts.');
  document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === '2d'));
  return import('./cab2d.js').then((m) => m.mountCab2d($('#stage'), handlers));
};
const mount3d = () => import('./cab3d.js').then((m) => m.mountCab3d($('#stage'), handlers)).catch((e) => {
  console.warn(e);
  $('#stage').replaceChildren();
  return mount2d();
});
(flat ? mount2d() : mount3d())
  .then((c) => { cab = c; mark(); makeRoom(); $('#loading').hidden = true; watchLag(); })
  .catch((e) => {
    console.warn(e);
    $('#loading').textContent = "The cab couldn't load here. Use Pick from a list below.";
  });
const conn = await connect().catch(() => null);
if (!conn) $('#down').hidden = false;
else {
  backend = conn.backend;
  $('#demo').hidden = !conn.demo;
  await reload();
}
