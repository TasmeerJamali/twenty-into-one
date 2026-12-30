// Below the player: what the lesson is made of, and changing it. Every tutorial lies there at its own length with the used parts lit.
import { h, api, say, link, cut, plain, long, count, colours, colour, ink, strip, calm } from "./kit.js";
import { sound } from "../home/sound.js";
const exact = (t) => {
  const m = Math.floor(t / 60),
    s = (t - m * 60).toFixed(3).replace(/\.?0+$/, "");
  return `${m}:${s.split(".")[0].padStart(2, "0")}${s.includes(".") ? "." + s.split(".")[1] : ""}`;
};
const seconds = (v) => {
  const p = String(v).trim().replace(",", ".").split(":");
  if (!p.length || p.length > 3 || p.some((x) => x === "" || !/^\d+(\.\d+)?$/.test(x))) return NaN;
  return p.reduce((s, x) => s * 60 + Number(x), 0);
};
const part = (title, note, body, open = false) =>
  h("details.part", { open }, h("summary", h("span", title), h("small", note)), h("div.inside", body));

export function bench(r, { build, col, jump, only } = {}) {
  const { sources = [], cuts = [], selector, guide, render, processing_seconds: took } = r.result || {},
    yt = r.mode === "youtube",
    free = r.mode === "open",
    base = `/jobs/${r.id}/media/`;
  col ||= colours(cuts, sources.length);
  const out = [];
  if (!only && cuts.length)
    out.push(
      part(
        "Where it comes from",
        `${count(sources.length, yt ? "video" : "tutorial")}, ${count(cuts.length, "part")} used`,
        [
          origins(),
          h("p.small", why()),
          render?.encoder &&
            h(
              "p.small",
              `${render.verified_copy ? "This is a checked copy of a finished video." : `Put together by the ${render.encoder === "nvenc" ? "graphics card" : "processor"} in ${took.toFixed(1)} s.`}`,
            ),
        ],
        true,
      ),
    );
  // Everybody watches the same finished film, so there is nothing to change here.
  if (free) return out;
  if ((!only || only === "edit") && cuts.length)
    out.push(part("Change the cut", "Move, trim, rename or leave out parts", editor()));
  if (!only || only === "again") {
    out.push(part("Make another lesson from these", "Same tutorials, another question", again()));
    if (!["sample", "orbit", "course"].includes(r.mode)) out.push(notes());
  }
  return out;

  function why() {
    if (free)
      return `The best ${cuts.length} of ${r.result.open.looked} passages on this in ${r.result.open.hours} hours of free lectures. An open language model read them all once and marked what can stand alone. The links lead to the full lectures.`;
    if (guide?.kind === "youtube")
      return "The app looked at what YouTube finds on your topic, kept the steps most of those tutorials agree on, and picked them by the chapter names their makers wrote. It has not heard what is said in them.";
    if (["index", "path"].includes(guide?.kind))
      return "The Coding Train wrote these chapter titles and times. The app chose which ones belong in your lesson.";
    if (selector === "guide")
      return "The app follows its own notes and the publisher's times. Check the original if a recording has changed.";
    if (selector === "manual") return "You chose these parts and their order.";
    return selector === "semantic"
      ? "The app compared words, meaning and teaching steps. What repeats or hardly fits is left out."
      : "The app compared words and teaching steps. What repeats or hardly fits is left out.";
  }
  function origins() {
    return h(
      "ol.origins",
      sources.map((s, i) => {
        const mine = cuts.map((c, k) => [c, k]).filter(([c]) => c.source === i),
          full = s.duration || Math.max(...mine.map(([c]) => c.end), 1),
          used = mine.reduce((n, [c]) => n + c.end - c.start, 0);
        return h(
          "li.origin" + (mine.length ? "" : ".unused"),
          {
            style: {
              "--c": col[i],
              "--len": Math.sqrt(full / Math.max(...sources.map((x) => x.duration || 0), full)),
            },
          },
          h(
            "div.row",
            link(s.title, yt || free ? s.url : base + s.index),
            free && h("small.by", `${s.teacher}, ${s.course}, ${s.licence}`),
            h(
              "small",
              mine.length
                ? `${count(mine.length, "part")}, ${long(used)}${s.duration ? " of " + long(s.duration) : ""}`
                : "Not used: nothing the others don't say better",
            ),
          ),
          h(
            "div.film",
            mine.map(([c, k]) =>
              h("button", {
                type: "button",
                title: c.title,
                "aria-label": `Play step ${k + 1}, ${c.title}`,
                style: {
                  left: (c.start / full) * 100 + "%",
                  width: Math.max(0.6, ((c.end - c.start) / full) * 100) + "%",
                },
                onclick: () => jump?.(k),
              }),
            ),
          ),
        );
      }),
    );
  }

  function editor() {
    const edits = cuts.map((c) => ({
        source: sources[c.source].index,
        title: c.title,
        start: c.start,
        end: c.end,
      })),
      rows = h("ol.edits"),
      top = h("div.preview"),
      foot = h("p.small", { role: "status" }),
      of = (id) => sources.findIndex((s) => s.index === id),
      hue = (c) => col[of(c.source)] || colour(0);
    let sample = null;
    const total = () => edits.reduce((n, c) => n + Math.max(0, c.end - c.start), 0);
    function tell() {
      top.replaceChildren(
        edits.length
          ? strip(
              edits.map((c) => ({
                title: c.title || "Untitled",
                c: hue(c),
                len: Math.max(0.1, c.end - c.start),
              })),
              {
                label: "The new cut",
                open: (i) => {
                  const row = rows.children[i];
                  row.scrollIntoView({ block: "center", behavior: calm.matches ? "auto" : "smooth" });
                  row.querySelector(".title").focus({ preventScroll: true });
                },
              },
            )
          : h("p", "No parts left. Add one."),
      );
      foot.textContent = `${count(edits.length, "part")}, ${long(total())}`;
    }
    function hear(c, b) {
      if (sample) {
        sample.pause();
        const same = sample.owner === b;
        sample = null;
        if (same) return;
      }
      sample = Object.assign(new Audio(`${base}${c.source}#t=${c.start},${c.end}`), { owner: b });
      b.textContent = "Stop";
      sample.onpause = sample.onerror = () => (b.textContent = "Hear it");
      sample.play().catch(() => (b.textContent = "Hear it"));
    }
    function drawRows(focus) {
      rows.replaceChildren(
        ...edits.map((c, i) => {
          const s = () => sources[of(c.source)],
            full = () => s()?.duration || Math.max(c.end * 1.15, 60),
            li = h("li.edit", { style: { "--c": hue(c), "--on": ink(hue(c)) } }),
            box = h("i.window"),
            film = h("div.film", box),
            fields = {};
          const place = () => {
              box.style.left = (c.start / full()) * 100 + "%";
              box.style.width = Math.max(0.5, ((c.end - c.start) / full()) * 100) + "%";
            },
            set = (key, v) => {
              c[key] = Math.round(Math.max(0, Math.min(v, s()?.duration ?? 1e6)) * 1000) / 1000;
              fields[key].value = exact(c[key]);
              fields[key].removeAttribute("aria-invalid");
              place();
              tell();
            };
          for (const key of ["start", "end"]) {
            const f = (fields[key] = h("input.time", {
              type: "text",
              inputMode: "decimal",
              value: exact(c[key]),
              "aria-label": `${key === "start" ? "Start" : "End"} of part ${i + 1}`,
              onchange: () => {
                const v = seconds(f.value);
                if (Number.isNaN(v)) {
                  f.setAttribute("aria-invalid", "true");
                  return say(`“${f.value}” isn't a time. Write it like 1:45 or 1:45.3.`);
                }
                say();
                set(key, v);
              },
            }));
            const grip = h("b." + key, { "aria-hidden": "true" });
            grip.addEventListener("pointerdown", (e) => {
              e.preventDefault();
              grip.setPointerCapture(e.pointerId);
              const w = film.getBoundingClientRect(),
                move = (m) => {
                  const v = ((m.clientX - w.left) / w.width) * full();
                  set(key, key === "start" ? Math.min(v, c.end - 0.5) : Math.max(v, c.start + 0.5));
                },
                end = () => {
                  grip.removeEventListener("pointermove", move);
                  sound.snip(i, 0.4);
                };
              grip.addEventListener("pointermove", move);
              grip.addEventListener("pointerup", end, { once: true });
              grip.addEventListener("pointercancel", end, { once: true });
            });
            box.append(grip);
          }
          const go = (to) => {
            if (to < 0 || to >= edits.length || to === i) return;
            edits.splice(i, 1);
            edits.splice(to, 0, c);
            sound.press();
            drawRows(to);
          };
          const title = h("input.title", {
              type: "text",
              value: c.title,
              maxLength: 100,
              "aria-label": `Name of part ${i + 1}`,
              oninput: () => {
                c.title = title.value;
                tell();
              },
            }),
            from = h(
              "select",
              {
                "aria-label": `Tutorial for part ${i + 1}`,
                onchange: () => {
                  c.source = +from.value;
                  li.style.setProperty("--c", hue(c));
                  li.style.setProperty("--on", ink(hue(c)));
                  place();
                  tell();
                },
              },
              sources.map((x) => h("option", { value: x.index }, x.title)),
            );
          from.value = c.source;
          const grab = h(
            "button.grab",
            { type: "button", "aria-label": `Move part ${i + 1}. Use the arrow keys.` },
            String(i + 1),
          );
          grab.addEventListener("keydown", (e) => {
            const d = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
            if (d) {
              e.preventDefault();
              go(i + d);
            }
          });
          grab.addEventListener("pointerdown", (e) => {
            e.preventDefault();
            grab.setPointerCapture(e.pointerId);
            const y0 = e.clientY,
              mid = [...rows.children].map((x) => {
                const b = x.getBoundingClientRect();
                return b.top + b.height / 2;
              });
            let to = i;
            li.classList.add("held");
            const move = (m) => {
                li.style.transform = `translateY(${m.clientY - y0}px)`;
                const y = mid[i] + m.clientY - y0;
                to = mid.reduce((a, v, k) => (Math.abs(v - y) < Math.abs(mid[a] - y) ? k : a), i);
              },
              drop = () => {
                grab.removeEventListener("pointermove", move);
                li.classList.remove("held");
                li.style.transform = "";
                go(to);
              };
            grab.addEventListener("pointermove", move);
            grab.addEventListener("pointerup", drop, { once: true });
            grab.addEventListener("pointercancel", drop, { once: true });
          });
          const ear = !yt && plain("Hear it", () => hear(c, ear));
          li.append(
            grab,
            h("div.about", title, from),
            h("div.times", fields.start, h("span", "to"), fields.end),
            film,
            h(
              "div.do",
              ear,
              plain(
                "Leave it out",
                () => {
                  edits.splice(i, 1);
                  sound.snip(i);
                  drawRows(Math.min(i, edits.length - 1));
                },
                { "aria-label": `Leave out part ${i + 1}` },
              ),
            ),
          );
          place();
          return li;
        }),
      );
      tell();
      if (focus >= 0) rows.children[focus]?.querySelector(".grab").focus({ preventScroll: true });
    }
    drawRows();
    const join = h(
      "select",
      { "aria-label": "Between two tutorials" },
      h("option", { value: "splice" }, "Slide from one to the next"),
      h("option", { value: "clean" }, "Cut straight"),
    );
    join.value = r.result.transition || "splice";
    return [
      top,
      foot,
      rows,
      h(
        "div.do",
        plain("Add a part", () => {
          if (edits.length >= 30) return say("A lesson holds up to 30 parts.");
          edits.push({ source: sources[0].index, title: "New part", start: 0, end: 10 });
          drawRows(edits.length - 1);
        }),
      ),
      !yt && h("label.field.short", "Between two tutorials", join),
      h(
        "div.do",
        cut("Make it again", async () => {
          if (!edits.length) return say("Add a part first.");
          const bad = edits.findIndex((c) => !(c.end > c.start));
          if (bad >= 0) return say(`Part ${bad + 1} ends before it starts.`);
          if (sample) sample.pause();
          await build(r.id, edits, { transition: join.value });
        }),
        h("small", "This replaces the lesson above. Download it first if you want to keep it."),
      ),
    ];
  }
  function again() {
    const topic = h("input", {
        type: "text",
        value: r.topic,
        maxLength: 120,
        "aria-label": "The new question",
      }),
      steps = h("textarea", {
        rows: 3,
        maxLength: 1200,
        value: r.outline || "",
        placeholder: "One step per line, if you want a certain order",
        "aria-label": "The steps, one per line",
      });
    return [
      h("label.field", "What should it be about?", topic),
      h("label.field", "Steps", steps),
      h(
        "div.do",
        cut("Make it", () =>
          topic.value.trim()
            ? build(r.id, [], { topic: topic.value, outline: steps.value })
            : say("Say what it should be about."),
        ),
        h("small", "This replaces the lesson above."),
      ),
    ];
  }
  function notes() {
    const box = h("div.notes", h("p", "Loading…")),
      p = part("Fix the captions or times", "If the app misheard something", box);
    let got = false;
    p.addEventListener("toggle", async () => {
      if (!p.open || got) return;
      got = true;
      try {
        const list = await api(`/jobs/${r.id}/notes`),
          areas = list.map((s, i) =>
            h("textarea", {
              rows: 5,
              maxLength: 512000,
              value: s.captions,
              "aria-label": `Notes for tutorial ${i + 1}`,
            }),
          ),
          ok = h("input", { type: "checkbox" });
        box.replaceChildren(
          ...list.map((s, i) =>
            h("label.field", { style: { "--c": col[i] || colour(i) } }, s.title, areas[i]),
          ),
          h("label.check", ok, h("span", "I am allowed to use these notes.")),
          h(
            "div.do",
            cut("Make it again with these", () =>
              ok.checked
                ? build(r.id, [], { notes: areas.map((x) => x.value) })
                : say("Tick that you are allowed to use these notes."),
            ),
          ),
        );
      } catch (e) {
        got = false;
        box.replaceChildren(h("p", e.message));
      }
    });
    return p;
  }
}
