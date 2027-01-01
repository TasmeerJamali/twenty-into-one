// A new lesson. The question lies on a blank tape; if the studio already knows chapters that answer it, the answer lies right
// below as a spliced tape you can open. Otherwise you lay your own tutorials on the table and it cuts the lesson from those.
import {
  $,
  h,
  api,
  state,
  say,
  tell,
  link,
  cut,
  plain,
  clock,
  long,
  count,
  colour,
  ink,
  calm,
  strip,
} from "./kit.js";
import { sound } from "../home/sound.js";
import { browse } from "./browse.js";
import { lesson, wake } from "./engine.js";
import { poster } from "./tube.js";
let mode = null,
  items = [],
  turn = 0,
  timer = 0,
  asking = null,
  opening = false,
  lib = 0,
  go = {};
export const setupNew = (hooks) => {
  go = hooks;
  wire();
};

// ---- the answer ----
/** What to ask the studio's own index, or nothing when you are already working with your own words. Never goes to Google. */
function question() {
  if (
    (!state.config?.guides?.length && !state.config?.catalog_size && !state.config?.library) ||
    $("links").value.trim() ||
    $("outline").value.trim() ||
    items.some((s) => !s.url || s.captions.trim()) ||
    mode === "stored" ||
    mode === "upload"
  )
    return null;
  const topic = $("topic").value.trim();
  return {
    topic,
    videos:
      !items.length && $("topic").dataset.recording
        ? [$("topic").dataset.recording]
        : items.map((s) => new URL(s.url).searchParams.get("v")),
  };
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const pieces = (plan) => {
  const ids = [...new Set(plan.chapters.map((c) => c.video))];
  return plan.chapters.map((c) => ({
    title: c.title,
    c: colour(ids.indexOf(c.video)),
    len: c.end - c.start,
    still: plan.engine && { backgroundImage: `url(${poster(c.video)})`, backgroundSize: "cover" },
  }));
};
const length = (plan) => plan.chapters.reduce((s, c) => s + c.end - c.start, 0);

async function openPlan(plan, q, button) {
  if (opening || !same(question(), q)) return;
  opening = true;
  const was = button.textContent;
  button.disabled = true;
  button.textContent = "Opening…";
  try {
    if (plan.engine) {
      const job = await api("/youtube/open", { lesson: plan.engine });
      go.lift();
      if (same(question(), q)) go.openJob(job.id, job.lesson, clear, true);
      return;
    }
    const job =
      plan.kind === "youtube"
        ? await api("/youtube/open", { topic: q.topic, inline: true, receipt: plan.receipt })
        : await api("/guides/open", { ...q, inline: true, receipt: plan.receipt });
    if (same(question(), q)) go.openJob(job.id, job.lesson, clear);
  } catch (e) {
    say(e.message);
    if (plan.kind !== "youtube") ask(true);
  } finally {
    opening = false;
    button.disabled = false;
    button.textContent = was;
  }
}
function planView(plan, q) {
  const yt = plan.kind === "youtube",
    videos = new Set(plan.chapters.map((c) => c.video)).size,
    by = [...new Set(plan.chapters.map((c) => c.channel).filter(Boolean))],
    now = h("p.tells"),
    tape = strip(pieces(plan), { label: "Chapters in this lesson", pick: show });
  function show(i, by) {
    const c = plan.chapters[i];
    [...tape.children].forEach((li, k) => li.classList.toggle("on", k === i));
    if (by === "point") sound.note(i + 3, 0.16);
    now.replaceChildren(
      h("b", `${i + 1}. ${c.title}. `),
      `${clock(c.start)} to ${clock(c.end)} of `,
      yt
        ? link(c.note, `https://www.youtube.com/watch?v=${c.video}&t=${Math.floor(c.start)}s`)
        : c.note && c.note !== c.title
          ? `“${c.note}”`
          : "the original",
      `${yt && c.channel ? ` by ${c.channel}` : ""}${c.date ? ", " + c.date.slice(0, 4) : ""}.`,
    );
  }
  const box = h(
    "article.plan.guidePlan",
    h(
      "div.planHead",
      h(
        "div",
        h("h2", plan.title),
        h(
          "p",
          `${count(plan.chapters.length, plan.engine ? "step" : "chapter")} from ${count(videos, "video")} ${
            yt ? "on YouTube, by " + names(by) : "by " + plan.publisher
          }`,
        ),
      ),
      h(
        "button.cut.guideOpen",
        { type: "button", onclick: (e) => openPlan(plan, q, e.currentTarget) },
        `${plan.engine ? "Watch it" : "Open this lesson"}, ${long(length(plan))}`,
      ),
    ),
    tape,
    now,
    plan.engine && h("div.starts", { style: { backgroundImage: `url(${poster(plan.chapters[0].video)})` } }),
  );
  if (yt)
    box.append(
      h(
        "p.small",
        plan.engine
          ? `${
              plan.engine.given
                ? `Made from ${plan.looked[0] === 1 ? "the video" : `the ${plan.looked[0]} videos`} you pasted.`
                : plan.engine.ruled
                  ? "Picked without AI today, so this is one good tutorial instead of the best parts of many. Ask again tomorrow."
                  : plan.engine.visited
                    ? `Today's searches are used up, so this comes straight from teachers known for the topic: the best of ${count(plan.looked[0], "tutorial")}.`
                    : plan.engine.rare
                      ? "Few people have watched these videos, so look twice. There is little else on this."
                      : `The best of ${count(plan.looked[0], "tutorial")} and ${count(plan.looked[1], "chapter")}${plan.engine.plan > 4 ? ", only from videos many people have watched" : ""}.`
            } It plays in YouTube's own player, so there can be ads.`
          : `The steps most of ${count(plan.looked[0], "tutorial")} on YouTube agree on, picked by the chapter names their makers gave them. It plays in YouTube's own player, so there can be ads, and a pause between two videos.`,
      ),
    );
  if (plan.engine) box.append(h("p.small", terms()));
  if (plan.kind === "index")
    box.append(
      h(
        "p.small",
        "Picked by chapter titles. Have a look at the original for anything you need to set up first.",
      ),
    );
  show(0);
  return box;
}
// ---- the open library: free lectures, one lesson for everybody who asks the same ----
const names = (list) =>
  list.length < 3
    ? list.join(" and ")
    : list.length < 5
      ? list.slice(0, -1).join(", ") + " and " + list.at(-1)
      : `${list.slice(0, 3).join(", ")} and ${list.length - 3} more`;
