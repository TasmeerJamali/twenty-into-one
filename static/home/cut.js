// The cut. The whole screen is two tapes meeting: the end of one lecture and the start of the next. The cut stays in the
// middle; you slide the first tape under it. Real recording, real words, real pauses.
import { CUT } from "./data.js";
import { clamp, ease } from "./tapes.js";
import { canPlay, context, sound } from "./sound.js";
const $ = (id) => document.getElementById(id),
  section = $("bench"),
  table = $("table"),
  tape = $("halfA"),
  other = $("halfB"),
  say = $("cutSay"),
  more = $("cutMore"),
  hear = $("hear"),
  lineEl = $("playline"),
  calm = matchMedia("(prefers-reduced-motion: reduce)");
const { a0, a1, b0, b1, rate, first, app, pauses, end, A, B } = CUT,
  LO = a0 + 1.5,
  HI = a1 - 0.35,
  IN = 0.012,
  OUT = 0.022; // IN and OUT: the app's own fades, in seconds
let at = first,
  goal = null,
  held = null,
  w = 0,
  h = 0,
  pps = 200,
  seen = false,
  found = false,
  last = 0,
  sounds = null,
  playing = null,
  met = false,
  state = "";
const amp = (hex) =>
    Array.from({ length: hex.length / 2 }, (_, i) => parseInt(hex.slice(i * 2, i * 2 + 2), 16) / 255),
  waveA = amp(CUT.peaksA),
  waveB = amp(CUT.peaksB);

