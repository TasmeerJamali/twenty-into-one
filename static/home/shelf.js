// The shelf: every finished lesson is one column. A colour is a lecture, the height is the time.
// With a mouse it stands still and the column you point at comes out, like a record from a crate. Only near its
// ends it runs on. Under a finger the shelf moves and opens at one place. The map below holds all of it.
import { colour } from "../studio/colours.js";
import { sound } from "./sound.js";
const $ = (id) => document.getElementById(id);
const rack = $("rack"),
  handle = $("handle"),
  view = $("rackView"),
  board = $("pick"),
  heading = $("pickName"),
  more = $("pickMore"),
  steps = $("pickSteps"),
  open = $("pickOpen"),
  map = $("map"),
  mark = $("mapMark"),
  signs = $("subjects"),
  pen = view.getContext("2d");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const mix = (a, b, t) => a + (b - a) * t,
  clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  smooth = (t) => t * t * (3 - 2 * t);
const minutes = (s) => {
  const m = Math.floor(s / 60),
    r = Math.round(s % 60);
  return `${m} min${r ? ` ${r} s` : ""}`;
};
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const WIDE = 54, // the tape you have pulled out
  LIFT = 46,
  SIDE = 24, // room before the first and after the last column
  EDGE = 120; // so close to the end of the screen the shelf runs on
let lessons = [],
  blocks = [], // the subjects, each with its first lesson and the one after its last
  longest = 1,
  W = 0,
  H = 0,
  touch = false,
  pitch = 5,
  base = 0,
  scale = 1,
  room = 300;
let pick = -1,
  at = 0, // where the shelf stands open, in lessons
  goal = 0,
  x = 0, // the same place on the screen
  goalX = 0,
  side = 0, // 0: the names stand to the right of the tape, 1: to the left
  up = 0, // the columns grow when you first get here
  born = 0,
  raf = 0,
  then = 0;
let off = 0, // with a mouse: where the first column stands
  goalOff = 0,
  point = null, // the pointer over the columns, from the left
  top = 0; // the upper edge of the tape that is out
const out = new Map(); // how far each tape is pulled out, 0 to 1

function measure() {
  const r = rack.getBoundingClientRect(),
    dpr = Math.min(2, devicePixelRatio || 1);
  W = r.width;
  H = r.height;
  touch = W < 900 || matchMedia("(pointer: coarse)").matches;
  rack.classList.toggle("still", !touch);
  view.width = Math.round(W * dpr);
  view.height = Math.round(H * dpr);
  pen.setTransform(dpr, 0, 0, dpr, 0, 0);
  base = H - 3;
  // The title needs two lines above the longest lesson, and eight steps beside it need as much.
  scale = Math.max(60, base - Math.max(board.offsetHeight, touch ? 0 : 212) - LIFT - 22) / longest;
  pitch = clamp((W * (touch ? 5 : 1.5)) / lessons.length, touch ? 7 : 4.6, 34);
  room = touch ? Math.min(W * 0.74, 420) : 0;
  // From beside the tape to just before the next column.
  steps.style.width = touch ? `${Math.floor(place(1, 0) - thick(1) / 2 - WIDE / 2 - 16 - 12)}px` : "";
  off = goalOff = hold(W / 2 - (goal + 0.5) * pitch);
  goalX = x = spot(goal);
  sketch();
}
/** The shelf never leaves a gap at its ends, and a short one stands in the middle. */
const hold = (o) => {
  const all = lessons.length * pitch;
  return all < W - 2 * SIDE ? (W - all) / 2 : clamp(o, W - SIDE - all, SIDE);
};
/** Where on the screen lesson i stands. Under a finger the shelf always opens at the same place. */
const spot = (i, o = off) => (touch ? WIDE / 2 + 24 : o + (i + 0.5) * pitch);
const under = (px) => (px - off) / pitch - 0.5;
/** Where the middle of a column stands, d columns away from the open place. */
function place(d, side_ = side) {
  if (!touch) {
    // The neighbours make way for the tape and are drawn a little larger. What is further away never moves,
    // so you can aim at it.
    return pitch * d + Math.sign(d) * (30 * Math.min(1, Math.abs(d)) + lens(d)) * fade(d);
  }
  const near = 58 * Math.tanh(d / 5),
    t = Math.tanh(1.7 * Math.abs(d)),
    small = 30;
  return pitch * d + near + (d > 0 ? mix(room, small, side_) * t : -mix(small, room, side_) * t);
}
const lens = (d) => 34 * Math.tanh(Math.abs(d) / 5),
  fade = (d) => Math.max(0, 1 - (d / Math.max(26, 260 / pitch)) ** 2) ** 2;
