// The tape under the picture is the lesson's clock. Point at it to see what is there; hold and slide to look around while the
// lesson plays on; let go to jump. Arrow keys move a second, page keys fifteen. Words you search for are marked on it.
import { h, clock, long, count, strip, plain } from "./kit.js";
import { sound } from "../home/sound.js";
const LEAN = 0.5774;

export function timeline({ cuts, sources, duration, col, still, seek, playing }) {
  const n = cuts.length,
    len = (i) => (cuts[i + 1]?.at ?? duration) - cuts[i].at,
    last = Math.max(0, duration - Math.min(0.001, duration / 2));
  const clamp = (t) => Math.max(0, Math.min(last, t)),
    indexAt = (t) =>
      Math.max(
        0,
        cuts.findLastIndex((c) => c.at <= t + 1e-6),
      );
  const tape = strip(
    cuts.map((c, i) => ({ title: c.title, c: col[c.source], len: len(i), still: still(i) })),
    { cls: "timeline" + (n > 16 ? ".tight" : ""), flat: true },
  );
  const head = h("i.playhead"),
    ghost = h("i.playhead.ghost", { hidden: true }),
    found = h("div.found"),
    peek = h("div.peek", { hidden: true }, h("i"), h("b"), h("span"), h("small"));
  const range = h("input.slide", {
    type: "range",
    min: 0,
    max: last,
    step: "any",
    value: 0,
    "aria-label": "Lesson time",
  });
  const line = h(
    "div.line_",
    h("div.look", { "aria-hidden": "true" }, tape, found, ghost, head, peek),
    range,
  );
  let now = 0,
    held = null,
    over = -1,
    lit = -1,
    told = -1, // the step the slider last named
    wrote = 0, // the time it last held
    asked = true, // somebody moved it, so it answers
    hits = [];

  // Every piece leans, so a point high on the tape belongs further left than the same point low on it. All sums use the middle line.
  const slant = () => tape.clientHeight * LEAN;
  const xOf = (t) => {
    const i = indexAt(t),
      b = tape.children[i],
      s = slant();
    return (
      b.offsetLeft +
      s / 2 +
      Math.min(1, Math.max(0, (t - cuts[i].at) / Math.max(0.001, len(i)))) * (b.offsetWidth - s)
    );
  };
  function timeAt(e) {
    const box = tape.getBoundingClientRect(),
      s = slant(),
      y = Math.min(1, Math.max(0, (e.clientY - box.top) / box.height)),
      x = e.clientX - box.left + s * (y - 0.5) + tape.offsetLeft;
    for (let i = 0; i < n; i++) {
      const b = tape.children[i],
        from = b.offsetLeft + s / 2,
        wide = b.offsetWidth - s;
      if (x < from + wide + 2 || i === n - 1)
        return clamp(
          cuts[i].at +
            (x - from < 7 && wide > 30 ? 0 : Math.min(0.999, Math.max(0, (x - from) / wide))) * len(i),
        );
    }
  }
  const put = (el, x) => (el.style.transform = `translateX(${x.toFixed(2)}px)`);
  const lift = (i) => {
    if (over === i) return;
    tape.children[over]?.classList.remove("up");
    over = i;
    tape.children[i]?.classList.add("up");
    if (i >= 0 && !playing()) sound.note(i + 3, 0.16);
  };

  function look(t) {
    // what lies here, without touching what plays
    const i = indexAt(t),
      c = cuts[i],
      s = still(i),
      from = c.start + Math.min(c.end - c.start, Math.max(0, t - c.at));
    lift(i);
    const x = xOf(t);
    ghost.hidden = false;
    put(ghost, x);
    peek.hidden = false;
    peek.classList.toggle("bare", !s);
    if (s) Object.assign(peek.firstChild.style, s);
    peek.style.setProperty("--c", col[c.source]);
    peek.children[1].textContent = c.title;
    peek.children[2].textContent = clock(t);
    peek.children[3].textContent = `${clock(from)} in ${sources[c.source].title}`;
    const w = peek.offsetWidth;
    put(peek, Math.min(line.clientWidth - w - 2, Math.max(2, x - w / 2)));
    if (held !== null) {
      range.value = t;
      range.setAttribute("aria-valuetext", `${clock(t)}, ${c.title}`);
    }
  }
  const away = () => {
    ghost.hidden = peek.hidden = true;
    lift(-1);
    update(now);
  };
  const drop = () => {
    const id = held;
    held = null;
    if (id !== null && range.hasPointerCapture(id)) range.releasePointerCapture(id);
    away();
  };
  range.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button || held !== null) return;
    e.preventDefault();
    held = e.pointerId;
    range.focus({ preventScroll: true });
    range.setPointerCapture(held);
    look(timeAt(e));
  });
  range.addEventListener("pointermove", (e) => {
    if (e.pointerId === held || (held === null && e.pointerType === "mouse" && !e.buttons)) look(timeAt(e));
  });
  range.addEventListener("pointerup", (e) => {
    if (e.pointerId !== held) return;
    const t = timeAt(e);
    drop();
    asked = true;
    seek(t);
  });
  range.addEventListener("pointerleave", () => held === null && away());
  for (const k of ["pointercancel", "lostpointercapture"])
    range.addEventListener(k, (e) => held === e.pointerId && drop());
  range.addEventListener("blur", drop);
  range.addEventListener("focus", () => {
    asked = true;
    update(now);
  });
  range.addEventListener("keydown", (e) => {
    if (e.key === "Escape") return drop();
    const by = {
      ArrowLeft: -1,
      ArrowDown: -1,
      ArrowRight: 1,
      ArrowUp: 1,
      PageDown: -15,
      PageUp: 15,
      Home: -now,
      End: duration - now,
    }[e.key];
    if (by === undefined || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    drop();
    asked = true;
    seek(clamp(now + by));
  });
  range.addEventListener("input", () => {
    if (held !== null) return;
    asked = true;
    seek(clamp(now + (+range.value - wrote)));
  }); // screen readers move it without a pointer or a key

  function update(t) {
    if (!Number.isFinite(t)) return;
    now = Math.min(duration, Math.max(0, t));
    const i = indexAt(now);
    if (i !== lit) {
      tape.children[lit]?.classList.remove("on");
      tape.children[i].classList.add("on");
      lit = i;
    }
    put(head, xOf(now));
    // A slider somebody stands on is read out whenever it changes. So while the lesson plays it only speaks when it was moved
    // and when the next step begins, not every second.
    if (held === null && (asked || i !== told || document.activeElement !== range)) {
      wrote = clamp(now);
      range.value = wrote;
      const says = `${clock(now)} of ${long(duration)}, step ${i + 1}, ${cuts[i].title}`;
      if (range.getAttribute("aria-valuetext") !== says) range.setAttribute("aria-valuetext", says);
      told = i;
      asked = false;
    }
  }
  /** Show where something was found. Marks that would lie on top of each other are drawn once. */
  function mark(times) {
    hits = times;
    const seen = new Set();
    found.replaceChildren(
      ...times
        .map((t) => xOf(t))
        .filter((x) => !seen.has(Math.round(x / 3)) && seen.add(Math.round(x / 3)))
        .map((x) => h("i", { style: { transform: `translateX(${x.toFixed(1)}px)` } })),
    );
  }
  const stop = () => drop();
  window.addEventListener("blur", stop);
  const fit = new ResizeObserver(() => {
    // What the pointer shows belongs to the old width. It comes back with the pointer's next move.
    if (held === null && !peek.hidden) away();
    update(now);
    mark(hits);
  });
  fit.observe(tape);
  return {
    line,
    tape,
    update,
    indexAt,
    mark,
    end: () => {
      window.removeEventListener("blur", stop);
      fit.disconnect();
    },
  };
}

