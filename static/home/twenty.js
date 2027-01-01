// Twenty into one. Twenty clips lie on the page as rolls of tape. Eleven have nothing new and roll away, nine feed one roll,
// it is rewound, and then you pull the lesson out of it. The rolls are rendered; the tape you pull is the page itself.
import { Reel, Screen, frames, watchSection } from "./reel.js";
import { LESSON10, TOPICS, WIDE20, TALL20, SEAT, PIECE10 } from "./data.js";
import { clamp, ease, span } from "./tapes.js";
import { sound } from "./sound.js";
import { clock } from "./player.js";
const $ = (id) => document.getElementById(id),
  section = $("twenty"),
  pin = $("pin20"),
  track = $("track10"),
  run = $("run10"),
  num = $("num20"),
  one = $("one20"),
  say = $("say20"),
  time = $("time20"),
  left = $("left20"),
  tag = $("tag20"),
  text = $("pulltext"),
  screen = new Screen($("reel20"));
const portrait = matchMedia("(max-aspect-ratio: 21/20)"),
  fine = matchMedia("(hover: hover) and (pointer: fine)"),
  calm = matchMedia("(prefers-reduced-motion: reduce)"),
  ask = new URLSearchParams(location.search);
export const CLIPS = [
  "#F34D34",
  "#3B65F4",
  "#F5B33B",
  "#0BA672",
  "#F692B9",
  "#64C1F7",
  "#FB8951",
  "#9F0E45",
  "#8DE9BE",
  "#173084",
  "#FAE06F",
  "#0997A0",
  "#F9947F",
  "#BA390E",
  "#95AA20",
  "#CBB1F1",
  "#075942",
  "#EA2C86",
  "#F0D399",
  "#C3E7F9",
]; // measured from the render;
const W = 1.3,
  LEAN = 0.7506,
  N = 10,
  S = PIECE10,
  REELS = 0.56,
  FED = [0.375, 0.0425, 0.055]; // REELS: share of the scroll before the pulling starts. FED: when the ten pieces are fed, as rendered
const FIELD = {
    wide: { ...WIDE20, w: 20, h: 12.5, frames: 132, dir: "img/rolls/reels/", zoom: 1.45, to: [4.95, -0.35] },
    tall: { ...TALL20, w: 9.5, h: 16, frames: 88, dir: "img/rolls/reelsp/", zoom: 1.62, to: [2.35, 0.2] },
  },
  PULL = { frames: 139, last: 57.96, w: 6, h: 6, x: -2, y: 2.9, dir: "img/rolls/pull/" }; // x, y: the picture's top left from the point the tape leaves the roll
const KEYS = [
  [0, 0.03], // the first pictures are bare table: the rolls are on their way in as soon as the bench lifts
  [0.17, 0.155],
  [0.27, 0.165],
  [0.42, 0.335],
  [0.86, 0.885],
  [0.93, 0.96],
  [1, 1],
]; // share of the first part's scroll -> moment of the film; the flat part is a rest to look around in
const moment = (q) => {
  for (let i = 1; i < KEYS.length; i++)
    if (q <= KEYS[i][0]) {
      const [a, x] = KEYS[i - 1],
        [b, y] = KEYS[i];
      return x + (y - x) * ((q - a) / (b - a));
    }
  return 1;
};
let F = FIELD.wide,
  u = 90,
  vw = 0,
  vh = 0,
  reel = null,
  pull = null,
  seen = false,
  wanted = false,
  P = 0,
  p = 0,
  SS = 0,
  s = 0,
  raf = 0,
  before = 0,
  lastP = 0,
  lastS = 0,
  words = "",
  over = "";

function setup() {
  const keep = +ask.get("keep") || 14;
  reel = new Reel(frames(F.dir, F.frames), keep, wake);
  pull = new Reel(frames(PULL.dir, PULL.frames), keep, wake);
  if (wanted) {
    if (!seen) for (const r of [reel, pull]) r.pause(true);
    feed();
  }
}
function layout() {
  vw = pin.clientWidth;
  vh = $("probe").clientHeight;
  const f = portrait.matches ? FIELD.tall : FIELD.wide;
  if (f !== F || !reel) {
    reel?.drop();
    pull?.drop();
    F = f;
    setup();
  }
  u = F === FIELD.tall ? Math.min(vw / 7.2, vh / 14.7) : Math.min(vw / 16, vh / 9);
  pin.style.setProperty("--w", `${u}px`);
  pin.style.setProperty("--z", `${u * F.zoom}px`);
  screen.size(vw, vh);
  track.style.width = `${N * S * u * F.zoom}px`;
  read();
  p = P;
  s = SS;
  paint();
}
/** Where a point of the page lies on screen, in pixels, while the camera moves in on the finished roll at the end. */
const camera = () => {
  const e = ease(span(p, 0.94, 1)),
    k = 1 + (F.zoom - 1) * e,
    [ex] = F.end,
    ey = F === FIELD.tall ? -1.7 : 0,
    x = ex + (F.to[0] - ex) * e,
    y = ey + (F.to[1] - ey) * e;
  return { k: k * u, x: vw / 2 + (x - ex * k) * u, y: vh / 2 - (y - ey * k) * u };
};

