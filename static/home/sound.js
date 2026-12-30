// What the page sounds like. Two kinds of sound, both tied to something you can see:
//   recordings: tape being pulled off a roll, scissors, a cassette deck, film on a reel (BigSoundBank, CC0)
//   notes: every tutorial has one, so pieces that join play a tune, and the lesson is its melody
// Long sounds follow the speed of the tape: louder and higher the faster it runs, silent the moment it stops.
const FILES = ["pull", "cloth", "reel", "rewind", "press", "load", "whoosh", "snip1", "snip2", "snip3"],
  buf = {};
let ac = null,
  out = null,
  end = null,
  on = false,
  ready = null;
const loops = {};
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const Audio = window.AudioContext || window.webkitAudioContext;
export const canPlay = !!Audio;
export function context() {
  // one for the whole page; the first call must come from a click or a key
  if (!ac) {
    ac = new Audio();
    out = ac.createDynamicsCompressor();
    out.threshold.value = -14;
    out.ratio.value = 3;
    end = ac.createGain();
    end.gain.value = 0.72;
    out.connect(end).connect(ac.destination);
  } // a browser's compressor adds 5.6 dB by itself with these settings
  return { ac, out, end };
}
const load = () =>
  (ready ??= Promise.all(
    FILES.map(async (n) => {
      try {
        buf[n] = await ac.decodeAudioData(
          await (await fetch(new URL(`audio/${n}.mp3`, import.meta.url))).arrayBuffer(),
        );
      } catch {}
    }),
  ));
function play(name, { gain = 1, rate = 1, at = 0, from = 0, len, pan = 0 } = {}) {
  if (!on || !buf[name]) return;
  const s = ac.createBufferSource(),
    g = ac.createGain(),
    t = ac.currentTime + at;
  s.buffer = buf[name];
  s.playbackRate.value = rate;
  g.gain.value = gain;
  let last = s.connect(g);
  if (pan && ac.createStereoPanner) {
    const p = ac.createStereoPanner();
    p.pan.value = clamp(pan, -1, 1);
    last = g.connect(p);
  }
  last.connect(out);
  s.start(t, from, len);
}
/** A recording that runs as long as the tape moves. speed: 0 still, 1 fast. */
function run(name, speed, rate = 1, gain = 1) {
  const L = loops[name];
  if (!on || !buf[name]) return;
  const level = speed < 0.015 ? 0 : gain * clamp(speed) ** 0.62,
    now = ac.currentTime;
  if (!L && !level) return;
  let l = L;
  if (!l) {
    const s = ac.createBufferSource(),
      g = ac.createGain();
    s.buffer = buf[name];
    s.loop = true;
    g.gain.value = 0;
    s.connect(g).connect(out);
    s.start(0, Math.random() * buf[name].duration);
    l = loops[name] = { s, g, idle: 0 };
  }
  l.g.gain.setTargetAtTime(level, now, level ? 0.035 : 0.06);
  l.s.playbackRate.setTargetAtTime(rate * (0.72 + 0.55 * clamp(speed)), now, 0.06);
  clearTimeout(l.idle);
  l.idle = setTimeout(() => {
    l.g.gain.setTargetAtTime(0, ac.currentTime, 0.05);
    setTimeout(() => {
      if (loops[name] === l) {
        l.s.stop();
        delete loops[name];
      }
    }, 400);
  }, 110); // nobody said anything for a moment: the tape has stopped
}
const PENTA = [0, 2, 4, 7, 9];
/** One struck bar per tutorial, five to the octave. */
function note(k, gain = 0.5, at = 0) {
  if (!on) return;
  const f = 196 * 2 ** ((PENTA[((k % 5) + 5) % 5] + 12 * Math.floor(k / 5)) / 12),
    t = ac.currentTime + at;
  for (const [m, a, d] of [
    [1, 1, 0.85],
    [2.76, 0.28, 0.22],
    [5.4, 0.1, 0.07],
  ]) {
    const o = ac.createOscillator(),
      g = ac.createGain();
    o.frequency.value = f * m;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain * a, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + d + 0.02);
  }
}
export const sound = {
  get on() {
    return on;
  },
  note,
  play,
  async toggle(want = !on) {
    if (want === on || !canPlay) return on;
    if (want) {
      context();
      await ac.resume();
      await load();
      on = true;
      play("press", { gain: 0.9 });
      [0, 2, 4].forEach((k, i) => note(k + 5, 0.32, 0.12 + i * 0.09));
    } else {
      on = false;
      for (const n in loops) {
        loops[n].s.stop();
        delete loops[n];
      }
    }
    return on;
  },
  tape: (speed, rate) => run("pull", speed, rate, 0.75),
  cloth: (speed, rate) => run("cloth", speed, rate, 0.9),
  reel: (speed, rate) => run("reel", speed, rate, 0.55),
  snip: (k = 0, gain = 0.8) =>
    play(`snip${(k % 3) + 1}`, {
      gain,
      at: k * 0.055,
      rate: 0.94 + 0.05 * (k % 4),
      pan: ((k % 5) - 2) * 0.25,
    }),
  join: (k = 0) => {
    play("press", { gain: 0.55, rate: 1.25 + k * 0.04 });
    note(k + 5, 0.5);
  },
  whoosh: (k = 0) => play("whoosh", { gain: 0.55, rate: 0.85 + 0.09 * (k % 5), pan: ((k % 5) - 2) * 0.3 }),
  press: () => play("press", { gain: 0.9 }),
  load: () => play("load", { gain: 0.5 }),
  rewind: () => play("rewind", { gain: 0.9 }),
};