/** Find a moment by what is said. A lesson brings its spoken lines along (lines: [start, end, text]); older ones have to read
    their captions, but only once you search. A phrase may run on over several caption lines, but
    never over a cut or a long silence. Without captions, and for YouTube, it looks through the names and notes of the steps. */
export function finder({ cuts, col, video, lines, time, steps, go }) {
  const says = video ? "Search what is said" : "Search the notes",
    field = h("input", {
      type: "search",
      placeholder: says,
      "aria-label": says,
      autocomplete: "off",
      maxLength: 110,
      spellcheck: false,
    }),
    told = h("p.told", { role: "status" }),
    list = h("ol.hits", { hidden: true }),
    box = h("div.finder", field);
  const tidy = (s) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim(),
    track = video?.querySelector("track");
  let had = video ? "nothing" : "notes",
    rows = [],
    timer = 0,
    over = false;
  const keep = (list) => {
    rows = list
      .filter((r) => r[2])
      .map(([t, end, text]) => ({ i: time.indexAt(t), t, end, text, words: tidy(text) }));
    had = rows.length ? "captions" : "missing";
  };
  if (video && lines?.length) keep(lines);
  function collect() {
    if (over || had !== "loading") return;
    clearTimeout(timer);
    keep(
      [...(track.track.cues || [])].map((q) => [
        q.startTime,
        q.endTime,
        q
          .getCueAsHTML()
          .textContent.replace(/&#(?:x27|39);/gi, "'")
          .replaceAll("&quot;", '"')
          .trim(),
      ]),
    );
    draw();
  }
  const fail = () => {
    if (over || had !== "loading") return;
    clearTimeout(timer);
    had = "missing";
    draw();
  };
  function load() {
    had = "loading";
    timer = setTimeout(fail, 7000);
    track.addEventListener("load", collect, { once: true });
    track.addEventListener("error", fail, { once: true });
    if (track.track.mode === "disabled") track.track.mode = "hidden";
    if (track.readyState === 2) collect();
    else if (track.readyState === 3) fail();
  }
  function search(q) {
    const out = [],
      done = new Set();
    rows.forEach((row, j) => {
      let { text, words } = row,
        k = j;
      while (
        !words.includes(q) &&
        rows[k + 1]?.i === row.i &&
        rows[k + 1].t <= rows[k].end + 0.65 &&
        words.length - row.words.length < q.length
      ) {
        k++;
        words += " " + rows[k].words;
        text += " " + rows[k].text;
      }
      const at = words.indexOf(q);
      if (at < 0 || at >= row.words.length) return;
      done.add(row.i);
      out.push({ t: row.t, i: row.i, text });
    });
    cuts.forEach((c, i) => {
      if (done.has(i)) return;
      const name = tidy(c.title).includes(q);
      if (name || (had !== "captions" && tidy(c.text || "").includes(q)))
        out.push({ t: c.at, i, text: name ? c.title : c.text });
    });
    return out.sort((a, b) => a.t - b.t);
  }
  function draw() {
    if (over) return;
    const q = tidy(field.value);
    steps.hidden = !!q;
    list.hidden = !q;
    list.replaceChildren();
    if (!q) {
      told.textContent = "";
      return time.mark([]);
    }
    if (had === "nothing") load();
    if (had === "loading") return void (told.textContent = "Reading the captions…");
    const all = search(q);
    let shown = 0;
    time.mark(all.map((x) => x.t));
    told.textContent =
      (had === "missing" ? "The captions can't be read, so this only looks through the steps. " : "") +
      (all.length
        ? count(all.length, "moment")
        : video
          ? "Nobody says that here. Try another word."
          : "Not in the notes. Try another word.");
    const page = () => {
      for (const { t, i, text } of all.slice(shown, shown + 40)) {
        const at = text.toLowerCase().indexOf(q),
          words =
            at < 0
              ? [text]
              : [text.slice(0, at), h("mark", text.slice(at, at + q.length)), text.slice(at + q.length)];
        list.append(
          h(
            "li",
            { style: { "--c": col[cuts[i].source] } },
            h(
              "button.hit_",
              { type: "button", onclick: () => go(t) },
              h("time", clock(t)),
              h("i"),
              h("span", h("b", words), text !== cuts[i].title && h("small", cuts[i].title)),
            ),
          ),
        );
      }
      shown += 40;
      if (shown < all.length) {
        const more = h(
          "li",
          plain("More moments", () => {
            const before = more.previousElementSibling;
            more.remove();
            page();
            before.nextElementSibling.querySelector("button").focus();
          }),
        );
        list.append(more);
      }
    };
    page();
    list.scrollTop = 0;
  }
  field.addEventListener("input", draw);
  field.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && field.value) {
      e.preventDefault();
      field.value = "";
      draw();
    } else if (e.key === "Enter" && !e.isComposing) {
      e.preventDefault();
      list.querySelector("button")?.click();
    }
  });
  return {
    nodes: [box, told, list],
    focus: () => field.focus(),
    end: () => {
      over = true;
      clearTimeout(timer);
    },
  };
}
