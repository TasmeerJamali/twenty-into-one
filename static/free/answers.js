// The studio's server, in the visitor's own browser. On the free site every lesson is a finished file, so there is nobody to
// ask: questions are answered here, and the list of lessons you opened stays in this browser. The pages themselves are the
// studio's own and don't know the difference.
import { finder } from "./search.js";
const ask = window.fetch.bind(window),
  HOME = new URL("../..", import.meta.url).pathname.replace(/\/$/, ""), // the site may live in a folder of its host
  // With a thousand people at once GitHub answered up to 73 of them "too many requests", and a weak line drops a connection.
  // That is asked again, three times in about five seconds. Only "not found" means that something isn't there.
  get = async (path, left = 3) => {
    try {
      const r = await ask(HOME + path, left < 3 ? { cache: "reload" } : {});
      if (r.ok) return await r.json();
      if (r.status === 404) left = -1;
    } catch {} // the connection broke
    if (left < 0) throw Object.assign(Error("This lesson isn't here any more. Search for its topic."), { status: 404 });
    if (!left) throw Error("No connection");
    await new Promise((go) => setTimeout(go, [3600, 1200, 400][left - 1] * (0.7 + Math.random() * 0.6)));
    return get(path, left - 1);
  },
  once = (make) => {
    let kept = null;
    return () => (kept ??= make().catch((e) => ((kept = null), Promise.reject(e)))); // a dropped connection is not kept
  };
const lessons = once(() => get("/open/list.json")),
  said = once(() => get("/open/said.json").then((words) => new Set(words))),
  search = once(async () => finder(await get("/open/words.json"), await lessons(), said));

// ---- what you opened, newest first ----
const NAME = "my-lessons";
let mine = [];
const read = () => {
    try {
      mine = JSON.parse(localStorage.getItem(NAME)) || mine;
    } catch {} // some browsers keep nothing: then the list lasts as long as the page
    return mine;
  },
  keep = (list) => {
    mine = list.slice(0, 200);
    try {
      localStorage.setItem(NAME, JSON.stringify(mine));
    } catch {}
  };

const id = (receipt) => receipt.slice(0, 32),
  lesson = async (j, created = read().find((m) => m.id === j)?.created ?? Date.now() / 1000) => ({
    ...(await get(`/lesson/${j}.json`)),
    id: j,
    state: "ready",
    mode: "open",
    msg: "Ready",
    tries: 1,
    outline: "",
    created,
  });
async function open(receipt) {
  const j = id(receipt),
    l = await lesson(j, Date.now() / 1000);
  keep([{ id: j, topic: l.topic, created: l.created }, ...read().filter((m) => m.id !== j)]);
  return { id: j, state: "ready", lesson: l };
}
async function plan(topic) {
  const all = await lessons(),
    { n, read, near } = await (await search()).answer(topic),
    close = near.map((k) => ({ title: all[k].title, receipt: all[k].receipt, seconds: all[k].seconds }));
  if (n === undefined) return { read, near: close, found: false };
  const { result, topic: title } = await get(`/lesson/${id(all[n].receipt)}.json`);
  return {
    read,
    near: [],
    found: true,
    receipt: all[n].receipt,
    title,
    duration: result.duration,
    looked: result.open.looked,
    hours: result.open.hours,
    ready: true,
    possible: true,
    seconds: 0,
    steps: result.cuts.map((c) => {
      const s = result.sources[c.source];
      return {
        title: c.title,
        start: c.start,
        end: c.end,
        video: c.source,
        lecture: s.title,
        page: s.url,
        teacher: s.teacher,
        course: s.course,
        school: s.school,
        licence: s.licence,
      };
    }),
  };
}
async function answer(path, method, body) {
  if (path === "/open" && method === "GET")
    return [...(await lessons())].sort((a, b) => a.title.localeCompare(b.title, "en", { sensitivity: "base" }));
  if (path === "/open/plan") return plan(body.topic);
  if (path === "/open/ready" || path === "/open/lesson") return open(body.receipt);
  if (path === "/jobs") return read().map((m) => ({ ...m, state: "ready", mode: "open", msg: "Ready" }));
  const j = /^\/jobs\/([0-9a-f]{32})$/.exec(path)?.[1];
  if (j && method === "GET") return lesson(j);
  if (j && method === "DELETE") return keep(read().filter((m) => m.id !== j)), {};
  return undefined;
}
window.fetch = async (input, init = {}) => {
  const url = new URL(input.url ?? input, location.href),
    method = (init.method ?? input.method ?? "GET").toUpperCase();
  if (url.origin !== location.origin || !/^\/(?:open|jobs|config)(?:\/|$)/.test(url.pathname) || /\.json$/.test(url.pathname))
    return ask(input, init);
  const say = (x, status = 200) =>
    new Response(JSON.stringify(x), { status, headers: { "Content-Type": "application/json" } });
  try {
    if (url.pathname === "/config") return say(await get("/config"));
    const found = await answer(url.pathname, method, init.body ? JSON.parse(init.body) : null);
    init.signal?.throwIfAborted();
    return found === undefined ? say({ detail: "The free site only plays finished lessons." }, 404) : say(found);
  } catch (e) {
    if (e.name === "AbortError") throw e;
    if (e.status) return say({ detail: e.message }, e.status);
    throw e; // no connection: the page says so and asks again
  }
};
