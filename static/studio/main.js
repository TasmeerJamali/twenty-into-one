// The studio. Four places: a new lesson, the shelf, a lesson being made, a lesson playing. The address says where you are, so
// the back button, a reload and a saved link all work.
import { $, api, state, say, title } from "./kit.js";
import { setupGate, enter } from "./account.js";
import { setupNew, showNew, start, watch } from "./new.js";
import { setupShelf, shelf, leaveShelf } from "./shelf.js";
import { setupLesson, leaveLesson, make, build, openJob, warm, lift } from "./lesson.js";
import { sound, canPlay } from "../home/sound.js";
let quiet = false;
// The address says where you are, so this link must not change it.
document.querySelector(".skip").addEventListener("click", (e) => {
  e.preventDefault();
  $("main").focus();
});

function show(place, id) {
  const change = () => {
    leaveLesson();
    leaveShelf();
    for (const s of ["compose", "shelf", "job"]) $(s).hidden = s !== place;
    document.body.dataset.page = place;
    document.querySelector("nav").hidden = !state.logged;
    $("library").setAttribute("aria-current", place === "shelf" ? "page" : "false");
    $("new").setAttribute("aria-current", place === "compose" ? "page" : "false");
    say();
    title({ compose: state.config?.free && !state.config.engine ? "Find a lesson" : "New lesson", shelf: "My lessons" }[place]);
    scrollTo(0, 0);
    if (place !== "compose") $("main").focus({ preventScroll: true }); // the button you came from is gone
  };
  change();
  const to =
    place === "compose"
      ? "#new"
      : place === "shelf"
        ? "#lessons"
        : id
          ? "#lesson-" + id
          : location.hash || "#new";
  if (!quiet && location.hash !== to) history.pushState(null, "", location.pathname + to);
  quiet = false;
}
const compose = (topic) =>
  enter(() => {
    show("compose");
    showNew(topic);
    if (topic === undefined && matchMedia("(hover: hover)").matches)
      $("topic").focus({ preventScroll: true });
  });
const library = () =>
  enter(() => {
    show("shelf");
    shelf();
  });
function route(first) {
  // from the address to the place
  const m = /^#lesson-([0-9a-f]{32})$/.exec(location.hash);
  quiet = true;
  if (m) return enter(() => openJob(m[1]));
  if (location.hash === "#lessons") return library();
  if (location.hash === "#new" || !first) return compose();
  quiet = false;
  return null;
}
const hooks = { show, compose, library, openJob, make, build, warm, lift };

async function begin() {
  try {
    state.config = await api("/config");
  } catch (e) {
    document.body.dataset.page = "compose";
    $("compose").hidden = false;
    return say(e.message);
  }
  state.logged = state.config.signed;
  $("local").hidden = state.config.uploads === false;
  if (!state.config.free) {
    $("freeNotice").hidden = !state.config.library;
    $("contact").textContent = state.config.contact ? ", " + state.config.contact : "";
  }
  setupGate(hooks);
  setupNew(hooks);
  setupShelf(hooks);
  setupLesson(hooks);
  $("library").onclick = () => library();
  $("new").onclick = () => {
    document.body.dataset.page === "compose" ? showNew("") : compose();
    $("topic").focus();
  };
  addEventListener("popstate", () => route(false));
  for (const id of ["privacy", "policyLink"])
    $(id)?.addEventListener("click", (e) => {
      e.preventDefault();
      $("policy").showModal();
    });
  $("closePolicy").onclick = () => $("policy").close();
  $("policy").addEventListener("click", (e) => e.target === $("policy") && $("policy").close());
  $("sound").hidden = !canPlay;
  $("sound").onclick = async () => {
    const on = await sound.toggle();
    $("sound").lastChild.textContent = on ? "Sound is on" : "Turn sound on";
    $("sound").setAttribute("aria-pressed", String(on));
  };

  // links from the front page and from elsewhere: /studio?lesson=git-branches opens that lesson
  const q = new URLSearchParams(location.search),
    want = q.get("lesson"),
    made = q.get("ready");
  if (/^[0-9a-f]{64}$/.test(made || "")) {
    history.replaceState(null, "", location.pathname);
    return enter(() => {
      quiet = true;
      show("compose"); // stays if the lesson is gone, with the reason above it
      showNew("");
      return watch({ receipt: made });
    });
  }
  if (want) history.replaceState(null, "", location.pathname + location.hash);
  const ready = {
      "python-loops": ["course", state.config.course],
      "css-orbit": ["orbit", state.config.orbit],
      "python-thermostat": ["sample", state.config.sample],
    }[want],
    path = state.config.paths.find((p) => p.slug === want);
  if (ready?.[1]) return enter(() => start(ready[0]), ready[0]);
  if (path) return compose(path.topic);
  if (want === "python-agent" && state.config.guides[0]) return compose(state.config.guides[0]);
  const behind = /^#ask-(.+)/.exec(location.hash)?.[1]; // the free site asks behind the #, which is never sent
  if (q.has("topic") || behind) {
    let asked = q.get("topic") ?? "";
    try {
      if (behind) asked = decodeURIComponent(behind);
    } catch {} // a broken link asks for nothing
    asked = asked.slice(0, 120).trim();
    if (asked && !state.logged && state.config.access !== "passkeys")
      $("gateIntro").textContent =
        `You asked about “${asked}”. Agree below and the answer opens. What you make stays in this browser for up to seven days.`;
    return compose(asked);
  }
  if (route(true) !== null) return;
  if (!state.logged) return state.config.access === "passkeys" ? library() : compose();
  try {
    (await api("/jobs")).length ? library() : compose();
  } catch {
    compose();
  }
}
begin();
