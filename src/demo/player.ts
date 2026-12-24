// Plays the scenes in the drawn Wownote window: one scene per step of the story, looped while its step is in view.
import { ICONS, type IconName } from './icons';
import { mountGlobe } from './globe';
import { mountSolar } from './solar';

const W = 880;
const icon = (n: IconName, s = 14) =>
  `<svg class="i" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[n]}</svg>`;

class Stopped extends Error {}
type Tab = { id: string; name: string; icon: IconName; live?: boolean };
type Doc = { file?: string; folder?: string; dir: string; title: string; kind: 'html' | 'md' | 'map' | 'board' | 'form' | 'graph'; view: string };

const DOCS: Record<string, Doc> = {
  budget: { file: 'budget', folder: 'Money', dir: 'Money /', title: 'December budget.html', kind: 'html', view: 'budget' },
  graph: { dir: '', title: 'Graph view', kind: 'graph', view: 'graph' },
  ainote: { dir: '', title: 'New AI note', kind: 'form', view: 'ainote' },
  waiting: { dir: '', title: 'New AI note', kind: 'form', view: 'waiting' },
  solar: { file: 'solar', folder: 'Space', dir: 'Space /', title: 'Solar system.html', kind: 'html', view: 'solar' },
  trip: { file: 'trip', folder: 'Space', dir: 'Space /', title: 'Trip to Mars.html', kind: 'html', view: 'trip' },
  trips: { file: 'trips', folder: 'Space', dir: 'Space /', title: 'Trip to Mars.html', kind: 'html', view: 'trips' },
  globe: { file: 'globe', folder: 'Space', dir: 'Space /', title: 'Earth globe.html', kind: 'html', view: 'globe' },
  checkout: { file: 'checkout', folder: 'Design', dir: 'Design /', title: 'Checkout form.html', kind: 'html', view: 'checkout' },
  ideas: { file: 'ideas', folder: 'Space', dir: 'Space /', title: 'Space map', kind: 'map', view: 'ideas' },
  release: { file: 'release', folder: 'Work', dir: 'Work /', title: 'Release flow.canvas', kind: 'board', view: 'release' },
  journal: { file: 'journal', folder: 'Journal', dir: 'Journal /', title: '2026-12-15', kind: 'md', view: 'journal' },
  run: { file: 'run', folder: 'Health', dir: 'Health /', title: 'Half marathon.html', kind: 'html', view: 'run' },
  staging: { file: 'staging', folder: 'Work', dir: 'Work /', title: 'Staging server.html', kind: 'html', view: 'staging' },
};
const TABS: Record<string, Tab> = {
  budget: { id: 'budget', name: 'December budget.html', icon: 'html' },
  graph: { id: 'graph', name: 'Graph view', icon: 'graph' },
  solar: { id: 'solar', name: 'Solar system.html', icon: 'html' },
  trip: { id: 'trip', name: 'Trip to Mars.html', icon: 'html' },
  globe: { id: 'globe', name: 'Earth globe.html', icon: 'html' },
  checkout: { id: 'checkout', name: 'Checkout form.html', icon: 'html' },
  ideas: { id: 'ideas', name: 'Space map', icon: 'map' },
  release: { id: 'release', name: 'Release flow.canvas', icon: 'board' },
  journal: { id: 'journal', name: '2026-12-15', icon: 'note' },
  run: { id: 'run', name: 'Half marathon.html', icon: 'html' },
  staging: { id: 'staging', name: 'Staging server.html', icon: 'html' },
};

// The note the agent writes in the components scene; the second item names the block a line completes.
const RUN_SRC: [string, string?][] = [
  ['<h1>Half marathon</h1>', 'h1'],
  ['<wn-stats>'],
  ['  <wn-stat label="Race" value="14 Mar">'],
  ['  </wn-stat>'],
  ['  <wn-stat label="Longest" value="18 km">'],
  ['  </wn-stat>'],
  ['</wn-stats>', 'stats'],
  ['<wn-progress label="Weeks done"'],
  ['  value="5" max="12"></wn-progress>', 'prog'],
  ['<wn-chart title="Km per week"'],
  [`  data='[["W1",20],["W2",24],`],
  [`  ["W3",28],["W4",22],["W5",30]]'>`],
  ['</wn-chart>', 'chart'],
];
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const hl = (s: string) =>
  esc(s).replace(/(&lt;\/?[\w-]+)|([\w-]+)(?==)|("[^"]*")|(&gt;)/g, (m, tag, attr, val, gt) =>
    tag || gt ? `<span class="t">${m}</span>` : attr ? `<span class="a">${m}</span>` : val ? `<span class="v">${m}</span>` : m);

// Where the globe scene turns to, the places its file already holds, and the one pinned by hand.
const GLOBE_LON = 24;
const SAVED = [{ name: 'Cairo', lat: 30, lon: 31.2 }, { name: 'Nairobi', lat: -1.3, lon: 36.8 }, { name: 'Reykjavík', lat: 64.1, lon: -21.9 }];
const ADDED = { name: 'Cape Town', lat: -33.9, lon: 18.4 };

