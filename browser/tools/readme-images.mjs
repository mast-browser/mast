#!/usr/bin/env node
// The README's feature pictures (.github/readme/*.webp). Each one is Mast's own UI, drawn
// from the browser's styles (onyx, blocklist.html, mast_pages.cc), floating on one of the
// built-in paintings. Change this script and run it again; never edit the pictures by hand.
//
//   node browser/tools/readme-images.mjs [name …]
//
// Needs a Chromium: $CHROME, chromium on PATH, or Playwright's headless shell
// (~/.cache/ms-playwright). Inter and JetBrains Mono come from Google Fonts, so it needs
// the network too. Pictures are 838 CSS px wide (GitHub's README column) at 2x, with
// transparent rounded corners so they sit well on GitHub's light and dark themes.
//
// The data is real: category sizes come from blocklist/blocklist.json, the Google
// services from browser/privacy.json, and the tab bar colours from the same OKLCH steps
// as mast/ui/color/mast_site_color.h (RowFor).

import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, '.github/readme');
const WALL = (f) => pathToFileURL(join(ROOT, 'browser/wallpapers', f)).href;
const W = 838, H = 440;

// ---------------------------------------------------------------------------------------
// Data

const blocklist = JSON.parse(readFileSync(join(ROOT, 'blocklist/blocklist.json'), 'utf8'));
const sizeOf = (id) => blocklist.categories.find((c) => c.id === id)?.services.length ?? 0;
const nameOf = (id) => blocklist.categories.find((c) => c.id === id)?.name ?? id;

const privacy = JSON.parse(readFileSync(join(ROOT, 'browser/privacy.json'), 'utf8'));
// One line per thing Mast turns off: its name in Chromium and the first sentence of why.
const turnedOff = [
  ...privacy.features_off.map((e) => [e.feature, e.why]),
  ...privacy.stubs.map((e) => [e.at.split('(')[0].trim().split(/\s+/).pop(), e.why]),
  ...privacy.switches.map((e) => ['--' + e.switch, e.why]),
  ...privacy.profile_prefs.map((e) => [e.pref, e.why]),
].map(([name, why]) => [name, why.split(/(?<=\.)\s/)[0]]);

