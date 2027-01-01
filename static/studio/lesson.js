// One lesson. First it is made: blank tape winds up as the work really gets done. Then the lights go down and the same tape,
// now in the colours of its tutorials, is the timeline. The lights come back up below, where you see and change what it is made of.
import {
  $,
  h,
  api,
  state,
  files,
  say,
  tell,
  link,
  cut,
  plain,
  clock,
  long,
  count,
  colours,
  sure,
  calm,
  morph,
  title,
  plainly,
} from "./kit.js";
import { poster } from "./tube.js";
import { drawRoll, lively, pace } from "./roll.js";
import { sound } from "../home/sound.js";
import { remember, forget } from "./shelf.js";
import { bench } from "./bench.js";
import { timeline, finder } from "./time.js";
import { makeWay } from "./captions.js";
let turn = 0,
  timer = 0,
  cleanup = [],
  go = {};
const acts = h("div.do", { id: "actions" }); // what you can do right now, always under what is going on
/** What you can do now. The buttons are only rebuilt when that changes: one that is replaced under your finger never feels
    the press. */
function offer(what, buttons) {
  if (acts.dataset.now === what) return;
  acts.dataset.now = what;
  acts.replaceChildren(...buttons());
}
export const setupLesson = (hooks) => {
  go = hooks;
};
export function leaveLesson() {
  turn++;
  clearTimeout(timer);
  for (const f of cleanup.splice(0)) f();
  offer("", () => []);
  for (const id of ["status", "watch"]) $(id).replaceChildren();
  document.body.classList.remove("dim");
}

// ---- being made ----
let maker = null;
function making(title) {
  if (maker?.node.isConnected) {
    maker.title(title);
    return maker;
  }
  const canvas = h("canvas", { "aria-hidden": "true" }),
    h1 = h("h1", title),
    what = h("p.what"),
    bar = h("progress", { max: 1, value: 0.02 }),
    node = h("div.making", canvas, h("div.words", h1, what, bar, acts));
  let to = 0.02,
    at = 0.02,
    spin = 0.5,
    raf = 0,
    last = 0,
    drawn = 0,
    took = 0, // the longest wait for a frame since the last picture: what that picture cost
    shown = -1;
  const step = (n) => {
    if (!node.isConnected) return;
    const gone = n - (last || n),
      dt = Math.min(64, gone);
    if (last) pace(gone);
    took = Math.max(took, gone);
    last = n;
    at += (to - at) * (1 - Math.exp(-dt / 500));
    if (!calm.matches) spin -= dt * (0.0004 + Math.abs(to - at) * 0.02);
    const moved = Math.abs(at - shown);
    // Without a graphics card a picture can take a second, and "Stop" waits behind it: draw one, then rest six times as long.
    if (lively() ? moved > 0.001 || !calm.matches : moved > 0.006 && n - drawn > Math.max(350, 6 * took)) {
      drawn = n;
      took = 0;
      shown = at;
      drawRoll(canvas, {
        pieces: [{ c: "#F5F6F3", len: 1 }],
        seconds: 700,
        wound: Math.max(0.02, at),
        building: true,
        turn: spin,
      });
    }
    if (sound.on && to - at > 0.004) sound.reel((to - at) * 6, 0.9 + at * 0.5);
    if (!document.hidden) raf = requestAnimationFrame(step);
  };
  const back = () => {
    if (!document.hidden) {
      last = 0;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(step);
    }
  };
  document.addEventListener("visibilitychange", back);
  cleanup.push(() => {
    cancelAnimationFrame(raf);
    document.removeEventListener("visibilitychange", back);
    maker = null;
  });
  $("status").replaceChildren(node);
  raf = requestAnimationFrame(step);
  maker = {
    node,
    title: (t) => h1.textContent !== t && (h1.textContent = t),
    say(words, part) {
      if (what.textContent !== words) what.textContent = words;
      if (part !== null && part !== undefined) {
        to = Math.max(to, part);
        bar.value = to;
      }
      bar.setAttribute("aria-label", words);
    },
  };
  return maker;
}
/** Sends your tutorials and starts the work. */
export async function make(payload, batch, done) {
  if (payload.instant) {
    // already made: go straight there
    const mine = turn;
    try {
      const made = await api("/jobs", payload);
      if (made.state !== "ready") await api(`/jobs/${made.id}/build`, {});
      if (mine === turn) openJob(made.id, made.lesson, done);
    } catch (e) {
      if (mine === turn) {
        go.show("compose");
        say(e.message);
      }
    }
    return;
  }
  go.show("job");
  const mine = turn,
    m = making(payload.topic || "Your lesson"),
    stop = new AbortController();
  m.say("Getting ready", 0.02);
  offer("sending", () => [plain("Stop", () => stop.abort())]);
  let j;
  try {
    const made = await api("/jobs", payload);
    j = made.id;
    const files = batch.map((s, i) => [s, i]).filter(([s]) => s.file);
    let n = 0;
    for (const [s, i] of files) {
      m.say(
        files.length > 1 ? `Bringing in video ${++n} of ${files.length}` : "Bringing in your video",
        0.02 + (0.02 * n) / files.length,
      );
      await api(`/jobs/${j}/file/${i}`, s.file, "PUT", stop.signal);
    }
    if (stop.signal.aborted) throw Error("Stopped");
    if (made.state !== "ready") await api(`/jobs/${j}/build`, {});
    if (mine === turn) openJob(j, made.lesson, done);
  } catch (e) {
    if (j) await api(`/jobs/${j}/cancel`, {}).catch(() => {});
    if (mine === turn) {
      go.show("compose");
      say(
        stop.signal.aborted
          ? "Stopped. The unfinished lesson is in My lessons, you can delete it there."
          : e.message,
      );
    }
  }
}
export async function build(j, edits = [], options = {}) {
  await api(`/jobs/${j}/build`, { edits, ...options });
  forget(j);
  openJob(j);
}
let starts = null; // the lesson somebody has just pressed "Watch it" on
/** Opens a lesson. A finished one is fetched before anything changes, so the screen changes once and its tape can move along.
    With `watch` somebody pressed "Watch it", so it plays. A saved link, a reload and a lesson that took a while wait for Play. */
