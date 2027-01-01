// The numbers the pictures were rendered from (blender/spec.json and the two layouts), so the page can lay
// real buttons exactly over the rendered tapes. One unit is a tenth of the desktop page's usual height.
export const SOURCES = [
  {
    id: 1,
    color: "#F34D34",
    step: "Write the keyframes",
    tip: "One turn brings the dot back to the top.",
    order: 3,
    keep: 4.3,
  },
  {
    id: 2,
    color: "#3B65F4",
    step: "Set up the markup",
    tip: "Nest a dot inside a rotating ring.",
    order: 0,
    keep: -4.4,
  },
  {
    id: 3,
    color: "#F5B33B",
    step: "Loop the animation",
    tip: "A linear loop keeps the speed constant.",
    order: 4,
    keep: 2.0,
  },
  {
    id: 4,
    color: "#0BA672",
    step: "Size the ring",
    tip: "Give the ring equal sides and round its corners.",
    order: 1,
    keep: -1.1,
  },
  {
    id: 5,
    color: "#F692B9",
    step: "Position the dot",
    tip: "Center the dot on the top edge.",
    order: 2,
    keep: -5.2,
  },
];
export const LESSON = [...SOURCES].sort((a, b) => a.order - b.order);
export const TAPE = 1.3,
  SLANT = 0.75,
  PIECE = 3,
  PITCH = 1.8,
  FRAME = [1.6, 0.9],
  WIDE_FRAME = [2.02, 0.96];
// row: distance between the five tracks. y: where the finished tape was rendered. drop: how far the camera lets it sink.
// strip: the part of the last picture that is kept as a sharp still, left, top, width and height in units. The whole picture
// takes 17 MB once unpacked, and the scroll waited for it.
/** A file of the front page, wherever the page itself is served from. */
export const at = (path) => new URL(path, import.meta.url).href;
export const WIDE = {
  w: 20,
  h: 12.5,
  row: 1.6,
  y: 0.4,
  drop: 1.5,
  frames: 112,
  dir: at("img/seq/"),
  side: at("img/par/"),
  sides: 33,
  rows: at("img/rows"),
  last: at("img/tape"),
  strip: [2, 656 / 129.92, 16, 208 / 129.92],
};
export const TALL = {
  w: 9.5,
  h: 16,
  row: 1.42,
  y: -2.45,
  frames: 72,
  dir: at("img/seqp/"),
  rows: at("img/rows-phone"),
  last: at("img/tape-phone"),
  strip: [199 / 132.63, 0, 212 / 132.63, 16],
  tall: true,
};
export const MID = 0.42,
  LAST_P = 0.975; // two moments of the film: five straight tracks, and the joined tape
export const SHARE = 0.78; // this share of the scroll plays the film; the rest turns the tape into the player's timeline
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  ease = (x) => x * x * (3 - 2 * x),
  span = (x, a, b) => clamp((x - a) / (b - a));
