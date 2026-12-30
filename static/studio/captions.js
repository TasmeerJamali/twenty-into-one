// Captions make way for the label that splice.py burns into the film at the bottom left. A label over the picture is there for
// the first seconds of a step. A film that stands on a dark strip keeps its label there all step long. While a label shows,
// the captions of that time sit just above it; the rest stay where the browser puts them. The .vtt file is not touched.

// splice.py, in frames of 24 a second and lines of 720: LABEL_OUT plus the 10 frames it takes to leave, and its top edge.
const OUT = 96,
  GONE = 10,
  TOP = (720 - 76 - 40) / 720;

/** Which tutorials keep their label, and how high it stands. The stills of the steps are from their middles, long after a
    passing label has left: a label still there, in its tutorial's colour, beside the bare strip, is one that stays. */
async function standing(story, cuts, col) {
  const img = new Image();
  img.src = story;
  await img.decode();
  const w = img.width / cuts.length,
    h = img.height,
    c = document.createElement("canvas");
  c.width = img.width;
  c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const near = (x, y, rgb, by) => {
    const d = g.getImageData(Math.round(x), Math.round(y), 1, 1).data;
    return rgb.every((v, k) => Math.abs(d[k] - v) <= by);
  };
  const found = new Map();
  cuts.forEach((cut, i) => {
    const left = i * w;
    if (![0.93, 0.96, 0.99].every((x) => near(left + x * w, h - 3, [22, 21, 20], 7))) return;
    const hex = col[cut.source],
      rgb = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
    for (let y = Math.floor(h * 0.65); y < h - 6; y++)
      if ([1, 3, 5].every((dy) => near(left + 2, y + dy, rgb, 34))) {
        found.set(cut.source, y / h);
        return;
      }
  });
  return found;
}

export function makeWay({ video, track, cuts, duration, col, story }) {
  const pen = document.createElement("canvas").getContext("2d");
  let stays = new Map();
  function apply() {
    const cues = track.track.cues,
      height = video.clientHeight,
      width = video.clientWidth;
    if (!cues || !height) return;
    // in full screen the film may stand between bands, and captions are placed against the whole element
    const film = Math.min(height, width * (video.videoHeight / video.videoWidth || 9 / 16)),
      above = (height - film) / 2;
    // how Chrome sets captions: letters a twentieth of the picture high, ten pixels at the least
    const size = Math.max(10, Math.min(width, height) * 0.05);
    pen.font = `${size}px sans-serif`;
    let i = 0;
    for (const cue of cues) {
      while (i + 1 < cuts.length && cue.startTime >= cuts[i + 1].at - 0.002) i++;
      const cut = cuts[i],
        length = (cuts[i + 1]?.at ?? duration) - cut.at,
        stay = stays.get(cut.source),
        shown = stay ? length : (Math.min(OUT, Math.round(length * 24) - 14) + GONE) / 24;
      if (length >= 4 && cue.startTime < cut.at + shown - 0.05) {
        const lines = cue
            .getCueAsHTML()
            .textContent.split("\n")
            .reduce((n, row) => n + Math.max(1, Math.ceil((pen.measureText(row).width * 1.02) / (width * 0.94))), 0),
          line = Math.max(0, ((above + (stay ?? TOP) * film - lines * size * 1.3 - 4) / height) * 100);
        cue.snapToLines = false;
        cue.line = line;
        cue.size = 94; // wrapped a little inside the picture, as captions are
      } else if (!cue.snapToLines) {
        cue.snapToLines = true;
        cue.line = "auto";
        cue.size = 100;
      }
    }
  }
  track.addEventListener("load", apply);
  const sized = new ResizeObserver(apply);
  sized.observe(video);
  if (story)
    standing(story, cuts, col).then(
      (found) => {
        stays = found;
        apply();
      },
      () => {}, // without stills every label counts as a passing one
    );
  return () => sized.disconnect();
}
