// The stage: plays the rendered tapes as you scroll, shifts the viewpoint as you point, turns the last picture
// into real buttons, then turns that tape into the player's timeline. Nothing runs while nothing moves.
import {
  SOURCES,
  LESSON,
  TAPE,
  SLANT,
  PIECE,
  PITCH,
  FRAME,
  WIDE_FRAME,
  WIDE,
  TALL,
  MID,
  LAST_P,
  SHARE,
  clamp,
  ease,
  span,
} from "./tapes.js";
import { canPlay, sound } from "./sound.js";
import { player } from "./player.js";
import { Reel, ext, frames, kind } from "./reel.js";
import { rehearse } from "./rehearse.js";
const $ = (id) => document.getElementById(id);
const stage = $("stage"),
  pin = $("pin"),
  hero = $("hero"),
  canvas = $("reel"),
  marks = $("marks"),
  tape = $("tape"),
  pieces = $("pieces"),
  screen = $("screen"),
  say = $("say"),
  time = $("time"),
  left = $("left"),
  tag = $("tag");
const ctx = canvas.getContext("2d"),
  calm = matchMedia("(prefers-reduced-motion: reduce)"),
  fine = matchMedia("(hover: hover) and (pointer: fine)"),
  portrait = matchMedia("(max-aspect-ratio: 21/20)"),
  ask = new URLSearchParams(location.search);

// share of the film's scroll -> moment in the film; the flat parts are rests to look around in
const KEYS = [
  [0, 0],
  [0.03, 0],
  [0.36, 0.412],
  [0.47, MID],
  [0.66, 0.64],
  [0.7, 0.655],
  [0.915, LAST_P],
  [1, LAST_P],
];
const moment = (q) => {
  if (calm.matches) return q < 0.34 ? 0 : q < 0.68 ? MID : LAST_P;
  for (let i = 1; i < KEYS.length; i++)
    if (q <= KEYS[i][0]) {
      const [a, x] = KEYS[i - 1],
        [b, y] = KEYS[i];
      return x + (y - x) * ((q - a) / (b - a));
    }
  return LAST_P;
};

let G = WIDE,
  u = 90,
  vw = 0,
  vh = 0,
  dpr = 1,
  main = null,
  side = null,
  ids = null,
  lastPic = null,
  midPic = null;
let q = 0,
  act = 0,
  spot = 0,
  F = 0,
  cur = 0,
  A = 0,
  a = 0,
  px = 0,
  sx = 0,
  pointed = false,
  raf = 0,
  before = 0,
  seen = true,
  lastP = 0,
  mouse = null,
  leaving = false,
  joined = false,
  dark = false,
  words = "",
  held = "";
// The camera: still while the tapes are long, then it moves as the pieces join, so the finished tape lands clear of
// the header, the closing line and the caption on any screen. END is where it stops: size, and shift in pixels.
let END = { k: 1, dx: 0, dy: 0 },
  PLAY = { k: 1, dy: 0, ox: 0, oy: 0, names: 1 }; // PLAY: where the tape goes as the player's timeline
const cam = (p) => {
  const e = ease(span(p, 0.69, 0.94));
  return { k: 1 + (END.k - 1) * e, dx: END.dx * e, dy: END.dy * e };
};
const at = (x, y) => (G.tall ? [vw / 2 + y * u, vh / 2 + x * u] : [vw / 2 + x * u, vh / 2 - y * u]);

let rehearsed = false;
const firstPic = document.querySelector("#still img"),
  shown = firstPic.complete
    ? Promise.resolve()
    : new Promise((r) => {
        for (const n of ["load", "error"]) firstPic.addEventListener(n, r, { once: true });
        setTimeout(r, 6000);
      }), // nothing may compete with the first picture for the connection
  opened = shown.then(() => kind);