const teachers = (s) => s.teacher.split(", ");
async function openLibrary(plan, q, button) {
  if (opening || !same(question(), q)) return;
  opening = true;
  const was = button.textContent;
  button.disabled = true;
  button.textContent = plan.ready ? "Opening…" : "Starting…";
  try {
    const job = await api("/open/lesson", { topic: q.topic, receipt: plan.receipt, inline: true });
    if (same(question(), q)) go.openJob(job.id, job.lesson, clear, plan.ready);
  } catch (e) {
    say(e.message);
    ask(true);
  } finally {
    opening = false;
    button.disabled = false;
    button.textContent = was;
  }
}
function openView(plan, q) {
  const ids = [...new Set(plan.steps.map((s) => s.video))],
    who = [...new Set(plan.steps.flatMap(teachers))],
    now = h("p.tells"),
    tape = strip(
      plan.steps.map((s) => ({ title: s.title, c: colour(ids.indexOf(s.video)), len: s.end - s.start })),
      { label: "Steps in this lesson", pick: show },
    );
  function show(i, by) {
    const s = plan.steps[i];
    [...tape.children].forEach((li, k) => li.classList.toggle("on", k === i));
    if (by === "point") sound.note(i + 3, 0.16);
    now.replaceChildren(
      h("b", `${i + 1}. ${s.title}. `),
      `${s.teacher}, ${clock(s.start)} to ${clock(s.end)} of `,
      link(s.lecture, s.page),
      `, ${s.course}.`,
    );
  }
  show(0);
  return h(
    "article.plan.openPlan",
    h(
      "div.planHead",
      h("div", h("h2", plan.title), h("p", `${count(plan.steps.length, "step")} with ${names(who)}`)),
      h(
        "button.cut.openOpen",
        {
          type: "button",
          disabled: !plan.possible,
          onclick: (e) => openLibrary(plan, q, e.currentTarget),
        },
        `${plan.ready ? "Watch it now" : "Make this lesson"}, ${long(plan.duration)}`,
      ),
    ),
    tape,
    now,
    h(
      "p.small",
      plan.read && `Read as “${plan.read}”. `,
      !plan.possible
        ? "This one isn't prepared in this studio yet."
        : plan.ready
          ? "Already made, it opens at once. "
          : `Ready in about ${long(Math.ceil(plan.seconds / 10) * 10)}. After that it opens at once for everybody. `,
      `The best ${plan.steps.length} of ${plan.looked} passages on this, from ${plan.hours} hours of free lectures by Harvard and MIT.`,
    ),
    closeBy(plan, "Ready now and close to it: "),
  );
}
/** Finished lessons near the question open at once, others are asked for. */
function closeBy(answer, lead) {
  if (!answer.near?.length) return "";
  return h(
    "p.near",
    lead,
    answer.near.map((n) =>
      plain(n.receipt ? `${n.title}, ${long(n.seconds)}` : n.title, (e) => {
        if (n.receipt) return watch(n, e.currentTarget);
        $("topic").value = n.title;
        ask(true);
      }),
    ),
  );
}
// ---- YouTube, for everything the free lectures don't teach ----
/** Asks YouTube only when somebody presses the button, because that sends the topic to Google. */
function tube(q, lead) {
  if (!state.config.search || !state.config.semantic || !q.topic || q.videos.length) return null;
  const box = h("div.tube"),
    look = cut("Look on YouTube", async () => {
      const id = turn;
      box.replaceChildren(h("p", "Looking through the tutorials on YouTube…"));
      tell("Looking through the tutorials on YouTube");
      let found, trouble;
      try {
        found = await api("/youtube/plan", { topic: q.topic });
      } catch (e) {
        trouble = e.message;
      }
      if (id !== turn || !same(q, question())) return;
      if (found?.found) {
        const view = planView(found, q);
        box.replaceChildren(view);
        view.querySelector(".guideOpen").focus({ preventScroll: true });
        tell(`Found on YouTube: ${found.title}.`);
        sound.press();
      } else {
        box.replaceChildren(
          h(
            "p",
            h("b", trouble ? "" : "No lesson came together. "),
            trouble || "Too few of the tutorials there have chapters on this.",
            " Pick two or three videos there yourself and paste their links. That makes the same kind of lesson and needs no search.",
          ),
          h(
            "div.do",
            link(
              "Look on YouTube",
              "https://www.youtube.com/results?search_query=" + encodeURIComponent(q.topic),
              "line",
            ),
            plain("Paste links", () => {
              setMode("youtube");
              requestAnimationFrame(() => {
                $("links").focus({ preventScroll: true });
                $("youtube").scrollIntoView({ block: "center", behavior: calm.matches ? "auto" : "smooth" });
              });
            }),
          ),
        );
        tell(box.firstChild.textContent);
        if (document.activeElement === document.body) box.querySelector("a").focus({ preventScroll: true });
      }
    });
  look.classList.add("tubeLook");
  box.append(h("p", lead), look, h("small", "This sends your topic to YouTube."));
  return box;
}
// ---- the free site: any question, answered by the engine ----
const terms = () =>
  h(
    "small",
    "This searches YouTube. With it you agree to ",
    link("YouTube's Terms of Service", "https://www.youtube.com/t/terms"),
    ". ",
    link("Google's Privacy Policy", "https://policies.google.com/privacy"),
    ".",
  );