/** Both films roughly first, then the rest: whoever scrolls fast would otherwise find the tape without its roll. */
async function feed() {
  const [a, b] = [reel, pull];
  await a.rough(4);
  await b.rough(8);
  await a.load();
  await b.load();
}
LESSON10.forEach((l, k) => {
  // the lesson's tape: ten real pieces, each with its card
  const li = document.createElement("li"),
    card = document.createElement("div"),
    n = document.createElement("b"),
    h = document.createElement("h4"),
    t = document.createElement("p"),
    from = document.createElement("small");
  li.style.setProperty("--k", k);
  li.style.setProperty("--c", CLIPS[l.clip - 1]);
  n.textContent = k + 1;
  h.textContent = l.title;
  t.textContent = l.tip;
  from.textContent = `From clip ${l.clip}. Also in ${l.also.slice(0, -1).join(", ")} and ${l.also.at(-1)}.`;
  card.append(n, h, t, from);
  li.append(card);
  track.append(li);
});
function paint() {
  const end = p > 0.9995,
    c = camera();
  if (!end) {
    const b = reel?.near(Math.round(p * (F.frames - 1)));
    b ? screen.draw([b, c.x - (F.w / 2) * c.k, c.y - (F.h / 2) * c.k, F.w * c.k, F.h * c.k]) : screen.clear();
    if (pull && !pull.off && p < 0.8) pull.drop();
  } else {
    if (reel && !reel.off) reel.drop();
    const b = pull?.near(Math.round(clamp(s / PULL.last) * (PULL.frames - 1))),
      z = u * F.zoom,
      x = vw / 2 + F.to[0] * u,
      y = vh / 2 - F.to[1] * u;
    if (b) screen.draw([b, x + PULL.x * z, y - PULL.y * z, PULL.w * z, PULL.h * z]);
  }
  pin.classList.toggle("pulling", end);
  const z = u * F.zoom,
    x = vw / 2 + F.to[0] * u;
  run.style.width = `${x}px`;
  run.style.top = `${vh / 2 - F.to[1] * u}px`;
  track.style.transform = `translate3d(${x - s * z}px, 0, 0)`;
  text.style.setProperty("--gone", clamp((s - 34) / 6));
  const n =
    p < 0.19 ? 20 : Math.max(9, 20 - [...Array(11).keys()].filter((k) => p > 0.215 + 0.0085 * k).length);
  if (num.textContent !== String(n)) num.textContent = n;
  num.style.opacity = span(p, 0.02, 0.1) * (1 - span(p, 0.325, 0.36));
  one.style.opacity = end ? 0 : span(p, 0.885, 0.91); // until the next headline takes its place
  caption();
}
const fed = () => LESSON10.filter((_, k) => p > FED[0] + FED[1] * k + FED[2] * 0.72).length;
function caption() {
  const k = fed(),
    i = clamp(Math.floor((s - 4.4) / S), 0, N - 1), // the step whose card is fully out
    touch = !fine.matches;
  let a, b, c;
  if (p > 0.9995) {
    a =
      s < 0.6
        ? touch
          ? "Keep scrolling to pull the tape out."
          : "Drag the tape, or keep scrolling."
        : s >= N * S
          ? "That's the whole lesson."
          : `Step ${i + 1} of ten. ${LESSON10[i].title}.`;
    b = clock(Math.min(120, (s / S) * 12));
    c = "of 2:00";
  } else if (p < 0.19) {
    a =
      p < 0.12
        ? "Twenty short clips about building one Python program."
        : over || (touch ? "Tap a clip to see what's in it." : "Point at a clip to see what's in it.");
    b = "16:00";
    c = "of clips";
  } else if (p < 0.3) {
    a = "Eleven have nothing the others don't say better.";
    b = "16:00";
    c = "of clips";
  } else if (p < 0.4) {
    a = "Nine have something to add.";
    b = "0:00";
    c = "of lesson";
  } else if (p < 0.83) {
    const l = LESSON10[Math.max(0, k - 1)];
    a = k ? `${k}. ${l.title}, from clip ${l.clip}.` : "Nine have something to add.";
    b = clock(k * 12);
    c = "of lesson";
  } else {
    a = p < 0.885 ? "That's everything worth keeping." : p < 0.95 ? "Rewind." : "One roll, and nothing on it twice.";
    b = "2:00";
    c = "of lesson";
  }
  time.textContent = b;
  left.textContent = c;
  if (a === words) return;
  words = a;
  say.textContent = a;
  say.classList.remove("swap");
  void say.offsetWidth;
  say.classList.add("swap");
}
function noises(dt) {
  const v = dt > 0 && dt < 200 ? Math.abs(p - lastP) / (dt / 1000) : 0,
    vs = dt > 0 && dt < 200 ? Math.abs(s - lastS) / (dt / 1000) : 0,
    hit = (t) => lastP < t && p >= t;
  if (sound.on && seen) {
    if (p > lastP) {
      let n = 0;
      for (let c = 1; c <= 20; c++)
        if (hit(0.004 * SEAT[c] + 0.034)) {
          const at = 0.03 * n++;
          sound.note(c - 1, 0.15, at);
          sound.play("press", { gain: 0.2, rate: 0.62 + 0.02 * c, at });
        }
      /* twenty at once: a ripple, not a chord */ for (let k = 0; k < 11; k++)
        if (hit(0.21 + 0.0085 * k)) sound.whoosh(k);
      if (hit(0.36) || hit(0.866)) sound.play("press", { gain: 0.5, rate: 0.7 });
      LESSON10.forEach((l, k) => {
        if (hit(FED[0] + FED[1] * k + FED[2] * 0.72)) {
          sound.note(l.clip + 4, 0.42);
          sound.play("press", { gain: 0.35, rate: 1.3 });
        }
      });
      if (hit(0.888)) sound.rewind();
    }
    if (v > 0.002 && p > 0.375 && p < 0.83) sound.tape(v * 2.4, 0.95);
    if (v > 0.002 && ((p > 0.19 && p < 0.34) || (p > 0.8 && p < 0.88) || p > 0.955)) sound.reel(v * 2.2, 1.1);
    if (v > 0.002 && p >= 0.885 && p <= 0.955) {
      sound.reel(v * 9, 1.7 + 0.7 * span(p, 0.885, 0.955));
      sound.tape(v * 5, 1.6);
    } // rewinding: the same reel, faster and higher as it fills
    if (vs > 0.15 && s > 0 && s < N * S) {
      sound.tape(vs / 34, 0.85 + 0.5 * (s / (N * S)));
      sound.reel(vs / 60, 0.9 + 0.7 * (s / (N * S)));
    }
    const a = Math.floor(lastS / S),
      b = Math.floor(s / S);
    if (a !== b && s < N * S) sound.note(LESSON10[clamp(b, 0, N - 1)].clip + 4, 0.42);
    if (lastS < N * S && s >= N * S) sound.whoosh(1);
  }
  lastP = p;
  lastS = s;
}
function read() {
  const r = section.getBoundingClientRect(),
    room = section.offsetHeight - pin.clientHeight,
    all = clamp(-r.top / room);
  P = moment(Math.min(1, all / REELS));
  SS = clamp((all - REELS) / (1 - REELS)) * (N * S + 3.4);
  if (calm.matches) {
    P = P < 0.3 ? 0.16 : P < 0.6 ? 0.36 : 1;
  }
  if (P > 0.166) {
    over = "";
    tag.classList.remove("on");
  }
}
function tick(now) {
  raf = 0;
  if (!seen) return;
  const dt = Math.min(64, now - (before || now));
  before = now;
  const k = 1 - Math.exp(-dt / 75);
  p += (P - p) * k;
  if (Math.abs(P - p) < 0.0004 || calm.matches) p = P;
  s += (SS - s) * k;
  if (Math.abs(SS - s) < 0.01 || calm.matches) s = SS;
  paint();
  noises(dt);
  if (p !== P || s !== SS) wake();
  else before = 0;
}
function wake() {
  if (!raf && seen) raf = requestAnimationFrame(tick);
}