function thick(d) {
  if (touch) return pitch + 58 * (Math.tanh((d + 0.5) / 5) - Math.tanh((d - 0.5) / 5)) - 1;
  const a = Math.max(0, Math.abs(d) - 0.5);
  return Math.max(0.8, pitch + (30 + lens(a + 1)) * fade(a + 1) - (30 + lens(a)) * fade(a) - 1);
}

function column(l, cx, w, lift, grown) {
  const lean = w < 9 ? 0 : Math.min(0.5774 * w, 31),
    gap = w < 3.4 ? 0 : w < 20 ? 1 : 2.5;
  let y = base - lift;
  for (let k = l.pieces.length - 1; k >= 0; k--) {
    const [from, seconds] = l.pieces[k],
      h = seconds * scale * grown;
    pen.fillStyle = colour(from);
    if (!lean) {
      // Thin columns are upright. Three thousand of them as rectangles cost a fraction of what they cost as shapes.
      pen.fillRect(cx - w / 2, y - h + gap, w, h - gap);
      y -= h;
      continue;
    }
    pen.beginPath();
    pen.moveTo(cx - w / 2, y - h - lean / 2 + gap);
    pen.lineTo(cx + w / 2, y - h + lean / 2 + gap);
    pen.lineTo(cx + w / 2, y + (k === l.pieces.length - 1 && !lift ? 0 : lean / 2));
    pen.lineTo(cx - w / 2, y - (k === l.pieces.length - 1 && !lift ? 0 : lean / 2));
    pen.fill();
    y -= h;
  }
}
function draw(now) {
  const dt = Math.min(0.05, (now - then) / 1000 || 0.016);
  then = now;
  const follow = calm.matches ? 1 : 1 - Math.exp(-dt / 0.075);
  const running = run(dt);
  at += (goal - at) * follow;
  if (Math.abs(goal - at) < 0.004) at = goal;
  if (touch) x += (goalX - x) * follow;
  else {
    off += (goalOff - off) * follow;
    if (Math.abs(goalOff - off) < 0.2) off = goalOff;
    x = spot(at);
  }
  const wantSide = touch ? 0 : x > W * 0.56 ? 1 : x < W * 0.5 ? 0 : Math.round(side);
  side += (wantSide - side) * (calm.matches ? 1 : 1 - Math.exp(-dt / 0.09));
  up = calm.matches ? 1 : clamp((now - born) / 1150);
  pen.clearRect(0, 0, W, H);
  // Only what is on the screen.
  const first = Math.max(0, Math.floor(at - (x + room + 60) / pitch) - 1),
    last = Math.min(lessons.length - 1, Math.ceil(at + (W - x + room) / pitch) + 1);
  let busy = up < 1 || running || at !== goal || Math.abs(wantSide - side) > 0.004;
  busy ||= touch ? Math.abs(goalX - x) > 0.3 : off !== goalOff;
  for (let i = first; i <= last; i++) {
    const want = i === pick ? 1 : 0,
      was = out.get(i) || 0;
    let e = was + (want - was) * (calm.matches ? 1 : 1 - Math.exp(-dt / (want ? 0.07 : 0.045)));
    if (Math.abs(want - e) < 0.004) e = want;
    else busy = true;
    e ? out.set(i, e) : out.delete(i);
    if (e) continue;
    const d = i - at,
      delay = Math.min(0.55, (Math.abs(d) * pitch) / W),
      grown = 1 - (1 - clamp((up - delay) / 0.45)) ** 3;
    column(lessons[i], x + place(d), thick(d), 0, grown);
  }
  dividers(first, last);
  for (const [i, e] of out) {
    const d = i - at,
      grown = 1 - (1 - clamp(up / 0.5)) ** 3;
    column(lessons[i], x + place(d), mix(Math.max(1, thick(d)), WIDE, smooth(e)), LIFT * smooth(e), grown);
  }
  label();
  if (busy) raf = requestAnimationFrame(draw);
  else raf = 0;
}
/** Between two subjects stands a divider with a name on it, as on the shelves of a library. It belongs to the last
    column before it, so the tape that comes out has room beside it. */
