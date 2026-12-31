// What every screen shares: small helpers, the server, colours, the spliced strip, and questions that need a yes or a no.
export const $ = (id) => document.getElementById(id);

/** h("p#id.note", { onclick }, "text", child, ...)  builds an element. Text is always text, never markup. */
export function h(tag, props, ...kids) {
  const [, name, id, classes] = /^([\w-]*)(?:#([\w-]+))?((?:\.[\w-]+)*)$/.exec(tag),
    e = document.createElement(name || "div");
  if (id) e.id = id;
  if (classes) e.className = classes.slice(1).replaceAll(".", " ");
  if (props && (props.nodeType || Array.isArray(props) || typeof props !== "object")) {
    kids.unshift(props);
    props = null;
  }
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "style")
      for (const [p, x] of Object.entries(v))
        p.startsWith("--") ? e.style.setProperty(p, x) : (e.style[p] = x);
    else if (k in e && !k.startsWith("aria") && k !== "list" && k !== "role") e[k] = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kids.flat().filter((x) => x !== undefined && x !== null && x !== false));
  return e;
}
export const link = (text, href, cls) =>
  h("a" + (cls ? "." + cls : ""), { href, target: "_blank", rel: "noopener" }, text);
/** The app's main button: a piece of tape whose last bit is not joined yet. Pointing at it closes the splice. */
export const cut = (text, onclick, props = {}) =>
  h("button.cut", { type: "button", onclick, ...props }, text);
export const plain = (text, onclick, props = {}) =>
  h("button.line", { type: "button", onclick, ...props }, text);