// mast_site_color.h, RowFor: the tab row built from a site's colour.
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLin = (c) => { c = Math.min(1, Math.max(0, c)); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
function oklch(hex) {
  const [r, g, b] = rgbOf(hex).map(toLin);
  const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const B = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
  return { l: L, c: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
}
function hexOf({ l, c, h }) {
  l = Math.min(1, Math.max(0, l));
  const a = c * Math.cos((h * Math.PI) / 180), b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return '#' + [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S]
    .map((v) => Math.round(fromLin(v) * 255).toString(16).padStart(2, '0')).join('');
}
const lum = (hex) => { const [r, g, b] = rgbOf(hex).map(toLin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (x, y) => { const a = lum(x), b = lum(y); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
function rowFor(site) {
  const o = oklch(site), emberH = oklch('#ff8f63').h;
  const dh = Math.min(Math.abs(o.h - emberH), 360 - Math.abs(o.h - emberH));
  const onDark = contrast('#161616', site), onLight = contrast('#f2f2f2', site);
  if (o.c > 0.14 || (o.c > 0.06 && dh < 30) || Math.max(onDark, onLight) < 4.5) {
    throw new Error(`${site}: Mast would fall back to the palette for this colour`);
  }
  const light = onDark > onLight, s = light ? -1 : 1;
  const step = (dl) => hexOf({ ...o, l: o.l + s * dl });
  const text = light ? '#161616' : '#f2f2f2';
  return { light, bar: site, pill: step(0.075), field: step(0.045), border: step(0.16), text,
    text2: text + 'bf', faint: text + '66' };
}

// ---------------------------------------------------------------------------------------
// Drawing

const CSS = `
:root { --bg:#000; --surface:#070707; --field:#141414; --pressed:#1e1e1e; --line:#171717;
  --text:#ededed; --text-2:#9a9a9a; --text-3:#5c5c5c; --signal:#ff8f63;
  --ui: Inter, "Inter Variable", "Noto Sans", system-ui, sans-serif; --mono: "JetBrains Mono", ui-monospace, monospace }
* { box-sizing:border-box }
html, body { margin:0; background:transparent }
.ui { font:13px/1.45 var(--ui); color:var(--text); -webkit-font-smoothing:antialiased; font-feature-settings:'tnum' 1 }
.art { position:relative; width:${W}px; height:${H}px; border-radius:16px; overflow:hidden; background:#111 }
.art > .paint { position:absolute; inset:0; width:100%; height:100%; object-fit:cover }
.art > .wash { position:absolute; inset:0; background:radial-gradient(70% 80% at 50% 55%, rgb(0 0 0/.35), rgb(0 0 0/.05) 70%), linear-gradient(rgb(0 0 0/.1), rgb(0 0 0/.25)) }
.art > .ui { position:absolute }
.panel { background:var(--surface); border-radius:14px; box-shadow:0 30px 80px rgb(0 0 0/.55), 0 0 0 1px rgb(255 255 255/.07); padding:20px }
.row { display:flex; align-items:center; gap:12px }
.seg { display:grid; grid-template-columns:repeat(6,1fr); padding:2px; border-radius:6px; background:var(--field); flex:1 }
.seg span { height:30px; display:grid; place-items:center; color:var(--text-2); font-weight:500; border-radius:4px; white-space:nowrap; padding:0 8px }
.seg span.on { background:var(--surface); color:var(--text); box-shadow:0 1px 2px rgb(0 0 0/.25),0 0 0 1px var(--line) }
.primary { display:inline-flex; align-items:center; height:36px; padding:0 22px; border-radius:999px; background:var(--text); color:var(--bg); font-weight:600; flex:none }
.status { display:flex; align-items:center; gap:10px; font-weight:600 }
.dot { width:8px; height:8px; border-radius:50%; background:var(--signal); flex:none }
.left { color:var(--text-2); font-variant-numeric:tabular-nums }
.yt { padding:14px; border-radius:10px; background:var(--field) }
.yt .top { margin:0 2px 12px; font-size:14px; font-weight:600 }
.ytc { display:grid; grid-template-columns:repeat(4,1fr); gap:8px }
.ytc span { display:flex; align-items:center; gap:8px; padding:12px; border-radius:8px; background:var(--surface); box-shadow:inset 0 0 0 1px var(--line); font-weight:600; white-space:nowrap }
.ytc i { width:16px; height:16px; flex:none; border-radius:50%; box-shadow:inset 0 0 0 1.5px rgb(237 237 237/.3) }
.ytc span.on { background:var(--pressed); box-shadow:inset 0 0 0 1px rgb(237 237 237/.35) }
.ytc span.on i { box-shadow:inset 0 0 0 5px var(--text) }
.yt .st { display:flex; align-items:center; gap:5px; margin:12px 2px 0; color:var(--text-2); font-size:12px }
.yt .st svg { color:var(--text-3) }
.box { padding:6px 6px 8px; border-radius:10px; background:var(--field) }
.box-h { display:flex; align-items:center; gap:8px; padding:6px 6px 8px 12px; border-bottom:1px solid var(--line); margin-bottom:4px }
.box-h b { font-size:14px; font-weight:600 }
.box-h .n { flex:1; color:var(--text-3); font-size:12px }
.pill { display:inline-flex; align-items:center; gap:6px; height:28px; padding:0 12px; border-radius:14px; background:var(--pressed); font-size:12px; font-weight:600 }
.rows { display:grid; grid-template-columns:1fr 1fr; column-gap:8px }
.cat { display:flex; align-items:center; gap:10px; height:40px; padding:0 12px; border-radius:6px }
.cat .nm { font-weight:500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
.cat .sm { flex:1; text-align:right; color:var(--text-3); font-size:12px; white-space:nowrap }
.cat .chev { color:var(--text-3); flex:none }
.cb { display:grid; place-items:center; width:16px; height:16px; flex:none; border-radius:4px; box-shadow:inset 0 0 0 1.5px rgb(237 237 237/.3); color:var(--bg) }
.cb.on, .cb.part { background:var(--text); box-shadow:none }
.newcat { display:flex; align-items:center; gap:10px; height:40px; margin-top:6px; padding:0 12px; border:1px solid var(--text-3); border-radius:6px; color:var(--text-2); font-weight:500 }
.newcat .v { color:var(--text) }
.newcat .v::after { content:""; display:inline-block; width:1px; height:15px; background:var(--text); vertical-align:-3px; margin-left:1px }
.ledger { font:12.5px/1 var(--mono) }
.ledger .l { display:grid; grid-template-columns:14px 270px 1fr; gap:12px; align-items:center; padding:11px 14px; border-top:1px solid var(--line) }
.ledger .l:first-child { border-top:0 }
.ledger .x { color:var(--text-3) }
.ledger .f { color:var(--text-2); text-decoration:line-through; text-decoration-color:var(--text-3); white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
.ledger .w { color:var(--text-3); font:12.5px var(--ui); white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
/* A one-row window: tabs, the arrows and the address field in the same row. */
.win { position:absolute; width:560px; height:300px; border-radius:12px; overflow:hidden; box-shadow:0 30px 70px rgb(0 0 0/.55), 0 0 0 1px rgb(255 255 255/.08) }
.bar { display:flex; align-items:center; gap:4px; height:40px; padding:0 8px }
.tab { display:flex; align-items:center; gap:7px; height:28px; padding:0 10px; border-radius:7px; font-size:12px; white-space:nowrap; overflow:hidden; flex:none }
.tab .fv { width:14px; height:14px; border-radius:3px; flex:none; display:grid; place-items:center; font:700 9px var(--ui); color:#fff }
.tab .x { margin-left:8px; opacity:.7 }
.ic { display:grid; place-items:center; width:26px; height:26px; flex:none }
.addr { flex:1; min-width:0; height:28px; border-radius:14px; display:flex; align-items:center; gap:8px; padding:0 12px; font-size:12px; white-space:nowrap; overflow:hidden; margin:0 2px }
.site-h { display:flex; align-items:center; gap:18px; height:46px; padding:0 22px; font:600 14px var(--ui) }
.site-h .nav { display:flex; gap:16px; margin-left:auto; font-weight:500; font-size:12px }
.site-b { padding:22px 22px 0 }
.bars i { display:block; height:8px; border-radius:4px; margin:0 0 10px }
`;

const icon = {
  tick: '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L19 7"/></svg>',
  dash: '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"><path d="M6 12h12"/></svg>',
  lock: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  plus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  chev: '<svg class="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg>',
  search: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  back: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>',
  fwd: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 18l6-6-6-6"/></svg>',
  menu: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>',
  close: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const art = (paint, pos, inner) => `<div class="art"><img class="paint" src="${WALL(paint)}" style="object-position:${pos}"><div class="wash"></div>${inner}</div>`;

const cat = (name, size, on) => `<div class="cat"><span class="cb${on ? ' on' : ''}">${icon.tick}</span><span class="nm">${esc(name)}</span>
  <span class="sm">${size} ${size === 1 ? 'site' : 'sites'}</span>${icon.chev}</div>`;

// A one-row window on a website whose top is `colour`: the row takes that colour
// (Customize > Tab bar on websites > Match site).
function win({ x, y, colour, title, letter, fav, other, url, body, nav }) {
  const r = rowFor(colour);
  return `<div class="win ui" style="left:${x}px; top:${y}px; background:${body}; color:${r.text}">
    <div class="bar" style="background:${r.bar}">
      <span class="tab" style="background:${r.pill}; color:${r.text}"><i class="fv" style="background:${fav}">${letter}</i>${esc(title)}<span class="x">${icon.close}</span></span>
      <span class="tab" style="color:${r.text2}"><i class="fv" style="background:${r.faint}"></i>${esc(other)}</span>
      <span class="ic" style="color:${r.text2}">${icon.plus}</span>
      <span class="ic" style="color:${r.text2}">${icon.back}</span>
      <span class="addr" style="background:${r.field}; color:${r.text2}">${icon.search}${esc(url)}</span>
      <span class="ic" style="color:${r.faint}">${icon.fwd}</span>
      <span class="ic" style="color:${r.text2}">${icon.menu}</span>
      <span class="ic" style="color:${r.text2}">${icon.close}</span>
    </div>
    <div class="site-h" style="background:${r.bar}; color:${r.text}">${esc(title)}<span class="nav" style="color:${r.text2}">${nav.map(esc).join('<span></span>')}</span></div>
    <div class="site-b bars">
      <i style="width:58%; height:16px; margin-bottom:16px; background:${r.text}; opacity:.75"></i>
      ${[92, 86, 95, 70, 0, 88, 93, 64].map((w) => (w ? `<i style="width:${w}%; background:${r.text}; opacity:.16"></i>` : '<i style="height:6px"></i>')).join('')}
    </div>
  </div>`;
}

const PICTURES = {
  block: {
    alt: 'Mast\'s block panel over The Ninth Wave: lengths from 1 hour to Forever, the Block button, and a running block, "Blocked until 10:21 AM, 3:59:41 left"',
    html: art('ninth-wave.jpg', 'center 55%', `
      <div class="ui panel" style="left:89px; top:150px; width:660px">
        <div class="row"><div class="seg"><span>1 hour</span><span class="on">4 hours</span><span>Today</span><span>1 week</span><span>1 month</span><span>Forever</span></div><span class="primary">Block</span></div>
        <div class="row" style="margin-top:16px; justify-content:space-between"><div class="status"><i class="dot"></i>Blocked until 10:21 AM</div><span class="left">3:59:41 left</span></div>
      </div>`),
  },
  youtube: {
    alt: 'Mast\'s YouTube choices over Among the Sierra Nevada: Allow all, Block Shorts (picked), Allow music only, Block all; "Shorts blocked until 6:00 PM"',
    html: art('sierra-nevada.jpg', 'center 60%', `
      <div class="ui panel" style="left:69px; top:136px; width:700px; padding:14px">
        <div class="yt"><div class="top">YouTube</div>
          <div class="ytc"><span><i></i>Allow all</span><span class="on"><i></i>Block Shorts</span><span><i></i>Allow music only</span><span><i></i>Block all</span></div>
          <div class="st">${icon.lock}Shorts blocked until 6:00 PM</div>
        </div>
      </div>`),
  },
  categories: {
    alt: 'Mast\'s categories over Ulysses Deriding Polyphemus: social media, video, news and the rest, ticked or not, two lists of your own, and a new one being named',
    html: art('ulysses.jpg', 'center 40%', `
      <div class="ui panel" style="left:139px; top:40px; width:560px; padding:14px">
        <div class="box"><div class="box-h"><b>Categories</b><span class="n">11 of 14</span><span class="pill"><span class="cb part">${icon.dash}</span>Select all</span></div>
          <div class="rows">
            ${cat(nameOf('social'), sizeOf('social'), 1)}${cat(nameOf('video'), sizeOf('video'), 1)}
            ${cat(nameOf('news'), sizeOf('news'), 1)}${cat(nameOf('forums'), sizeOf('forums'), 1)}
            ${cat(nameOf('shopping'), sizeOf('shopping'), 0)}${cat(nameOf('games'), sizeOf('games'), 1)}
            ${cat(nameOf('sports'), sizeOf('sports'), 0)}${cat(nameOf('trading'), sizeOf('trading'), 1)}
            ${cat('Group chats', 3, 1)}${cat('Hacker News', 1, 1)}
          </div>
          <div class="newcat">${icon.plus}<span class="v">Side projects</span></div>
        </div>
      </div>`),
  },
  'tab-bar': {
    alt: 'Three Mast windows over Ulysses Deriding Polyphemus, each with its tab row in the colour of the website it shows: deep teal, indigo, and cream with dark text',
    html: art('ulysses.jpg', '70% 45%', `
      ${win({ x: 36, y: 28, colour: '#123a40', body: '#0f3136', title: 'Tidewater Docs', letter: 'T', fav: '#2a8a8a', other: 'Notes', url: 'tidewater.dev', nav: ['Guide', 'API', 'Blog'] })}
      ${win({ x: 140, y: 106, colour: '#1f2752', body: '#191f45', title: 'Atlas Journal', letter: 'A', fav: '#5b67c9', other: 'Inbox', url: 'atlasjournal.org', nav: ['Essays', 'Archive', 'About'] })}
      ${win({ x: 244, y: 184, colour: '#f2ece1', body: '#faf7f1', title: 'Field Notes', letter: 'F', fav: '#3d6b4f', other: 'Paper draft', url: 'fieldnotes.blog', nav: ['Posts', 'Tags', 'RSS'] })}
    `),
  },
  privacy: {
    alt: 'Google services Mast turns off, each struck through with its reason, over The Ninth Wave',
    html: art('ninth-wave.jpg', 'right 30%', `
      <div class="ui panel" style="left:69px; top:56px; width:700px; padding:6px 4px">
        <div class="ledger">${turnedOff.filter(([name, why]) => name.length <= 30 && why.length <= 58).slice(0, 7)
          .map(([name, why]) => `<div class="l"><span class="x">×</span><span class="f">${esc(name)}</span><span class="w">${esc(why)}</span></div>`).join('')}</div>
      </div>`),
  },
};

// ---------------------------------------------------------------------------------------
// Rendering: headless Chromium through the DevTools protocol (Node's own WebSocket).

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  for (const bin of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable']) {
    try { return execFileSync('which', [bin], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch {}
  }
  const pw = join(homedir(), '.cache/ms-playwright');
  if (existsSync(pw)) {
    for (const d of readdirSync(pw).filter((d) => d.startsWith('chromium')).sort().reverse()) {
      for (const p of ['chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/chrome', 'chrome-linux64/chrome']) {
        if (existsSync(join(pw, d, p))) return join(pw, d, p);
      }
    }
  }
  throw new Error('No Chromium found: set $CHROME');
}

async function browser() {
  const profile = mkdtempSync(join(tmpdir(), 'mast-readme-'));
  const proc = spawn(findChrome(), ['--headless', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--hide-scrollbars', '--allow-file-access-from-files', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const url = await new Promise((res, rej) => {
    let err = '';
    proc.stderr.on('data', (d) => { err += d; const m = err.match(/DevTools listening on (ws:\/\/\S+)/); if (m) res(m[1]); });
    proc.on('exit', () => rej(new Error('Chromium exited:\n' + err)));
  });
  const ws = new WebSocket(url);
  await new Promise((res) => ws.addEventListener('open', res, { once: true }));
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (!pending.has(m.id)) return;
    const { res, rej } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? rej(new Error(m.error.message)) : res(m.result);
  });
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    pending.set(++id, { res, rej });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const page = (method, params) => send(method, params, sessionId);
  const close = () => { ws.close(); proc.kill(); rmSync(profile, { recursive: true, force: true }); };
  return { page, close, profile };
}

const only = process.argv.slice(2);
const names = Object.keys(PICTURES).filter((n) => !only.length || only.includes(n));
const { page, close, profile } = await browser();
try {
  mkdirSync(OUT, { recursive: true });
  await page('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: false });
  await page('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  for (const name of names) {
    const file = join(profile, `${name}.html`);
    writeFileSync(file, `<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=block">
<style>${CSS}</style>${PICTURES[name].html}`);
    const href = pathToFileURL(file).href;
    await page('Page.navigate', { url: href });
    // Wait for this page (not the last one) to load, then for its fonts and pictures.
    for (let i = 0; ; i++) {
      const { result } = await page('Runtime.evaluate', { expression: `location.href === ${JSON.stringify(href)} && document.readyState === 'complete'` });
      if (result.value) break;
      if (i > 300) throw new Error(`${name}: the page never loaded`);
      await new Promise((r) => setTimeout(r, 50));
    }
    await page('Runtime.evaluate', { awaitPromise: true, expression: `document.fonts.ready
      .then(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))))
      .then(() => new Promise((r) => setTimeout(r, 150)))` });
    const { data } = await page('Page.captureScreenshot', { format: 'webp', quality: 88 });
    writeFileSync(join(OUT, `${name}.webp`), Buffer.from(data, 'base64'));
    console.log(`.github/readme/${name}.webp  ${Math.round(Buffer.byteLength(data, 'base64') / 1024)} KB`);
  }
} finally {
  close();
}
// Alt text for the README, kept here beside the pictures it describes.
if (process.env.ALT) for (const n of names) console.log(`${n}: ${PICTURES[n].alt}`);
