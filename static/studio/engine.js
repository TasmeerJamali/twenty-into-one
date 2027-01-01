// Asks the engine (engine/src/index.js) for a lesson on any question. It answers line by line, so the page can show what
// happens: search, found, and at the end lesson, none, spent, enough or trouble.
import { state } from "./kit.js";
const pause = (ms) => new Promise((go) => setTimeout(go, ms));
const MOST = 11;
/** The first answer of up to eleven tries, about twenty seconds. Some lines cut or hold a connection now and then: a new try starts beside the old one
    when nothing comes for a moment. Asking twice costs nothing, the engine lets both wait for the same answer. */
function reach(path, init, signal) {
  return new Promise((ok, no) => {
    let tries = 0,
      open = 0,
      over = false;
    const stops = [],
      end = (f, x) => {
        if (over) return;
        over = true;
        clearInterval(clock);
        f(x);
      },
      go = async () => {
        const stop = new AbortController();
        stops.push(stop);
        tries++;
        open++;
        try {
          const r = await fetch(state.config.engine + path, { ...init, signal: stop.signal });
          if (over) return stop.abort();
          for (const s of stops) if (s !== stop) s.abort();
          end(ok, { r, stop });
        } catch {
          open--;
          if (tries < MOST) setTimeout(() => !over && go(), 200 * tries);
          else if (!open) end(no, Error("No connection."));
        }
      },
      clock = setInterval(() => tries < MOST && go(), 1800);
    signal?.addEventListener("abort", () => {
      for (const s of stops) s.abort();
      end(no, new DOMException("No longer wanted", "AbortError"));
    });
    go();
  });
}
/** Opens the line while somebody is still typing. */
let awake = 0;
export function wake() {
  if (Date.now() - awake < 60000) return;
  awake = Date.now();
  reach("/", {}).catch(() => (awake = 0));
}
export async function lesson(topic, { signal, on }) {
  for (let round = 0; ; round++) {
    const { r, stop } = await reach("/lesson", { method: "POST", body: topic }, signal);
    signal?.addEventListener("abort", () => stop.abort());
    if (!r.ok) {
      if (r.status < 500 || round > 1) return { step: "trouble", say: (await r.json().catch(() => ({}))).say };
      await pause(600);
      continue;
    }
    const reader = r.body.getReader(),
      text = new TextDecoder();
    let rest = "";
    try {
      for (;;) {
        // The engine needs up to fifteen seconds to choose. Longer silence is a line that hangs.
        const { value, done } = await Promise.race([reader.read(), pause(20000).then(() => Promise.reject(Error("hangs")))]);
        if (done) break;
        rest += text.decode(value, { stream: true });
        for (let i; (i = rest.indexOf("\n")) >= 0; rest = rest.slice(i + 1)) {
          const what = JSON.parse(rest.slice(0, i));
          if (what.step === "search" || what.step === "found") on(what);
          else return what;
        }
      }
    } catch (e) {
      stop.abort();
      if (signal?.aborted) throw e;
    }
    if (round > 1) throw Error("No connection.");
  }
}