function setup() {
  const keep = +ask.get("keep") || 0; // ?light: no film, ?keep=3: hold few pictures (both for the checks)
  main = new Reel(frames(G.dir, G.frames), keep || 16, () => wake());
  side = G.side && fine.matches && !calm.matches ? new Reel(frames(G.side, G.sides), 12, () => wake()) : null;
  midPic = null;
  lastPic = new Image();
  const g = G,
    m = main;
  if (!seen) for (const r of [main, side]) r?.pause(true);
  opened.then(() => {
    // Then the film, roughly, so that scrolling works. Then every second viewpoint, because the first thing many do is move the
    // mouse. Then the rest of the film, the sharp still for the rest in the middle, the lesson's video and the other viewpoints
    if (g !== G || m !== main) return;
    lastStill(g);
    const rest = () => {
      // Only fetched. Its player starts when somebody presses play: starting it when it came into view held up the scroll.
      fetch($("film").src, { priority: "low" })
        .then((r) => r.blob())
        .catch(() => {});
      fetch(`${g.rows}.${ext}`)
        .then((r) => r.blob())
        .then(createImageBitmap)
        .then((b) => {
          if (g === G) {
            midPic = b;
            wake();
          }
        })
        .catch(() => {});
    };
    if (calm.matches || ask.has("light")) rest();
    else
      (async () => {
        await m.rough(8);
        // It needs nothing of the film, and whoever scrolls soon is the one it is for.
        if (!rehearsed) {
          rehearsed = true;
          rehearse();
        }
        await m.rough(4);
        const views = m === main && side;
        if (views) {
          views.at = (g.sides - 1) / 2;
          await views.rough(2);
          wake();
        }
        await m.load();
        rest();
        if (m === main) side?.load();
      })();
  });
}
function layout() {
  vw = pin.clientWidth;
  vh = $("probe").clientHeight;
  const g = portrait.matches ? TALL : WIDE;
  if (g !== G || !main) {
    main?.drop();
    side?.drop();
    G = g;
    setup();
  }
  u = G.tall ? Math.max(vh / 16, vw / 11) : Math.min(vw / 16, vh / 9);
  document.documentElement.style.setProperty("--u", `${u}px`);
  const edge = (vw - G.w * u) / 2;
  pin.classList.toggle("narrow", edge > 1);
  pin.style.setProperty("--edge", `${Math.max(0, edge)}px`);
  const rim = (vh - G.h * u) / 2;
  pin.classList.toggle("low", rim > 1);
  pin.style.setProperty("--rim", `${Math.max(0, rim)}px`);
  if (G.tall) {
    const top = 64,
      foot = 84,
      m = Math.max(18, vw * 0.045),
      long = 5 * PIECE + SLANT,
      k = Math.min(1, (vh - top - foot) / (long * u)),
      W = vw - 2 * m,
      H = Math.min((W * 9) / 16, vh * 0.42),
      low = (vh + long * u * k + top - foot) / 2,
      s = (low - (62 + H + 20)) / (long * u * k);
    END = { k, dx: m + (TAPE / 2) * u * k - (vw / 2 + G.y * u * k), dy: (top - foot) / 2 };
    PLAY = { k: s, dy: 0, ox: m - vw / 2, oy: low - vh / 2, names: Math.min(1 / s, (2.7 * u * k) / 50) };
    box((vw - (H * 16) / 9) / 2, 62, (H * 16) / 9, H);
  } else {
    const mid = 3.06 * u,
      top = clamp(0.14 * u, 8, 18) + clamp(0.4 * u, 34, 42) + 12,
      H = Math.min(vh / 2 + mid - (TAPE / 2 + 0.3) * u - top, (15.2 * u * 9) / 16),
      W = (H * 16) / 9; // the tape sinks to just above the caption; the screen fills what is left
    END = { k: 1, dx: 0, dy: G.drop * u };
    PLAY = { k: 1, dy: mid - (G.drop - G.y) * u, ox: 0, oy: 0, names: 1 };
    box((vw - W) / 2, top, W, H);
  }
  dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(vw * dpr);
  canvas.height = Math.round(vh * dpr);
  ctx.imageSmoothingQuality = "high";
  buildMarks();
  buildTape();
  if (spot > 0 && seen) scrollTo({ top: stage.offsetTop + room() * spot, behavior: "instant" }); // a resized or turned screen stays at the same moment of the story
  read();
  cur = F;
  a = A;
  paint();
  wake();
}
const box = (x, y, w, h) => {
  screen.style.left = `${x}px`;
  screen.style.top = `${y}px`;
  screen.style.width = `${w}px`;
  screen.style.height = `${h}px`;
};

