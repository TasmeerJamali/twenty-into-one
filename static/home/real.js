// A real lesson, at true length. Four lectures roll down the page as you scroll; one second of lecture is always the same
// number of pixels. The rolls are rendered and stay where you read, the tapes are the page itself, so the page unrolls them.
import { Reel, Screen, ext, frames, watchSection } from "./reel.js";
import { LECTURES, CUTS, PER_SECOND, PITCH4 } from "./data.js";
import { clamp } from "./tapes.js";
import { sound } from "./sound.js";
import { clock } from "./player.js";
const $ = (id) => document.getElementById(id),
  section = $("real"),
  four = $("four"),
  tapes = $("tapes"),
  keeps = $("keeps"),
  bars = $("bars"),
  anchor = $("anchor4"),
  screen = new Screen($("rolls4")),
  portrait = matchMedia("(max-aspect-ratio: 21/20)");
export const FOUR = ["#F34D34", "#F5B33B", "#3B65F4", "#0BA672"];
const W = 1.3,
  LEAN = 0.7506,
  N = 99,
  LAST = 33.32,
  CELL = 27,
  BOX = { x: -4.85, y: -2.75, w: 10.6, h: 7 },
  total = CUTS.reduce((s, c) => s + c.to - c.from, 0); // BOX: where the picture lies around the point the tape leaves the roll
let v = 0,
  reel = null,
  close = false,
  seen = false,
  at = -1,
  before = 0,
  got = new Set();

const LAST4 = Math.max(...CUTS.filter((c) => c.part === 3).map((c) => c.to)),
  skipped = $("rest4").querySelector("span"); // the last second kept of lecture four
const slides = (part, from, w) =>
  `background-image:${close ? `url(${new URL(`img/course/part${part + 1}.${ext}`, import.meta.url)})` : "none"};background-size:${1.12 * w}px ${LECTURES_CELLS[part] * CELL * PER_SECOND * w}px;background-position:${0.09 * w}px ${-from * PER_SECOND * w}px;background-repeat:no-repeat`;
const LECTURES_CELLS = [21, 14, 18, 40]; // one slide picture every 27 seconds
function layout() {
  if (reel) close = true; // near enough for the slides
  const h = document.getElementById("probe").clientHeight,
    w = document.documentElement.clientWidth;
  v = portrait.matches ? Math.min(w / 7.6, h / 9.5) : Math.min(w / 16, h / 9);
  section.style.setProperty("--v", `${v}px`);
  tapes.textContent = keeps.textContent = "";
  LECTURES.forEach((sec, i) => {
    const t = document.createElement("div");
    t.className = "tape4";
    t.style.cssText = `left:${((i - 1.5) * PITCH4 - W / 2) * v}px;width:${W * v}px;height:${sec * PER_SECOND * v}px;--c:${FOUR[i]};${slides(i, 0, v)}`;
    tapes.append(t);
  });
  CUTS.forEach((c, k) => {
    // a kept passage: the same tape, cut out at 60 degrees
    const top = c.from * PER_SECOND * v - (LEAN * v) / 2,
      hgt = (c.to - c.from) * PER_SECOND * v + LEAN * v,
      x = ((c.part - 1.5) * PITCH4 - W / 2) * v,
      cut = LEAN * v,
      shape = `polygon(0 0,100% ${cut}px,100% 100%,0 calc(100% - ${cut}px))`;
    const hole = document.createElement("i"),
      piece = document.createElement("div"),
      face = document.createElement("span");
    hole.className = "hole";
    hole.style.cssText = `left:${x - 1}px;top:${top}px;width:${W * v + 2}px;height:${hgt}px;clip-path:${shape}`;
    piece.className = "keep4";
    piece.style.cssText = `left:${x}px;top:${top}px;width:${W * v}px;height:${hgt}px`;
    face.style.cssText = `clip-path:${shape};--c:${FOUR[c.part]};${slides(c.part, c.from - LEAN / 2 / PER_SECOND, v)}`;
    // Its shadow is the shadow of a leaning rectangle of the same shape. A soft shadow made by a filter was a drawing the
    // graphics card had to learn in the middle of the scroll: 0.6 s of waiting on a first visit.
    const shade = document.createElement("i");
    shade.className = "shade";
    shade.style.cssText = `inset:${cut / 2}px 0;transform:skewY(30deg)`;
    piece.append(shade, face);
    tapes.append(hole);
    keeps.append(piece);
    c.hole = hole;
    c.piece = piece;
    for (const e of [hole, piece]) e.classList.toggle("out", got.has(k));
  });
  const rest = $("rest4"),
    from = 17.6; // beside the only tape still running, once the other three have ended; it stays there and counts until the tape is out
  rest.style.left = `${((0 - 1.5) * PITCH4 - W / 2) * v}px`;
  rest.style.width = `${(3 * PITCH4 - 0.5) * v}px`;
  rest.style.top = `${from * v}px`;
  rest.style.height = `${(LAST - from) * v}px`;
  screen.size(BOX.w * v, BOX.h * v);
  screen.canvas.style.left = `${BOX.x * v}px`;
  screen.canvas.style.top = `${BOX.y * v}px`;
  at = -1;
  update();
}
CUTS.forEach((c) => {
  const li = document.createElement("li"),
    b = document.createElement("b"),
    t = document.createElement("span");
  li.style.setProperty("--c", FOUR[c.part]);
  li.style.setProperty("--part", (c.to - c.from) / 136);
  li.classList.toggle("light", c.part === 2);
  b.textContent = c.title;
  t.textContent = clock(Math.round(c.to - c.from));
  li.append(b, t);
  bars.append(li);
  c.bar = li;
});

