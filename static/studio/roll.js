// A lesson, wound up. Every roll is drawn live from the lesson's own pieces: the rings are its steps, in the colour of the
// tutorial each came from, as long as they really are. The light is measured from the Blender rolls on the front page
// (twenty of them, so what multiplies a colour could be told apart from what is added), and the camera is the same one.
const H = 1.3,
  CORE = 0.32,
  THICK = 0.0814,
  TAU = Math.PI * 2,
  MAX = 64;
const growth = THICK / (2 * TAU);
/** Radius of a roll that holds this much tape, and the other way round. */
export const radius = (len) => CORE + (THICK * angle(len)) / TAU;
const angle = (len) => (-CORE + Math.sqrt(CORE * CORE + 4 * growth * Math.max(0, len))) / (2 * growth);
/** How much tape a lesson of this many seconds gets: longer lessons are bigger rolls, without a two-hour one filling the screen. */
export const tapeFor = (seconds) => {
  const r = Math.min(1.42, 0.58 + 0.155 * Math.log2(1 + seconds / 30));
  return ((r * r - CORE * CORE) * Math.PI) / THICK;
};

const VERT = `#version 300 es
in vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; out vec4 o; uniform vec2 px, eye, mid; uniform float unit, last, turn, lift, dim; uniform int n; uniform float ends[${MAX}]; uniform vec3 cols[${MAX}];
const float H = ${H}, RC = ${CORE}, TH = ${THICK}, TAU = 6.283185307, D = 20.;
vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
float outer(float th) { float b = mod(th - turn, TAU); return b + TAU * floor((last - b) / TAU); }                 // the angle of the outermost turn in this direction
vec3 piece(float a) { float l = RC * a + TH * a * a / (2. * TAU); for (int i = 0; i < n; i++) if (l < ends[i]) return cols[i]; return cols[max(0, n - 1)]; }
float hull(vec2 p, vec2 b, float r0, float r1) { float h = length(b); if (h < 1e-4) return length(p) - r1; vec2 u = b / h; vec2 q = vec2(abs(p.x * u.y - p.y * u.x), dot(p, u)); float s = (r0 - r1) / h, c = sqrt(max(0., 1. - s * s)), k = dot(q, vec2(-s, c)); return k < 0. ? length(q) - r0 : k > c * h ? length(q - vec2(0., h)) - r1 : dot(q, vec2(c, s)) - r0; }
vec4 at(vec2 P) {
  vec2 E = eye, d = E - P; float base = lift, top = lift + H, full = RC + TH * last / TAU;
  float s = top / D; vec2 Q = P + s * d; float r = length(Q), th = atan(Q.y, Q.x), end = outer(th), R = last > .01 ? RC + TH * end / TAU : RC;
  if (r <= max(R, RC)) {                                                                                             // the flat side
    if (r < RC * .985) { float e = smoothstep(RC * .985, RC * .9, r); return vec4(srgb(lin(vec3(.955, .957, .945)) * mix(.8, 1., e)), 1.); }
    float q = (r - RC) / TH - mod(th - turn, TAU) / TAU, f = fract(q), near = min(f, 1. - f), a = mod(th - turn, TAU) + TAU * floor(q);
    float g = exp(-pow(near / .15, 2.)), way = .5 + .5 * cos(th - .2); vec3 c = lin(piece(max(a, 0.)));
    float rim = smoothstep(R - .035, R - .008, r);
    return vec4(srgb(c * (1. - .27 * g) * mix(.955, 1.005, way) * (1. + .1 * rim) + .02 * rim), 1.);                    // the colours handed in are the ones the renders came out in, shine included
  }
  float A = dot(d, d), B = dot(P, d), R1 = full, h = -1.;                                                              // the outside of the roll: a spiral, so its radius depends on the direction
  for (int i = 0; i < 4; i++) { float k = B * B - A * (dot(P, P) - R1 * R1); if (k <= 0.) { h = -1.; break; } h = (-B + sqrt(k)) / A; vec2 q = P + h * d; R1 = last > .01 ? RC + TH * outer(atan(q.y, q.x)) / TAU : RC; }
  if (h >= base / D && h <= top / D + 1e-4) {
    vec2 N = normalize(P + h * d); float t = atan(N.y, N.x), z = h * D - base, x = clamp((degrees(t) + 90.) / 90., -1., 1.);  // -1 left, 0 towards you, 1 right
    float shade = .578 - .07 * x * x - .15 * pow(max(0., -x), 6.) + .07 * smoothstep(.75, 1.25, z), shine = .034 + .022 * x * x + .075 * pow(max(0., -x), 7.) - .045 * shade;
    shade *= 1. - .1 * smoothstep(.16, 0., z); vec3 c = lin(piece(last > .01 ? outer(t) : 0.)); if (last <= .01) c = lin(vec3(.94));
    return vec4(srgb(max(c * shade + shine + .04 * smoothstep(H - .03, H - .004, z), 0.)), 1.);
  }
  vec3 L = vec3(-10.5, 11., 15.); float g1 = L.z / (L.z - top), g0 = L.z / (L.z - base); vec2 c0 = L.xy * (1. - g0), c1 = L.xy * (1. - g1); // its shadow on the page
  float sd = hull(P - c0, c1 - c0, full * g0 * .965, full * g1), along = clamp(dot(P - c0, c1 - c0) / max(dot(c1 - c0, c1 - c0), 1e-4), 0., 1.), soft = .018 + .115 * lift + .15 * along;
  vec2 edge = px * .5 / unit - abs(P - mid); float fade = smoothstep(0., .16, min(edge.x, edge.y));                      // a long shadow runs out before the picture ends
  return vec4(vec3(24., 32., 42.) / 255., .42 * dim * fade * (1. - smoothstep(-soft, soft, sd)));
}
void main() { vec4 s = vec4(0.); for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) { vec2 p = gl_FragCoord.xy + (vec2(float(i), float(j)) - 1.) / 3.; vec4 c = at((p - px * .5) / unit + mid); s += vec4(c.rgb * c.a, c.a); } o = s / 9.; }`;

