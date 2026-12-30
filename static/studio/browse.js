// The ready lessons, stacked like tapes. Pointing at one slides it out of the pile.
import { $, h, api, state, colour, count, long } from "./kit.js";
import { sound } from "../home/sound.js";
let made = [];
let turn = 0,
  about = "", // the subject that was pressed
  timer = 0,
  asking = null,
  pick = () => {},
  wired = false;
const stop = () => {
  ++turn;
  clearTimeout(timer);
  asking?.abort();
};
// Every row is built once, the first time it is shown. The list gets them a screenful or two at a time, so that typing stays
// quick with hundreds of lessons.
const PAGE = 40;
const built = new Map(),
  words = new Map();
let listed = [],
  shown = 0;
function row(r, i) {
  let li = built.get(r);
  if (!li) {
    const b = h(
      "button.tape.chapterChoice",
      {
        type: "button",
        onclick: () => {
          $("explore").close();
          pick(r);
        },
      },
      h(
        "span.bands",
        { "aria-hidden": "true" },
        Array.from({ length: Math.min(6, r.receipt ? r.pieces.length : r.count) }, (_, k) =>
          h("i", { style: { "--c": colour(r.receipt ? r.pieces[k][0] : (state.config.paths.indexOf(r) + 1 || i) + k) } }),
        ),
      ),
      h(
        "span.name",
        h("b", r.title || r.topic),
        h("small", r.receipt ? r.teachers : r.subject + (r.date ? ", " + r.date.slice(0, 4) : "")),
      ),
      r.receipt
        ? h("span.many", h("b", long(r.seconds)))
        : h("span.many", h("b", String(r.chapters)), " " + (r.chapters === 1 ? "chapter" : "chapters")),
    );
    b.addEventListener(
      "pointerenter",
      (e) =>
        e.pointerType === "mouse" && sound.play("cloth", { gain: 0.16, rate: 1.5, from: 0.3, len: 0.18 }),
    );
    b.addEventListener("keydown", (e) => {
      const li = b.parentElement,
        to =
          e.key === "ArrowDown" ? li.nextElementSibling : e.key === "ArrowUp" ? li.previousElementSibling : null;
      if (to) {
        e.preventDefault();
        to.firstElementChild.focus();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        $("findChapter").focus();
      }
    });
    built.set(r, (li = h("li", b)));
  }
  li.style.setProperty("--i", i % PAGE);
  return li;
}
/** The next screenfuls, once the end of what is there comes near. */
function more() {
  const next = listed.slice(shown, shown + PAGE);
  $("chapterChoices").append(...next.map((r, i) => row(r, shown + i)));
  shown += next.length;
}
function show(rows, topic, waiting = false) {
  const list = $("chapterChoices");
  $("chapterHint").textContent = topic
    ? rows.length
      ? `${count(rows.length, "lesson")} for “${topic}”`
      : waiting
        ? "Looking…"
        : "Nothing by that name. Try a shorter word."
    : about
      ? `${count(rows.length, "lesson")} that open at once.`
    : made.length
      ? `${count(made.length, "lesson")} that open at once. ${state.config.free ? "Search, or pick a subject." : "Search, or ask for anything else on the page behind this."}`
      : `${count(rows.length, "lesson")} put together by hand. Search to find one in ${state.config.catalog_size} recordings.`;
  listed = rows;
  shown = Math.min(PAGE, rows.length);
  list.replaceChildren(...rows.slice(0, shown).map(row));
  list.scrollTop = 0;
}