function show(...pics) {
  // Pictures, each with its share. Two views are added up, not laid over each other: shadow over shadow would be nearly
  // twice as dark, and it would jump back at every view the pointer passes.
  const c = cam((cur / (G.frames - 1)) * LAST_P),
    w = G.w * u * c.k,
    h = G.h * u * c.k;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, vw, vh);
  ctx.globalCompositeOperation = "lighter";
  for (const [b, s] of pics) {
    ctx.globalAlpha = s;
    ctx.drawImage(b, (vw - w) / 2 + c.dx, (vh - h) / 2 + c.dy, w, h);
  }
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
}
function paint() {
  const n = G.frames - 1;
  let live = true;
  if (cur < 0.5) {
    if (side && pointed && side.fetched >= G.sides / 2) {
      const s = clamp((sx + 1) / 2) * (G.sides - 1),
        i = Math.floor(s + 0.02),
        part = s - i, // how far on the way to the next view
        one = side.near(i),
        two = part > 0.02 && !side.miss && side.maps.get(i + 1);
      one ? show(...(two ? [[one, 1 - part], [two, part]] : [[one, 1]])) : (live = false);
    } else live = false; // at rest: the sharp still
  } else {
    if (side && !side.off) side.drop();
    const mid = midPic && Math.abs(cur - (MID / LAST_P) * n) < 0.35,
      film = main.near(Math.round(cur)),
      b = mid ? midPic : film;
    if (mid) main.miss = 0;
    b ? show([b, 1]) : (live = false);
  }
  pin.classList.toggle("live", live);
  if (!live) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  const done = cur > n - 0.35 && lastPic.complete && lastPic.naturalWidth > 0;
  if (done !== joined) {
    joined = done;
    pin.classList.toggle("joined", done);
    caption();
  }
  toPlayer();
}
function toPlayer() {
  // the tape on the page (a = 0) becomes the player's timeline (a = 1)
  const e = ease(a),
    k = 1 + (PLAY.k - 1) * e;
  tape.style.transform = a
    ? `translate(${PLAY.ox}px, ${PLAY.oy + PLAY.dy * e}px) scale(${k}) translate(${-PLAY.ox}px, ${-PLAY.oy}px)`
    : "";
  tape.style.setProperty("--names", 1 + (PLAY.names - 1) * e);
  $("verdict").style.setProperty("--a", clamp(a * 2.8));
  player.act(a, joined);
  const d = joined && a > 0.3;
  if (d !== dark) {
    dark = d;
    if (d) sound.load();
    stage.classList.toggle("dark", d);
    caption();
    clockwork();
  }
}
/** Where the viewpoint comes to rest: always on one whole view. Between two of them the prints on the tapes would show double. */
const view = (x) => {
  const n = (G.sides || 1) - 1;
  return n ? (Math.round(((x + 1) / 2) * n) / n) * 2 - 1 : x;
};
function tick(now) {
  raf = 0;
  if (!seen) return;
  const dt = Math.min(64, now - (before || now));
  before = now;
  const k = 1 - Math.exp(-dt / 75),
    h = 1 - Math.exp(-dt / 140);
  cur += (F - cur) * k;
  if (Math.abs(F - cur) < 0.02) cur = F;
  a += (A - a) * k;
  if (Math.abs(A - a) < 0.0015) a = A;
  const to = q < 0.004 && !leaving ? view(px) : 0;
  sx += (to - sx) * h;
  if (Math.abs(sx - to) < 0.004) sx = to;
  if (leaving && sx === 0) pointed = leaving = false; // back to the middle before the still returns
  paint();
  noises((cur / (G.frames - 1)) * LAST_P, dt);
  if (cur !== F || a !== A || (cur < 0.5 && pointed && sx !== to)) wake();
  else before = 0;
}
const wake = () => {
  if (!raf && seen) raf = requestAnimationFrame(tick);
};