function dividers(first, last) {
  const high = base - longest * scale - 20,
    stand = blocks
      .filter((b) => b.from && b.from >= first && b.from <= last + 1)
      .map((b) => [b.name, Math.round(x + place(b.from - 1 - at) + thick(b.from - 1 - at) / 2 + 3)]);
  pen.fillStyle = "#161514";
  pen.font = '620 14px "Mona Sans", system-ui, sans-serif';
  pen.textBaseline = "top";
  pen.globalAlpha = clamp((up - 0.5) / 0.4);
  stand.forEach(([name, at], i) => {
    pen.fillRect(at - 1, high, 2, base - high);
    // A name that has no room up to the next divider or the edge stays away. It also stands below the shelf.
    if (at + 14 + pen.measureText(name).width < (stand[i + 1]?.[1] ?? W)) pen.fillText(name, at + 7, high - 1);
  });
  pen.globalAlpha = 1;
}
/** Near an end of the screen the shelf runs on, faster the closer you are. */
function run(dt) {
  if (touch || point === null) return false;
  const deep = point < EDGE ? (EDGE - point) / EDGE : point > W - EDGE ? (W - EDGE - point) / EDGE : 0;
  if (!deep) return false;
  const to = hold(goalOff + Math.sign(deep) * Math.min(1, Math.abs(deep)) ** 1.7 * 1700 * dt);
  if (to === goalOff) return false;
  off = goalOff = to;
  show(under(point));
  return true;
}
/** All lessons in one line, drawn once. The frame shows which of them you see above. */
function sketch() {
  const face = map.firstElementChild,
    dpr = Math.min(2, devicePixelRatio || 1),
    w = map.clientWidth,
    h = map.clientHeight - 10,
    ink = face.getContext("2d"),
    one = w / lessons.length;
  face.width = Math.round(w * dpr);
  face.height = Math.round(h * dpr);
  ink.setTransform(dpr, 0, 0, dpr, 0, 0);
  lessons.forEach((l, i) => {
    let y = h;
    for (let k = l.pieces.length - 1; k >= 0; k--) {
      const tall = (l.pieces[k][1] / longest) * h;
      ink.fillStyle = colour(l.pieces[k][0]);
      ink.fillRect(i * one, y - tall, Math.max(0.7, one - (one > 3 ? 0.8 : 0)), tall);
      y -= tall;
    }
  });
  for (const b of blocks) if (b.from) ink.clearRect(b.from * one - 1.5, 0, 3, h);
}
function frame() {
  const w = map.clientWidth,
    all = lessons.length,
    from = touch ? at : clamp(-off / pitch, 0, all),
    to = touch ? at + 1 : clamp((W - off) / pitch, 0, all),
    wide = Math.max(touch ? 14 : 26, ((to - from) / all) * w);
  mark.style.width = `${wide.toFixed(1)}px`;
  mark.style.transform = `translateX(${clamp(((from + to) / 2 / all) * w - wide / 2, 0, w - wide).toFixed(1)}px)`;
}
const wake = () => {
  if (!raf && lessons.length) {
    then = performance.now();
    raf = requestAnimationFrame(draw);
  }
};
/** With a mouse the words stand still above the shelf, so you can read while you run along it. Under a finger they
 * stand beside the tape, each step at the height of its piece. */