// ---- what fits the search, best first ----
const split = (s) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .match(/[\p{L}\p{N}+#*]+/gu) || [];
const line = (s) => ` ${split(s).join(" ")} `;
function read(r) {
  let w = words.get(r);
  if (!w) {
    const title = line(r.title || r.topic),
      also = r.receipt ? line(`${r.names} | ${r.topic}`) : "",
      all = title + also + (r.receipt ? line(r.teachers) : "");
    words.set(r, (w = { title, also, all }));
  }
  return w;
}
/** 0 the title starts with the words, 1 they are whole words in it, 2 whole words in its other names or its topic (or in who
    teaches it), 3 words there begin with them. 4: they are only somewhere inside a word. */
function rank(r, asked) {
  const { title, also, all } = read(r),
    whole = (hay) => asked.every((w) => hay.includes(` ${w} `)),
    begin = (hay) => asked.every((w) => hay.includes(` ${w}`)),
    phrase = ` ${asked.join(" ")}`;
  if (title.startsWith(phrase + " ")) return 0;
  if (whole(title)) return 1;
  if (whole(title + also)) return 2;
  if (whole(all)) return 2.5;
  if (begin(title)) return title.startsWith(phrase) ? 3 : 3.1;
  if (begin(title + also)) return 3.2;
  if (begin(all)) return 3.3;
  return asked.every((w) => all.includes(w)) ? 4 : null;
}
function matches(groups, topic) {
  const asked = split(topic);
  if (!asked.length) return topic ? [] : groups.flat();
  // the ready lessons stand before the guides only where both fit equally well
  const found = groups
      .flat()
      .map((r) => [rank(r, asked), r])
      .filter(([at]) => at !== null)
      .sort((a, b) => a[0] - b[0]),
    // inside a word counts only when nothing else does: "git" is not in "digital"
    proper = found.some(([at]) => at < 4);
  return found.filter(([at]) => !proper || at < 4).map(([, r]) => r);
}
function find() {
  stop();
  const id = turn,
    topic = $("findChapter").value.trim(),
    mine = matches(
      about ? [made.filter((r) => r.subject === about)] : [made, topic || !made.length ? state.config.paths : []],
      topic,
    ),
    ask = topic.length >= 2 && !!state.config.catalog_size && !about;
  show(mine, topic, ask);
  if (!ask) return;
  timer = setTimeout(async () => {
    asking = new AbortController();
    try {
      const found = await api("/guides/browse", { topic }, "POST", asking.signal);
      if (id !== turn || !$("explore").open) return;
      // what is found further away goes to the end; what is already there stays where it is, with its focus
      listed = mine.concat(found);
      if (shown < PAGE) {
        const next = listed.slice(shown, PAGE);
        $("chapterChoices").append(...next.map((r, i) => row(r, shown + i)));
        shown += next.length;
      }
      $("chapterHint").textContent = listed.length
        ? `${count(listed.length, "lesson")} for “${topic}”`
        : "Nothing by that name. Try a shorter word.";
    } catch (e) {
      if (id !== turn || e.name === "AbortError") return;
      $("chapterHint").textContent = "The full list can't be reached right now. Try again in a moment.";
    }
  }, 210);
}
/** The subjects of what is ready, in the order of the shelf. Pressing the same one again shows everything. */
function subjects() {
  const many = new Map();
  for (const r of made) many.set(r.subject, (many.get(r.subject) || 0) + 1);
  const names = state.config.library?.subjects?.filter((s) => many.has(s)) || [],
    box = $("chapterSubjects");
  if (!names.includes(about)) about = "";
  box.hidden = names.length < 2;
  box.replaceChildren(
    ...names.map((name) =>
      h(
        "button.line",
        {
          type: "button",
          "aria-pressed": String(name === about),
          onclick: () => {
            about = about === name ? "" : name;
            for (const b of box.children) b.setAttribute("aria-pressed", String(b.firstChild.data === about));
            find();
            sound.play("cloth", { gain: 0.16, rate: 1.5, from: 0.3, len: 0.18 });
          },
        },
        name,
        h("small", String(many.get(name))),
      ),
    ),
  );
}
export async function browse(then) {
  if (state.config?.library) made = await api("/open").catch(() => made);
  built.clear(); // the list may have grown since it was last open
  words.clear();
  if (!state.config?.paths?.length && !made.length) return;
  pick = then;
  const d = $("explore"),
    s = $("findChapter");
  s.value = "";
  if (!wired) {
    wired = true;
    s.addEventListener("input", find);
    const list = $("chapterChoices");
    list.addEventListener("scroll", () => list.scrollHeight - list.scrollTop - list.clientHeight < 800 && more(), {
      passive: true,
    });
    list.addEventListener("focusin", (e) => {
      if ([...list.children].indexOf(e.target.parentElement) >= shown - 5) more();
    });
    s.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "Enter") {
        e.preventDefault();
        $("chapterChoices").querySelector("button")?.focus();
      }
    });
    $("dismissExplore").onclick = () => d.close();
    d.addEventListener("close", stop);
    d.addEventListener("click", (e) => e.target === d && d.close());
  }
  about = "";
  subjects();
  d.showModal();
  s.focus();
  find();
  sound.cloth(0.5, 1);
}
