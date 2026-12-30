// The twenty tape colours, one per tutorial, in the order the four lectures have on the front page.
// The renderer in splice.py paints with the same ones, and a test compares the two lists.
const TAPES = [
  "#F34D34",
  "#F5B33B",
  "#3B65F4",
  "#0BA672",
  "#F692B9",
  "#64C1F7",
  "#FB8951",
  "#9F0E45",
  "#8DE9BE",
  "#173084",
  "#FAE06F",
  "#0997A0",
  "#CBB1F1",
  "#BA390E",
  "#95AA20",
  "#075942",
  "#EA2C86",
  "#F0D399",
  "#C3E7F9",
  "#F9947F",
];
const shift = (hex, k) =>
  "#" +
  [1, 3, 5]
    .map((i) =>
      Math.round(Math.min(255, Math.max(0, parseInt(hex.slice(i, i + 2), 16) * k)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
export const colour = (n) =>
  shift(TAPES[n % TAPES.length], [1, 0.8, 1.14, 0.64][Math.floor(n / TAPES.length) % 4]);
/** Black or white letters, whichever reads better on this tape. */
export function ink(hex) {
  const l = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)),
    y = 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
  return (y + 0.05) / 0.0565 >= 1.05 / (y + 0.05) ? "#161514" : "#fff";
}