const PROMPT = 'Show me the solar system, with the planets moving and a few facts on each';
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 44);

export function mountDemo(root: HTMLElement) {
  const q = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector(s) as T;
  const qa = (s: string) => [...root.querySelectorAll<HTMLElement>(s)];
  const win = q('.win');
  const stage = q('.stage');
  const cursor = q('[data-cursor]') as unknown as SVGElement;
  const term = q('[data-term]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  mountSolar(q('[data-view="solar"]'), reduced);
  const ball = q<HTMLCanvasElement>('[data-globe]');
  const globe = mountGlobe(ball, q<HTMLCanvasElement>('[data-globepins]'), reduced);

  // Positions in the window's own 880 px space, whatever its drawn scale.
  const rectIn = (el: Element, box: Element = win) => {
    const r = el.getBoundingClientRect(), b = box.getBoundingClientRect(), s = win.getBoundingClientRect().width / W;
    return { x: (r.left - b.left) / s, y: (r.top - b.top) / s, w: r.width / s, h: r.height / s };
  };

  function kit(signal: AbortSignal, fast: boolean) {
    const wait = (ms: number) => {
      if (signal.aborted) return Promise.reject(new Stopped());
      if (fast) return Promise.resolve();
      return new Promise<void>((res, rej) => {
        const stop = () => { clearTimeout(t); rej(new Stopped()); };
        const t = setTimeout(() => { signal.removeEventListener('abort', stop); res(); }, ms);
        signal.addEventListener('abort', stop, { once: true });
      });
    };
    const moveTo = async (x: number, y: number, ms = 700) => {
      cursor.style.left = `${x}px`;
      cursor.style.top = `${y}px`;
      await wait(ms);
    };
    const move = (el: Element, ax = 0.5, ay = 0.5, ms?: number) => {
      const r = rectIn(el);
      return moveTo(r.x + r.w * ax, r.y + r.h * ay, ms);
    };
    const press = async (el?: Element) => {
      cursor.classList.add('down');
      el?.classList.add('pressed');
      await wait(130);
      cursor.classList.remove('down');
      el?.classList.remove('pressed');
      await wait(140);
    };
    const click = async (el: Element, ax?: number, ay?: number) => { await move(el, ax, ay); await press(el); };
    const type = async (el: HTMLElement, text: string, speed = 32, onChar?: (s: string) => void) => {
      if (fast) { el.textContent += text; onChar?.(el.textContent ?? ''); return; }
      el.classList.add('typing');
      for (const ch of text) {
        el.textContent += ch;
        onChar?.(el.textContent ?? '');
        await wait(speed + Math.random() * speed * 0.8);
      }
      el.classList.remove('typing');
    };
    const keys = async (list: string[]) => {
      const k = q('[data-keys]');
      const mac = document.documentElement.dataset.os === 'mac';
      const label = (x: string) => (mac ? ({ Ctrl: '⌘', Shift: '⇧', Alt: '⌥' } as Record<string, string>)[x] ?? x : x);
      k.innerHTML = list.map((x) => `<kbd>${label(x)}</kbd>`).join('');
      k.classList.add('on');
      await wait(1100);
      k.classList.remove('on');
    };
    return { wait, move, moveTo, press, click, type, keys, fast };
  }
  type Kit = ReturnType<typeof kit>;

  // ---- window state ----
  function setTabs(tabs: Tab[], active: string) {
    q('[data-tabs]').innerHTML =
      tabs.map((t) => `<span class="tab${t.id === active ? ' on' : ''}" data-tab="${t.id}">${t.live ? '<i class="live"></i>' : ''}${icon(t.icon)}<span class="nm">${t.name}</span><span class="x">${icon('close', 12)}</span></span>`).join('') +
      `<span class="add">${icon('add')}</span>`;
  }
  function openFolder(name: string, only = true) {
    for (const f of qa('[data-folder]')) {
      const open = f.dataset.folder === name || (!only && f.classList.contains('open'));
      f.classList.toggle('open', open);
      for (const c of qa(`[data-in="${f.dataset.folder}"]`)) c.classList.toggle('vis', open && !c.hasAttribute('data-hide'));
    }
  }
  function select(file?: string) {
    for (const r of qa('.row.sel')) r.classList.remove('sel');
    if (file) q(`[data-file="${file}"]`)?.classList.add('sel');
  }
  function show(id: string, reveal = false) {
    const d = DOCS[id];
    for (const v of qa('.view')) v.classList.toggle('on', v.dataset.view === d.view);
    const v = q(`[data-view="${d.view}"]`);
    v.scrollTop = 0;
    v.classList.remove('reveal');
    if (reveal) { void v.offsetWidth; v.classList.add('reveal'); }
    const crumb = q('.crumb');
    crumb.dataset.kind = d.kind;
    q('[data-dir]').textContent = d.dir;
    q('[data-title]').textContent = d.title;
    q('[data-where]').textContent = d.title;
    if (d.folder) openFolder(d.folder);
    select(d.file);
    tool('show', d.kind === 'html');
    tool('split', d.kind === 'md' || d.kind === 'map');
  }
  function agent(open: boolean, name = '', path = '') {
    q('[data-agent]').classList.toggle('on', open);
    if (name) q('[data-agname]').textContent = name;
    if (path) q('[data-agpath]').textContent = path;
    const a = q('[data-agents]');
    a.classList.toggle('on', open);
    a.classList.toggle('busy', open);
  }
  const line = (html: string) => {
    const d = document.createElement('div');
    d.innerHTML = html || '&nbsp;';
    term.append(d);
    while (term.children.length > 7) term.firstElementChild?.remove();
    return d;
  };
  const tool = (name: string, on: boolean) => q(`[data-tool="${name}"]`).classList.toggle('on', on);
  const toast = (t: string, s: string) => {
    q('[data-toastt]').textContent = t;
    q('[data-toasts]').textContent = s;
    q('[data-toast]').classList.add('on');
  };
  const dialog = (name: string | null) => {
    q('[data-scrim]').classList.toggle('on', !!name);
    for (const d of qa('[data-dlg]')) d.classList.toggle('on', d.dataset.dlg === name);
  };

  // One row stands for a note and its variants.
  const group = (on: boolean) => {
    q('[data-file="trip"]').toggleAttribute('data-hide', on);
    q('[data-file="trips"]').toggleAttribute('data-hide', !on);
  };
  const files = (use: '' | 'Reading files' | 'Changing files' | null) => {
    q('[data-files]').classList.toggle('on', use !== null);
    q('[data-files]').classList.toggle('busy', !!use);
    q('[data-filesuse]').textContent = use ?? '';
  };

  // The globe's file, in the note and in the tree, as the note or the agent works with it.
  const csv = (use: 'Reading' | 'Saving' | null, done = '') => {
    q('[data-csv]').classList.toggle('busy', !!use);
    q('[data-csvstate]').textContent = use ?? done;
    files(use === 'Reading' ? 'Reading files' : use ? 'Changing files' : '');
    if (use) touch();
  };
  const touch = () => {
    const row = q('[data-file="pins"]');
    row.classList.remove('touched');
    void row.offsetWidth;
    row.classList.add('touched');
  };

  // ---- picking ----
  const trayAgent = (name: string) => {
    q('[data-traymsg]').dataset.ph = `Ask or tell ${name}`;
    for (const i of qa('[data-traymenu] span')) i.classList.toggle('on', i.textContent === name);
  };
  function pickBox(el: Element | null, cls: string, extra = '') {
    const b = document.createElement('div');
    b.className = `pk ${cls}`;
    if (el) {
      const r = rectIn(el, stage);
      Object.assign(b.style, { left: `${r.x - 3}px`, top: `${r.y - 3}px`, width: `${r.w + 6}px`, height: `${r.h + 6}px` });
    }
    b.innerHTML = extra;
    q('[data-picks]').append(b);
    return b;
  }
  const chip = (n: number, label: string) => {
    const c = document.createElement('span');
    c.className = 'chip';
    c.innerHTML = `<i>${n}</i>${label}<span class="x">${icon('close', 11)}</span>`;
    q('[data-chips]').append(c);
  };

  // ---- mind map ----
  const MAP_TOP: Record<string, [number, number]> = {
    earth: [104, 104], mars: [138, 138], jupiter: [188, 188], saturn: [222, 222], comets: [272, 272], asteroids: [306, 306],
    rocky: [121, 121], giants: [205, 205], small: [272, 289], root: [199, 205],
  };
  function layoutMap(grown: boolean) {
    for (const n of qa('[data-n]')) {
      const t = MAP_TOP[n.dataset.n!];
      if (t) n.style.top = `${t[grown ? 1 : 0]}px`;
    }
  }
  function drawMap() {
    const map = q('[data-map]');
    const at = (el: HTMLElement) => ({ l: el.offsetLeft, r: el.offsetLeft + el.offsetWidth, y: el.offsetTop });
    const color = (el: HTMLElement) => getComputedStyle(el.classList.contains('l1') ? el : q(`[data-n="${el.dataset.p}"]`)).color;
    let d = '';
    const root = q('[data-n="root"]');
    for (const n of qa('.mn.l1, .mn.l2')) {
      if (n.classList.contains('new') && !n.classList.contains('on')) continue;
      const p = n.classList.contains('l1') ? root : q(`[data-n="${n.dataset.p}"]`);
      const a = at(p), b = at(n), mx = (a.r + b.l) / 2;
      d += `<path stroke="${color(n)}" d="M${a.r} ${a.y} C${mx} ${a.y} ${mx} ${b.y} ${b.l} ${b.y}"/>`;
    }
    map.querySelector('[data-edges]')!.innerHTML = d;
  }
  // Edges follow nodes while their `top` transitions.
  function follow(draw: () => void, ms: number) {
    const end = performance.now() + ms;
    const tick = () => { draw(); if (performance.now() < end) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }

  // ---- board ----
  const BOARD: Record<string, [number, number]> = { pr: [22, 70], ci: [160, 69], ok: [330, 50], deploy: [516, 70], card: [330, 230], sticky: [60, 238] };
  function layoutBoard() {
    for (const n of qa('[data-b]')) {
      const p = BOARD[n.dataset.b!];
      n.style.left = `${p[0]}px`;
      n.style.top = `${p[1]}px`;
    }
  }
  function drawBoard(newEdge?: { to: number }) {
    const box = (id: string) => { const e = q(`[data-b="${id}"]`); return { l: e.offsetLeft, t: e.offsetTop, w: e.offsetWidth, h: e.offsetHeight }; };
    const right = (b: ReturnType<typeof box>) => [b.l + b.w, b.t + b.h / 2];
    const left = (b: ReturnType<typeof box>) => [b.l, b.t + b.h / 2];
    const seg = (a: number[], b: number[]) => `M${a[0]} ${a[1]} C${(a[0] + b[0]) / 2} ${a[1]} ${(a[0] + b[0]) / 2} ${b[1]} ${b[0] - 6} ${b[1]}`;
    const card = box('card'), ci = box('ci'), st = box('sticky'), pr = box('pr');
    let d = `<defs><marker id="wn-bar" viewBox="0 0 10 10" refX="2" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#776a74"/></marker><marker id="wn-bar2" viewBox="0 0 10 10" refX="2" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#f7ecef"/></marker></defs>`;
    d += `<path marker-end="url(#wn-bar)" d="${seg(right(pr), left(ci))}"/>`;
    d += `<path marker-end="url(#wn-bar)" d="${seg(right(ci), left(box('ok')))}"/>`;
    const cTop = [card.l + card.w / 2, card.t], ciBot = [ci.l + ci.w / 2, ci.t + ci.h + 6];
    d += `<path marker-end="url(#wn-bar)" d="M${cTop[0]} ${cTop[1]} C${cTop[0]} ${cTop[1] - 60} ${ciBot[0]} ${ciBot[1] + 60} ${ciBot[0]} ${ciBot[1]}"/>`;
    const sTop = [st.l + st.w / 2, st.t], prBot = [pr.l + pr.w / 2, pr.t + pr.h + 6];
    d += `<path marker-end="url(#wn-bar)" d="M${sTop[0]} ${sTop[1]} C${sTop[0]} ${sTop[1] - 50} ${prBot[0]} ${prBot[1] + 50} ${prBot[0]} ${prBot[1]}"/>`;
    if (newEdge) {
      const a = right(box('ok')), b = left(box('deploy'));
      d += `<path class="new" ${newEdge.to >= 1 ? 'marker-end="url(#wn-bar2)"' : ''} pathLength="1" stroke-dasharray="1" stroke-dashoffset="${1 - newEdge.to}" d="${seg(a, b)}"/>`;
      if (newEdge.to >= 1) d += `<text x="${(a[0] + b[0]) / 2 - 8}" y="${a[1] - 8}" fill="#b3a3ab" font-size="11">yes</text>`;
    }
    q('[data-bedges]').innerHTML = d;
  }

  // ---- reset to a blank window between runs ----
  function reset() {
    dialog(null);
    for (const s of ['[data-tray]', '[data-toast]', '[data-keys]', '[data-gittip]', '[data-shint]']) q(s).classList.remove('on');
    q('[data-tray]').classList.remove('open');
    q('[data-trayhint]').textContent = 'Click a part of the note';
    q('[data-chips]').innerHTML = '';
    q('[data-traymsg]').textContent = '';
    q('[data-picks]').innerHTML = '';
    trayAgent('Claude Code');
    q('[data-traymenu]').classList.remove('on');
    for (const n of qa('.gn')) n.classList.remove('sel', 'hov');
    q('[data-gnew]').classList.remove('on');
    for (const t of ['pick', 'area', 'agent']) tool(t, false);
    agent(false);
    q('[data-agent]').classList.remove('mini');
    term.innerHTML = '';
    q('[data-git]').classList.remove('dirty', 'hover');
    q('[data-push]').textContent = 'Commit and push';
    q('[data-push]').classList.remove('busy');
    cursor.classList.toggle('off', reduced);
    cursor.style.left = '760px';
    cursor.style.top = '540px';
    // New AI note
    q('[data-prompt]').textContent = '';
    q('[data-fname]').textContent = '';
    q('[data-fname]').classList.remove('hl', 'focus');
    q('[data-file="solar"]').removeAttribute('data-hide');
    q('[data-file="solar"]').classList.remove('fresh');
    // variants
    group(false);
    delete q('.crumb').dataset.variants;
    tool('beside', false);
    q('[data-ask]').classList.remove('on');
    // globe
    globe.reset();
    files(null);
    q('[data-banner]').classList.remove('on');
    for (const p of qa('[data-pin]')) p.classList.remove('on', 'told');
    q('[data-glcard]').classList.remove('on');
    q('[data-csv]').classList.remove('open', 'busy');
    q('[data-csvstate]').textContent = '';
    q('[data-file="pins"]').classList.remove('touched');
    // mockup
    q('[data-mock]').dataset.mock = 'before';
    // map
    q('[data-newline]').textContent = '';
    q('[data-newline]').classList.remove('on');
    q('[data-n="asteroids"]').classList.remove('on');
    q('[data-n="mars"]').textContent = 'Mars';
    q('[data-n="mars"]').classList.remove('edit');
    q('.src .mars').textContent = '  - Mars';
    q('.src .mars').classList.remove('flash');
    // components
    q('[data-csrc]').innerHTML = '';
    for (const c of qa('[data-cp]')) c.classList.remove('on');
    q('[data-file="run"]').classList.remove('fresh');
    // journal
    q('[data-jsrc]').textContent = '';
    q('[data-jprev]').textContent = '';
    // secret
    q('[data-secret]').classList.remove('open');
    q('[data-sval]').textContent = '••••••••';
    q('[data-seye]').innerHTML = icon('show');
    q('[data-pass]').textContent = '';
    q('[data-agcount]').textContent = '1 agent';
  }

  // ---- the scenes ----
  const scenes: Record<string, (k: Kit) => Promise<void>> = {
    async html(k) {
      q('[data-file="solar"]').setAttribute('data-hide', '');
      setTabs([TABS.budget], 'budget');
      show('budget');
      openFolder('Space', false);
      await k.wait(900);
      await k.keys(['Ctrl', 'Shift', 'N']);
      setTabs([TABS.budget, { id: 'ai', name: 'New AI note', icon: 'ai' }], 'ai');
      show('ainote');
      openFolder('Space', false);
      const prompt = q('[data-prompt]'), fname = q('[data-fname]');
      await k.move(prompt, 0.2, 0.3);
      await k.type(prompt, PROMPT, 24, (s) => { fname.textContent = `${slug(s)}.html`; });
      await k.wait(400);
      await k.click(fname, 0.6);
      fname.classList.add('hl', 'focus');
      await k.wait(350);
      fname.classList.remove('hl');
      fname.textContent = '';
      await k.type(fname, 'Solar system.html', 45);
      await k.wait(300);
      await k.click(q('[data-create]'));
      setTabs([TABS.budget, { id: 'ai', name: 'New AI note', icon: 'ai', live: true }], 'ai');
      show('waiting');
      openFolder('Space', false);
      agent(true, 'Claude Code', 'No note open');
      await k.moveTo(760, 560, 500);
      line(`<span class="d">&gt; ${PROMPT}</span>`);
      line('');
      await k.wait(900);
      line('<span class="o">●</span> <span class="b">Write</span>(Space/Solar system.html)');
      await k.wait(800);
      line('<span class="d">  ⎿  Wrote 212 lines</span>');
      q('[data-file="solar"]').removeAttribute('data-hide');
      setTabs([TABS.budget, { ...TABS.solar, live: true }], 'solar');
      show('solar', true);
      openFolder('Space');
      q('[data-file="solar"]').classList.add('fresh');
      q('[data-agpath]').textContent = 'Space/Solar system.html';
      line('');
      await k.wait(1100);
      line('<span class="o">●</span> <span class="b">wownote - take_screenshot</span> (MCP)');
      await k.wait(700);
      line('<span class="d">  ⎿  Space/Solar system.html, as Wownote shows it</span>');
      line('');
      await k.wait(700);
      line('<span class="o">●</span> The page is ready: eight planets in motion, with facts on each.');
      await k.wait(2600);
    },

    async agents(k) {
      setTabs([TABS.solar, { ...TABS.trip, live: true }], 'trip');
      show('trip');
      agent(true, 'Claude Code', 'Space/Trip to Mars.html');
      await k.wait(1100);
      const typed = document.createElement('span');
      line('<span class="d">&gt; </span>').append(typed);
      await k.type(typed, 'Make another version of this page, as a picture', 30);
      line('');
      await k.wait(800);
      line('<span class="o">●</span> <span class="b">wownote - ask_user</span> (MCP)');
      await k.wait(400);
      q('[data-ask]').classList.add('on');
      await k.wait(1700);
      await k.click(q('[data-answer]'));
      q('[data-ask]').classList.remove('on');
      line('');
      line('<span class="d">&gt; The flight path</span>');
      line('');
      await k.moveTo(760, 470, 500);
      await k.wait(500);
      line('<span class="o">●</span> <span class="b">Write</span>(Space/Trip to Mars, as a map.html)');
      await k.wait(900);
      group(true);
      show('trip');
      select('trips');
      q('[data-file="trips"]').classList.add('fresh');
      q('.crumb').dataset.variants = 'steps';
      line('');
      line('<span class="o">●</span> Done. The first version is still there, next to the new one.');
      await k.wait(1900);
      const beside = q('[data-tool="beside"]');
      await k.click(beside);
      q('.crumb').dataset.variants = 'beside';
      show('trips', true);
      tool('beside', true);
      agent(false);
      await k.moveTo(700, 520, 600);
      await k.wait(6200);
    },

    async components(k) {
      setTabs([TABS.solar, TABS.run], 'run');
      show('run');
      tool('show', false);
      tool('split', true);
      q('[data-file="run"]').classList.add('fresh');
      agent(true, 'Qwen Code', 'Health/Half marathon.html');
      q('[data-agent]').classList.add('mini');
      await k.wait(900);
      const src = q('[data-csrc]');
      for (const [text, block] of RUN_SRC) {
        const ln = document.createElement('div');
        ln.className = 'ln';
        ln.innerHTML = hl(text);
        src.append(ln);
        if (block) q(`[data-cp="${block}"]`).classList.add('on');
        await k.wait(block ? 650 : 230);
      }
      agent(false);
      await k.wait(4200);
    },

    async pick(k) {
      setTabs([TABS.checkout], 'checkout');
      show('checkout');
      await k.wait(700);
      const pay = q('[data-pickable="button"]'), email = q('[data-pickable="email"]');
      await k.click(q('[data-tool="pick"]'));
      tool('pick', true);
      q('[data-tray]').classList.add('on');
      await k.move(pay, 0.6, 0.6);
      const hover = pickBox(pay, 'hover', '<span class="lbl">button</span>');
      await k.wait(600);
      await k.press();
      hover.remove();
      pickBox(pay, '', '<span class="no">1</span>');
      q('[data-tray]').classList.add('open');
      chip(1, 'button');
      await k.wait(500);
      await k.click(q('[data-tool="area"]'));
      tool('pick', false);
      tool('area', true);
      const r = rectIn(email, stage);
      const x0 = r.x - 8, y0 = r.y - 8, w = r.w + 16, h = r.h + 16;
      const sr = rectIn(stage);
      await k.moveTo(sr.x + x0, sr.y + y0);
      cursor.classList.add('down');
      const box = pickBox(null, 'draw');
      Object.assign(box.style, { left: `${x0}px`, top: `${y0}px`, width: '0px', height: '0px' });
      void box.offsetWidth;
      Object.assign(box.style, { width: `${w}px`, height: `${h}px` });
      await k.moveTo(sr.x + x0 + w, sr.y + y0 + h);
      cursor.classList.remove('down');
      box.innerHTML = '<span class="no">2</span>';
      chip(2, `Area ${Math.round(w)} × ${Math.round(h)}`);
      await k.wait(500);
      await k.click(q('[data-trayagent]'));
      q('[data-traymenu]').classList.add('on');
      await k.wait(500);
      await k.click(q('[data-trayopen]'), 0.3);
      trayAgent('OpenCode');
      q('[data-traymenu]').classList.remove('on');
      await k.wait(400);
      const msg = q('[data-traymsg]');
      await k.click(msg, 0.3);
      await k.type(msg, '1: make this the main button. 2: we know the email already, drop this field', 22);
      await k.wait(300);
      await k.click(q('[data-send]'));
      q('[data-tray]').classList.remove('on', 'open');
      q('[data-picks]').innerHTML = '';
      tool('area', false);
      agent(true, 'OpenCode', 'Design/Checkout form.html');
      await k.moveTo(760, 560, 300);
      line('<span class="d">&gt; 1: make this the main button. 2: we know the email already, drop this field</span>');
      line('<span class="d">  2 picks: button, area</span>');
      line('');
      await k.wait(1000);
      line('<span class="o">●</span> <span class="b">Edit</span>(Design/Checkout form.html)');
      q('[data-view="checkout"]').scrollTo({ top: 70, behavior: k.fast ? 'auto' : 'smooth' });
      await k.wait(500);
      q('[data-mock]').dataset.mock = 'after';
      await k.wait(900);
      line('');
      line('<span class="o">●</span> Done. I opened the page in Wownote and checked both states.');
      await k.wait(3000);
    },

    async mini(k) {
      setTabs([TABS.solar, TABS.globe], 'globe');
      show('globe', true);
      q('[data-banner]').classList.add('on');
      await k.wait(1500);
      await k.click(q('[data-allow]'));
      q('[data-banner]').classList.remove('on');
      files('');
      await k.wait(500);
      // The pins it kept come back from the file, a line at a time.
      q('[data-csv]').classList.add('open');
      csv('Reading');
      const pin = (p: typeof ADDED) => {
        q(`[data-pin="${p.name}"]`).classList.add('on');
        globe.state.pins.push({ ...p, at: performance.now() });
      };
      await k.wait(500);
      for (const p of SAVED) { pin(p); await k.wait(650); }
      await k.wait(500);
      csv(null, '3 pins read');
      await k.wait(900);
      // Turned by hand, with the pointer.
      await k.move(ball, 0.72, 0.6);
      cursor.classList.add('down');
      globe.state.spin = false;
      const from = globe.state.lon, start = performance.now();
      const turn = k.move(ball, 0.72 - (GLOBE_LON - from) * 0.0068, 0.55, 1000);
      while (!k.fast && performance.now() - start < 900) {
        const t = Math.min(1, (performance.now() - start) / 850);
        globe.state.lon = from + (GLOBE_LON - from) * t * t * (3 - 2 * t);
        await k.wait(16);
      }
      await turn;
      globe.state.lon = GLOBE_LON;
      cursor.classList.remove('down');
      await k.wait(300);
      const at = globe.spot(ADDED.lat, ADDED.lon);
      await k.click(ball, at.x, at.y);
      csv('Saving');
      pin(ADDED);
      await k.wait(1500);
      csv(null, 'Saved');
      await k.wait(1000);
      const action = q('[data-action]');
      await k.click(action);
      dialog('send');
      await k.wait(2300);
      await k.click(q('[data-always]'));
      dialog(null);
      agent(true, 'Claude Code', 'Space/Earth globe.html');
      await k.moveTo(760, 560, 400);
      line('<span class="d">&gt; Add a fact to each place in Space/pins.csv.</span>');
      line('');
      await k.wait(1100);
      line('<span class="o">●</span> <span class="b">Edit</span>(Space/pins.csv)');
      line('<span class="g">  + Cairo, 30.0, 31.2, The pyramids nearby are 4,500 years old</span>');
      line('<span class="d">    and 3 more lines</span>');
      touch();
      await k.wait(1100);
      csv('Reading');
      for (const p of qa('[data-pin]')) { p.classList.add('told'); await k.wait(400); }
      line('');
      line('<span class="o">●</span> Done. Each of your 4 pins has a fact now.');
      await k.wait(700);
      csv(null, '4 facts read');
      await k.wait(900);
      agent(false);
      await k.wait(700);
      if (k.fast) globe.draw();
      // Each pin now opens its fact on the globe.
      const card = q('[data-glcard]');
      for (const p of [SAVED[0], SAVED[2], ADDED]) {
        const spot = globe.spot(p.lat, p.lon);
        await k.move(ball, spot.x, spot.y);
        await k.press();
        card.classList.remove('on');
        card.children[0].textContent = p.name;
        card.children[1].textContent = q(`[data-pin="${p.name}"] [data-fact]`).textContent!.slice(2);
        const b = rectIn(ball, card.parentElement!), room = rectIn(card.parentElement!);
        card.style.left = `${Math.min(b.x + spot.x * b.w + 14, room.w - 186)}px`;
        // Below its pin, or above one near the bottom.
        const y = b.y + spot.y * b.h;
        card.style.top = `${spot.y > 0.7 ? y - 88 : y + 14}px`;
        void card.offsetWidth;
        card.classList.add('on');
        await k.wait(2000);
      }
      await k.wait(1800);
    },

    async map(k) {
      setTabs([TABS.ideas], 'ideas');
      show('ideas');
      layoutMap(false);
      drawMap();
      await k.wait(800);
      const nl = q('[data-newline]');
      await k.click(q('.src .ln:nth-last-child(2)'), 0.62, 0.5);
      nl.classList.add('on');
      await k.type(nl, '  - Asteroids', 70);
      q('[data-n="asteroids"]').classList.add('on');
      layoutMap(true);
      follow(drawMap, 700);
      await k.wait(1400);
      const mars = q('[data-n="mars"]');
      await k.move(mars, 0.5, 0.6);
      await k.press(); await k.press();
      mars.classList.add('edit');
      mars.textContent = '';
      await k.type(mars, 'Mars, the red one', 70, () => drawMap());
      await k.wait(300);
      mars.classList.remove('edit');
      q('.src .mars').textContent = '  - Mars, the red one';
      q('.src .mars').classList.add('flash');
      drawMap();
      await k.wait(3000);
    },

    async board(k) {
      setTabs([TABS.release], 'release');
      show('release');
      layoutBoard();
      drawBoard();
      await k.wait(800);
      const st = q('[data-b="sticky"]');
      await k.move(st, 0.3, 0.2);
      cursor.classList.add('down');
      st.classList.add('lift');
      await k.wait(200);
      const from = rectIn(st);
      st.style.left = '120px';
      st.style.top = '320px';
      follow(drawBoard, 1000);
      await k.moveTo(from.x + st.offsetWidth * 0.3 + 60, from.y + st.offsetHeight * 0.2 + 82, 900);
      cursor.classList.remove('down');
      st.classList.remove('lift');
      await k.wait(700);
      const ok = q('[data-b="ok"]'), dep = q('[data-b="deploy"]');
      await k.move(ok, 0.94, 0.5);
      cursor.classList.add('down');
      const to = rectIn(dep);
      const go = k.moveTo(to.x + 4, to.y + to.h / 2, 900);
      if (k.fast) drawBoard({ to: 1 });
      else for (let i = 1; i <= 18; i++) { drawBoard({ to: i / 18 }); await k.wait(48); }
      await go;
      drawBoard({ to: 1 });
      cursor.classList.remove('down');
      await k.wait(3000);
    },

    async graph(k) {
      setTabs([TABS.solar], 'solar');
      show('solar');
      await k.wait(900);
      await k.click(q('[data-graphbtn]'));
      setTabs([TABS.solar, TABS.graph], 'graph');
      show('graph', true);
      await k.wait(1700);
      await k.click(q('[data-tool="pick"]'));
      tool('pick', true);
      q('[data-tray]').classList.add('on');
      const node = async (id: string, label: string) => {
        const n = q(`[data-g="${id}"]`);
        await k.move(n.querySelector('.dot')!, 0.5, 0.5);
        n.classList.add('hov');
        await k.wait(350);
        await k.press();
        n.classList.remove('hov');
        n.classList.add('sel');
        q('[data-tray]').classList.add('open');
        q('[data-chips]').innerHTML = '';
        chip(1, label);
      };
      await node('solar', 'Node “Solar system.html”');
      await k.wait(300);
      void k.keys(['Ctrl']);
      await node('sky', '2 nodes');
      await k.wait(500);
      const msg = q('[data-traymsg]');
      await k.click(msg, 0.3);
      await k.type(msg, 'These two belong together: link each to the other', 24);
      await k.wait(300);
      await k.click(q('[data-send]'));
      q('[data-tray]').classList.remove('on', 'open');
      for (const n of qa('.gn')) n.classList.remove('sel');
      tool('pick', false);
      agent(true, 'Claude Code', 'notes');
      await k.moveTo(760, 560, 300);
      line('<span class="d">&gt; These two belong together: link each to the other</span>');
      line('<span class="d">  2 nodes: Solar system.html, Night sky log</span>');
      line('');
      await k.wait(1000);
      line('<span class="o">●</span> <span class="b">Edit</span>(Space/Night sky log.md)');
      await k.wait(700);
      line('<span class="o">●</span> <span class="b">Edit</span>(Space/Solar system.html)');
      await k.wait(500);
      q('[data-gnew]').classList.add('on');
      await k.wait(1100);
      line('');
      line('<span class="o">●</span> Done. Each note now links to the other.');
      await k.wait(3000);
    },

    async git(k) {
      setTabs([TABS.solar, TABS.journal], 'journal');
      show('journal');
      await k.wait(700);
      const src = q('[data-jsrc]'), prev = q('[data-jprev]');
      await k.click(src, 0.05);
      await k.type(src, 'Clear sky forecast for Saturday.', 34, (s) => {
        prev.textContent = s;
        q('[data-git]').classList.add('dirty');
      });
      await k.wait(700);
      const git = q('[data-git]');
      await k.move(git);
      git.classList.add('hover');
      q('[data-gittip]').classList.add('on');
      await k.wait(1000);
      await k.press(git);
      q('[data-gittip]').classList.remove('on');
      git.classList.remove('hover');
      dialog('commit');
      await k.wait(1300);
      const push = q('[data-push]');
      await k.click(push);
      push.textContent = 'Pushing';
      push.classList.add('busy');
      await k.wait(1100);
      dialog(null);
      git.classList.remove('dirty');
      toast('Committed and pushed 2 changes', 'Pushed to origin/main');
      await k.moveTo(760, 560, 400);
      await k.wait(3000);
    },

    async secret(k) {
      setTabs([TABS.staging], 'staging');
      show('staging');
      await k.wait(800);
      await k.click(q('[data-seye]'));
      dialog('unlock');
      const pass = q('[data-pass]');
      await k.move(pass, 0.3);
      await k.type(pass, '••••••••••••', 70);
      await k.click(q('[data-unlock]'));
      dialog(null);
      q('[data-secret]').classList.add('open');
      q('[data-sval]').textContent = 'q7R-f2k9-X31m';
      q('[data-seye]').innerHTML = icon('hide');
      q('[data-shint]').classList.add('on');
      await k.wait(1400);
      await k.click(q('[data-scopy]'));
      toast('Copied “Prod database”', 'The clipboard clears in 30 s.');
      await k.wait(2200);
      q('[data-secret]').classList.remove('open');
      q('[data-sval]').textContent = '••••••••';
      q('[data-seye]').innerHTML = icon('show');
      q('[data-shint]').classList.remove('on');
      await k.moveTo(760, 540, 500);
      await k.wait(2400);
    },
  };

  let ctrl: AbortController | null = null;
  let playing: string | null = null;

  async function loop(name: string, signal: AbortSignal) {
    while (!signal.aborted) {
      reset();
      const k = kit(signal, reduced);
      try {
        await scenes[name](k);
        if (reduced) return;
        await k.wait(400);
      } catch (e) {
        if (e instanceof Stopped) return;
        throw e;
      }
    }
  }

  return {
    scenes: Object.keys(scenes),
    play(name: string) {
      if (playing === name || !scenes[name]) return;
      ctrl?.abort();
      ctrl = new AbortController();
      playing = name;
      root.dataset.scene = name;
      void loop(name, ctrl.signal);
    },
    stop() {
      ctrl?.abort();
      ctrl = null;
      playing = null;
    },
  };
}
