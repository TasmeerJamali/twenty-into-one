// The first script on a page of the free site, and a small one: it is there before anything else can go wrong.
(() => {
  // What you type never leaves your browser, also when you are faster than the rest of the page. Behind the # no host sees it.
  document.addEventListener(
    "submit",
    (e) => {
      if (!("quiet" in e.target.dataset)) return;
      e.preventDefault();
      const topic = e.target.elements.topic.value.trim();
      location.href = e.target.action + (topic ? "#ask-" + encodeURIComponent(topic) : "#new");
    },
    true,
  );
  // In a crowd a host now and then answers "try later", and a weak line drops a connection. Without one of its scripts the page
  // would stay empty, so it loads itself again, up to three times a minute. What did arrive comes from the browser's memory.
  const KEY = "loaded-again",
    PAUSES = [300, 1200, 4000],
    asked = location.hash.startsWith("#ask-") && location.href; // the studio takes the question out of the address
  let going = false;
  addEventListener(
    "error",
    async (e) => {
      const it = e.target;
      if (going || !(it instanceof Element) || !it.matches("script, link[rel=stylesheet]")) return;
      going = true;
      let times;
      try {
        times = JSON.parse(sessionStorage.getItem(KEY) || "[]").filter((at) => Date.now() - at < 60000);
        sessionStorage.setItem(KEY, JSON.stringify([...times, Date.now()]));
      } catch {
        times = PAUSES; // nothing can be kept here, and a page that loads for ever is worse than one with a gap
      }
      if (times.length >= PAUSES.length) {
        const p = document.createElement("p");
        p.textContent = "This page didn't arrive completely. Load it again in a minute.";
        return void document.body?.prepend(p);
      }
      await new Promise((go) => setTimeout(go, PAUSES[times.length] * (0.8 + Math.random() * 0.4)));
      // Asked past the memory: a browser may have kept the refusal.
      const missing = performance
        .getEntriesByType("resource")
        .filter((r) => r.responseStatus >= 400 && r.name.startsWith(location.origin + "/"))
        .map((r) => r.name);
      await Promise.allSettled([...new Set([it.src || it.href, ...missing])].map((url) => fetch(url, { cache: "reload" })));
      if (asked) history.replaceState(null, "", asked);
      location.reload();
    },
    true,
  );
})();