/** Jump to where the scroll already is, without the glide. */
/** The finished tape as a sharp still. The player waits for it, so a dropped connection asks again. */
function lastStill(g, tries = 0) {
  lastPic = new Image();
  lastPic.onload = () => wake();
  lastPic.onerror = () => {
    if (tries < 4) setTimeout(() => g === G && lastStill(g, tries + 1), 500 * 3 ** tries);
  };
  lastPic.src = `${g.last}.${ext}`;
}
async function settle() {
  await opened;
  await lastPic.decode().catch(() => {});
  read();
  cur = F;
  a = A;
  sx = 0;
  paint();
}
const room = () => stage.offsetHeight - pin.clientHeight;
/** Scroll position of a moment: 0 to 1 is the film, 1 to 2 the change into the player. */
const place = (x) => stage.offsetTop + room() * (x <= 1 ? x * SHARE : SHARE + (x - 1) * (1 - SHARE));
function read() {
  const gone = clamp(-stage.getBoundingClientRect().top, 0, room()),
    all = gone / room();
  if (pin.clientWidth === vw && $("probe").clientHeight === vh) spot = all;
  q = Math.min(1, all / SHARE);
  act = A = span(all, SHARE, 0.93);
  F = (moment(q) / LAST_P) * (G.frames - 1);
  if (calm.matches) {
    cur = F;
    a = A = act > 0.5 ? 1 : 0;
  } // no film: straight from one rest to the next
  hero.style.transform = `translate3d(0, ${-Math.min(gone, vh * 1.4)}px, 0)`;
  hero.style.visibility = gone > vh * 1.35 ? "hidden" : "visible";
  hero.classList.toggle("lifted", gone > 1); // upright, the sheet lifts the words over the tapes as they leave
  if (moment(q) > 0) {
    tag.classList.remove("on");
    pin.style.cursor = "";
  }
  pin.classList.toggle("counting", q > 0.3);
  pin.classList.toggle("resting", q < 0.02);
  if (Math.abs(moment(q) - 0.416) > 0.03) point(null);
  clockwork();
  caption();
}
function clockwork() {
  if (dark) {
    time.textContent = player.time;
    left.textContent = `of ${player.long}`;
    return;
  }
  const sec = Math.round(120 - 80 * ease(span(moment(q), 0.5, 0.7)));
  time.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
  left.textContent = sec > 40 ? "of video" : "is all you watch";
}
function caption(over) {
  const p = moment(q),
    touch = !fine.matches;
  const text =
    over ||
    held ||
    (dark
      ? `Tutorial ${player.step.id}. ${player.step.tip}`
      : q < 0.025
        ? "Scroll to untangle"
        : p < 0.36
          ? G.tall
            ? "Five tutorials, one topic."
            : ""
          : p < 0.44
            ? touch
              ? "Five tutorials on one topic. They open and close the same way."
              : "Five tutorials on one topic. Point at a frame to see who else has it."
            : p < 0.6
              ? "The repeats go."
              : p < 0.95
                ? "The best take on each step stays."
                : touch
                  ? "Tap a piece to play it."
                  : "Each piece plays. Pick one.");
  if (text === words) return;
  words = text;
  say.textContent = text;
  say.classList.remove("swap");
  void say.offsetWidth;
  say.classList.add("swap");
}
player.tell = () => {
  if (dark) {
    clockwork();
    caption();
  }
};
function noises(p, dt) {
  // the tape is heard for as long as it moves, both ways; the cut and the joins only on the way forward
  if (!sound.on) {
    lastP = p;
    return;
  }
  const v = dt > 0 ? (Math.abs(p - lastP) / dt) * 1000 : 0; // moments of the film a second
  if (v > 0.001 && p < 0.985) {
    const open = 1 - span(p, 0.36, 0.42),
      pull = span(p, 0.455, 0.5) * (1 - span(p, 0.62, 0.68));
    if (open > 0 || pull > 0) sound.tape(v * 1.5 * Math.max(open, pull), 0.8 + 0.5 * p);
    sound.cloth(v * 1.8 * (0.35 + 0.65 * open), 0.9);
  }
  if (p > lastP) {
    const hit = (t) => lastP < t && p >= t;
    if (hit(0.452)) for (let k = 0; k < 5; k++) sound.snip(k);
    for (let k = 0; k < 5; k++) {
      if (hit(0.6 + 0.042 * k + 0.02)) sound.whoosh(k);
      if (hit(0.6 + 0.042 * k + 0.165)) sound.join(k);
    }
  }
  lastP = p;
}

