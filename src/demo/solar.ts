// Space/Solar system.html, the page the first scene ends on: the planets go round while the note shows, and a card
// follows one of them at a time, as the page's own script would.
const NS = 'http://www.w3.org/2000/svg';
const PLANETS = [
  { name: 'Mercury', c: '#b9a7a0', r: 3, a: 36, days: 88, year: '88 days', far: '58 million km' },
  { name: 'Venus', c: '#e8c27a', r: 4.5, a: 52, days: 225, year: '225 days', far: '108 million km' },
  { name: 'Earth', c: '#5b8def', r: 5, a: 70, days: 365, year: '365 days', far: '150 million km' },
  { name: 'Mars', c: '#e06a4d', r: 4, a: 89, days: 687, year: '687 days', far: '228 million km' },
  { name: 'Jupiter', c: '#d9a878', r: 10, a: 116, days: 4333, year: '12 years', far: '778 million km' },
  { name: 'Saturn', c: '#e3cf9a', r: 8, a: 146, days: 10759, year: '29 years', far: '1.4 billion km' },
  { name: 'Uranus', c: '#8fd3e0', r: 6.5, a: 172, days: 30687, year: '84 years', far: '2.9 billion km' },
  { name: 'Neptune', c: '#5f7ff0', r: 6.5, a: 195, days: 60190, year: '165 years', far: '4.5 billion km' },
];
const SUN = { x: 458, y: 139 };
const TILT = 0.44;
// Seconds the card stays on one planet.
const STAY = 2.4;

export function mountSolar(view: HTMLElement, reduced: boolean) {
  const $ = <T extends Element = HTMLElement>(s: string) => view.querySelector(s) as T;
  const el = (tag: string, at: Record<string, string | number>, to: Element) => {
    const e = document.createElementNS(NS, tag);
    for (const k in at) e.setAttribute(k, String(at[k]));
    to.appendChild(e);
    return e;
  };

  // A fixed seed, so the stars are the same on every visit.
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 90; i++) {
    el('circle', { cx: (rnd() * 664).toFixed(0), cy: (rnd() * 278).toFixed(0), r: (0.4 + rnd() * 0.9).toFixed(1), opacity: (0.15 + rnd() * 0.5).toFixed(2) }, $('[data-stars]'));
  }
  for (const p of PLANETS) el('ellipse', { cx: SUN.x, cy: SUN.y, rx: p.a, ry: p.a * TILT }, $('[data-orbits]'));
  const bodies = PLANETS.map((p) => {
    const g = el('g', {}, $('[data-front]'));
    if (p.name === 'Saturn') el('ellipse', { rx: 14, ry: 4.5, fill: 'none', stroke: '#cdb98a', 'stroke-width': 2, transform: 'rotate(-18)' }, g);
    el('circle', { r: p.r, fill: p.c }, g);
    el('circle', { r: p.r + 4, class: 'halo' }, g);
    return g;
  });
  const dots = PLANETS.map((p) => {
    const d = document.createElement('i');
    d.style.background = p.c;
    return $('[data-dots]').appendChild(d);
  });
  const tag = $('[data-tag]'), pin = tag.querySelector('line')!, label = tag.querySelector('text')!;

  function draw(t: number) {
    // Opens on Earth, goes out to Neptune, then starts again from Mercury.
    const pick = (2 + Math.floor(t / STAY)) % PLANETS.length;
    PLANETS.forEach((p, i) => {
      // Outer planets are sped up, or they would look still: the periods keep their order, not their ratio.
      const a = 0.9 * i * i + 1.3 + (t + 20) * (2 * Math.PI) / (5 * Math.pow(p.days / 88, 0.45));
      const x = SUN.x + p.a * Math.cos(a), y = SUN.y + p.a * TILT * Math.sin(a);
      const g = bodies[i];
      g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      g.classList.toggle('on', i === pick);
      dots[i].classList.toggle('on', i === pick);
      // A planet on the far half of its orbit is drawn before the Sun.
      const home = $(y < SUN.y ? '[data-back]' : '[data-front]');
      if (g.parentNode !== home) home.appendChild(g);
      if (i !== pick) return;
      const up = y > 60 ? -1 : 1;
      pin.setAttribute('x1', x.toFixed(1)); pin.setAttribute('x2', x.toFixed(1));
      pin.setAttribute('y1', (y + up * (p.r + 6)).toFixed(1)); pin.setAttribute('y2', (y + up * (p.r + 16)).toFixed(1));
      label.textContent = p.name;
      label.setAttribute('x', x.toFixed(1));
      label.setAttribute('y', (y + (up < 0 ? -(p.r + 21) : p.r + 28)).toFixed(1));
      const name = $('[data-name]');
      name.textContent = p.name;
      name.style.color = p.c;
      $('[data-year]').textContent = p.year;
      $('[data-far]').textContent = p.far;
    });
  }

  draw(0);
  if (reduced) return;
  let shown = 0, seen = false;
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(view.closest('.wn')!);
  const frame = (now: number) => {
    requestAnimationFrame(frame);
    if (!seen || !view.classList.contains('on')) { shown = 0; return; }
    if (!shown) shown = now;
    draw((now - shown) / 1000);
  };
  requestAnimationFrame(frame);
}
