// Finished lessons, wound up. Every roll is drawn from its own lesson, so no two look alike: rings are steps, colours are tutorials.
import { $, h, api, state, long, count, colours, cut, plain, sure, say, calm, plainly } from "./kit.js";
import { drawRoll, lively } from "./roll.js";
import { sound } from "../home/sound.js";
const known = new Map(), // what each finished lesson is made of
  shown = new Map(); // the rolls that stand on the shelf now
let turn = 0,
  go = {};
export const setupShelf = (hooks) => {
  go = hooks;
};
export const remember = (r) => {
  if (r?.state === "ready" && r.result?.cuts) known.set(r.id, summary(r));
  return known.get(r?.id);
};
export const forget = (id) => known.delete(id);
function summary(r) {
  const { cuts, sources, duration } = r.result,
    c = colours(cuts, sources.length);
  return {
    duration,
    used: new Set(cuts.map((x) => x.source)).size,
    pieces: cuts.map((x, i) => ({ c: c[x.source], len: (cuts[i + 1]?.at ?? duration) - x.at })),
  };
}
const until = (created) => {
  const d = new Date((created + 7 * 86400) * 1000),
    days = Math.ceil((d - Date.now()) / 86400000);
  return days <= 0
    ? "leaves the shelf today"
    : days === 1
      ? "here until tomorrow"
      : "here until " + d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
};