function update(now = performance.now()) {
  if (!v) return;
  const s = (anchor.getBoundingClientRect().top - four.getBoundingClientRect().top) / v,
    t = Math.max(0, s / PER_SECOND);
  const watched = LECTURES.reduce((a, l) => a + Math.min(t, l), 0),
    kept = CUTS.reduce((a, c) => a + clamp(t - c.from, 0, c.to - c.from), 0);
  $("seen4").textContent = clock(watched);
  $("kept4").textContent = clock(Math.round(Math.min(kept, total)));
  skipped.textContent = clock(Math.round(clamp(t - LAST4, 0, LECTURES[3] - LAST4)));
  CUTS.forEach((c, k) => {
    const has = t >= c.to + 2;
    if (has === got.has(k)) return;
    has ? got.add(k) : got.delete(k);
    for (const e of [c.hole, c.piece, c.bar]) e.classList.toggle("out", has);
    if (has && seen) {
      sound.snip(k);
      sound.note(c.part + 5, 0.42, 0.05);
    }
  });
  if (seen && reel) {
    const b = reel.near(Math.round(clamp(s / LAST) * (N - 1)));
    if (b) screen.draw([b, 0, 0, BOX.w * v, BOX.h * v]);
  }
  const dt = now - before;
  if (seen && at >= 0 && dt > 0 && dt < 200 && s > 0 && s < 30.2) {
    const speed = Math.abs(s - at) / (dt / 1000);
    if (speed > 0.05) {
      sound.reel(speed / 16, 0.85 + 0.55 * clamp(s / 30));
      sound.tape(speed / 40, 0.9);
    }
  }
  at = s;
  before = now;
}
let raf = 0;
const wake = () => {
  if (!raf)
    raf = requestAnimationFrame((n) => {
      raf = 0;
      update(n);
    });
};
/** The slides go onto one lecture after the other, unpacked before, in the breaks between two pictures of the scroll. All at
    once the graphics card had to paint four lectures and twelve pieces in the middle of somebody's scrolling. */
async function dress() {
  const pause = () => new Promise((go) => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 500 }) : setTimeout(go, 60)));
  for (let i = 0; i < LECTURES.length; i++) {
    const picture = new Image();
    picture.src = new URL(`img/course/part${i + 1}.${ext}`, import.meta.url);
    await picture.decode().catch(() => {});
    await pause();
    if (close) return; // the window was resized meanwhile, and layout() has done it
    const slide = `url(${picture.src})`;
    tapes.querySelectorAll(".tape4")[i].style.backgroundImage = slide;
    for (const c of CUTS) if (c.part === i) c.piece.lastElementChild.style.backgroundImage = slide;
  }
  close = true;
}
watchSection(section, {
  near: () => {
    dress();
    reel = new Reel(frames("img/rolls/down/", N), 14, wake);
    reel.load();
  },
  seen: (is) => {
    seen = is;
    reel?.pause(!is);
    is ? wake() : (reel?.drop(), screen.clear());
  },
});
addEventListener("scroll", () => seen && wake(), { passive: true });
new ResizeObserver(layout).observe(document.getElementById("probe"));
addEventListener("resize", layout);
layout();
export const realState = () => ({
  s: at,
  got: got.size,
  fetched: reel?.fetched || 0,
  held: reel?.maps.size || 0,
  v,
});
