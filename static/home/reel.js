// A film made of pictures, played by scrolling. Shared by every chapter that has one.
// Every picture exists twice: AVIF is 60% smaller and is decoded faster, WebP is for browsers without it.
const DOT =
  "AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAAD5bWV0YQAAAAAAAAAvaGRscgAAAAAAAAAAcGljdAAA" +
  "AAAAAAAAAAAAAFBpY3R1cmVIYW5kbGVyAAAAAA5waXRtAAAAAAABAAAAHmlsb2MAAAAARAAAAQABAAAAAQAAASEA" +
  "AAATAAAAKGlpbmYAAAAAAAEAAAAaaW5mZQIAAAAAAQAAYXYwMUNvbG9yAAAAAGppcHJwAAAAS2lwY28AAAAUaXNw" +
  "ZQAAAAAAAAACAAAAAgAAABBwaXhpAAAAAAMICAgAAAAMYXYxQ4EADAAAAAATY29scm5jbHgAAgACAAIAAAAAF2lw" +
  "bWEAAAAAAAAAAQABBAECgwQAAAAbbWRhdAoFGAA2wCAyCh/wAABYAABABMA=";
export let ext = "webp";
/** Known within milliseconds: the browser is handed a dot of four pixels. */
export const kind = Promise.resolve()
  .then(() =>
    createImageBitmap(
      new Blob([Uint8Array.from(atob(DOT), (c) => c.charCodeAt(0))], { type: "image/avif" }),
    ),
  )
  .then(
    (b) => (b.close(), (ext = "avif")),
    () => ext,
  );
/** The addresses of a film's pictures, without the ending. */
export const frames = (dir, n) =>
  Array.from(
    { length: n },
    (_, i) => new URL(`${dir}${String(i).padStart(3, "0")}`, import.meta.url).href,
  );

/** Pictures by number: fetched coarse to fine, decoded only around where you are, and let go again.
 *  Scrolled faster than the browser can decode, it does what a video player does: aims for where you will be when a picture is ready, and leaves some out. */
const LANES = 3;
/** How many pictures are fetched side by side. Every one waits a moment for the host, so four at a time took 14 seconds for a
    first visit over the internet. Where one connection carries many, twelve go at once, but not on a thin line: there the
    first ones would come later for it. */
