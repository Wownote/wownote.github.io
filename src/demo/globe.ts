// Space/Earth globe.html, the mini-app: a globe lit from one side, turned by hand, with the places pinned on it.
// The day and night maps are NASA's Blue Marble and Earth's City Lights, both public domain.
import day from '../assets/earth/day.webp';
import night from '../assets/earth/night.webp';

export type Pin = { lat: number; lon: number; name: string; at: number };

// Drawn at this size whatever its size on the page; sharp up to 400px on a 2x screen.
const SIZE = 880;
const R = 372;
const RAD = Math.PI / 180;
const TILT = 16 * RAD;
const START = 34;

const VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
const FRAGMENT = `precision highp float;
uniform sampler2D day, night;
uniform float lon, clouds;
const float PI = 3.14159265, SIZE = ${SIZE}., R = ${R}., TILT = ${TILT};
const vec3 SUN = vec3(-.6, .36, .714);
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 6; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
void main() {
  vec2 q = (gl_FragCoord.xy - SIZE / 2.) / R;
  float d = length(q);
  // The air outside the disc, brighter on the sunny side.
  float side = .35 + .65 * smoothstep(-.7, .8, dot(q / max(d, .001), normalize(SUN.xy)));
  float halo = exp(-(d - 1.) * 15.) * .55 * side * smoothstep(1.18, 1.05, d);
  vec4 air = vec4(vec3(.36, .62, 1.) * halo, halo);
  if (d > 1.005) { gl_FragColor = air; return; }
  vec3 n = vec3(q, sqrt(max(0., 1. - d * d)));
  // The point on the turned globe under this pixel.
  vec3 t = vec3(n.x, n.y * cos(TILT) + n.z * sin(TILT), n.z * cos(TILT) - n.y * sin(TILT));
  float at = atan(t.x, t.z) + lon;
  vec2 uv = vec2(at / (2. * PI) + .5, .5 - asin(clamp(t.y, -1., 1.)) / PI);
  vec3 ground = pow(texture2D(day, uv).rgb, vec3(.9));
  float water = smoothstep(.02, .2, ground.b - max(ground.r, ground.g) * .95);
  ground = mix(ground * 1.12, vec3(.03, .13, .32) + ground * .5, water);
  float sun = dot(n, SUN), lit = smoothstep(-.1, .32, sun);
  vec3 w = vec3(cos(uv.y * PI - PI / 2.) * vec2(sin(at + clouds), cos(at + clouds)), t.y).xzy;
  float wisp = fbm(w * vec3(3., 6., 3.) + 1.6 * fbm(w * 4.));
  float cloud = smoothstep(.5, .86, wisp) * .85;
  vec3 c = ground * (.1 + 1.05 * max(0., sun)) * lit;
  // The Sun's glint on open water.
  c += water * (1. - cloud) * pow(max(0., dot(reflect(-SUN, n), vec3(0, 0, 1))), 18.) * .22 * vec3(1., .93, .8);
  c = mix(c, vec3(1.) * (.05 + 1.02 * max(0., sun)) * lit, cloud);
  c += (1. - lit) * (ground * .035 + (1. - cloud) * pow(texture2D(night, uv).r, 1.2) * vec3(1.5, 1.05, .55));
  float rim = pow(1. - n.z, 3.);
  c += rim * vec3(.3, .56, 1.) * (.12 + .95 * lit);
  // Bright sand and cloud keep their detail instead of going flat white.
  c = mix(c, .62 + .38 * (1. - exp((.62 - c) / .38)), step(.62, c));
  float edge = clamp((1. - d) * R + .5, 0., 1.);
  gl_FragColor = mix(air, vec4(c, 1.), edge);
}`;

function program(gl: WebGLRenderingContext) {
  const p = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(p, 0, 'p');
  gl.vertexAttribPointer(gl.getAttribLocation(p, 'p'), 2, gl.FLOAT, false, 0, 0);
  return p;
}

export function mountGlobe(ball: HTMLCanvasElement, over: HTMLCanvasElement, reduced: boolean) {
  for (const c of [ball, over]) c.width = c.height = SIZE;
  const gl = ball.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
  const ctx = over.getContext('2d')!;
  const state = { lon: START, spin: true, pins: [] as Pin[] };
  let p: WebGLProgram | null = null, ready = false, asked = false;

  // The pictures load when the tour first comes on screen, not with the page.
  async function load() {
    if (asked) return;
    asked = true;
    p = gl && program(gl);
    if (!gl || !p) return;
    await Promise.all([day, night].map(async (map, unit) => {
      const img = new Image();
      img.src = map.src;
      await img.decode();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(gl.getUniformLocation(p!, unit ? 'night' : 'day'), unit);
    }));
    ready = true;
    draw(performance.now());
  }

  // A place's point on the canvas, and whether it is on the side that shows.
  function place(lat: number, lon: number) {
    const a = lat * RAD, o = (lon - state.lon) * RAD;
    const x = Math.cos(a) * Math.sin(o), y = Math.sin(a), z = Math.cos(a) * Math.cos(o);
    const vy = y * Math.cos(TILT) - z * Math.sin(TILT), vz = y * Math.sin(TILT) + z * Math.cos(TILT);
    return { x: SIZE / 2 + x * R, y: SIZE / 2 - vy * R, front: vz > 0.05 };
  }

  function draw(now: number) {
    if (gl && p && ready) {
      gl.uniform1f(gl.getUniformLocation(p, 'lon'), state.lon * RAD);
      gl.uniform1f(gl.getUniformLocation(p, 'clouds'), reduced ? 0 : now * 0.000006);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    ctx.clearRect(0, 0, SIZE, SIZE);
    for (const pin of state.pins) {
      const at = place(pin.lat, pin.lon);
      if (!at.front) continue;
      const t = reduced ? 1 : Math.min(1, Math.max(0, now - pin.at) / 420), pop = 1 - (1 - t) ** 3;
      if (t < 1) {
        ctx.beginPath();
        ctx.arc(at.x, at.y, 12 + 54 * t, 0, 7);
        ctx.strokeStyle = `rgb(255 138 118 / ${1 - t})`;
        ctx.lineWidth = 5;
        ctx.stroke();
      }
      ctx.globalAlpha = pop;
      ctx.beginPath();
      ctx.arc(at.x, at.y, 13 * pop, 0, 7);
      ctx.fillStyle = '#ff8a76';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 4;
      ctx.fill();
      ctx.stroke();
      ctx.font = '700 32px Nunito, sans-serif';
      ctx.shadowColor = 'rgb(0 0 0 / .9)';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#fff';
      ctx.fillText(pin.name, at.x + 24, at.y + 11);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }
  }

  const view = ball.closest('.view')!;
  let seen = false, last = 0;
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) void load(); }).observe(ball.closest('.wn')!);
  const frame = (now: number) => {
    requestAnimationFrame(frame);
    if (!seen || !view.classList.contains('on')) { last = 0; return; }
    if (state.spin && last) state.lon -= Math.min(100, now - last) * 0.004;
    last = now;
    draw(now);
  };
  if (!reduced) requestAnimationFrame(frame);

  return {
    state,
    // A place as parts of the canvas, for the drawn pointer.
    spot(lat: number, lon: number) { const at = place(lat, lon); return { x: at.x / SIZE, y: at.y / SIZE }; },
    reset() { Object.assign(state, { lon: START, spin: true, pins: [] }); },
    draw: () => draw(performance.now()),
  };
}