// ---------- the five tracks: every frame's place is known, so pointing at one finds its twins ----------
let list = [],
  lit = null;
function buildMarks() {
  marks.textContent = "";
  list = [];
  lit = null;
  held = "";
  const half = (G.tall ? vh : vw) / 2 / u;
  SOURCES.forEach((s, i) => {
    for (let j = -14; j <= 14; j++) {
      if (Math.abs(j) === 1) continue;
      const x = s.keep + j * PITCH,
        y = (2 - i) * G.row,
        [fw, fh] = j ? FRAME : WIDE_FRAME;
      if (Math.abs(x) > half + fw / 2) continue;
      list.push({ s, j, x, y, fw, fh, kind: j < 0 ? "hello" : j > 0 ? "recap" : "own" });
    }
  });
  for (const f of list) {
    const e = document.createElement("i"),
      w = (G.tall ? f.fh : f.fw) * u * 1.0025,
      h = (G.tall ? f.fw : f.fh) * u * 1.0025,
      [x, y] = at(f.x, f.y + 0.012);
    e.className = f.kind;
    e.style.cssText = `left:${x - vw / 2 - w / 2}px;top:${y - vh / 2 - h / 2}px;width:${w}px;height:${h}px`;
    marks.append(e);
    f.e = e;
  }
}
function point(f) {
  if (f === lit) return;
  if (f && f.kind !== lit?.kind) sound.note(f.s.order + 5, 0.2);
  lit?.e.classList.remove("one");
  lit = f;
  marks.dataset.on = f && f.kind !== "own" ? f.kind : "";
  if (f?.kind === "own") f.e.classList.add("one");
  held = f
    ? f.kind === "hello"
      ? "All five open with the same hello."
      : f.kind === "recap"
        ? "All five end with the same recap."
        : `Only tutorial ${f.s.id} explains this one well: ${f.s.step.toLowerCase()}.`
    : "";
  caption();
}

