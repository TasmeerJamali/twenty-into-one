// A lesson of the engine the way the studio knows lessons (see Plan.build in guides.py). Needs nothing of the page.
export const poster = (video) => `https://i.ytimg.com/vi/${video}/mqdefault.jpg`;
export function asJob(l) {
  const sources = [],
    guide = { title: l.title, publisher: "YouTube", reference: "https://www.youtube.com/", kind: "youtube" };
  let at = 0;
  const cuts = l.chapters.map((c) => {
    let s = sources.find((x) => x.video === c.video);
    if (!s) sources.push((s = { index: sources.length, title: c.note, channel: c.channel, url: "https://www.youtube.com/watch?v=" + c.video, video: c.video, chapter: "", notebook: "", date: "" }));
    const cut = { source: s.index, title: c.title, text: c.title, start: c.start, end: c.end, at, basis: "" };
    at += c.end - c.start;
    return cut;
  });
  return {
    id: l.id,
    topic: l.title,
    created: l.made / 1000,
    state: "ready",
    mode: "youtube",
    msg: "Ready",
    tries: 1,
    outline: "",
    result: { sources, cuts, duration: at, warnings: [], selector: "guide", guide, story: false, prebuilt: false },
  };
}