// ---------- pointing at a clip: its place is known, so no picture is needed to find it ----------
const seat = (c) => {
  const [x, y] = F.spots[SEAT[c]],
    f = W / (20 - W);
  return [vw / 2 + x * (1 + f) * u, vh / 2 - (y + (y + 10) * f) * u];
};
function about(c) {
  const mine = LESSON10.filter((l) => l.clip === c);
  if (mine.length) return `Clip ${c}: ${mine.map((l) => l.title.toLowerCase()).join(", and ")}. Kept.`;
  const better = [...new Set(TOPICS[c - 1].map((t) => LESSON10.find((l) => l.title === t).clip))].sort(
    (a, b) => a - b,
  );
  return `Clip ${c}: nothing that ${better.length > 1 ? `clips ${better.join(" and ")} don't` : `clip ${better[0]} doesn't`} already cover.`;
}
let near = 0;
function point(e) {
  const r = pin.getBoundingClientRect(),
    x = e.clientX - r.left,
    y = e.clientY - r.top,
    rest = p > 0.13 && p < 0.1665;
  let hit = 0;
  if (rest)
    for (let c = 1; c <= 20; c++) {
      const [cx, cy] = seat(c);
      if (Math.hypot(x - cx, y - cy) < 0.88 * u) hit = c;
    }
  if (hit === near) {
    if (hit) move(x, y);
    return;
  }
  near = hit;
  tag.classList.toggle("on", !!hit);
  pin.style.cursor = hit ? "pointer" : "";
  over = hit ? about(hit) : "";
  if (hit) {
    tag.innerHTML = "<i></i>";
    tag.style.setProperty("--c", CLIPS[hit - 1]);
    tag.append(`Clip ${hit}`);
    move(x, y);
    sound.note(hit - 1, 0.3);
  }
  caption();
}
const move = (x, y) =>
  (tag.style.transform = `translate(${Math.min(x + 18, vw - tag.offsetWidth - 12)}px, ${Math.min(y + 20, vh - 50)}px)`);