// ---------- the finished tape: the last picture, cut into five real buttons ----------
function buildTape() {
  pieces.textContent = "";
  const v = u * END.k,
    W = G.w * v,
    H = G.h * v,
    long = (PIECE + SLANT) * v,
    short = TAPE * v,
    cutAt = SLANT * v,
    left = (vw - W) / 2 + END.dx,
    top = (vh - H) / 2 + END.dy;
  LESSON.forEach((s, k) => {
    const along = (k - 2) * PIECE * v,
      w = G.tall ? short : long,
      h = G.tall ? long : short,
      x = vw / 2 + END.dx + (G.tall ? G.y * v : along) - w / 2,
      y = vh / 2 + END.dy + (G.tall ? along : -G.y * v) - h / 2;
    const li = document.createElement("li"),
      b = document.createElement("button"),
      pic = document.createElement("span");
    b.type = "button";
    b.setAttribute("aria-label", `Play step ${k + 1}, ${s.step.toLowerCase()}, from tutorial ${s.id}`);
    b.style.cssText = `left:${x - vw / 2}px;top:${y - vh / 2}px;width:${w}px;height:${h}px`;
    pic.style.cssText = `background-image:url(${G.last}.${ext});background-size:${G.strip[2] * v}px ${G.strip[3] * v}px;background-position:${left + G.strip[0] * v - x}px ${top + G.strip[1] * v - y}px;clip-path:polygon(${G.tall ? `0 0,100% ${cutAt}px,100% 100%,0 calc(100% - ${cutAt}px)` : `${cutAt}px 0,100% 0,calc(100% - ${cutAt}px) 100%,0 100%`})`;
    const cast = document.createElement("span");
    cast.className = "cast";
    cast.append(pic);
    // Lights down is a plain sheet of the same shape that fades in: a leaning rectangle, which costs the graphics card nothing.
    // A filter or a cut shape is a drawing it has to learn first, and the scroll waits for that.
    const dusk = document.createElement("i");
    dusk.className = "dusk";
    dusk.style.cssText = G.tall
      ? `inset:${cutAt / 2}px 0;transform:skewY(30deg)`
      : `inset:0 ${cutAt / 2}px;transform:skewX(-30deg)`;
    b.append(cast, dusk);
    if (G.tall) {
      const t = document.createElement("b"),
        from = document.createElement("small");
      t.textContent = s.step;
      from.textContent = `Tutorial ${s.id}`;
      t.append(from);
      t.style.width = `${vw - x - w - 34}px`;
      b.append(t);
    } // the prints lie on their side here, so the words stand beside them
    li.append(b);
    pieces.append(li);
    const tell = () => caption(`Step ${k + 1}, from tutorial ${s.id}. Play it.`);
    b.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "touch") {
        b.classList.add("point");
        tell();
      }
    });
    b.addEventListener("focus", () => b.matches(":focus-visible") && tell());
    b.addEventListener("pointerleave", () => {
      b.classList.remove("point");
      caption();
    });
    b.addEventListener("blur", () => caption());
    b.addEventListener("click", () => watch(k));
  });
  player.place({ v, tall: !!G.tall, x: END.dx + (G.tall ? G.y * v : 0), y: END.dy - (G.tall ? 0 : G.y * v) });
}
/** Start the lesson at a step, and bring the player on. */
function watch(k, take) {
  player.from(k);
  if (a < 0.98) scrollTo({ top: place(2), behavior: calm.matches ? "auto" : "smooth" });
  // The link you pressed is gone when the picture is there, so you go on at Play.
  if (take) {
    const go = () => $("play").focus({ preventScroll: true });
    if (a >= 0.98 || calm.matches || !("onscrollend" in window)) settle().then(go);
    else addEventListener("scrollend", () => settle().then(go), { once: true });
  }
}

// ---------- pointing ----------
const mapped = opened
  .then(() =>
    fine.matches || !portrait.matches
      ? 0
      : new Promise((r) => portrait.addEventListener("change", r, { once: true })),
  )
  .then(() => fetch(new URL("img/id.png", import.meta.url)))
  .then((r) => r.blob())
  .then(createImageBitmap)
  .then((b) => {
    const c = new OffscreenCanvas(b.width, b.height),
      g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(b, 0, 0);
    ids = g.getImageData(0, 0, b.width, b.height);
  })
  .catch(() => {});