function drawWave(half, wave, color) {
  // one bar for every 1/40 of a second
  const c = half.querySelector("canvas"),
    d = Math.min(2, devicePixelRatio || 1),
    H = half.querySelector(".band").clientHeight,
    W = (wave.length / rate) * pps;
  c.width = Math.round(W * d);
  c.height = Math.round(H * d);
  c.style.width = `${W}px`;
  c.style.height = `${H}px`;
  const x = c.getContext("2d");
  x.scale(d, d);
  x.fillStyle = color;
  const step = pps / 40,
    bar = Math.max(1.5, step * 0.62);
  for (let i = 0; i < wave.length; i += 2) {
    const a = Math.max(wave[i], wave[i + 1] || 0),
      y = Math.max(2, a * H * 0.94);
    x.fillRect((i / 2) * step, (H - y) / 2, bar, y);
  }
}
function words(half, list, zero, ends) {
  // each word stands where it is spoken; fast ones make room away from the cut, so what you see end is what ends
  const box = half.querySelector(".words");
  if (!box.children.length)
    for (const [t] of list) {
      const s = document.createElement("span");
      s.textContent = t;
      box.append(s);
    }
  const all = [...box.children],
    gap = pps * 0.028;
  let edge = ends ? 1e9 : -1e9;
  if (ends)
    for (let i = all.length - 1; i >= 0; i--) {
      edge = Math.min((list[i][2] - zero) * pps, edge) - all[i].offsetWidth;
      all[i].style.left = `${edge}px`;
      edge -= gap;
    }
  else
    all.forEach((s, i) => {
      const x = Math.max((list[i][1] - zero) * pps, edge);
      s.style.left = `${x}px`;
      edge = x + s.offsetWidth + gap;
    });
}
function layout() {
  w = table.clientWidth;
  h = table.clientHeight;
  const u = Math.min(w / 7.4, Math.max(w / 16, 0) > h / 9 ? h / 9 : Math.max(w / 16, h / 16));
  table.style.setProperty("--b", `${u}px`);
  pps = 2.9 * u;
  table.style.setProperty("--l", `${h * 0.28868}px`);
  drawWave(tape, waveA, "#161514");
  drawWave(other, waveB, "#ffffff");
  words(tape, A, a0, true);
  words(other, B, b0, false);
  place();
}
/** What the cut would do here. */
function judge(t) {
  const p = pauses.findIndex(([a, b]) => t >= a - 0.012 && t <= b + 0.012);
  if (p === end) return ["right"];
  const said = A.filter((x) => x[2] <= t + 0.03).map((x) => x[0]);
  if (p >= 0) {
    const k = said.lastIndexOf("it."),
      run = said
        .slice(k + 1)
        .slice(-6)
        .join(" ");
    return ["quiet", run];
  }
  const cut = A.find((x) => t > x[1] + 0.015 && t < x[2] - 0.015);
  return cut ? ["chop", cut[0].replace(/[.,]/g, "")] : ["tight"];
}
function place() {
  tape.querySelector(".run").style.transform = `translateX(${w / 2 - (at - a0) * pps}px)`;
  other.querySelector(".run").style.transform = `translateX(${w / 2}px)`;
  const [kind, what] = judge(at),
    key = kind + (what || "");
  tape.setAttribute("aria-valuenow", at.toFixed(2));
  // Every step of the slider says where it is, also when the verdict stays the same.
  if (key === state) return tape.setAttribute("aria-valuetext", `${at.toFixed(2)} seconds. ${say.textContent}`);
  state = key;
  table.dataset.state = kind;
  say.textContent =
    kind === "right"
      ? "That's it. The sentence is finished and nobody is talking."
      : kind === "quiet"
        ? `Quiet, but the sentence isn't finished: “${what}…”`
        : kind === "chop"
          ? `That cuts “${what}” in half.`
          : "Too tight. The next word has already started.";
  tape.setAttribute("aria-valuetext", `${at.toFixed(2)} seconds. ${say.textContent}`);
  [...tape.querySelectorAll(".words span")].forEach((s, i) =>
    s.classList.toggle("chop", kind === "chop" && at > A[i][1] && at < A[i][2]),
  );
  if (kind === "right") {
    more.hidden = false;
    $("cutTask").hidden = true;
    if (!found) {
      found = true;
      table.classList.add("found");
    }
    if (met) {
      sound.join(1);
      sound.note(8, 0.4, 0.09);
    }
  } else if (kind === "quiet" && held) sound.play("press", { gain: 0.3, rate: 1.9 });
}
function grain(speed) {
  // rocking the reels: you hear the voice under the cut while you drag
  if (!sound.on || !sounds) return;
  const now = performance.now();
  if (now - last < 42) return;
  last = now;
  const { ac, out } = context(),
    s = ac.createBufferSource(),
    g = ac.createGain(),
    t = ac.currentTime;
  s.buffer = sounds[0];
  s.playbackRate.value = clamp(0.7 + speed * 0.5, 0.6, 1.7);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.7, t + 0.012);
  g.gain.linearRampToValueAtTime(0, t + 0.085);
  s.connect(g).connect(out);
  s.start(t, Math.max(0, at - a0 - 0.08), 0.12);
}
function glide(to, ms = 700) {
  stop();
  if (calm.matches) {
    at = to;
    return place();
  }
  goal = { from: at, to, t0: performance.now(), ms: Math.max(220, Math.min(ms, Math.abs(to - at) * 900)) };
  requestAnimationFrame(slide);
}
function slide(now) {
  if (!goal) return;
  const k = clamp((now - goal.t0) / goal.ms);
  at = goal.from + (goal.to - goal.from) * ease(k);
  place();
  grain(0.6);
  k < 1 ? requestAnimationFrame(slide) : (goal = null);
}
function settle() {
  const p = pauses.find(([a, b]) => at > a - 0.14 && at < b + 0.14);
  if (p) glide(p === pauses[end] ? app : (p[0] + p[1]) / 2, 240);
}

table.addEventListener("pointerdown", (e) => {
  if (e.target.closest("button, a") || e.clientX > w / 2 + h * 0.3) return;
  goal = null;
  stop();
  if (sound.on) load();
  held = { x: e.clientX, at, t: performance.now() };
  table.setPointerCapture(e.pointerId);
  table.classList.add("holding");
});
table.addEventListener("pointermove", (e) => {
  if (!held) return;
  const was = at;
  at = clamp(held.at - (e.clientX - held.x) / pps, LO, HI);
  place();
  const now = performance.now();
  if (at !== was) grain(Math.abs(at - was) / Math.max(0.008, (now - held.t) / 1000));
  held.t = now;
});
for (const n of ["pointerup", "pointercancel"])
  table.addEventListener(n, () => {
    if (!held) return;
    held = null;
    table.classList.remove("holding");
    settle();
  });