export async function openJob(j, initial, done, watch = false) {
  starts = watch ? j : null;
  const mine = turn;
  let r = initial;
  if (!r) {
    try {
      r = await api("/jobs/" + j);
    } catch {
      r = null;
    }
    if (mine !== turn) return;
  } // if that failed, poll() asks again and says why
  const change = () => {
    go.show("job", j);
    poll(j, turn, r);
    done?.();
  };
  r?.state === "ready" ? morph(change) : change();
}
async function poll(j, mine, initial) {
  let r;
  try {
    r = initial || (await api("/jobs/" + j));
  } catch (e) {
    if (mine === turn) {
      say(e.message);
      if (!acts.isConnected)
        $("status").replaceChildren(
          h("div.making.stopped", h("div.words", h("h1", "This lesson can't be opened."), acts)),
        );
      offer("lost " + j, () => [cut("Try again", () => openJob(j)), plain("My lessons", () => go.library())]);
    }
    return;
  }
  if (mine !== turn) return;
  if (r.state === "ready") {
    remember(r);
    const first = !!maker;
    const show = () => {
      clearTimeout(timer);
      for (const f of cleanup.splice(0)) f();
      const lost = $("status").contains(document.activeElement);
      $("status").replaceChildren();
      play(r);
      if (!first) return;
      tell(`${r.topic} is ready. Press Play.`);
      if (lost) $("main").focus({ preventScroll: true });
    };
    if (first) {
      sound.join(2);
      morph(show);
    } else show();
    return;
  }
  if (["running", "queued", "stopping"].includes(r.state)) {
    const m = making(r.topic),
      [words, part] = plainly(r.msg);
    m.say(
      r.state === "stopping" ? "Stopping" : r.ahead ? `${count(r.ahead, "lesson")} ahead of yours` : words,
      part,
    );
    offer(r.state === "stopping" ? "stopping" : "running " + j, () =>
      r.state === "stopping"
        ? []
        : [
            plain("Stop", async () => {
              await api(`/jobs/${j}/cancel`, {});
              openJob(j);
            }),
          ],
    );
    timer = setTimeout(
      () => poll(j, mine),
      r.ahead ? Math.min(8000, 1000 + r.ahead * 60) + Math.random() * 300 : r.mode === "orbit" ? 220 : 500,
    );
    return;
  }
  // it did not work, or you stopped it: say so plainly and offer the ways on
  for (const f of cleanup.splice(0)) f();
  const c = h("canvas", { "aria-hidden": "true" });
  $("status").replaceChildren(
    h(
      "div.making.stopped",
      c,
      h(
        "div.words",
        h("h1", r.topic),
        h(
          "p.what",
          r.state === "cancelled"
            ? "You stopped this one."
            : r.state === "draft"
              ? "Some of its files never arrived."
              : r.msg || "This one didn't work.",
        ),
        acts,
        h("p.small", "Lesson " + j.slice(0, 8)),
      ),
    ),
  );
  drawRoll(c, { pieces: [{ c: "#B9BDBA", len: 1 }], seconds: 300, wound: 0.4, building: true });
  offer("ended " + j, () => [
    cut("Try again", () => build(j)),
    plain("Delete it", () => remove(j, r.topic), { className: "line danger" }),
  ]);
  if (r.mode === "open") return;
  const more = h("div.after");
  if (r.result) more.append(...bench(r, { build, only: "edit" }));
  more.append(...bench(r, { build, only: "again" }));
  $("watch").replaceChildren(more);
}
async function remove(j, topic) {
  if (
    !(await sure(
      ...(state.config?.free
        ? [`Take “${topic}” off your list?`, "Take it off", "You can find and watch it again any time."]
        : [`Delete “${topic}”?`, "Delete it", "The lesson and the files you gave it are removed for good."]),
    ))
  )
    return;
  await api("/jobs/" + j, undefined, "DELETE");
  forget(j);
  sound.snip();
  go.library();
}

// ---- playing ----
/** Does this browser want little data? It was asked for here before, or the line says so itself. */
function wantsLess(now) {
  try {
    if (now !== undefined) localStorage.setItem("less-data", now ? "1" : "0");
    const said = localStorage.getItem("less-data");
    if (said) return said === "1";
  } catch {} // some browsers keep nothing
  const line = navigator.connection;
  return !!line && (line.saveData || /2g|3g/.test(line.effectiveType || ""));
}
let ytApi;
const loadYT = () =>
  window.YT?.Player
    ? Promise.resolve()
    : (ytApi ??= new Promise((ok, no) => {
        window.onYouTubeIframeAPIReady = ok;
        const s = h("script", { src: "https://www.youtube.com/iframe_api", onerror: no });
        document.head.append(s);
        setTimeout(() => {
          if (!window.YT?.Player) {
            ytApi = null;
            no();
          }
        }, 12000);
      }));

/** Beside the steps, the picture is as large as lets it, the tape and the controls fit the window: what a long title or a
    second line of credit takes is measured, not assumed. Set before the first paint, so nothing moves. */
function fitPicture(room) {
  const [lead, , side, line, deck] = room.children,
    wide = matchMedia("(min-width: 981px)");
  const fit = () => {
    if (!wide.matches || document.fullscreenElement || !lead.offsetHeight) return;
    const css = getComputedStyle(room),
      px = (k) => parseFloat(css[k]) || 0,
      most = room.clientWidth - px("paddingLeft") - px("paddingRight") - px("columnGap"),
      steps = Math.min(410, Math.max(290, innerWidth * 0.27)),
      note = deck.querySelector(".hush"), // a passing message must not resize the picture
      high = (e) => e.getBoundingClientRect().height,
      rest =
        px("paddingTop") +
        px("paddingBottom") +
        3 * px("rowGap") +
        high(line) +
        high(deck) -
        high(note);
    let width = most - steps;
    // a narrower picture narrows the words above it, which may then take one line more
    for (let k = 0; k < 3; k++) {
      room.style.setProperty("--fit", `${Math.floor(width)}px`);
      const tall = document.documentElement.clientHeight - rest - high(lead);
      width = Math.max(420, Math.min(width, (tall * 16) / 9));
    }
    room.style.setProperty("--fit", `${Math.floor(width)}px`);
  };
  fit();
  document.fonts.ready.then(fit);
  addEventListener("resize", fit);
  room.addEventListener("fullscreenchange", fit);
  return () => removeEventListener("resize", fit);
}