function under(x, y) {
  if (!ids || G.tall) return null;
  const ix = Math.floor(((x - (vw - G.w * u) / 2) / (G.w * u)) * ids.width),
    iy = Math.floor(((y - (vh - G.h * u) / 2) / (G.h * u)) * ids.height);
  if (ix < 0 || iy < 0 || ix >= ids.width || iy >= ids.height) return null;
  const o = (iy * ids.width + ix) * 4;
  return ids.data[o + 3] > 128 ? SOURCES[Math.round(ids.data[o] / 40) - 1] : null;
}
function hover(e) {
  if (e.pointerType === "touch") return;
  const x = e.clientX,
    y = e.clientY - pin.getBoundingClientRect().top;
  mouse = [x, y];
  px = clamp((x / vw) * 2 - 1, -1, 1);
  pointed = true;
  leaving = false;
  const p = moment(q),
    s = p === 0 && cur < 0.5 && !e.target.closest("a, button") ? under(x, y) : null;
  tag.classList.toggle("on", !!s);
  pin.style.cursor = s ? "pointer" : "";
  if (s) {
    if (tag.dataset.id !== String(s.id)) {
      tag.dataset.id = s.id;
      sound.note(s.order + 5, 0.22);
      tag.style.setProperty("--c", s.color);
      tag.innerHTML = "<i></i>";
      tag.append(`Tutorial ${s.id}: ${s.step.toLowerCase()}`);
    }
    const w = tag.offsetWidth;
    tag.style.transform = `translate(${Math.min(x + 18, vw - w - 12)}px, ${Math.min(y + 20, vh - 50)}px)`;
  }
  if (Math.abs(p - 0.416) <= 0.03)
    point(
      list.find((f) => {
        const [cx, cy] = at(f.x, f.y);
        return (
          Math.abs(x - cx) < ((G.tall ? f.fh : f.fw) * u) / 2 &&
          Math.abs(y - cy) < ((G.tall ? f.fw : f.fh) * u) / 2
        );
      }) || null,
    );
  wake();
}
pin.addEventListener("pointermove", hover);
pin.addEventListener("pointerleave", () => {
  leaving = pointed;
  tag.classList.remove("on");
  point(null);
  wake();
});
pin.addEventListener("click", (e) => {
  if (moment(q) === 0 && !e.target.closest("a, button") && mouse && under(...mouse))
    scrollTo({ top: place(0.41), behavior: calm.matches ? "auto" : "smooth" });
});
document.querySelectorAll('a[href="#lesson"]').forEach((l) =>
  l.addEventListener("click", (e) => {
    e.preventDefault();
    if (l.classList.contains("skip")) {
      scrollTo({ top: place(2), behavior: "instant" });
      settle().then(() => $("play").focus({ preventScroll: true }));
    } else watch(0, e.detail === 0); // pressed with a key
  }),
);
$("sound").hidden = !canPlay;
$("sound").addEventListener("click", async () => {
  const on = await sound.toggle();
  $("sound").textContent = on ? "Sound is on" : "Turn sound on";
  $("sound").setAttribute("aria-pressed", String(on));
});

// ---------- the last section: the five tapes part where the button points ----------
const tracks = $("tracks"),
  part = (on) => {
    if (on && !tracks.classList.contains("open")) for (let k = 0; k < 5; k++) sound.snip(k);
    tracks.classList.toggle("open", on);
  },
  big = document.querySelector(".big");
for (const [on, off] of [
  ["pointerenter", "pointerleave"],
  ["focus", "blur"],
]) {
  big.addEventListener(on, () => part(true));
  big.addEventListener(off, () => part(!fine.matches));
}
new IntersectionObserver(
  ([e]) => {
    if (!fine.matches) part(e.isIntersecting);
  },
  { threshold: 0.7 },
).observe(tracks); // no pointer: it happens as you arrive

new IntersectionObserver(
  ([e]) => {
    seen = e.isIntersecting;
    for (const r of [main, side]) r?.pause(!seen);
    if (seen) {
      paint();
      wake();
    } else {
      main?.drop();
      side?.drop();
      player.pause();
    }
  },
  { rootMargin: "-2px" },
).observe(stage); // merely touching the edge does not count
addEventListener(
  "scroll",
  () => {
    read();
    wake();
  },
  { passive: true },
);
new ResizeObserver(() => {
  if (pin.clientWidth !== vw || $("probe").clientHeight !== vh) layout();
}).observe($("probe"));
calm.addEventListener("change", () => {
  main = null;
  layout();
});
layout(); // at once, so the film starts loading even in a tab that is still in the background
window.__stage = {
  // for the checks
  place,
  mapped,
  covered(l, t, r, b) {
    let hit = 0,
      all = 0;
    for (let y = t; y < b; y += 4)
      for (let x = l; x < r; x += 4) {
        all++;
        if (under(x, y)) hit++;
      }
    return ids ? hit / all : NaN;
  },
  async settle() {
    await settle();
    return this.state;
  },
  get state() {
    return {
      q,
      act,
      a,
      F,
      cur,
      u,
      dark,
      tall: !!G.tall,
      decoded: main?.maps.size,
      fetched: main?.fetched,
      side: side?.maps.size,
      sx,
      joined,
      live: pin.classList.contains("live"),
      miss: main?.miss || 0,
      raf: !!raf,
    };
  },
};