/** How many videos somebody pasted links to. The engine makes one lesson out of them, and needs no search for that. */
const pasted = (text) => new Set([...text.matchAll(/(?:youtu\.be\/|youtube\.com\/(?:shorts|live|embed|v)\/|youtube\.com\/\S*?[?&]v=)([\w-]{11})/g)].map((m) => m[1])).size;
/** While you type, only what is finished is looked up. Enter or the button asks YouTube. */
function seek(q, id, now) {
  const box = $("answer"),
    own = pasted(q.topic),
    ready = () => (own ? Promise.resolve({ found: false }) : api("/open/plan", { topic: q.topic }).catch(() => ({ found: false })));
  if (now) return void make(q, id, ready());
  wake();
  timer = setTimeout(async () => {
    const mine = await ready();
    if (id !== turn || !same(q, question())) return;
    box.replaceChildren(
      h(
        "div.tube.starter",
        cut(own ? `One lesson from ${own === 1 ? "this video" : `these ${own} videos`}` : "Make it from YouTube", () => ask(true)),
        h("p", own ? "The best parts, in the order in which they make sense. This needs no search." : "Fifty tutorials searched, the best take on each step, one lesson. It takes about five seconds."),
        terms(),
      ),
      ...(mine.found ? [h("h2.quiet.also", "Or watch this one, it's ready"), openView(mine, q)] : []),
    );
  }, 260);
}
/** The tutorials as they come in. Those that are taken go into the lesson, the others go. */
async function make(q, id, ready) {
  const box = $("answer"),
    own = pasted(q.topic),
    line = h("p.none", h("b", own ? "Reading the chapters… " : "Searching YouTube… ")),
    wall = h("div.wall", { "aria-hidden": "true" });
  asking = new AbortController();
  const signal = asking.signal;
  box.replaceChildren(line, wall);
  tell("Searching YouTube");
  let last;
  try {
    last = await lesson(q.topic, {
      signal,
      on: (what) => {
        if (id !== turn || what.step !== "found" || !what.videos.length) return;
        line.replaceChildren(
          h("b", own ? `${count(what.videos.length, "video")} read. ` : `${count(what.videos.length, "tutorial")} found. `),
          "Choosing the best take on each step…",
        );
        wall.replaceChildren(
          ...what.videos
            .slice(0, 48)
            .map((v, k) => h("i", { "data-v": v.id, style: { backgroundImage: `url(${poster(v.id)})`, "--k": k } })),
        );
        tell(line.textContent);
      },
    });
  } catch {
    if (signal.aborted) return;
    last = { step: "trouble", say: "The connection to the engine broke." };
  }
  if (id !== turn || !same(q, question())) return;
  if (last.step === "lesson") return settle(last, q, id, wall);
  const at = last.next && new Date(last.next).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
    [head, ...more] = {
      none: own
        ? ["These can't be played here. ", "They are private, for adults only, or their makers don't allow other sites."]
        : ["Nothing there teaches this well. ", "Try it in other words, or a little less exact."],
      spent: [
        "Today's searches are used up. ",
        "YouTube gives a site like this one 100 a day, and the teachers it asks instead have nothing on this. Find two to five videos ",
        link("on YouTube", "https://www.youtube.com/results?search_query=" + encodeURIComponent(q.topic)),
        ` and paste their links here, that needs no search. Or ask again after ${at}.`,
      ],
      enough: ["That was a lot of new questions for one day. ", `You can ask new ones again at ${at}. Questions that somebody asked before still open at once.`],
    }[last.step] ?? [last.say || "That didn't work. ", ""];
  const mine = await ready;
  if (id !== turn) return;
  box.replaceChildren(
    h("p.none", h("b", head + " "), ...more),
    ...(last.step === "trouble" ? [h("div.tube", cut("Try again", () => ask(true)))] : []),
    ...(mine.found ? [h("h2.quiet.also", "This one is ready"), openView(mine, q)] : [closeBy(mine, "Maybe one of these: ")].filter(Boolean)),
  );
  tell(box.firstChild.textContent);
}
async function settle(made, q, id, wall) {
  const plan = {
      kind: "youtube",
      title: made.title,
      receipt: made.id,
      looked: made.looked,
      chapters: made.chapters.map((c) => ({ ...c, part: 1, date: "" })),
      engine: made,
    },
    taken = new Set(made.chapters.map((c) => c.video)),
    from = {};
  if (wall.children.length && !calm.matches) {
    for (const t of wall.children) t.classList.add(taken.has(t.dataset.v) ? "yes" : "no");
    await new Promise((go) => setTimeout(go, 520));
    if (id !== turn) return;
    for (const t of wall.children) if (taken.has(t.dataset.v)) from[t.dataset.v] = t.getBoundingClientRect();
  }
  const view = planView(plan, q),
    open = view.querySelector(".guideOpen");
  $("answer").replaceChildren(view);
  go.warm(made.chapters, view.querySelector(".starts"), () => open.click());
  tell(`Your lesson is ready: ${plan.title}. ${open.textContent}.`);
  open.focus({ preventScroll: true });
  sound.press();
  [...view.querySelectorAll(".strip .piece")].forEach((p, i) => {
    const a = from[plan.chapters[i].video];
    if (!a) return;
    const b = p.getBoundingClientRect();
    p.animate(
      [
        { transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / b.width}, ${a.height / b.height})`, opacity: 0.2 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 620, delay: i * 55, easing: "cubic-bezier(.2,.9,.25,1)", fill: "backwards" },
    );
  });
}
/** Finished videos that come with the studio: [kind, name, [tutorial, seconds] for every piece]. */
const HERE = [
  [
    "course",
    "Python loops",
    [
      [0, 66],
      [0, 114],
      [1, 99],
      [2, 136],
      [3, 107],
      [3, 76],
    ],
  ],
  ["orbit", "Animate a CSS orbit", [0, 1, 2, 3, 4].map((i) => [i, 8])],
  ["sample", "Build a Python thermostat agent", [0, 1, 2, 3, 4, 5, 3, 6, 7, 8].map((i) => [i, 12])],
];
const mini = (list) =>
  h(
    "span.mini",
    { "aria-hidden": "true" },
    list.map((x) => h("i", { style: { "--c": x.c, flexGrow: x.len } })),
  );
async function ideas(id) {
  if (state.config.library) {
    const made = await api("/open").catch(() => []);
    if (id !== turn) return;
    if (made.length) return shelfOf(made);
  }
  const c = state.config,
    here = HERE.filter(([kind]) => c[kind])
      .slice(0, 2)
      .map(([kind, name, list]) =>
        h(
          "button.idea." + kind,
          { type: "button", onclick: () => start(kind) },
          h("span.name", name),
          mini(list.map(([i, len]) => ({ c: colour(i), len }))),
          h("small", long(list.reduce((s, x) => s + x[1], 0))),
        ),
      );
  const list = [
      ...new Set(
        [c.guides?.[0], c.paths?.[0]?.topic, c.paths?.[2]?.topic, c.paths?.[8]?.topic].filter(Boolean),
      ),
    ].slice(0, 4),
    rows = list.map((topic) => {
      const b = h(
        "button.idea.guideTopic",
        {
          type: "button",
          onclick: () => {
            $("topic").value = topic;
            delete $("topic").dataset.recording;
            ask(true);
          },
        },
        h("span.name", topic),
        h("span.mini"),
      );
      return [topic, b];
    });
  if (!here.length && !rows.length) return $("answer").replaceChildren();
  $("answer").replaceChildren(
    h("h2.quiet", "Ready to open"),
    h(
      "div.ideas",
      here[0],
      rows.map((r) => r[1]),
      here[1],
    ),
  );
  for (const [topic, b] of rows)
    api("/guides", { topic, videos: [] })
      .then((plans) => {
        if (id !== turn || !plans[0]) return;
        const p = pieces(plans[0]);
        b.querySelector(".mini").append(...p.map((x) => h("i", { style: { "--c": x.c, flexGrow: x.len } })));
        b.append(h("small", long(length(plans[0]))));
      })
      .catch(() => {});
}
/** Opens a lesson that is already made. */
export async function watch(made, button) {
  if (button) button.disabled = true;
  try {
    const job = await api("/open/ready", { receipt: made.receipt });
    go.openJob(job.id, job.lesson, clear, true);
  } catch (e) {
    say(e.message);
  } finally {
    if (button) button.disabled = false;
  }
}
/** What was picked in the list: a finished lesson opens, a chapter list is asked for. */
function choose(entry) {
  if (entry.receipt) return watch(entry);
  mode = undefined;
  setMode(null);
  $("topic").value = entry.topic;
  if (entry.video) $("topic").dataset.recording = entry.video;
  ask(true);
}
/** Lessons that open at once. A handful from different corners, the rest one press away. */
function shelfOf(made) {
  const first = made.filter((m) => m.pick),
    some = (first.length > 5 ? first : made).slice(0, 8);
  $("answer").replaceChildren(
    h("h2.quiet", "Ready to watch"),
    h(
      "div.ideas",
      some.map((m) =>
        h(
          "button.idea.openIdea",
          {
            type: "button",
            onclick: (e) => watch(m, e.currentTarget),
          },
          h("span.name", m.title),
          mini(m.pieces.map(([i, len]) => ({ c: colour(i), len }))),
          h("small", long(m.seconds)),
        ),
      ),
    ),
    made.length > some.length
      ? h(
          "button.line.allReady",
          { type: "button", onclick: () => browse(choose) },
          `All ${made.length} ready lessons`,
        )
      : null,
  );
}
export function ask(now = false) {
  const id = ++turn;
  asking?.abort();
  clearTimeout(timer);
  if ($("compose").hidden) return;
  const box = $("answer"),
    q = question();
  $("exploreButton").hidden = !state.config?.catalog_size && !state.config?.library;
  if (state.config?.library) $("catalogCount").textContent = "ready lessons";
  else if (state.config?.catalog_size)
    $("catalogCount").textContent = `${state.config.catalog_size} recordings`;
  if (!mode && !$("topic").value.trim()) return void ideas(id);
  if (!q) return box.replaceChildren();
  if (!q.topic && !q.videos.length) return box.replaceChildren();
  if (q.topic.length < (state.config.engine ? 2 : 3)) return box.replaceChildren();
  if (state.config.engine && !q.videos.length) return seek(q, id, now);
  timer = setTimeout(
    async () => {
      asking = new AbortController();
      const signal = asking.signal;
      try {
        const free = state.config.library && q.topic && !q.videos.length;
        const [mine, plans] = await Promise.all([
          free ? api("/open/plan", { topic: q.topic }, "POST", signal) : { found: false },
          state.config.catalog_size || state.config.guides?.length ? api("/guides", q, "POST", signal) : [],
        ]);
        if (id !== turn || !same(q, question())) return;
        const views = [...(mine.found ? [openView(mine, q)] : []), ...plans.map((p) => planView(p, q))];
        if (views.length) {
          if (mine.found && plans.length)
            views.splice(1, 0, h("h2.quiet.also", "Also on YouTube, as chapters"));
          const more = tube(q, "Or see what YouTube has on it.");
          box.replaceChildren(...views, ...(more ? [more] : []));
          const open = box.querySelector(".openOpen, .guideOpen");
          tell(`Found: ${box.querySelector(".planHead h2").textContent}. ${open.textContent}.`);
          if (now) open.focus({ preventScroll: true });
        } else {
          box.replaceChildren(
            h(
              "p.none",
              h("b", free && !state.config.free ? "Nothing good enough on that yet. " : "No ready lesson on that yet. "),
              state.config.free
                ? `Try fewer words, or look through the ${state.config.free.lessons} that are here.`
                : free
                ? `None of the ${state.config.library.hours} hours of free lectures teach this well. Try fewer words, or use your own tutorials below.`
                : "Try fewer words, or use your own tutorials below.",
            ),
            ...[tube(q, "YouTube has tutorials on nearly everything. Let the app pick the steps they agree on.")].filter(
              Boolean,
            ),
            closeBy(mine, state.config.free ? "Maybe one of these: " : "Close to it: "),
          );
          tell(box.querySelector(".none").textContent);
        }
      } catch (e) {
        if (id === turn && !signal.aborted) {
          box.replaceChildren(
            h(
              "p.none",
              h("b", "The ready lessons can't be reached right now. "),
              state.config.free ? "Check your connection, then press Enter to try again." : "You can still use your own tutorials.",
            ),
          );
          tell(box.textContent);
        }
      }
    },
    now ? 0 : 260,
  );
}

// ---- your own tutorials ----
const TIME = String.raw`(?:\d+:)?\d{1,3}:\d{2}(?:[.,]\d+)?`,
  secs = (t) =>
    t
      .replace(",", ".")
      .split(":")
      .reduce((s, x) => s * 60 + Number(x), 0);
/** Which parts do these notes name? Only to draw them here; the server reads the notes itself. */
export function parts(text) {
  const out = [],
    lines = text.split(/\r?\n/);
  const range = new RegExp(`^\\s*(${TIME})\\s*(?:-->|–|-)\\s*(${TIME})\\s*(.*)$`),
    point = new RegExp(`^\\s*(${TIME})\\s+(.+)$`),
    starts = [];
  lines.forEach((l, i) => {
    let m;
    if ((m = range.exec(l))) {
      const a = secs(m[1]),
        b = secs(m[2]);
      if (b > a) out.push({ start: a, end: b, title: m[3].trim() || (lines[i + 1] || "").trim() });
    } else if ((m = point.exec(l))) starts.push([secs(m[1]), m[2].trim()]);
  });
  if (!out.length)
    for (let i = 0; i + 1 < starts.length; i++)
      if (starts[i + 1][0] > starts[i][0])
        out.push({ start: starts[i][0], end: starts[i + 1][0], title: starts[i][1] });
  return out;
}
const read = async (f) => {
  if (f.size > 512000) throw Error("That caption file is too large. Keep it under 512 KB.");
  return f.text();
};
function film(s, c) {
  // where the named parts lie in the original
  const list = parts(s.captions),
    end = Math.max(...list.map((p) => p.end), 1);
  return list.length
    ? h(
        "div.film",
        { "aria-hidden": "true", style: { "--c": c } },
        list.slice(0, 200).map((p) =>
          h("i", {
            title: p.title,
            style: {
              left: (p.start / end) * 100 + "%",
              width: Math.max(0.4, ((p.end - p.start) / end) * 100) + "%",
            },
          }),
        ),
      )
    : null;
}
function lay() {
  // put the chosen tutorials on the table
  const list = $("sources");
  $("laid").hidden = !items.length || mode === "stored";
  $("laidTitle").textContent = `${count(items.length, "tutorial")} on the table`;
  const had = list.contains(document.activeElement) && document.activeElement,
    [name, from, to] = had
      ? [had.getAttribute("aria-label"), had.selectionStart, had.selectionEnd]
      : [null, null, null];
  list.replaceChildren(
    ...items.map((s, i) => {
      const c = colour(i),
        state_ = h("small.tell"),
        slot = h("div.slot"),
        notes = h("textarea", {
          rows: 4,
          maxLength: 512000,
          value: s.captions,
          placeholder: s.file
            ? "Leave this empty to use the video's own captions, or its speech."
            : "0:12-0:45 What this part teaches",
          "aria-label": "Times and notes for " + s.title,
        });
      const tell = () => {
        const p = parts(s.captions),
          total = p.reduce((n, x) => n + x.end - x.start, 0);
        state_.textContent = p.length
          ? `${count(p.length, "part")}, ${long(total)}`
          : s.captions.trim()
            ? "No times found in these notes yet"
            : s.file
              ? `${Math.max(1, Math.round(s.file.size / 1048576))} MB, no captions yet`
              : s.problem || "Which parts should it use?";
        const f = film(s, c);
        slot.replaceChildren(...(f ? [f] : []));
      };
      const file = h("input", {
        type: "file",
        accept: ".srt,.vtt",
        "aria-label": "Caption file for " + s.title,
        onchange: async () => {
          if (file.files[0]) {
            s.captions = notes.value = await read(file.files[0]);
            tell();
            ask();
            ready();
          }
        },
      });
      notes.addEventListener("input", () => {
        s.captions = notes.value;
        tell();
        ready();
      });
      tell();
      s.open ??= !s.captions.trim(); // nothing to fill in once the notes are there, so twenty tutorials still fit on the table
      return h(
        "li.source",
        { style: { "--c": c, "--on": ink(c) } },
        h("span.no", { "aria-hidden": "true" }, String(i + 1)),
        h(
          "div.what",
          h(
            "div.row",
            s.url ? link(s.title, s.url) : h("b", s.title),
            state_,
            plain(
              "Remove",
              () => {
                items = items.filter((x) => x !== s);
                sound.snip(i);
                lay();
                ask();
              },
              { "aria-label": "Remove " + s.title },
            ),
          ),
          slot,
          h(
            "details.help",
            { open: s.open, ontoggle: (e) => (s.open = e.currentTarget.open) },
            h("summary", s.file ? "Captions" : "Times and notes"),
            notes,
            h("label.file", "Or a caption file", file),
          ),
        ),
      );
    }),
  );
  if (had) {
    const again = name && [...list.querySelectorAll("[aria-label]")].find((e) => e.ariaLabel === name);
    (again || list.querySelector("button") || $("add")).focus({ preventScroll: true });
    if (again && from !== null && from !== undefined) again.setSelectionRange?.(from, to);
  }
  ready();
}
function ready() {
  // say what is missing instead of failing later
  const m = $("missing"),
    some = items.some((s) => s.captions.trim());
  m.textContent = !items.length
    ? ""
    : !$("topic").value.trim()
      ? "First say what you want to learn, at the top."
      : mode === "youtube" && !some
        ? "Give at least one video its times and notes."
        : "";
}
export function setMode(next, keep = false) {
  say();
  if (mode === next) return;
  mode = next;
  lib++;
  $("matches").replaceChildren();
  $("matchStatus").textContent = "";
  $("compose").classList.toggle("yours", !!mode);
  if (!keep) items = [];
  for (const [id, m] of [
    ["yt", "youtube"],
    ["local", "upload"],
    ["stored", "stored"],
  ])
    $(id).setAttribute("aria-pressed", String(mode === m));
  for (const [id, m] of [
    ["youtube", "youtube"],
    ["upload", "upload"],
    ["catalog", "stored"],
  ])
    $(id).hidden = mode !== m;
  $("findLocal").disabled = mode !== "stored";
  $("submit").disabled = mode === "stored" || !mode;
  $("rights").required = $("rights").disabled = false;
  $("rights").required = mode === "youtube" || mode === "upload";
  $("files").value = "";
  $("links").value = "";
  $("hits").replaceChildren();
  $("joining").hidden = mode !== "upload";
  $("search").hidden = !state.config.search;
  $("hint").textContent = state.config.search
    ? "“Find videos on YouTube” sends your topic to Google, and for videos you add the studio asks YouTube for their chapters."
    : "";
  lay();
  ask();
}
async function door(next) {
  if (mode === next) return setMode(null);
  if (items.length) {
    const { sure } = await import("./kit.js");
    if (
      !(await sure(
        "Clear the table?",
        "Clear it",
        `The ${count(items.length, "tutorial")} you added here will be put away.`,
      ))
    )
      return;
  }
  setMode(next);
  sound.press();
  const t = $({ youtube: "youtube", upload: "upload", stored: "catalog" }[next]);
  requestAnimationFrame(() =>
    t.scrollIntoView({ block: "nearest", behavior: calm.matches ? "auto" : "smooth" }),
  );
}
function addLink(url, title, batch = items, note = "") {
  let u;
  try {
    u = new URL(url);
  } catch {
    throw Error("Use a complete YouTube link, starting with https.");
  }
  if (
    u.protocol !== "https:" ||
    !["youtu.be", "youtube.com", "www.youtube.com", "m.youtube.com"].includes(u.hostname) ||
    u.username ||
    u.password ||
    u.port
  )
    throw Error("Only https links to YouTube work here.");
  const id =
    u.hostname === "youtu.be"
      ? u.pathname.slice(1)
      : u.pathname === "/watch" && u.searchParams.getAll("v").length === 1
        ? u.searchParams.get("v")
        : u.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)$/)?.[1];
  if (!id || !/^[a-zA-Z0-9_-]{11}$/.test(id))
    throw Error("Use the link of one video, not of a list or a channel.");
  const canonical = "https://www.youtube.com/watch?v=" + id,
    there = batch.find((s) => s.url === canonical);
  if (there) {
    if (note && !there.captions.split("\n\n").includes(note))
      there.captions = [there.captions, note].filter(Boolean).join("\n\n");
  } else {
    if (batch.length >= state.config.capacity)
      throw Error(`One lesson takes up to ${state.config.capacity} tutorials.`);
    batch.push({ title: title || "YouTube video " + id, url: canonical, captions: note, id });
  }
}
/** Names, lengths and chapters of the videos on the table, as their makers wrote them. */
async function lookUp() {
  const bare = items.filter((s) => s.id && !s.asked);
  if (!bare.length || !state.config.search) return;
  for (const s of bare) {
    s.asked = true;
    s.problem = "Asking YouTube for its chapters…";
  }
  lay();
  let found = [],
    trouble = "";
  try {
    found = await api("/youtube/videos", { ids: bare.map((s) => s.id) });
  } catch (e) {
    trouble = e.message;
  }
  for (const s of bare) {
    const v = found.find((x) => x.id === s.id);
    s.problem = v ? v.problem : trouble;
    if (!v) continue;
    if (v.title) s.title = v.title;
    if (v.notes && !s.captions.trim()) {
      s.captions = s.chapters = v.notes;
      s.open = false;
    }
  }
  if (mode !== "youtube") return;
  lay();
  ask();
}
function addLinks() {
  const batch = items.map((s) => ({ ...s })),
    lines = $("links")
      .value.split("\n")
      .map((x) => x.trim())
      .filter(Boolean);
  if (!lines.length) return say("Paste at least one YouTube link.");
  if (lines.length > 500) return say("That's more than 500 lines. Add them in parts.");
  for (const [i, line] of lines.entries()) {
    const [url, ...tail] = line.split(/\s+/),
      m = tail.join(" ").match(/^([\d:.,]+)\s*(?:–|-->|-)\s*([\d:.,]+)\s+(.+)$/);
    if (tail.length && !m)
      return say(`Line ${i + 1}: after the link, write a part like 0:12-0:40 Install Python.`);
    try {
      addLink(url, null, batch, m ? `${m[1]} --> ${m[2]}\n${m[3]}` : "");
    } catch (e) {
      return say(`Line ${i + 1}: ${e.message}`);
    }
  }
  items = batch;
  $("links").value = "";
  lay();
  say();
  ask();
  lookUp();
  items.slice(-6).forEach((_, i) => sound.note(i + 5, 0.3, i * 0.06));
}
async function searchYouTube() {
  const hits = $("hits"),
    q = $("topic").value.trim();
  if (!q) return say("First say what you want to learn, at the top.");
  $("search").disabled = true;
  hits.replaceChildren(h("p", "Searching YouTube…"));
  tell("Searching YouTube");
  try {
    const found = await api("/search?q=" + encodeURIComponent(q));
    if (mode !== "youtube" || q !== $("topic").value.trim()) return;
    hits.replaceChildren(
      h(
        "p.small",
        found.length
          ? found.discovery === "cached"
            ? "From YouTube, found earlier"
            : "From YouTube"
          : "Nothing found. Try other words.",
      ),
      ...found.map((s) => {
        const b = plain(
          "Add",
          () => {
            try {
              if (b.ariaDisabled === "true") return;
              addLink(s.url, s.title);
              b.textContent = "Added";
              b.ariaDisabled = "true"; // not disabled: that would drop who pressed it back to the top of the page
              b.setAttribute("aria-label", "Added " + s.title);
              lay();
              ask();
              lookUp();
            } catch (e) {
              say(e.message);
            }
          },
          { "aria-label": "Add " + s.title },
        );
        return h("div.hit", h("div", link(s.title, s.url), h("small", s.channel)), b);
      }),
    );
    tell(found.length ? `${count(found.length, "video")} found on YouTube. The list is below.` : "Nothing found. Try other words.");
  } catch (e) {
    if (mode !== "youtube") return;
    if (![429, 502, 503].includes(e.status)) {
      hits.replaceChildren();
      throw e;
    }
    tell(e.message);
    hits.replaceChildren(
      h("p", e.message),
      h(
        "div.do",
        link(
          "Look on YouTube yourself",
          "https://www.youtube.com/results?search_query=" + encodeURIComponent(q),
          "line",
        ),
        !items.length &&
          !$("links").value.trim() &&
          plain("Look in your library", () => {
            setMode("stored");
            findMatches();
          }),
      ),
    );
  } finally {
    $("search").disabled = false;
  }
}
async function importFiles(files) {
  const videos = files.filter((f) => /\.mp4$/i.test(f.name)),
    cap = state.config.capacity;
  if (!videos.length) throw Error("Choose at least one MP4. Caption files can come along with it.");
  if (videos.length + items.length > cap) throw Error(`One lesson takes up to ${cap} tutorials.`);
  const big = videos.find((f) => f.size > 256 * 1048576);
  if (big) throw Error(`“${big.name}” is over 256 MB. Shorten it first.`);
  if ([...videos, ...items.map((x) => x.file)].reduce((n, f) => n + f.size, 0) > 1073741824)
    throw Error("Together these are over 1 GB. Use fewer or shorter videos.");
  for (const f of videos) {
    const title = f.name.slice(0, -4),
      cc = files.find((x) => x.name.replace(/\.(srt|vtt)$/i, "") === title && x !== f);
    items.push({ title, file: f, captions: cc ? await read(cc) : "" });
  }
  lay();
  ask();
  $("files").value = "";
  sound.press();
}
async function bulk() {
  const batch = [...$("bulk").files];
  let n = 0;
  if (batch.length > state.config.capacity)
    throw Error("That's more caption files than one lesson can hold.");
  for (const f of batch) {
    const id = f.name.replace(/\.(srt|vtt)$/i, ""),
      s = items.find((x) => x.url && new URL(x.url).searchParams.get("v") === id);
    if (s && !s.captions.trim()) {
      s.captions = await read(f);
      n++;
    }
  }
  lay();
  $("hint").textContent = `${n} of ${count(batch.length, "file")} matched a video that had no notes yet.`;
}

// ---- your library ----
async function findMatches() {
  const topic = $("topic").value.trim(),
    id = ++lib;
  $("matches").replaceChildren();
  say();
  if (!topic) return say("First say what you want to learn, at the top.");
  $("findLocal").disabled = true;
  $("matchStatus").textContent = "Looking through your lessons…";
  let groups;
  try {
    groups = await api("/library/search", { topic });
  } catch (e) {
    if (id === lib) {
      $("matchStatus").textContent = "";
      say(e.message);
    }
    return;
  } finally {
    if (id === lib) $("findLocal").disabled = false;
  }
  if (id !== lib || mode !== "stored") return;
  $("matchStatus").textContent = groups.length
    ? "Pick a group. The app checks every passage for sense and repeats before it cuts."
    : "Nothing about that in your library. Try other words, or add videos.";
  const names = { upload: "Your files", youtube: "Your YouTube notes", course: "Python for Everybody" };
  for (const g of groups) {
    const own = g.mode !== "course",
      picks = [],
      ok = h("input", { type: "checkbox" });
    const rows = g.matches.map((m, i) => {
      const box = own && h("input", { type: "checkbox", checked: true });
      if (own) picks.push([box, m.ref]);
      return h(
        (own ? "label" : "div") + ".match",
        { style: { "--c": colour(i) } },
        box,
        h("i"),
        h("div", h("b", m.title), h("small", m.excerpt)),
        h("time", clock(m.at)),
      );
    });
    $("matches").append(
      h(
        "section.matchSet",
        h("h3", names[g.mode]),
        rows,
        own
          ? h(
              "label.check",
              ok,
              h("span", "I am allowed to use these again. The new lesson keeps its own copy."),
            )
          : h(
              "p.small",
              "The app may use all four lectures by ",
              link("Charles R. Severance", "https://www.py4e.com/lessons/loops"),
              ", ",
              link("CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"),
              ".",
            ),
        cut(
          "Make the lesson",
          () => {
            if (id !== lib || topic !== $("topic").value.trim())
              return say("You changed the question. Look again first.");
            const refs = picks.filter(([b]) => b.checked).map(([, r]) => r);
            if (own && !refs.length) return say("Choose at least one passage.");
            if (own && !ok.checked) return say("Tick that you are allowed to use these.");
            start(g.mode, { refs, rights: ok.checked });
          },
          { className: "cut makeMatch" },
        ),
      ),
    );
  }
}

// ---- off it goes ----
export function clear() {
  $("builder").reset();
  delete $("topic").dataset.recording;
  mode = undefined;
  setMode(null);
}
export async function start(kind, chosen = null) {
  const ready_ = ["sample", "orbit", "course"].includes(kind),
    batch = ready_ ? [] : [...items];
  if (!ready_ && !chosen) {
    if (kind === "youtube" && $("links").value.trim())
      return say("Press “Add links” first, so they are on the table.");
    if (!batch.length) return say("Add at least one tutorial.");
    if (kind === "youtube" && !batch.some((s) => s.captions.trim()))
      return say("Give at least one video its times and notes.");
    const empty = batch.filter((s) => !s.captions.trim()).length;
    if (kind === "youtube" && empty) {
      const { sure } = await import("./kit.js");
      if (
        !(await sure(
          `Leave out ${count(empty, "video")} without notes?`,
          "Leave them out",
          "The app can't tell where they explain something.",
        ))
      )
        return;
    }
  }
  go.make(
    {
      mode: kind,
      instant: ready_,
      inline: ready_,
      transition: kind === "upload" ? $("join").value : "splice",
      topic: ready_ && !chosen ? "" : $("topic").value,
      outline: ready_ ? "" : $("outline").value,
      rights: chosen ? chosen.rights : $("rights").checked,
      references: chosen?.refs || [],
      items: batch.map(({ title, url, captions, chapters }) => ({
        title,
        url,
        captions,
        // Untouched chapters of the video's maker are read as chapters, anything else as notes.
        ...(chapters && chapters === captions ? { published: true } : {}),
      })),
    },
    batch,
    () => clear(),
  );
}
export function showNew(topic) {
  if (topic !== undefined) {
    clear();
    $("topic").value = topic;
    ask(true);
  } else {
    ask();
  }
}

function wire() {
  const t = $("topic");
  mode = undefined;
  setMode(null);
  $("auto").textContent = state.config.speech
    ? "No captions? The app uses the ones inside the video, or writes down what is said in English, on this computer. That works for videos up to 30 minutes."
    : "No captions? The app looks for some inside the video.";
  $("yt").onclick = () => door("youtube");
  $("local").onclick = () => door("upload");
  $("stored").onclick = () => door("stored");
  $("add").onclick = addLinks;
  $("search").onclick = searchYouTube;
  $("bulk").onchange = bulk;
  $("files").onchange = () => importFiles([...$("files").files]);
  t.addEventListener("input", () => {
    delete t.dataset.recording;
    $("hits").replaceChildren();
    $("matches").replaceChildren();
    $("matchStatus").textContent = "";
    lib++;
    $("findLocal").disabled = mode !== "stored";
    ask();
    ready();
  });
  t.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.isComposing || !question()) return;
    e.preventDefault();
    const open = $("answer").querySelectorAll(".guideOpen");
    open.length === 1 ? open[0].click() : ask(true);
  });
  for (const id of ["links", "outline"]) $(id).addEventListener("input", () => ask());
  $("sources").addEventListener("input", () => ask());
  $("links").addEventListener("paste", () =>
    setTimeout(() => {
      if (
        $("links")
          .value.trim()
          .split("\n")
          .every((l) => /^https:\/\/\S+$/.test(l.trim()))
      )
        addLinks();
    }),
  ); // plain links go straight onto the table
  const drop = $("drop");
  drop.addEventListener("dragover", (e) => {
    e.preventDefault();
    drop.classList.add("over");
  });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => {
    e.preventDefault();
    drop.classList.remove("over");
    importFiles([...e.dataTransfer.files]);
  });
  $("builder").addEventListener("submit", (e) => {
    e.preventDefault();
    if (mode === "stored") return findMatches();
    if (mode) start(mode);
  });
  $("ideas").hidden = !state.config.course;
  if (state.config.course)
    $("ideas").replaceChildren(
      ...["Python loops", "While loop", "Maximum value"].map((w) =>
        plain(w, () => {
          t.value = w;
          findMatches();
        }),
      ),
    );
  $("exploreButton").onclick = () => browse(choose);
}