function roll(row) {
  const canvas = h("canvas", { "aria-hidden": "true" }),
    facts = h("small.facts"),
    name = h("b", row.topic),
    open = h(
      "button.open",
      { type: "button", onclick: () => go.openJob(row.id) },
      canvas,
      h("span.name", name, facts, h("small.until")),
    );
  const making = ["queued", "running", "stopping", "draft"].includes(row.state),
    bad = !making && row.state !== "ready",
    spin = { t: 0.5, e: [0, -10], l: 0 },
    aim = { t: 0.5, e: [0, -10], l: 0 };
  let data = null,
    raf = 0,
    part = 0;
  const paint = () =>
    canvas.clientWidth &&
    drawRoll(
      canvas,
      data
        ? { ...data, seconds: data.duration, turn: spin.t, lift: spin.l, eye: spin.e }
        : {
            pieces: [{ c: bad ? "#B9BDBA" : "#F5F6F3", len: 1 }],
            seconds: 90,
            wound: bad ? 0.35 : 0.12 + 0.8 * part,
            building: true,
            turn: spin.t,
            eye: spin.e,
            lift: spin.l,
          },
    );
  const step = () => {
      raf = 0;
      let d = 0;
      const near = (a, b) => {
        const x = (b - a) * 0.16;
        d = Math.max(d, Math.abs(x));
        return a + x;
      };
      spin.t = near(spin.t, aim.t);
      spin.l = near(spin.l, aim.l);
      spin.e = [near(spin.e[0], aim.e[0]), near(spin.e[1], aim.e[1])];
      paint();
      if (d > 0.002) raf = requestAnimationFrame(step);
    },
    wake = () => {
      raf ||= requestAnimationFrame(step);
    };
  open.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || calm.matches || !lively()) return;
    const b = canvas.getBoundingClientRect(),
      x = (e.clientX - b.left) / b.width - 0.5,
      y = (e.clientY - b.top) / b.height - 0.5;
    aim.e = [x * 7, -10 - y * 5];
    aim.t = 0.5 + x * 2.2;
    aim.l = 0.14;
    wake();
  });
  const rest = () => {
    aim.t = 0.5;
    aim.l = 0;
    aim.e = [0, -10];
    wake();
  };
  open.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "mouse" && data) sound.note(data.pieces.length + 2, 0.22);
  });
  open.addEventListener("pointerleave", rest);
  open.addEventListener("focus", () => {
    if (open.matches(":focus-visible") && !calm.matches && lively()) {
      aim.t = 1.4;
      aim.l = 0.14;
      wake();
    }
  });
  open.addEventListener("blur", rest);
  const tell = (msg) => {
    if (row.state === "ready") return;
    const [words, far] = plainly(msg);
    if (making) part = Math.max(part, far ?? 0);
    facts.textContent = making
      ? row.state === "draft"
        ? "Not finished: some files never arrived"
        : row.state === "stopping"
          ? "Stopping"
          : words
      : row.state === "cancelled"
        ? "Cancelled"
        : msg || "Didn't work";
  };
  tell(row.msg);
  open.querySelector(".until").textContent = state.config?.free ? "" : until(row.created);
  const li = h(
    "li.row" + (bad ? ".bad" : ""),
    open,
    plain(
      state.config?.free ? "Take off" : "Delete",
      async () => {
        if (
          !(await sure(
            ...(state.config?.free
              ? [`Take “${row.topic}” off your list?`, "Take it off", "You can find and watch it again any time."]
              : [`Delete “${row.topic}”?`, "Delete it", "The lesson and the files you gave it are removed for good."]),
          ))
        )
          return;
        li.classList.add("going");
        await api("/jobs/" + row.id, undefined, "DELETE");
        forget(row.id);
        sound.snip();
        await shelf();
      },
      {
        className: "line danger",
        "aria-label": state.config?.free ? `Take ${row.topic} off my list` : "Delete " + row.topic,
      },
    ),
  );
  li.fill = async () => {
    const mine = turn;
    if (row.state === "ready") {
      data = known.get(row.id) || remember(await api("/jobs/" + row.id).catch(() => null)) || null;
      if (mine !== turn) return;
      if (data)
        facts.textContent = `${long(data.duration)}, ${count(data.pieces.length, "step")} from ${count(data.used, "tutorial")}`;
    }
    paint();
  };
  li.paint = paint;
  li.state = row.state;
  li.news = (msg) => {
    tell(msg);
    if (making) paint();
  };
  return li;
}
export async function shelf() {
  const mine = ++turn,
    list = $("list"),
    rows = await api("/jobs");
  if (mine !== turn) return;
  say();
  // The row you were on can be gone, or made anew because its lesson is finished. Then you go on at the first one.
  const stood = list.contains(document.activeElement),
    stand = () => {
      if (stood && !list.contains(document.activeElement))
        (list.querySelector("button") || $("main")).focus({ preventScroll: true });
    };
  if (!rows.length) {
    shown.clear();
    const c = h("canvas", { "aria-hidden": "true" });
    list.replaceChildren(
      h(
        "li.empty",
        c,
        h(
          "div",
          h("h2", "No lessons yet."),
          h("p", "Ask what you want to learn. Your first lesson ends up here, wound on this."),
          cut(state.config?.free ? "Find a lesson" : "Make a lesson", () => go.compose()),
        ),
      ),
    );
    drawRoll(c, { pieces: [{ c: "#F5F6F3", len: 1 }], seconds: 0, wound: 0 });
    return stand();
  }
  // A roll that is still the same lesson in the same state stays where it is and only tells what is new.
  const fresh = [],
    items = rows.map((row) => {
      const there = shown.get(row.id);
      if (there?.state === row.state) {
        there.news(row.msg);
        return there;
      }
      const li = roll(row);
      shown.set(row.id, li);
      fresh.push(li);
      return li;
    });
  for (const id of [...shown.keys()]) if (!rows.some((r) => r.id === id)) shown.delete(id);
  for (const li of [...list.children]) if (!items.includes(li)) li.remove();
  items.forEach((li, i) => {
    if (list.children[i] !== li) list.insertBefore(li, list.children[i] ?? null);
  });
  stand();
  fresh.forEach((li, i) => li.style.setProperty("--i", Math.min(i, 12)));
  const queue = [...fresh],
    lane = async () => {
      while (queue.length && mine === turn) await queue.shift().fill();
    };
  await Promise.all([lane(), lane(), lane()]); // three at a time
  if (mine === turn && rows.some((r) => ["queued", "running", "stopping"].includes(r.state)))
    setTimeout(() => mine === turn && !$("shelf").hidden && shelf(), 2500);
}
export const leaveShelf = () => {
  turn++;
  shown.clear();
};
new ResizeObserver(() => {
  for (const li of $("list").children) li.paint?.();
}).observe($("list"));
