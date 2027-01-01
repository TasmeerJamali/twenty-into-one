// The way to the engine. It has two doors, the usual one and port 8443. At the usual one a browser comes with a greeting that
// Cloudflare has encrypted, and some lines cut that off or let it go nowhere: on one in Pakistan half of all first visits hung
// for four seconds, and every sixth never got an answer. On the other port the same line let 40 of 40 through. Offices often
// allow only the usual one. So the second door is tried after a moment, and the one that answers is the first next time.
const DOORS = ["", ":8443"],
  MOST = 11;
let good = 0;
/** The first answer of up to eleven tries, about twenty seconds: { r: the response, stop }. Asking twice costs nothing, the
    engine lets both wait for the same answer. */
export function reach(engine, path, init = {}, signal) {
  return new Promise((ok, no) => {
    let tries = 0,
      open = 0,
      over = false;
    const stops = [],
      first = good,
      end = (f, x) => {
        if (over) return;
        over = true;
        clearInterval(clock);
        f(x);
      },
      go = async () => {
        if (over || tries === MOST) return;
        const stop = new AbortController(),
          door = (first + tries++) % DOORS.length;
        stops.push(stop);
        open++;
        try {
          const r = await fetch(engine + DOORS[door] + path, { ...init, signal: stop.signal });
          if (over) return stop.abort();
          good = door;
          for (const s of stops) if (s !== stop) s.abort();
          end(ok, { r, stop });
        } catch {
          open--;
          if (tries < MOST) setTimeout(go, 200 * tries);
          else if (!open) end(no, Error("No connection."));
        }
      },
      clock = setInterval(go, 1800);
    signal?.addEventListener("abort", () => {
      for (const s of stops) s.abort();
      end(no, new DOMException("No longer wanted", "AbortError"));
    });
    go();
    setTimeout(() => tries === 1 && go(), 350);
  });
}
