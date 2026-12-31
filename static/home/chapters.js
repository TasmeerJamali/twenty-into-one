// Starts the chapters after the player, and fills in the label from the real lesson.
import { FOUR, realState } from "./real.js";
import { cutState } from "./cut.js";
import { twenty } from "./twenty.js";
import { CUTS } from "./data.js";
import { clock } from "./player.js";
import { watchSection } from "./reel.js";
import { shelf, shelfState } from "./shelf.js";
const contents = document.getElementById("contents"),
  mini = document.getElementById("mini");
CUTS.forEach((c) => {
  const li = document.createElement("li"),
    t = document.createElement("span"),
    from = document.createElement("small"),
    d = document.createElement("b"),
    m = document.createElement("i");
  li.style.setProperty("--c", FOUR[c.part]);
  t.textContent = c.title;
  from.textContent = `Part ${c.part + 1}, ${clock(c.from)} to ${clock(c.to)}`;
  d.textContent = clock(Math.round(c.to - c.from));
  li.append(t, from, d);
  contents.append(li);
  m.style.cssText = `--c:${FOUR[c.part]};flex:${c.to - c.from}`;
  mini.append(m);
});
// The two plates stay while the page moves under them, and whatever slides up is gone before it reaches them. In the
// scenes nothing slides: there the tapes run on behind the plates.
const parts = (s) => [...document.querySelectorAll(s)],
  bar = document.querySelector(".bar"),
  table = document.getElementById("bench"),
  words = parts(".stage .foot, .bench .reply, .bench .words");
/** Which of these lie in a band of the screen, given in percent of its height. */
const band = (from, to, list) => {
  const inside = new Set();
  const eye = new IntersectionObserver(
    (all) => {
      for (const e of all) inside[e.isIntersecting ? "add" : "delete"](e.target);
      settle();
    },
    { rootMargin: `-${from}% 0px -${100 - to}% 0px` },
  );
  list.forEach((part) => eye.observe(part));
  return inside;
};
const opening = band(0.5, 4, parts(".real .opener")), // once the dark room above it is gone
  page = band(0.5, 70, parts(".keep, .shelf, .end")), // the last scene leaves on the colour of the page
  coming = band(0.5, 100, [table]),
  there = band(0.5, 8, [table]),
  standing = band(98, 100, [table]),
  high = band(0, 12, words);
function settle() {
  bar.classList.toggle("onpage", opening.size + page.size > 0 || coming.size > there.size);
  table.classList.toggle("leaving", there.size > standing.size);
  for (const part of words) part.classList.toggle("gone", high.has(part));
}
watchSection(document.getElementById("end"), {
  near: () => document.getElementById("end").classList.add("near"),
  seen: () => {},
}); // its pictures load when you come near
// The whole lesson can only be watched where its lectures are installed.
/** An address on this site, also where the site lives in a folder of its host. */
const site = (path) => new URL("../../" + path, import.meta.url).href;
let stand = "open/shelf";
/** A file that doesn't come is asked for three more times: without it a whole part of the page would be missing. */
async function get(path, left = 3) {
  try {
    const r = await fetch(site(path));
    if (r.ok) return await r.json();
  } catch {} // the connection broke
  if (!left) throw Error(path);
  await new Promise((go) => setTimeout(go, [3600, 1200, 400][left - 1]));
  return get(path, left - 1);
}
const library = get("config")
  .then((c) => {
    document.getElementById("watch").hidden = !c.course;
    if (!c.library) return false;
    if (c.free) stand = "open/shelf.json"; // there it is a plain file, and only files with an ending travel compressed
    const li = document.getElementById("hours");
    li.textContent = c.free
      ? `${c.free.lessons} finished lessons, cut from ${c.library.hours} hours of free lectures from Harvard and MIT.`
      : `Ask about anything: it looks through ${c.library.hours} hours of free lectures from Harvard and MIT.`;
    li.hidden = document.getElementById("freely").hidden = false;
    return true;
  })
  .catch(() => false);
/** The shelf of finished lessons is fetched when you come near. Without a good dozen of them there is no shelf. */
const many = document.getElementById("shelf"),
  count = document.getElementById("shelfCount");
/** What this tab saw before. Some browsers refuse to keep anything. */
const kept = (name, value) => {
  try {
    if (value !== undefined) sessionStorage.setItem(name, value);
    return sessionStorage.getItem(name);
  } catch {
    return null;
  }
};
// Whoever comes back from a lesson finds the page as tall as before, and the shelf open at the same lesson.
if (kept("shelf")) {
  count.textContent = kept("shelf");
  many.hidden = false;
}
async function stock() {
  const rows = (await library) ? await get(stand) : [];
  many.hidden = rows.length < 12;
  if (many.hidden) return void kept("shelf", "");
  count.textContent = kept("shelf", rows.length) ?? rows.length;
  shelf(rows, rows.some((r) => r[0] === kept("lesson")) ? kept("lesson") : "Understanding recursion");
}
addEventListener("pagehide", () => shelfState().receipt && kept("lesson", shelfState().receipt));
watchSection(document.getElementById("keep"), {
  near: () => stock().catch(() => (many.hidden = true)),
  seen: () => {},
});
// The question on the first screen. Without a topic it simply opens the studio.
document.getElementById("ask").addEventListener("submit", (e) => {
  const topic = e.currentTarget.elements.topic.value.trim(),
    quiet = "quiet" in e.currentTarget.dataset; // on the free site: what stands behind the # is never sent to the host
  if (topic && !quiet) return;
  e.preventDefault();
  location.href = site(topic ? "studio#ask-" + encodeURIComponent(topic) : "studio#new");
});
window.__chapters = {
  twenty,
  get real() {
    return realState();
  },
  get cut() {
    return cutState();
  },
  get shelf() {
    return shelfState();
  },
}; // for the checks
