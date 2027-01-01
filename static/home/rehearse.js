// The rehearsal. A graphics card writes itself a small program for every kind of drawing when it meets it for the first time:
// big letters, a slanted picture, a soft edge. The scroll has to wait for each, 0.1 to 0.3 s at a time, 11 times on a first visit.
// So while the first screen rests, the card is shown every chapter once at full size, too faint for anybody to see.
import { at } from "./tapes.js";
import { ext } from "./reel.js";
const frames = (n) =>
    new Promise((go) => {
      const next = () => (n-- ? requestAnimationFrame(next) : go());
      next();
    }),
  pause = (ms) => new Promise((go) => setTimeout(go, ms));
let last = 0;
const moved = () => (last = performance.now());
/** Nobody moves anything, and the page is being looked at. */
async function quiet() {
  while (document.hidden || performance.now() - last < 700) await pause(150);
}
/** A chapter as it looks when it is played, without anything that could be reached, heard or found by its name. */
function copy(section, slide) {
  const c = section.cloneNode(true);
  for (const e of [c, ...c.querySelectorAll("[id]")]) e.removeAttribute("id");
  for (const e of c.querySelectorAll("video")) {
    // its first picture, with the same round corners
    const still = new Image();
    still.src = e.poster;
    Object.assign(still.style, { display: "block", width: "100%", height: "100%", borderRadius: "8px" });
    e.replaceWith(still);
  }
  for (const e of c.querySelectorAll("audio, form, script")) e.remove();
  for (const e of c.querySelectorAll("a[href]")) e.removeAttribute("href");
  for (const e of c.querySelectorAll(".tape4, .keep4 span")) e.style.backgroundImage = `url(${slide})`;
  c.hidden = false;
  for (const e of c.querySelectorAll("[style*=opacity]")) e.style.opacity = 1; // what only comes in later
  for (const e of c.querySelectorAll("canvas")) {
    // what the chapters draw on these: pictures, and slanted columns
    e.width = 640;
    e.height = 400;
    const pen = e.getContext("2d"),
      still = document.querySelector("#still img");
    if (!pen) continue;
    pen.globalAlpha = 0.5;
    if (still?.complete && still.naturalWidth) pen.drawImage(still, 0, 0, 640, 400);
    pen.globalAlpha = 1;
    for (let k = 0; k < 60; k++) {
      pen.fillStyle = ["#F34D34", "#F5B33B", "#3B65F4", "#0BA672"][k % 4];
      pen.beginPath();
      pen.moveTo(k * 10, 100 + k);
      pen.lineTo(k * 10 + 8.4, 104 + k);
      pen.lineTo(k * 10 + 8.4, 300);
      pen.lineTo(k * 10, 296);
      pen.fill();
      pen.fillRect(k * 10, 320, 0.8, 40);
    }
  }
  return c;
}
export async function rehearse() {
  if (!("inert" in document.body) || navigator.deviceMemory <= 2) return;
  const on = { passive: true },
    signs = ["pointermove", "pointerdown", "keydown", "wheel", "scroll"];
  for (const e of signs) addEventListener(e, moved, on);
  const slide = at(`img/course/part2.${ext}`),
    picture = new Image();
  picture.src = slide;
  await picture.decode().catch(() => {});
  const box = document.createElement("div");
  box.className = "rehearsal";
  box.inert = true;
  box.setAttribute("aria-hidden", "true");
  for (const section of document.querySelectorAll("main > section")) {
    const stage = section.classList.contains("stage");
    // What is on the screen already needs no rehearsal. The shelf is hidden until somebody comes near.
    if (!section.hidden && section.getBoundingClientRect().top < innerHeight && !(stage && scrollY < 4)) continue;
    await quiet();
    const inner = document.createElement("div"),
      c = copy(section, slide),
      pin = c.querySelector(".pin"),
      cut = c.querySelectorAll(".keep4, .hole"),
      rolls = c.querySelector(".pin20"); // the twenty rolls, and the tape that is pulled out of them
    inner.append(c);
    box.replaceChildren(inner);
    document.body.append(box);
    const long = Math.max(0, (section.offsetHeight || c.offsetHeight) - innerHeight),
      // What stays on the screen while its chapter scrolls by does so only in a real scroll. Here it is carried along.
      pinned = stage ? [] : [...c.querySelectorAll("*")].filter((e) => getComputedStyle(e).position === "sticky");
    for (let i = 0; i < (stage ? 4 : 5); i++) {
      if (i) await quiet();
      if (!stage) inner.style.transform = `translateY(${-long * (i / 4)}px)`;
      for (const e of pinned) e.style.transform = `translateY(${long * (i / 4)}px)`;
      if (stage && i === 1) pin.classList.add("joined", "live");
      if (stage && i > 1) {
        c.classList.add("dark");
        Object.assign(c.querySelector(".screen").style, i === 2 ? { visibility: "visible", opacity: 0.5, transform: "scale(0.97)" } : { opacity: 1, transform: "none" });
      }
      cut.forEach((e, k) => e.classList.toggle("out", (k + i) % 2 === 1));
      if (rolls) {
        rolls.classList.toggle("pulling", i % 2 === 1);
        Object.assign(rolls.querySelector(".run10").style, { width: "100%", top: "45%" });
        rolls.querySelector(".track10").style.transform = `translate3d(${i > 2 ? -900 : 0}px, 0, 0)`;
      }
      // Long enough for what lies on a layer of its own, which the browser paints when it finds the time.
      await frames(3);
      await pause(rolls ? 160 : 70);
    }
    box.remove();
    await pause(60);
  }
  for (const e of signs) removeEventListener(e, moved, on);
}
