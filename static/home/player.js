// The player. The finished tape is its timeline: each piece starts its step, and the playhead runs along the tape.
// stage.js says where the pieces lie and how far the change from tape to player has come.
import { LESSON, PIECE, TAPE, span } from "./tapes.js";
import { sound } from "./sound.js";
const $ = (id) => document.getElementById(id);
const film = $("film"),
  screen = $("screen"),
  play = $("play"),
  head = $("head"),
  LONG = 40,
  EACH = LONG / LESSON.length;
export const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
let g = null,
  step = 0,
  raf = 0,
  coming = 0,
  shown = 0; // coming: a piece was picked while the player is still on its way
export const player = {
  tell: () => {}, // stage.js: refresh the caption and the clock
  get step() {
    return LESSON[step];
  },
  get time() {
    return clock(film.currentTime || 0);
  },
  get long() {
    return clock(LONG);
  },
  /** where the tape lies: its middle, the size of one unit, and which way it runs */
  place(geometry) {
    g = geometry;
    const w = TAPE * g.v;
    head.style.width = g.tall ? `${w + 14}px` : "4px";
    head.style.height = g.tall ? "4px" : `${w + 16}px`;
    update();
  },
  /** 0: a tape on the page. 1: the player. The picture waits for the tape; pausing only depends on the scroll. */
  act(a, joined) {
    const s = joined ? span(a, 0.52, 0.95) : 0;
    shown = a;
    screen.style.opacity = s;
    screen.style.visibility = s > 0 ? "visible" : "hidden";
    screen.style.transform = `translateY(${(1 - s) * 26}px) scale(${0.95 + 0.05 * s})`;
    if (coming && a > 0.7 && joined) {
      if (performance.now() - coming < 4000) film.play().catch(() => {});
      coming = 0;
    }
    if (a < 0.3 && !film.paused) film.pause();
  },
  /** Play from a step: now if the player is up, else the moment it is, so nothing plays unseen. */
  from(k) {
    const t = k * EACH + 0.02;
    if (film.readyState) film.currentTime = t;
    else {
      film.addEventListener(
        "loadedmetadata",
        () => {
          film.currentTime = t;
        },
        { once: true },
      );
      if (film.networkState !== 2) {
        film.preload = "auto";
        film.load();
      }
    } // picked before the video was there
    if (shown > 0.7) film.play().catch(() => {});
    else coming = performance.now();
  },
  pause() {
    if (!film.paused) film.pause();
  },
};
function update() {
  if (!g) return;
  const t = Math.min(LONG - 0.01, film.currentTime || 0),
    k = Math.floor(t / EACH),
    along = (k - 2.5 + (t - k * EACH) / EACH) * PIECE * g.v;
  head.style.transform = g.tall
    ? `translate(-50%, -50%) translate(${g.x}px, ${g.y + along}px) skewY(30deg)`
    : `translate(-50%, -50%) translate(${g.x + along}px, ${g.y}px) skewX(-30deg)`;
  if (k !== step && !film.paused) sound.note(k + 5, 0.4);
  step = k;
  document
    .querySelectorAll("#pieces button")
    .forEach((b, i) =>
      i === k ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current"),
    );
  player.tell();
}
const run = () => {
    update();
    raf = film.paused ? 0 : requestAnimationFrame(run);
  },
  flip = () => (film.paused ? film.play().catch(() => {}) : film.pause());
play.addEventListener("click", flip);
film.addEventListener("click", flip);
film.addEventListener("play", () => {
  sound.press();
  screen.classList.add("playing");
  play.textContent = "Pause";
  if (!raf) run();
});
film.addEventListener("pause", () => {
  screen.classList.remove("playing");
  play.textContent = film.ended
    ? "Play it again"
    : film.currentTime > 0.1
      ? "Keep watching"
      : "Play the lesson";
  update();
});
film.addEventListener("ended", () => {
  film.currentTime = 0;
  play.textContent = "Play it again";
});
film.addEventListener("seeked", update);