function label() {
  frame();
  if (!touch) {
    const l = lessons[pick];
    top = base - LIFT - (l ? l.seconds * scale : 0);
    board.style.transform = steps.style.transform = "";
    // It ends where the button ends, however many steps there are.
    steps.style.top = `${Math.max(0, board.offsetHeight - 16 - steps.offsetHeight)}px`;
    steps.style.opacity = "";
    board.classList.remove("right");
    steps.classList.remove("right");
    return;
  }
  const right = side > 0.5,
    wide = board.offsetWidth,
    left = clamp(right ? x + WIDE / 2 - wide : x - WIDE / 2, 24, W - wide - 24);
  board.classList.toggle("right", right);
  board.style.transform = `translateX(${left.toFixed(1)}px)`;
  steps.classList.toggle("right", right);
  const l = right ? x - WIDE / 2 - 16 - steps.offsetWidth : x + WIDE / 2 + 16;
  steps.style.transform = `translate(${l.toFixed(1)}px, ${(base - LIFT).toFixed(1)}px)`;
  steps.style.top = "";
  steps.style.opacity = up < 0.6 || Math.abs(at - goal) > 0.4 ? 0 : 1;
}
function show(i, quietly) {
  i = clamp(Math.round(i), 0, lessons.length - 1);
  goal = i;
  if (i === pick) return wake();
  const before = pick;
  pick = i;
  const l = lessons[i],
    many = new Set(l.pieces.map((p) => p[0])).size;
  heading.textContent = l.title;
  more.firstElementChild.textContent = `${minutes(l.seconds)} from ${many === 1 ? "one lecture" : `${many} lectures`}.`;
  more.lastElementChild.textContent = l.teachers;
  open.href = new URL(`../../studio?ready=${l.receipt}`, import.meta.url).href;
  open.setAttribute("aria-label", `Watch ${l.title}`);
  // Names sit at the middle of their piece, and never closer than one line. Those of a short lesson start higher, so that
  // the last one still stands on the shelf.
  let y = -l.pieces.reduce((s, p) => s + p[1], 0) * scale,
    floor = -1e9;
  const mids = l.pieces.map(([, seconds]) => {
      const mid = y + (seconds * scale) / 2;
      y += seconds * scale;
      return (floor = Math.max(mid, floor + 23));
    }),
    over = Math.max(0, floor - (LIFT - 14));
  steps.replaceChildren(
    ...l.pieces.map(([from, seconds, title], n) => {
      const li = document.createElement("li"),
        t = document.createElement("small");
      if (touch) li.style.top = `${(mids[n] - over).toFixed(1)}px`;
      li.style.setProperty("--c", colour(from));
      t.textContent = clock(seconds);
      const name = document.createElement("span");
      name.textContent = title;
      li.append(name, " ", t);
      return li;
    }),
  );
  handle.setAttribute("aria-valuenow", i + 1);
  handle.setAttribute("aria-valuetext", `${l.title}, ${minutes(l.seconds)}, ${l.teachers}`);
  blocks.forEach((b, n) => {
    const here = i >= b.from && i < b.to,
      sign = signs.children[n];
    if (sign.getAttribute("aria-current") === String(here)) return;
    sign.setAttribute("aria-current", here);
    // On a phone the names stand in one line that can be pulled.
    if (here && signs.scrollWidth > signs.clientWidth)
      signs.scrollTo({ left: sign.offsetLeft - signs.offsetLeft - 24, behavior: calm.matches ? "auto" : "smooth" });
  });
  if (!quietly && before >= 0) {
    // The columns are strings: a longer lesson sounds lower.
    sound.note(clamp(Math.round(16 - (l.seconds / longest) * 15), 0, 15), 0.13);
  }
  wake();
}
/** Is the pointer on the tape that is out? Only then a press opens the lesson. */
const onTape = (e) => {
  const r = rack.getBoundingClientRect();
  return Math.abs(e.clientX - r.left - x) < WIDE / 2 + 12 && e.clientY - r.top > top - 26;
};
function follow(e) {
  const r = rack.getBoundingClientRect(),
    low = e.clientY - r.top > base - longest * scale - LIFT;
  point = low && !e.target.closest("a") ? e.clientX - r.left : null;
  if (point !== null) show(under(point));
  rack.style.cursor = point !== null && onTape(e) ? "pointer" : "";
}
/** Bring lesson i to where it can be seen. */
function reach(i) {
  const s = spot(i, goalOff),
    clear = Math.min(EDGE + 40, W / 4);
  if (touch) goalX = spot(goal);
  else if (s < clear || s > W - clear) goalOff = hold(s < clear ? goalOff + clear - s : goalOff - (s - W + clear));
}
function listen() {
  let from = null,
    mouse = "",
    moved = false;
  // Safari also reports a move when the page slides under a mouse that rests. Then nobody pointed at anything.
  addEventListener(
    "pointermove",
    (e) => {
      const here = `${e.clientX} ${e.clientY}`;
      moved = here !== mouse;
      mouse = here;
    },
    true,
  );
  rack.addEventListener("pointermove", (e) => {
    if (from) {
      const dx = e.clientX - from.x;
      if (Math.abs(dx) > 6) from.moved = true;
      if (from.moved) show(from.at - dx / 13);
      from.v = 0.7 * from.v + 0.3 * (e.movementX || 0);
    } else if (e.pointerType === "mouse" && !touch && moved) follow(e);
  });
  rack.addEventListener("pointerleave", () => (point = null));
  rack.addEventListener(
    "wheel",
    (e) => {
      // A sideways swipe on a trackpad pulls the shelf. Up and down belongs to the page.
      if (touch || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      goalOff = hold(goalOff - e.deltaX);
      off = goalOff;
      if (point !== null) show(under(point));
      wake();
    },
    { passive: false },
  );
  let pulling = false;
  const pull = (e) => {
    const r = map.getBoundingClientRect(),
      i = clamp((e.clientX - r.left) / r.width) * lessons.length - 0.5;
    show(i);
    if (!touch) goalOff = hold(W / 2 - (goal + 0.5) * pitch);
    wake();
  };
  map.addEventListener("pointerdown", (e) => {
    pulling = true;
    map.setPointerCapture(e.pointerId);
    pull(e);
  });
  map.addEventListener("pointermove", (e) => pulling && pull(e));
  for (const n of ["pointerup", "pointercancel"]) map.addEventListener(n, () => (pulling = false));
  rack.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && !touch) return;
    if (e.target.closest("a")) return;
    from = { x: e.clientX, at: goal, moved: false, v: 0 };
  });
  const drop = () => {
    if (from?.moved && Math.abs(from.v) > 1.5) show(goal - from.v * 0.9); // it runs on a little
    if (from?.moved) setTimeout(() => (from = null), 0);
    else from = null;
  };
  addEventListener("pointerup", drop);
  addEventListener("pointercancel", drop);
  rack.addEventListener("click", (e) => {
    if (e.target.closest("a")) return;
    if (from?.moved) return;
    if (!touch) {
      if (onTape(e)) open.click();
      return;
    }
    // A finger on the tape or its name opens it. Anywhere else it brings that lesson here.
    const px = e.clientX - rack.getBoundingClientRect().left;
    if (e.target.closest("#pick, #pickSteps") || Math.abs(px - x) < WIDE * 0.7) return void open.click();
    let best = pick,
      gap = 1e9;
    for (let i = Math.max(0, pick - 90); i < Math.min(lessons.length, pick + 90); i++) {
      const d = Math.abs(x + place(i - at) - px);
      if (d < gap) [gap, best] = [d, i];
    }
    show(best);
  });
  handle.addEventListener("keydown", (e) => {
    const to = {
      ArrowRight: pick + 1,
      ArrowUp: pick + 1,
      ArrowLeft: pick - 1,
      ArrowDown: pick - 1,
      PageUp: pick + 10,
      PageDown: pick - 10,
      Home: 0,
      End: lessons.length - 1,
    }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      point = null; // the keys lead until the mouse moves again
      show(to);
      reach(goal);
      wake();
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      open.click();
    }
  });
  new ResizeObserver(() => {
    measure();
    const p = pick;
    pick = -1;
    show(p, true);
  }).observe(rack);
}
/** One name for every subject on the shelf. Pressing it runs the shelf to where that subject begins. */
function subjects() {
  blocks = [];
  lessons.forEach((l, i) => {
    const b = blocks.at(-1);
    if (b?.name === l.subject) b.to = i + 1;
    else blocks.push({ name: l.subject, from: i, to: i + 1 });
  });
  // A film without a subject has no sign, and a shelf of one subject needs none.
  blocks = blocks.filter((b) => b.name);
  if (blocks.length < 2) blocks = [];
  signs.hidden = !blocks.length;
  signs.replaceChildren(
    ...blocks.map((b) => {
      const go = document.createElement("button"),
        many = document.createElement("small");
      go.type = "button";
      many.textContent = b.to - b.from;
      go.append(b.name, " ", many);
      go.addEventListener("click", (e) => {
        if (!touch) goalOff = hold(Math.min(EDGE + 60, W / 4) - (b.from + 0.5) * pitch);
        point = null;
        show(b.from);
        if (e.detail === 0) handle.focus({ preventScroll: true }); // by key: the shelf's slider says where you are now
        sound.cloth?.(0.4, 1);
      });
      return go;
    }),
  );
}
/** rows: [receipt, title, seconds, pieces, teachers, subject], neighbours about similar things. */
export function shelf(rows, start) {
  lessons = rows.map(([receipt, title, seconds, pieces, teachers, subject]) => ({
    receipt,
    title,
    seconds,
    pieces,
    teachers,
    subject,
  }));
  subjects();
  longest = Math.max(...lessons.map((l) => l.seconds));
  handle.setAttribute("aria-valuemax", lessons.length);
  goal = at = Math.max(
    0,
    lessons.findIndex((l) => l.receipt === start || l.title === start),
  );
  measure();
  show(goal, true);
  at = goal;
  x = goalX = spot(goal);
  listen();
  new IntersectionObserver(
    ([e], me) => {
      if (!e.isIntersecting) return;
      me.disconnect();
      born = performance.now();
      wake();
    },
    { threshold: 0.35 },
  ).observe(rack);
}
export const shelfState = () => ({
  pick,
  count: lessons.length,
  subjects: blocks.map((b) => [b.name, b.from]),
  title: lessons[pick]?.title,
  receipt: lessons[pick]?.receipt,
  at,
  moving: !!raf,
  off,
  pitch,
  top,
}); // for the checks