const many = () => {
  const line = navigator.connection,
    thin = line && (line.saveData || line.downlink < 3 || (line.effectiveType && line.effectiveType !== "4g"));
  return /^h[23]/.test(performance.getEntriesByType("navigation")[0]?.nextHopProtocol || "") && !thin ? 12 : 4;
};
export class Reel {
  constructor(urls, keep, ready) {
    Object.assign(this, {
      urls,
      keep,
      ready,
      blobs: [],
      maps: new Map(),
      busy: new Set(),
      at: 0,
      way: 1,
      miss: 0,
      off: false,
      loading: null,
      gate: null,
      speed: 0,
      cost: 16,
      when: 0,
    });
  }
  /** From coarse to fine, down to every `step`-th picture. */
  order(step) {
    const n = this.urls.length,
      steps = [32, 16, 8, 4, 2, 1].filter((s) => s >= step);
    return [...new Set(steps.flatMap((s) => Array.from({ length: Math.ceil(n / s) }, (_, i) => i * s)))];
  }
  /** Every `step`-th picture first, for what has to answer soon. */
  rough(step) {
    return (this.first = Promise.resolve(this.first)
      .then(() => this.round(this.order(step).filter((i) => !this.blobs[i])))
      .then((lost) => this.again(lost)));
  }
  load() {
    // once; asking again does nothing
    return (this.loading ??= Promise.resolve(this.first)
      .then(() => this.round(this.order(1).filter((i) => !this.blobs[i])))
      .then((lost) => this.again(lost)));
  }
  async round(list) {
    // a few at a time, so on a slow connection the first ones come soon; returns the ones that did not come
    const lost = [],
      ending = await kind;
    let k = 0;
    const lane = async () => {
      while (k < list.length) {
        if (this.gate) {
          await this.gate;
          continue;
        }
        const i = list[k++];
        try {
          const r = await fetch(`${this.urls[i]}.${ending}`, { priority: "low" });
          if (!r.ok) throw r.status;
          this.blobs[i] = await r.blob();
          this.decode();
        } catch {
          lost.push(i);
        }
      }
    };
    await Promise.all(Array.from({ length: many() }, lane));
    return lost;
  }
  again(lost, tries = 0) {
    if (lost.length && tries < 4)
      setTimeout(async () => this.again(await this.round(lost), tries + 1), 500 * 3 ** tries);
  } // a dropped connection must not leave a hole for the rest of the visit
  /** Off screen the rest of the film can wait: what you look at now needs the connection more. */
  pause(on) {
    if (on && !this.gate) {
      let go;
      this.gate = new Promise((r) => (go = r));
      this.gate.go = go;
    } else if (!on && this.gate) {
      const g = this.gate;
      this.gate = null;
      g.go();
    }
  }
  get fetched() {
    return this.blobs.filter(Boolean).length;
  }
  /** Which pictures to decode next, best first. */
  wanted() {
    const v = performance.now() - this.when < 150 ? this.speed : 0,
      step = 2 ** Math.ceil(Math.log2(Math.max(1, (v * this.cost) / LANES))),
      from = this.at + this.way * Math.round(v * this.cost); // steps of 1, 2, 4: each grid holds the one before
    if (step === 1 && from === this.at) {
      const w = [this.at];
      for (let d = 1; d < this.keep * 0.7; d++) {
        w.push(this.at + d * this.way);
        if (d < this.keep * 0.25) w.push(this.at - d * this.way);
      }
      return w;
    } // mostly ahead, a few behind
    const first = (this.way > 0 ? Math.ceil(from / step) : Math.floor(from / step)) * step;
    return Array.from({ length: Math.ceil(this.keep * 0.7) }, (_, k) => first + this.way * k * step);
  }
  decode() {
    if (this.off) return;
    for (const i of this.wanted()) {
      if (this.busy.size >= LANES) return;
      if (!this.blobs[i] || this.maps.has(i) || this.busy.has(i)) continue;
      const t = performance.now(),
        far = (k) => {
          const d = (k - this.at) * this.way;
          return d < 0 ? -d * 3 : d;
        }; // a picture you have passed is worth less than one still to come
      this.busy.add(i);
      createImageBitmap(this.blobs[i])
        .then((b) => {
          if (this.off) return b.close();
          this.cost += (Math.min(120, performance.now() - t) - this.cost) * 0.2;
          this.maps.set(i, b);
          if (this.maps.size > this.keep) {
            const out = [...this.maps.keys()].reduce((a, c) => (far(c) > far(a) ? c : a));
            this.maps.get(out).close();
            this.maps.delete(out);
          }
          this.ready(i);
        })
        .catch(() => {})
        .finally(() => {
          this.busy.delete(i);
          this.decode();
        });
    }
  }
  drop() {
    this.off = true;
    clearTimeout(this.rest);
    for (const b of this.maps.values()) b.close();
    this.maps.clear();
  } // give the memory back; the small files stay
  near(i) {
    this.off = false;
    if (i !== this.at) {
      const now = performance.now(),
        dt = now - this.when,
        far = Math.abs(i - this.at);
      this.way = i > this.at ? 1 : -1;
      this.speed = dt < 150 && far <= 20 ? this.speed + (far / Math.max(4, dt) - this.speed) * 0.35 : 0;
      this.at = i;
      this.when = now; // more than 20 at once is a jump, not a speed
      clearTimeout(this.rest);
      if (this.speed) this.rest = setTimeout(() => this.decode(), 170); // once you stop, fetch exactly where you stopped
    }
    this.decode();
    let best = null,
      d = 1e9;
    for (const [k, b] of this.maps)
      if (Math.abs(k - i) < d) {
        d = Math.abs(k - i);
        best = b;
      }
    this.miss = best ? d : 999;
    return best;
  }
}

/** One canvas that shows one picture at a time, at the screen's own sharpness. */
export class Screen {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.blank = true;
  }
  size(w, h) {
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.imageSmoothingQuality = "high";
    this.blank = true;
  }
  clear() {
    if (this.blank) return;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.blank = true;
  }
  draw(...pics) {
    // [picture, x, y, w, h, strength]
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.blank = false;
    for (const [b, x, y, w, h, a = 1] of pics) {
      this.ctx.globalAlpha = a;
      this.ctx.drawImage(b, x, y, w, h);
    }
    this.ctx.globalAlpha = 1;
  }
}

/** Tells a chapter when to fetch its film (a screen and a half ahead) and when it is on screen. */
export function watchSection(el, { near, seen }) {
  if (near) {
    const o = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          o.disconnect();
          near();
        }
      },
      { rootMargin: "150% 0px" },
    );
    o.observe(el);
  }
  new IntersectionObserver(([e]) => seen(e.isIntersecting), { rootMargin: "-2px" }).observe(el);
}