tape.addEventListener("keydown", (e) => {
  const d = {
    ArrowLeft: 0.05,
    ArrowDown: 0.05,
    ArrowRight: -0.05,
    ArrowUp: -0.05,
    PageDown: 0.5,
    PageUp: -0.5,
  }[e.key];
  if (d) {
    e.preventDefault();
    goal = null;
    stop();
    at = clamp(at - d, LO, HI);
    place();
    grain(0.5);
  } else if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    listen();
  }
});

if (!canPlay) hear.hidden = true;
const load = async () =>
  sounds ||
  (canPlay &&
    Promise.all(
      ["cut-a", "cut-b"].map(async (n) =>
        context().ac.decodeAudioData(
          await (await fetch(new URL(`audio/${n}.mp3`, import.meta.url))).arrayBuffer(),
        ),
      ),
    ).then((b) => (sounds = b)));
async function listen() {
  // plays the join exactly as the app would write it to the file
  stop();
  if (!canPlay) return;
  const { ac, out } = context();
  await ac.resume();
  await load();
  const pre = Math.min(2.4, at - a0),
    post = 3.2,
    t = ac.currentTime + 0.06,
    nodes = [
      [0, at - a0 - pre, pre, 0, 0.004, OUT],
      [1, 0, post, pre, IN, 0.3],
    ].map(([k, from, len, when, fin, fout]) => {
      const s = ac.createBufferSource(),
        g = ac.createGain();
      s.buffer = sounds[k];
      g.gain.setValueAtTime(0, t + when);
      g.gain.linearRampToValueAtTime(1, t + when + fin);
      g.gain.setValueAtTime(1, t + when + len - fout);
      g.gain.linearRampToValueAtTime(0, t + when + len);
      s.connect(g).connect(out);
      s.start(t + when, from, len);
      return s;
    });
  playing = { nodes, t, pre, post };
  hear.textContent = "Stop";
  table.classList.add("playing");
  const step = () => {
    if (!playing) return;
    const k = ac.currentTime - playing.t;
    if (k > pre + post) return stop();
    lineEl.style.transform = `translateX(${(k - pre) * pps}px)`;
    requestAnimationFrame(step);
  };
  step();
}
function stop() {
  if (!playing) return;
  for (const n of playing.nodes)
    try {
      n.stop();
    } catch {}
  playing = null;
  hear.textContent = "Hear the cut";
  table.classList.remove("playing");
}
hear.addEventListener("click", () => (playing ? stop() : listen()));
$("showCut").addEventListener("click", () => {
  load();
  glide(app, 1400);
});

function meet() {
  // the two tapes slide in and touch
  const r = section.getBoundingClientRect(),
    e = calm.matches ? 1 : ease(clamp((innerHeight * 0.55 - r.top) / (innerHeight * 0.55)));
  table.style.setProperty("--in", 1 - e);
  const now = e > 0.995;
  if (now !== met) {
    met = now;
    table.classList.toggle("met", met);
    if (met && seen) {
      sound.join(0);
      if (sound.on) load();
    }
  } // the voices, so the first drag is heard
}
new IntersectionObserver(
  ([e]) => {
    seen = e.isIntersecting;
    if (!seen) stop();
  },
  { rootMargin: "-2px" },
).observe(section);
addEventListener(
  "scroll",
  () => {
    if (section.getBoundingClientRect().top < innerHeight * 1.2) meet();
  },
  { passive: true },
);
new ResizeObserver(layout).observe(table);
document.fonts.ready.then(layout);
layout();
meet();
export const cutState = () => ({ at, state: table.dataset.state, met, playing: !!playing, loaded: !!sounds });