pin.addEventListener("pointermove", (e) => e.pointerType !== "touch" && !held && point(e));
pin.addEventListener("click", (e) => point(e));
pin.addEventListener("pointerleave", () => {
  if (near) {
    near = 0;
    over = "";
    tag.classList.remove("on");
    caption();
  }
});

// ---------- pulling: dragging the tape scrolls the page, so the wheel, the hand and the keys all do the same thing ----------
let held = null;
const perUnit = () => ((section.offsetHeight - pin.clientHeight) * (1 - REELS)) / (N * S + 3.4);
run.addEventListener("pointerdown", (e) => {
  held = { x: e.clientX, top: scrollY, v: 0, t: performance.now(), last: e.clientX };
  run.setPointerCapture(e.pointerId);
  pin.classList.add("holding");
});
run.addEventListener("pointermove", (e) => {
  if (!held) return;
  const now = performance.now();
  held.v = 0.7 * held.v + 0.3 * ((held.last - e.clientX) / Math.max(1, now - held.t));
  held.t = now;
  held.last = e.clientX;
  scrollTo({ top: held.top + ((held.x - e.clientX) / (u * F.zoom)) * perUnit(), behavior: "instant" });
});
for (const n of ["pointerup", "pointercancel"])
  run.addEventListener(n, () => {
    if (!held) return;
    let fling = (held.v / (u * F.zoom)) * perUnit();
    held = null;
    pin.classList.remove("holding");
    let t = performance.now();
    const go = (now) => {
      if (Math.abs(fling) < 0.04 || held || calm.matches) return;
      const dt = Math.min(40, now - t);
      t = now;
      scrollBy({ top: fling * dt, behavior: "instant" });
      fling *= Math.exp(-dt / 260);
      requestAnimationFrame(go);
    };
    requestAnimationFrame(go);
  });

watchSection(section, {
  near: () => {
    wanted = true;
    for (const r of [reel, pull]) r?.pause(false);
    if (reel) feed();
  },
  seen: (is) => {
    seen = is;
    for (const r of [reel, pull]) r?.pause(!is);
    if (is) {
      read();
      wake();
    } else {
      reel?.drop();
      pull?.drop();
      screen.clear();
    }
  },
});
addEventListener(
  "scroll",
  () => {
    if (seen) {
      read();
      wake();
    }
  },
  { passive: true },
);
new ResizeObserver(layout).observe($("probe"));
addEventListener("resize", layout);
layout();
export const twenty = {
  place: (x) =>
    section.offsetTop +
    (section.offsetHeight - pin.clientHeight) * (x <= 1 ? x * REELS : REELS + (x - 1) * (1 - REELS)),
  settle() {
    read();
    p = P;
    s = SS;
    paint();
  },
  get state() {
    return {
      p,
      P,
      s,
      SS,
      reel: reel?.fetched || 0,
      pull: pull?.fetched || 0,
      held: (reel?.maps.size || 0) + (pull?.maps.size || 0),
      miss: p > 0.9995 ? pull?.miss : reel?.miss,
      seen,
      words,
      wide: F === FIELD.wide,
      frames: F.frames,
    };
  },
};