let gl = null,
  U = null,
  glCanvas = null,
  dead = false,
  slow = false,
  late = 0;
/** Can a roll keep moving here? Without a graphics card one picture takes the processor 150 ms, and while a lesson is being
    made the processor has better things to do. Then rolls are only drawn when something changed. */
export const lively = () => !slow;
/** Tell it how long the last picture of a moving roll took to come. */
export const pace = (ms) => {
  late = ms > 45 ? late + 1 : Math.max(0, late - 1);
  if (late > 6) slow = true;
};
function start() {
  if (gl || dead) return gl;
  glCanvas = document.createElement("canvas");
  gl = glCanvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
    antialias: false,
  });
  if (!gl) {
    dead = true;
    return null;
  }
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  slow = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(
    gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
  );
  const make = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, make(gl.VERTEX_SHADER, VERT));
  gl.attachShader(p, make(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(p);
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(p, "a");
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  U = Object.fromEntries(
    ["px", "eye", "mid", "unit", "last", "turn", "lift", "dim", "n", "ends", "cols"].map((k) => [
      k,
      gl.getUniformLocation(p, k),
    ]),
  );
  glCanvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    gl = null;
  });
  return gl;
}
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

/** Draws one roll. pieces: [{ c: "#F34D34", len: seconds }] in lesson order; the first step lies outside, so it comes off first.
 *  wound: 0 to 1, how much of it is on the roll yet (then the first step is inside, as it was put on). turn in radians, eye: where you look from. */