export const clock = (t) => {
  t = Math.max(0, Math.floor(t + 1e-6));
  const m = Math.floor(t / 60);
  return m >= 60
    ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`
    : `${m}:${String(t % 60).padStart(2, "0")}`;
};
/** How long something is, to the nearest second. `clock` is for a moment, which only counts seconds that have passed. */
export const long = (t) => clock(Math.round(t));
export const count = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
export const calm = matchMedia("(prefers-reduced-motion: reduce)");

// ---- colours ----
import { colour, ink } from "./colours.js";
export { colour, ink };
/** Sources get their colour in the order the lesson first uses them, so the first piece is always the first colour. */
export function colours(cuts, n) {
  const order = [];
  for (const c of cuts) if (!order.includes(c.source)) order.push(c.source);
  for (let i = 0; i < n; i++) if (!order.includes(i)) order.push(i);
  return Array.from({ length: n }, (_, i) => colour(order.indexOf(i)));
}

// ---- the server ----
export const state = { config: null, logged: false };
export const on401 = { run: () => {} };
export async function api(path, body, method = body ? "POST" : "GET", signal) {
  const file = body instanceof File,
    account = state.config?.account;
  const options = {
    method,
    signal,
    headers: {
      "X-One": "1",
      ...(account ? { "X-Studio-Session": account.page } : {}),
      "Content-Type": file ? "video/mp4" : "application/json",
    },
    body: file ? body : JSON.stringify(body),
  };
  const tries = method === "GET" && !path.startsWith("/search") ? 4 : 1;
  let res;
  for (let i = 0; i < tries; i++) {
    try {
      res = await fetch(path, options);
      if (![502, 503, 504].includes(res.status) || i + 1 === tries) break;
      await res.body?.cancel();
    } catch (e) {
      if (signal?.aborted || i + 1 === tries)
        throw signal?.aborted
          ? e
          : Error(
              state.config?.free
                ? "No connection. Try again in a moment."
                : "No connection to the studio. Check that it is running, then try again.",
            );
    }
    await new Promise((r) => setTimeout(r, (200 + Math.random() * 280) * 2 ** i));
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    on401.run();
    throw Error("Your session has ended. Open the studio again.");
  }
  if (!res.ok)
    throw Object.assign(Error(data.detail || "That didn't work. Try again."), { status: res.status });
  if (Array.isArray(data) && res.headers.has("x-discovery")) data.discovery = res.headers.get("x-discovery");
  return data;
}
/** Where the files of a finished lesson are: with the studio, or on the free site (ops/free_site.py) simply lying there. */
export function files(r) {
  const free = state.config?.free,
    base = `/jobs/${r.id}/media/`;
  if (!free)
    return {
      base,
      film: base + "lesson",
      story: base + "story",
      captions: base + "captions",
      saveFilm: base + "lesson?download=true",
      saveCaptions: base + "captions?download=true",
    };
  // Two hosts with the same films, each stands in for the other. GitHub's goes first: some lines cut connections to the other
  // one. But it doesn't say that its files are films, and Safari is particular about that.
  const parts = `${free.films}/film/${r.film}.mp4`,
    other = free.more && r.name ? [`${free.more}/${r.name}.mp4`] : [],
    films = navigator.vendor.startsWith("Apple") ? [parts, ...other] : [...other, parts],
    beside = new URL(`../../lesson/${r.id}`, import.meta.url).href;
  return {
    base,
    film: films[0],
    films,
    story: beside + ".jpg",
    captions: beside + ".vtt",
    saveFilm: other[0] ?? `${parts}?save=${encodeURIComponent(r.topic)}`,
    saveCaptions: beside + ".vtt",
    /** The whole film from its pieces, for when the site's daily share of calls is used up. Returns an address in memory. */
    async whole(tell) {
      const parts = [],
        size = Number(r.film.split("-")[1]),
        n = Math.ceil(size / free.piece),
        queue = Array.from({ length: n }, (_, k) => k);
      let done = 0;
      const lane = async () => {
        while (queue.length) {
          const k = queue.shift();
          for (let tries = 0; !parts[k]; tries++)
            try {
              const p = await fetch(`${free.films}/piece/${r.film}/${k}`);
              if (!p.ok) throw p.status;
              parts[k] = await p.blob();
            } catch {
              if (tries > 4) throw Error("This film can't be reached right now. Try again in a minute.");
              await new Promise((ok) => setTimeout(ok, 250 * 2 ** tries));
            }
          tell(Math.round((100 * ++done) / n));
        }
      };
      await Promise.all([lane(), lane(), lane(), lane()]);
      return URL.createObjectURL(new Blob(parts, { type: "video/mp4" }));
    },
  };
}
/** The name of the screen, for tabs, bookmarks and the back button. */
export const title = (name) => (document.title = (name ? name + " - " : "") + "Twenty into One");
// ---- what the server says while it works, in plain words, and how far along that is ----
const WORDS = [
  [/^Checking (\d+) sources?/, (m) => [`Looking at ${count(+m[1], "tutorial")}`, 0.04]],
  [
    /^Checking source (\d+) of (\d+)/,
    (m) => [`Looking at tutorial ${m[1]} of ${m[2]}`, 0.04 + (0.12 * m[1]) / m[2]],
  ],
  [
    /^Reading captions or transcribing file (\d+) of (\d+)/,
    (m) => [`Listening to tutorial ${m[1]} of ${m[2]}`, 0.16 + (0.24 * m[1]) / m[2]],
  ],
  [/^Comparing passages from (\d+)/, (m) => [`Comparing what ${count(+m[1], "tutorial")} say`, 0.45]],
  [/^Checking speech/, () => ["Finding quiet places to cut", 0.5]],
  [
    /^Rendering chapter (\d+) of (\d+)/,
    (m) => [`Splicing step ${m[1]} of ${m[2]}`, 0.5 + (0.48 * m[1]) / m[2]],
  ],
  [/^Getting (\d+) passages/, () => ["Fetching the best passages", 0.05]],
  [
    /^Got passage (\d+) of (\d+) from (.+)/,
    (m) => [`Passage ${m[1]} of ${m[2]} is here, from ${m[3]}`, 0.06 + (0.5 * m[1]) / m[2]],
  ],
  [/^Listening for the pause/, () => ["Finding quiet places to cut", 0.58]],
  [/^Cutting step (\d+) of (\d+)/, (m) => [`Splicing step ${m[1]} of ${m[2]}`, 0.58 + (0.38 * m[1]) / m[2]]],
  [/^Checking the finished lesson/, () => ["Checking the finished video", 0.97]],
  [/^Loaded the verified|^Checking playback/, () => ["Checking the finished video", 0.97]],
  [/^Queued/, () => ["Waiting for its turn", 0.02]],
  [/^Starting|^Recovered|^Waiting for restart/, () => ["Starting", 0.02]],
];
export const plainly = (msg) => {
  for (const [re, f] of WORDS) {
    const m = re.exec(msg || "");
    if (m) return f(m);
  }
  return [msg || "Working", null];
};

/** Says something to people who can't see it appear. One place for the whole studio, so two things never talk at once. */
export function tell(text = "") {
  const e = $("tells");
  e.textContent = "";
  if (text) requestAnimationFrame(() => (e.textContent = text)); // the same words twice are news twice
}

/** One place for bad news. It stays until it is dealt with or the screen changes. */
export function say(text = "") {
  const e = $("error");
  e.replaceChildren(...(text ? [h("p", text), plain("Close", () => say())] : []));
  e.hidden = !text;
}
addEventListener("unhandledrejection", (e) => {
  if (e.reason?.name !== "AbortError") say(e.reason?.message || "Something went wrong. Try again.");
});

/** A question with a clear yes. Resolves to true or false. */
export function sure(question, yes, more) {
  return new Promise((done) => {
    const d = h(
      "dialog.label.sure",
      { "aria-label": question, "aria-describedby": more ? "sureMore" : null },
      h("h2", question),
      more && h("p#sureMore", more),
      h(
        "div.do",
        cut(yes, () => {
          d.returnValue = "yes";
          d.close("yes");
        }),
        plain("Keep it", () => d.close("no"), { autofocus: true }), // two presses of Enter never delete anything
      ),
    );
    d.addEventListener("close", () => {
      done(d.returnValue === "yes");
      d.remove();
    });
    d.addEventListener("click", (e) => e.target === d && d.close("no"));
    document.body.append(d);
    d.showModal();
  });
}

// ---- the strip: a lesson as one spliced tape, each piece as long as it plays ----
/** pieces: [{ title, c, len, still }]. pick(i, by) runs on pointing at or focusing a piece, open(i, event) on a click. A flat strip is only drawn: something else on top of it listens. */
export function strip(
  pieces,
  { pick, open, label = "The lesson, piece by piece", cls = "", flat = false } = {},
) {
  const box = h("ol.strip" + (cls ? "." + cls : ""), {
    "aria-label": label,
    style: { "--n": pieces.length },
  });
  pieces.forEach((p, i) => {
    const words = [
        p.still && h("i.still", { style: p.still }),
        h("span.words", h("b", p.title), h("small", long(p.len))),
      ],
      b = flat
        ? h("div.piece", words)
        : h(
            "button.piece",
            {
              type: "button",
              "aria-label": `${i + 1}. ${p.title}, ${long(p.len)}`,
              onclick: (e) => (open ? open(i, e) : pick?.(i, "click")),
              onfocus: () => pick?.(i, "focus"),
            },
            words,
          );
    if (!flat) b.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && pick?.(i, "point"));
    if (!flat)
      b.addEventListener("keydown", (e) => {
        const to =
          e.key === "ArrowRight" || e.key === "ArrowDown"
            ? i + 1
            : e.key === "ArrowLeft" || e.key === "ArrowUp"
              ? i - 1
              : e.key === "Home"
                ? 0
                : e.key === "End"
                  ? pieces.length - 1
                  : -1;
        const n = box.children[to]?.firstElementChild;
        if (n && to !== i) {
          e.preventDefault();
          n.focus();
        }
      });
    box.append(h("li", { style: { "--c": p.c, "--ink": ink(p.c), flexGrow: Math.max(p.len, 0.001) } }, b));
  });
  return box;
}
/** Move between two pictures of the same thing where the browser can; otherwise just change. A browser hands every press during
    the move to the page itself, so a press ends the move at once and then goes to the button it was meant for. */
export function morph(change) {
  // Safari's engine photographs both screens for this, and with a film on one of them its Windows build falls over. Nobody
  // had a real iPhone at hand to prove that the others don't, so there the screens simply change.
  const safari = navigator.vendor.startsWith("Apple");
  if (!document.startViewTransition || safari || calm.matches || document.hidden) return void change();
  const move = document.startViewTransition(change),
    skip = () => move.skipTransition(),
    pass = (e) => {
      if (e.target === document.documentElement)
        document.elementFromPoint(e.clientX, e.clientY)?.closest("button, a, summary, video")?.click();
    };
  addEventListener("pointerdown", skip, true);
  addEventListener("click", pass, true);
  move.ready.catch(() => {});
  move.finished.finally(() => {
    removeEventListener("pointerdown", skip, true);
    setTimeout(() => removeEventListener("click", pass, true), 500);
  });
}