/** Anybody who gets this link sees the same lesson. */
function share(r) {
  const b = plain("Copy link", async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}${location.pathname}#lesson-${r.id}`);
      b.textContent = "Copied";
    } catch {
      b.textContent = "Copy it from the address bar";
    }
    setTimeout(() => (b.textContent = "Copy link"), 2200);
  });
  return b;
}
function play(r) {
  const { sources, cuts, duration, warnings = [], guide } = r.result,
    yt = r.mode === "youtube",
    store = files(r),
    base = store.base,
    mine = turn,
    col = colours(cuts, sources.length),
    n = cuts.length,
    len = (i) => (cuts[i + 1]?.at ?? duration) - cuts[i].at,
    used = new Set(cuts.map((c) => c.source)).size,
    all = sources.reduce((s, x) => s + (x.duration || 0), 0);
  document.body.classList.add("dim");
  title(r.topic);
  let pos = -1,
    player = null,
    ready = false,
    playing = false,
    first = 0,
    last = 0;
  const still = (i) =>
    !yt && r.result.story
      ? {
          backgroundImage: `url(${store.story})`,
          backgroundSize: `${n * 100}% 100%`,
          backgroundPosition: `${n === 1 ? 0 : (i / (n - 1)) * 100}% 0`,
        }
      : yt && state.config.engine
        ? { backgroundImage: `url(${poster(sources[cuts[i].source].video)})`, backgroundSize: "cover" }
        : null;
  const err = h("p.hush", { role: "status" }),
    steps = h("ol.track", { "aria-label": "Steps" });
  const time = timeline({
    cuts,
    sources,
    duration,
    col,
    still,
    playing: () => (yt ? playing : !video.paused),
    seek: (t) => {
      const i = time.indexAt(t);
      jump(i, yt ? playing : !video.paused, t - cuts[i].at);
    },
  });
  cleanup.push(time.end);

  // the steps, with the one that plays opened up
  const src = (c) => {
    const s = sources[c.source];
    return link(
      `${s.title}, ${clock(c.start)} to ${clock(c.end)}`,
      yt ? `${s.url}&t=${Math.floor(c.start)}s` : `${base}${s.index}#t=${c.start},${c.end}`,
    );
  };
  cuts.forEach((c, i) =>
    steps.append(
      h(
        "li",
        { style: { "--c": col[c.source] } },
        h(
          "button.step",
          { type: "button", onclick: () => jump(i) },
          h("i"),
          h("b", c.title),
          h("time", clock(c.at)),
        ),
      ),
    ),
  );
  function details(i) {
    const c = cuts[i],
      s = sources[c.source],
      text = c.text.startsWith(c.title + ". ")
        ? c.text.slice(c.title.length + 2)
        : c.text === c.title || c.text === s.title
          ? ""
          : c.text;
    return h(
      "div.now",
      h("strong.sr", c.title),
      src(c),
      s.channel && h("small", `by ${s.channel}`),
      text && (c.spoken ? h("details", h("summary", "What is said here"), h("p", text)) : h("p", text)),
      s.chapter && link("The publisher's chapter list", s.chapter, "ref"),
      s.notebook && link("The Python notebook", s.notebook, "ref"),
      s.date && h("small", `From ${s.date.slice(0, 4)}. Tools may have changed since.`),
      c.spoken &&
        (c.acoustic
          ? h("small", "The captions have few full stops. Listen to how it starts and ends.")
          : c.pauses?.some((p) => p > 0) && h("small", "Cut at a pause.")),
    );
  }
  function mark(i) {
    if (i === pos) return;
    pos = i;
    const old = steps.querySelector(".now");
    // Who is reading there keeps their place in the list when the lesson goes on.
    if (old?.contains(document.activeElement)) old.parentElement.firstChild.focus({ preventScroll: true });
    old?.remove();
    [...steps.children].forEach((li, k) => li.firstChild.setAttribute("aria-current", String(k === i)));
    steps.children[i].append(details(i));
    const li = steps.children[i];
    if (steps.scrollHeight > steps.clientHeight)
      steps.scrollTo({
        top: li.offsetTop - steps.firstChild.offsetTop - 60,
        behavior: calm.matches ? "auto" : "smooth",
      });
    prev.disabled = i === 0;
    next.disabled = i === n - 1;
    which.textContent = `Step ${i + 1} of ${n}`;
  }
  const frugal = !yt && r.mode === "open" && wantsLess(); // who wants little data gets the light film from the start
  const video = yt
      ? null
      : h("video", {
          playsInline: true,
          preload: "metadata",
          src: frugal && r.light ? base + "light" : store.film,
          "aria-label": r.topic,
        }),
    screen = h("div#screen");
  let wanted = 0; // where a YouTube lesson stands while its player is not running
  const at = () =>
    !yt
      ? video.currentTime
      : playing && player?.getCurrentTime
        ? cuts[pos].at + Math.min(len(pos), Math.max(0, player.getCurrentTime() - cuts[pos].start))
        : wanted;
  const place = () => {
    const t = at();
    time.update(t);
    now.textContent = t > duration - 0.5 ? long(duration) : clock(t);
  };
  // ---- the cut between two of YouTube's players ----
  // YouTube's rules shape it: only one plays at a time, none starts where nobody sees it, and nothing lies in front of one.
  // With room beside the steps the next one lifts off the tape, waits there in plain sight, loaded and resting on its first
  // picture, and at the cut it takes the stage and plays at once. Elsewhere a card with the next step's name fills the time
  // YouTube needs. Safari wants a press in every single player before it may start, so there one player does it all.
  const turns = yt && !!state.config.engine && !navigator.vendor.startsWith("Apple"),
    EARLY = 14, // seconds before the cut
    wings = h("div.wings", { "aria-hidden": "true" }, h("p", h("b", "Next"), h("span")));
  let side = null, // the box of the player you see
    spare = null, // the other one: { yt, box, ready, out: it waits beside the steps }
    lined = -1, // the step that lies ready in it
    begun = false, // the first part has come without a cut
    arrive = null, // who waits for the player you see to really play
    shown = null; // and who waits for it to show its next picture
  /** The last step of what plays without a cut from here on. */
  const until = (i) => {
    let k = i;
    while (k + 1 < n && cuts[k + 1].source === cuts[i].source && Math.abs(cuts[k].end - cuts[k + 1].start) < 0.001) k++;
    return k;
  };
  const part = (i, into = 0) => ({
    videoId: sources[cuts[i].source].video,
    startSeconds: Math.min(cuts[i].end - 0.001, cuts[i].start + into),
    endSeconds: cuts[until(i)].end + 2, // only a net: a video that reaches its end shows other videos, or an advert
  });
  const css = ({ x, y, k }) => `translate(${x}px, ${y}px) scale(${k})`,
    /** Where a step lies on the tape, and the place beside the steps, both as seen from the stage. */
    piece = (i) => {
      const a = screen.getBoundingClientRect(),
        b = time.line.querySelector(".strip").children[i].getBoundingClientRect(),
        k = b.height / a.height;
      return { x: b.left + b.width / 2 - a.left - (a.width * k) / 2, y: b.top - a.top, k };
    },
    spot = () => {
      const a = screen.getBoundingClientRect(),
        b = wings.parentNode.getBoundingClientRect(),
        k = Math.min(1, b.width / a.width, 400 / a.width);
      return { x: b.left - a.left, y: b.bottom - a.top - a.height * k, k };
    },
    /** YouTube's smallest player is 200 pixels high, so the steps have to be 356 wide. */
    roomy = () => !calm.matches && !document.fullscreenElement && innerWidth > 980 && wings.parentNode.clientWidth >= 356;
  function line() {
    const i = last + 1;
    if (!spare?.ready || i >= n) return;
    if (lined !== i) {
      if (spare.out) withdraw();
      lined = i;
      spare.yt.cueVideoById(part(i)); // its title and picture, nothing plays
    }
    if (!spare.out && cuts[last].end - player.getCurrentTime() < EARLY && document.visibilityState === "visible" && roomy()) offer(i);
  }
  function offer(i) {
    const me = spare,
      to = spot();
    me.out = true;
    me.rested = false;
    wings.firstChild.lastChild.textContent = cuts[i].title;
    wings.style.setProperty("--h", `${Math.round(screen.clientHeight * to.k)}px`);
    wings.classList.add("open");
    screen.classList.add("open");
    me.box.classList.remove("back");
    me.box.style.transform = css(to);
    const up = me.box.animate([{ transform: css(piece(i)), opacity: 0 }, { opacity: 1, offset: 0.25 }, { transform: css(to), opacity: 1 }], { duration: 640, easing: "cubic-bezier(.2,.9,.25,1)" });
    up.finished.then(
      () => {
        if (spare !== me || !me.out) return;
        me.yt.mute();
        me.yt.playVideo(); // rest() stops it at its first picture
      },
      () => {},
    );
  }
  /** It was offered for another step, or the room for it is gone. */
  function withdraw() {
    if (!spare?.out) return;
    spare.out = false;
    spare.yt.pauseVideo();
    spare.box.style.transform = "";
    spare.box.classList.add("back");
    wings.classList.remove("open");
    screen.classList.remove("open");
    lined = -1;
  }
  /** The window has changed while it waits. */
  const placed = () => {
    if (!spare?.out) return;
    if (!roomy()) return withdraw();
    const to = spot();
    wings.style.setProperty("--h", `${Math.round(screen.clientHeight * to.k)}px`);
    spare.box.style.transform = css(to);
  };
  if (turns) {
    addEventListener("resize", placed);
    document.addEventListener("fullscreenchange", placed);
    cleanup.push(() => {
      removeEventListener("resize", placed);
      document.removeEventListener("fullscreenchange", placed);
    });
  }
  /** It rests as soon as its first picture is there. While an advert plays, YouTube never says that it plays: then it rests too,
      and the advert comes when the player is on the stage. */
  const rest = (now) => {
    clearTimeout(rest.late);
    if (!spare.out) return;
    if (now === 1) {
      if (spare.rested) return jump(last + 1); // somebody has pressed play in it
      spare.rested = true;
      spare.yt.pauseVideo();
    } else if (now === -1 || now === 3) rest.late = setTimeout(() => spare?.out && spare.yt.getPlayerState() !== 1 && spare.yt.pauseVideo(), 900);
  };
  /** The sound goes over from one player to the other, as loud as it was. */
  function fade(from, to) {
    if (from.isMuted?.()) {
      to.mute?.();
      return void from.pauseVideo?.();
    }
    const loud = from.getVolume?.() ?? 100,
      t0 = performance.now();
    to.setVolume?.(0);
    to.unMute?.();
    const t = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / 360);
      from.setVolume?.(loud * Math.max(0, 1 - 3 * k));
      to.setVolume?.(loud * k);
      if (k < 1) return;
      clearInterval(t);
      from.pauseVideo?.();
      from.setVolume?.(loud);
    }, 40);
  }
  /** i comes, gone goes. */
  function handOver(i, into, opt, gone) {
    const old = { yt: player, box: side, ready: true },
      laid = !!spare?.ready && lined === i && !into, // the next player has this part
      ready_ = laid && spare.out;
    if (side.contains(document.fullscreenElement)) return void player.loadVideoById(opt); // YouTube's own full screen shows only this player
    for (const x of screen.querySelectorAll(".card_")) x.remove();
    arrive = null;
    if (!ready_) withdraw();
    const fresh = turns && spare?.ready ? spare : null;
    sound.play("cloth", { gain: 0.3 });
    if (fresh) {
      player = fresh.yt;
      side = fresh.box;
      spare = old;
      lined = -1;
      player.setPlaybackRate?.(rate);
    }
    if (ready_) {
      fresh.out = false;
      arrive = () => (arrive = null); // it is about to play: the button keeps saying Pause
      player.playVideo();
      fade(old.yt, player);
      const from = css(spot()),
        away = css(piece(gone));
      side.style.transform = "";
      side.style.zIndex = 2;
      wings.classList.remove("open");
      const go = [
        side.animate([{ transform: from }, { transform: "none" }], { duration: 620, easing: "cubic-bezier(.3,1.14,.4,1)" }),
        old.box.animate([{ transform: "none", opacity: 1 }, { opacity: 1, offset: 0.7 }, { transform: away, opacity: 0 }], { duration: 560, easing: "cubic-bezier(.5,0,.2,1)", fill: "forwards" }),
      ];
      return void Promise.allSettled(go.map((a) => a.finished)).then(() => {
        if (spare === old) old.box.classList.add("back");
        fresh.box.style.zIndex = "";
        if (!spare?.out) screen.classList.remove("open");
        go[1].cancel();
      });
    }
    // The card lies under the players, so nothing ever lies in front of one. The old one uncovers it, more than half of the
    // next one comes in beside it, and that one covers it as soon as it plays.
    const s = sources[cuts[i].source],
      me = side,
      W = screen.clientWidth,
      slide = (el, a, b, ms, easing = "cubic-bezier(.5,0,.15,1)") =>
        el.animate([{ transform: `translateX(${a * W}px)` }, { transform: `translateX(${b * W}px)` }], { duration: calm.matches ? 0 : ms, easing, fill: "forwards" }),
      card = h("div.card_", { style: { "--c": col[cuts[i].source] } }, h("b", String(i + 1)), h("strong", cuts[i].title), s.channel && h("small", `by ${s.channel}`)),
      start = () => {
        if (laid || (!fresh && !into)) player.playVideo();
        else player.loadVideoById(opt);
        if (fresh) fade(old.yt, player);
      };
    screen.prepend(card);
    const turn_ = (handOver.n = (handOver.n || 0) + 1),
      here = () => mine === turn && turn_ === handOver.n;
    arrive = () => {};
    old.yt.pauseVideo?.();
    me.classList.remove("back");
    const out = slide(old.box, 0, -1, fresh ? 340 : 260),
      come = fresh
        ? Promise.resolve(slide(me, 1, 0.42, 340))
        : out.finished.then(() => {
            player.cueVideoById(opt); // out of sight it changes its picture
            return Promise.race([new Promise((go) => (shown = go)), new Promise((go) => setTimeout(go, 700))]).then(() => slide(me, 1, 0.42, 420, "cubic-bezier(.2,.8,.2,1)"));
          });
    come
      .then((a) => a.finished)
      .then(() => {
        if (!here()) return;
        start();
        says();
        return Promise.race([new Promise((go) => (arrive = go)), new Promise((go) => setTimeout(go, 1700))]);
      })
      .then(() => {
        if (!here()) return;
        arrive = null;
        return slide(me, 0.42, 0, 380).finished;
      })
      .then(() => {
        if (!here()) return;
        card.remove();
        for (const a of me.getAnimations()) a.cancel();
        if (fresh && spare === old) {
          old.box.classList.add("back");
          for (const a of old.box.getAnimations()) a.cancel();
        }
      })
      .catch(() => {});
  }
  function jump(i, go_ = true, into = 0) {
    if (i < 0 || i >= n) return;
    const gone = pos;
    mark(i);
    err.textContent = "";
    const c = cuts[i];
    wanted = c.at + into;
    if (!yt) {
      video.currentTime = c.at + into;
      if (go_) roll();
      return place();
    }
    if (!ready) {
      place();
      return;
    } // nothing goes to YouTube before you press its button
    // parts that follow each other in one original play as one; nothing you didn't choose is loaded behind your back
    const opt = part(i, into),
      b = screen.getBoundingClientRect();
    first = i;
    last = until(i);
    playing = false;
    if (
      go_ &&
      document.visibilityState === "visible" &&
      Math.min(innerHeight, b.bottom) - Math.max(0, b.top) > b.height / 2
    ) {
      const waits = spare?.out && lined === i && !into;
      if (!state.config.engine || !begun) {
        begun = true;
        err.textContent = "Loading the next part from YouTube…";
        player.loadVideoById(opt);
      } else if (!waits && player.getVideoData?.()?.video_id === opt.videoId) {
        // another place in the same video needs no other player
        player.seekTo(opt.startSeconds, true);
        player.playVideo();
      } else handOver(i, into, opt, gone);
    } else {
      withdraw();
      player.cueVideoById(opt);
      err.textContent = "Press play in YouTube to start this step.";
    }
    place();
  }

  // the controls
  const which = h("span.which"),
    now = h("time", "0:00"),
    prev = plain("Back", () => jump(pos - 1), { "aria-label": "Previous step" }),
    next = plain("Next", () => jump(pos + 1), { "aria-label": "Next step" }),
    roll = () =>
      video.play().catch((e) => e.name === "NotAllowedError" && (err.textContent = "Press play to go on.")),
    playB = cut(
      "Play",
      () => {
        if (!yt) return video.paused ? roll() : video.pause();
        if (!ready) return void (screen.dataset.asked || load(true));
        playing ? player.pauseVideo() : player.playVideo();
      },
      { id: "play" },
    );
  let speed,
    cc,
    full,
    mute,
    less,
    rate = 1;
  const deck = h(
    "div.deck",
    (!yt || state.config.engine) && playB,
    prev,
    next,
    h("span.times", now, " of " + long(duration)),
    which,
    err,
  );
  // ---- the same film for less data ----
  let changing = false; // from one film to the other
  /** Goes on in another file at the same place. */
  function change(name) {
    const t = video.currentTime,
      on = !video.paused,
      k = video.playbackRate;
    changing = true;
    // The picture that stands there stays until the other film shows its own.
    if (video.videoWidth && video.readyState > 1) {
      const last = h("canvas.last", { width: video.videoWidth, height: video.videoHeight, "aria-hidden": "true" }),
        gone = () => last.remove();
      last.getContext("2d").drawImage(video, 0, 0);
      video.after(last);
      video.addEventListener("seeked", gone, { once: true });
      setTimeout(gone, 6000);
    }
    video.src = base + name;
    video.addEventListener(
      "loadedmetadata",
      () => {
        video.currentTime = Math.max(0.01, Math.min(t, video.duration - 0.05));
        video.playbackRate = k;
        changing = false;
        if (on) roll();
      },
      { once: true },
    );
    pressed(name === "light");
  }
  const pressed = (on) => {
    less.textContent = on ? "Less data on" : "Less data";
    less.setAttribute("aria-pressed", String(on));
  };
  function whole() {
    wantsLess(false);
    err.textContent = "";
    change("lesson");
  }
  /** The light film is made when somebody first wants it. Until it is there this one plays on. */
  async function lighter(asked) {
    if (less.dataset.on) return;
    less.dataset.on = "1";
    if (asked) wantsLess(true);
    try {
      for (let n = 0; n < 60 && mine === turn; n++) {
        const made = await api(`/jobs/${r.id}/light`, {});
        if (mine !== turn) return;
        if (made.ready) {
          err.textContent = asked ? "" : "Your line is slow, so this is the lighter film now.";
          return change("light");
        }
        if (n === 0)
          err.textContent = asked
            ? "Making the lighter film. This one plays on until it is there."
            : "Your line is slow. A lighter film is being made.";
        await new Promise((ok) => setTimeout(ok, Math.min(5000, 1000 + n * 500)));
      }
      err.textContent = "";
    } catch (e) {
      if (mine === turn) err.textContent = asked ? e.message : "";
    } finally {
      delete less.dataset.on;
    }
  }
  /** In YouTube lessons the button in our own bar says what YouTube's player does. */
  const says = () => {
    if (!yt || !state.config.engine) return;
    const words = [...playB.childNodes].find((x) => x.nodeType === 3) ?? playB.querySelector("span") ?? playB;
    words.textContent = playing || arrive ? "Pause" : "Play";
  };
  if (yt && state.config.engine) {
    speed = plain(
      "1×",
      () => {
        const v = [1, 1.25, 1.5, 1.75, 2, 0.75];
        rate = v[(v.indexOf(rate) + 1) % v.length];
        player?.setPlaybackRate?.(rate);
        speed.textContent = rate + "×";
        speed.setAttribute("aria-label", `Playing speed ${rate}×`);
      },
      { "aria-label": "Playing speed 1×", className: "line speed" },
    );
    if (document.documentElement.requestFullscreen)
      full = plain("Full screen", () => (document.fullscreenElement ? document.exitFullscreen() : room.requestFullscreen()));
    deck.append(h("span.end", speed, full, share(r)));
  }
  if (!yt) {
    speed = plain(
      "1×",
      () => {
        const v = [1, 1.25, 1.5, 1.75, 2, 0.75],
          k = v[(v.indexOf(video.playbackRate) + 1) % v.length];
        video.playbackRate = k;
        speed.textContent = k + "×";
        speed.setAttribute("aria-label", `Playing speed ${k}×`);
      },
      { "aria-label": "Playing speed 1×", className: "line speed" },
    );
    cc = plain(
      "Captions off",
      () => {
        const t = video.textTracks[0],
          on = t.mode !== "showing";
        t.mode = on ? "showing" : "hidden";
        cc.textContent = on ? "Captions on" : "Captions off";
        cc.setAttribute("aria-pressed", String(on));
      },
      { "aria-pressed": "false" },
    );
    full = plain("Full screen", () =>
      document.fullscreenElement
        ? document.exitFullscreen()
        : room.requestFullscreen
          ? room.requestFullscreen()
          : video.webkitEnterFullscreen?.(),
    );
    mute = plain("Mute", () => (video.muted = !video.muted), {
      "aria-pressed": "false",
      className: "line mute",
    });
    if (r.mode === "open" && !state.config?.free) {
      less = plain("Less data", () => (video.src.endsWith("/light") ? whole() : lighter(true)));
      pressed(frugal && !!r.light);
      // Two stops within a minute, and the line is too thin for the whole film.
      let stops = [];
      video.addEventListener("waiting", () => {
        if (video.seeking || video.currentTime < 0.5 || changing || video.src.endsWith("/light")) return;
        const t = performance.now();
        stops = [...stops.filter((s) => t - s < 60000), t];
        if (stops.length > 1) lighter(false);
      });
      if (frugal && !r.light) lighter(false);
    }
    video.onvolumechange = () => {
      mute.textContent = video.muted ? "Muted" : "Mute";
      mute.setAttribute("aria-pressed", String(video.muted));
    };
    deck.append(
      h(
        "span.end",
        speed,
        mute,
        cc,
        less,
        full,
        link("Download video", store.saveFilm, "button"),
        Object.assign(link("Download captions", store.saveCaptions, "get"), { download: r.topic + ".vtt" }),
      ),
    );
    const track = h("track", { kind: "captions", label: "Captions", src: store.captions });
    video.append(track);
    if (r.result.transition !== "clean")
      cleanup.push(
        makeWay({ video, track, cuts, duration, col, story: r.result.story && store.story }),
      );
    video.ontimeupdate = () => {
      mark(
        Math.max(
          0,
          cuts.findLastIndex((c) => c.at <= video.currentTime + 0.015),
        ),
      );
      place();
    };
    video.onclick = () => (video.paused ? roll() : video.pause());
    let raf = 0;
    const run = () => {
      place();
      raf = video.paused || document.hidden ? 0 : requestAnimationFrame(run);
    };
    video.onplay = () => {
      playB.textContent = "Pause";
      cancelAnimationFrame(raf);
      run();
    };
    video.onpause = () => {
      playB.textContent = video.ended ? "Play again" : "Play";
    };
    video.onseeked = place;
    let fell = false,
      broken = 0,
      hangs = 0;
    /** On the free site. A line that broke is asked once more, then the other host twice. After that the whole film comes from
        its pieces, which are always there. */
    function again() {
      const t = video.currentTime || cuts[Math.max(0, pos)].at,
        on = !video.paused || starts === r.id,
        goOn = (address) => {
          if (mine !== turn) return;
          video.src = address;
          guard();
          video.addEventListener(
            "loadedmetadata",
            () => {
              if (t > 0 && t < video.duration) video.currentTime = t;
              err.textContent = "";
            },
            { once: true },
          );
          if (on) roll();
        };
      if (++broken < 4) {
        if (broken > 1) err.textContent = "The connection broke. Trying again…";
        return void setTimeout(() => goOn(store.films[broken > 1 ? store.films.length - 1 : 0]), 200 * 2 ** (broken - 1));
      }
      fell = true;
      store
        .whole((far) => mine === turn && (err.textContent = `Loading the whole film, ${far}%`))
        .then((address) => {
          cleanup.push(() => URL.revokeObjectURL(address));
          goOn(address);
        })
        .catch((e) => mine === turn && (err.textContent = e.message));
    }
    video.addEventListener("playing", () => (broken = 0));
    if (store.whole) {
      // Some lines don't break, they hang, and a browser waits for minutes. Nothing for eight seconds counts as broken.
      for (const k of ["loadedmetadata", "playing", "progress", "pause"])
        video.addEventListener(k, () => (k === "progress" && !video.readyState ? 0 : clearTimeout(hangs)));
      video.addEventListener("waiting", guard);
      cleanup.push(() => clearTimeout(hangs));
      guard();
    }
    function guard() {
      clearTimeout(hangs);
      if (store.whole && !fell)
        hangs = setTimeout(() => {
          if (mine !== turn || (video.readyState && (video.paused || video.readyState > 2))) return;
          broken = Math.max(broken, 1); // whoever hangs is not asked again, the other host is
          again();
        }, 8000);
    }
    video.onerror = () => {
      if (video.src.endsWith("/light")) return whole();
      if (!fell && store.whole) return again();
      if (!fell && r.result.prebuilt) {
        fell = true;
        const at = video.currentTime || cuts[Math.max(0, pos)].at;
        video.src = base + "lesson?standard=true";
        video.addEventListener(
          "loadedmetadata",
          () => {
            if (at > 0 && at < video.duration) video.currentTime = at;
          },
          { once: true },
        );
        err.textContent = "Switched to the full-size video. Press play to go on.";
        return;
      }
      err.textContent = "This video can't be played here. Download it, or make the lesson again.";
    };
    cleanup.push(() => {
      cancelAnimationFrame(raf);
      video.pause();
      video.removeAttribute("src");
      video.load();
    });
  } else
    cleanup.push(() => {
      player?.destroy?.();
      spare?.yt?.destroy?.();
    });
  async function load(go_) {
    screen.dataset.asked = "1";
    const lost = screen.contains(document.activeElement);
    screen.replaceChildren(h("p", "Connecting to YouTube…"));
    tell("Connecting to YouTube");
    if (lost) {
      screen.tabIndex = -1;
      screen.focus({ preventScroll: true });
    }
    try {
      await loadYT();
      if (mine !== turn) return;
      const host = h("div#youtube-player");
      side = h("div.tv", host);
      screen.replaceChildren(side);
      player = new YT.Player(host, {
        height: "100%",
        width: "100%",
        playerVars: { origin: location.origin, playsinline: 1 },
        events: {
          onReady: () => {
            if (mine !== turn) return;
            ready = true;
            let due = 0;
            const t = setInterval(() => {
              if (!playing || !player?.getCurrentTime) return;
              if (turns) line();
              const own = player.getVideoData?.()?.video_id;
              if (own && own !== sources[cuts[first].source].video) return;
              const left = (cuts[last].end - player.getCurrentTime()) / rate;
              if (state.config.engine && left < 0.45 && left > -2 && !due)
                due = setTimeout(() => {
                  due = 0;
                  if (mine !== turn || !playing || (cuts[last].end - player.getCurrentTime()) / rate > 0.5) return;
                  if (last + 1 < n) jump(last + 1);
                  else over();
                }, Math.max(0, left - 0.08) * 1000);
              const s = player.getCurrentTime(); // you may click through to something else in there; the tape stays where the lesson is
              let i = first;
              while (i < last && s >= cuts[i + 1].start) i++;
              mark(i);
              place();
            }, 200);
            cleanup.push(() => clearInterval(t));
            const i = time.indexAt(wanted);
            jump(i, go_ === true, wanted - cuts[i].at);
          },
          onStateChange: changed,
          onAutoplayBlocked: blocked,
          onError: broken,
        },
      });
      setTimeout(() => {
        if (mine === turn && !ready)
          err.textContent = "YouTube doesn't answer. Open the original, or reload the page.";
      }, 12000);
      let slow = 0;
      /** What the player you see is doing. The other one is only being laid ready. */
      function changed(e) {
        if (mine !== turn || !ready) return;
        if (e.target !== player) return void (e.target === spare?.yt && rest(e.data));
        clearTimeout(slow);
        if (e.data === 5) setTimeout(() => shown?.(), 150);
        if (e.data === 1) {
          playing = true;
          err.textContent = "";
          arrive?.();
          if (turns && !spare) prepare();
        } else if (e.data === 2 && playing && !arrive) {
          wanted = at();
          playing = false;
          place();
        } else if (e.data === 3)
          slow = setTimeout(() => mine === turn && !playing && (err.textContent = "Waiting for YouTube…"), 1200);
        else if (e.data === 0 && playing) {
          playing = false;
          if (last + 1 < n) jump(last + 1);
          else over();
        }
        says();
      }
      function over() {
        playing = false;
        player.pauseVideo();
        mark(last);
        wanted = duration;
        place();
        says();
        err.textContent = "That's the whole lesson.";
      }
      function blocked(e) {
        if (e.target !== player) return;
        playing = false;
        arrive = null;
        says();
        err.textContent = "Press play to go on.";
      }
      function broken(e) {
        if (e.target !== player) return void (lined = -1);
        playing = false;
        says();
        err.textContent = `YouTube can't play this part (error ${e.data}). It may be private, restricted or gone. Go on with Next, or open the original.`;
        // A video that its owner has taken away or closed for other sites is left out by itself.
        const at = pos;
        if (state.config.engine && [100, 101, 150].includes(e.data) && last + 1 < n)
          setTimeout(() => mine === turn && pos === at && !playing && jump(last + 1), 1800);
      }
      function prepare() {
        const host = h("div"),
          box = h("div.tv.back", host);
        screen.append(box);
        spare = { box, ready: false };
        const me = spare;
        me.yt = new YT.Player(host, {
          height: "100%",
          width: "100%",
          playerVars: { origin: location.origin, playsinline: 1 },
          events: {
            onReady: () => {
              me.ready = true;
            },
            onStateChange: changed,
            onAutoplayBlocked: blocked,
            onError: broken,
          },
        });
      }
    } catch {
      screen.replaceChildren(
        h("p", "YouTube's player can't be loaded here. Open the originals from the steps instead."),
      );
    }
  }
  if (yt)
    screen.append(
      h(
        "div.ask",
        h("p", "This lesson plays in YouTube's own player. It loads when you press the button."),
        state.config.engine ? cut("Play the lesson", () => load(true)) : cut("Load the player", load),
      ),
    );

  const find = finder({
    cuts,
    col,
    video,
    lines: r.result.search_lines,
    time,
    steps,
    go: (t) => {
      if (matchMedia("(max-width: 980px)").matches)
        scrollTo({ top: 0, behavior: calm.matches ? "auto" : "smooth" });
      const i = time.indexAt(t);
      jump(i, true, t - cuts[i].at);
    },
  });
  cleanup.push(find.end);
  const keys = (e) => {
    if (e.target.closest("input, textarea, select, dialog, summary") || e.ctrlKey || e.metaKey || e.altKey)
      return;
    const k = e.key.toLowerCase(),
      on = {
        n: () => jump(pos + 1),
        p: () => jump(pos - 1),
        "/": () => (e.preventDefault(), find.focus()),
        ...(yt
          ? {}
          : {
              k: () => playB.click(),
              " ": () => !e.target.closest("button, a") && (e.preventDefault(), playB.click()),
              j: () => (video.currentTime -= 10),
              l: () => (video.currentTime += 10),
              f: () => full.click(),
              c: () => cc.click(),
              m: () => mute.click(),
            }),
      }[k];
    on?.();
  };
  document.addEventListener("keydown", keys);
  cleanup.push(() => document.removeEventListener("keydown", keys));

  const free = r.result.open && [...new Set(sources.flatMap((s) => s.teacher.split(", ")))];
  const credit = free
    ? h(
        "p.credit",
        `Taught by ${free.length > 1 ? free.slice(0, -1).join(", ") + " and " + free.at(-1) : free[0]}. Shortened and re-cut from their free lectures, `,
        link("CC BY-NC-SA 4.0", "https://creativecommons.org/licenses/by-nc-sa/4.0/"),
        ".",
      )
    : r.result.credit
      ? h(
          "p.credit",
          "By Charles R. Severance, from ",
          link("Python for Everybody", "https://www.py4e.com/lessons/loops"),
          ", ",
          link("CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"),
          ". Shortened and re-cut.",
        )
      : guide?.kind === "youtube"
        ? h(
            "p.credit",
            "Videos and chapter names by their makers on YouTube. Every step links to its original.",
          )
        : guide
        ? h(
            "p.credit",
            `Chapters by ${guide.publisher}. `,
            link(
              ["index", "path"].includes(guide.kind) ? "See the whole course" : "See the course and its code",
              guide.reference,
            ),
          )
        : null;
  const picture = h("div.picture", yt ? screen : video),
    facts = yt
      ? `${long(duration)} from ${count(used, "video")}`
      : all > duration + 1
        ? `${long(duration)}, cut from ${long(all)} in ${count(sources.length, "tutorial")}`
        : `${long(duration)} from ${count(used, "tutorial")}`;
  const room = h(
    "div.room",
    h("div.lead", h("h1", r.topic), h("p.facts", facts), credit, ...warnings.map((w) => h("p.warning", w))),
    picture,
    h("div.side", find.nodes, steps, yt && wings),
    time.line,
    deck,
  );
  if (!yt) {
    // full screen keeps the tape; it leaves with the pointer while the lesson runs
    let rest = 0;
    const wake = () => {
      room.classList.remove("idle");
      clearTimeout(rest);
      if (document.fullscreenElement)
        rest = setTimeout(() => !video.paused && room.classList.add("idle"), 2600);
    };
    for (const k of ["pointermove", "pointerdown", "keydown"]) room.addEventListener(k, wake);
    video.addEventListener("pause", wake);
    video.addEventListener("play", wake);
    room.addEventListener("fullscreenchange", () => {
      full.textContent = document.fullscreenElement ? "Leave full screen" : "Full screen";
      wake();
      requestAnimationFrame(place);
    });
    cleanup.push(() => {
      clearTimeout(rest);
      if (document.fullscreenElement) document.exitFullscreen();
    });
  }
  $("watch").replaceChildren(
    room,
    h(
      "div.after",
      ...bench(r, {
        build,
        col,
        jump: (i) => {
          scrollTo({ top: 0, behavior: calm.matches ? "auto" : "smooth" });
          jump(i);
        },
      }),
      h(
        "div.last",
        plain(state.config?.free ? "Take it off my list" : "Delete this lesson", () => remove(r.id, r.topic), {
          className: "line danger",
        }),
      ),
    ),
  );
  cleanup.push(fitPicture(room));
  // the edge of the window goes with the part you are looking at: dark beside the player, light beside the rest
  const below = new IntersectionObserver(
    ([e]) => document.documentElement.classList.toggle("lit", e.isIntersecting),
    { rootMargin: "-50% 0px -50% 0px" },
  );
  below.observe($("watch").lastElementChild);
  cleanup.push(() => {
    below.disconnect();
    document.documentElement.classList.remove("lit");
  });
  mark(0);
  requestAnimationFrame(place);
  if (starts === r.id) yt ? load(true) : roll();
  starts = null;
}