export function drawRoll(
  canvas,
  {
    pieces,
    seconds,
    wound = 1,
    building = false,
    turn = 0.5,
    lift = 0,
    eye = [0, -10],
    unit,
    mid = [0.55, -0.22],
    dim = 1,
    mark = true,
  },
) {
  start();
  const dpr = slow ? 1 : Math.min(2, devicePixelRatio || 1), // four times the points cost the processor three times as long
    w = canvas.clientWidth || canvas.width,
    h = canvas.clientHeight || canvas.height,
    X = Math.max(2, Math.round(w * dpr)),
    Y = Math.max(2, Math.round(h * dpr));
  if (canvas.width !== X || canvas.height !== Y) {
    canvas.width = X;
    canvas.height = Y;
  }
  const total = pieces.reduce((s, p) => s + p.len, 0) || 1,
    tape = tapeFor(seconds ?? total),
    have = tape * wound,
    list = (building ? pieces : [...pieces].reverse()).slice(0, MAX),
    u = (unit || Math.min(w / 4.5, h / 5.35)) * dpr,
    ctx = canvas.getContext("2d");
  let sum = 0;
  const ends = list.map((p) => (sum += (p.len / total) * tape));
  ctx.clearRect(0, 0, X, Y);
  const last = angle(have);
  if (start()) {
    if (glCanvas.width < X || glCanvas.height < Y) {
      glCanvas.width = Math.max(glCanvas.width, X);
      glCanvas.height = Math.max(glCanvas.height, Y);
    }
    gl.viewport(0, 0, X, Y);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(U.px, X, Y);
    gl.uniform2f(U.eye, ...eye);
    gl.uniform2f(U.mid, ...mid);
    gl.uniform1f(U.unit, u);
    gl.uniform1f(U.last, last);
    gl.uniform1f(U.turn, turn - last);
    gl.uniform1f(U.lift, lift);
    gl.uniform1f(U.dim, dim);
    gl.uniform1i(U.n, Math.max(1, list.length));
    gl.uniform1fv(
      U.ends,
      Float32Array.from({ length: MAX }, (_, i) => ends[i] ?? 1e9),
    );
    gl.uniform3fv(
      U.cols,
      Float32Array.from({ length: MAX * 3 }, (_, i) => rgb(list[Math.floor(i / 3)]?.c || "#F5F6F3")[i % 3]),
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    ctx.drawImage(glCanvas, 0, glCanvas.height - Y, X, Y, 0, 0, X, Y);
  } else flat(ctx, X, Y, u, mid, list, ends, have, turn); // no graphics card: flat rings, still the lesson's own
  if (mark) {
    const f = (lift + H) / (20 - lift - H),
      cx = X / 2 + (-eye[0] * f - mid[0]) * u,
      cy = Y / 2 - (-eye[1] * f - mid[1]) * u,
      r = CORE * (1 + f) * u;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-turn + 0.5);
    ctx.scale(r / 46, r / 46);
    ctx.translate(-33, -14);
    ctx.fillStyle = "#161514";
    ctx.fill(LOGO);
    ctx.restore();
  }
}
const LOGO =
  typeof Path2D === "undefined"
    ? null
    : new Path2D("M0 28 16.2 0h10L10 28zM14 28 30.2 0h10L24 28zM28 28 44.2 0 66 14z");
function flat(ctx, X, Y, u, mid, list, ends, have, turn) {
  const f = H / (20 - H),
    cx = X / 2 - mid[0] * u,
    cy = Y / 2 - (10 * f - mid[1]) * u,
    R = radius(have) * (1 + f) * u;
  ctx.fillStyle = "rgb(24 32 42 / 0.25)";
  ctx.beginPath();
  ctx.arc(cx + 0.7 * u, cy + 1.2 * u, R, 0, TAU);
  ctx.fill();
  for (let i = list.length - 1; i >= 0; i--) {
    ctx.fillStyle = list[i].c;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.min(R, radius(ends[i]) * (1 + f) * u), 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = "#F5F6F3";
  ctx.beginPath();
  ctx.arc(cx, cy, CORE * (1 + f) * u, 0, TAU);
  ctx.fill();
}
