// The first script on a page of the free site, and a small one: it is there before anything else can go wrong. It is written
// the old way on purpose, so that an old browser can read it too.
(function () {
  var doc = document;
  /** A line at the bottom of the screen, for the two things that a page can't show by itself. */
  function tell(text) {
    function put() {
      var p = doc.createElement("p"),
        look = { position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 999, margin: 0, padding: "14px 18px", background: "#161514", color: "#fff" };
      for (var k in look) p.style[k] = look[k];
      p.setAttribute("role", "alert");
      p.textContent = text;
      doc.body.appendChild(p);
    }
    if (doc.body) put();
    else doc.addEventListener("DOMContentLoaded", put);
  }

  // ---- older phones ----
  // The other scripts can be read since Chrome 85 and Safari 14, both from 2020. Promise.any came with the same versions.
  if (!window.Promise || !Promise.any)
    return tell("This browser is too old for these pages. Update it, or open them on another device.");
  // What they use and browsers from 2021 and 2022 don't have yet.
  function add(to, name, does) {
    if (to && !to[name]) Object.defineProperty(to, name, { value: does, writable: true, configurable: true });
  }
  function at(i) {
    i = Math.trunc(i) || 0;
    return this[i < 0 ? this.length + i : i];
  }
  add(Array.prototype, "at", at);
  add(String.prototype, "at", at);
  add(Array.prototype, "findLastIndex", function (fits) {
    for (var i = this.length - 1; i >= 0; i--) if (fits(this[i], i, this)) return i;
    return -1;
  });
  if (!window.HTMLDialogElement) {
    var plain = window.HTMLUnknownElement.prototype;
    add(plain, "showModal", function () {
      this.setAttribute("open", "");
    });
    add(plain, "close", function (value) {
      if (!this.hasAttribute("open")) return;
      this.returnValue = value === undefined ? "" : String(value);
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    });
    Object.defineProperty(plain, "open", {
      get: function () {
        return this.hasAttribute("open");
      },
    });
  }
  // Chrome before 108 and Safari before 16 get the second version of the styles, made by older() in ops/free_site.py. Its rules
  // for narrow pieces of tape go by classes, which are set here: these browsers can't ask how wide a part of the page is.
  if (!CSS.supports("height", "1svh") || !CSS.supports("overflow", "clip")) {
    var measured = new ResizeObserver(function (parts) {
      parts.forEach(function (part) {
        [148, 190, 300, 440].forEach(function (most) {
          part.target.classList.toggle("under-" + most, part.contentRect.width <= most);
        });
      });
    });
    new MutationObserver(function () {
      [].forEach.call(doc.querySelectorAll("link[rel=stylesheet]"), function (link) {
        if (!/\.old\.css$/.test(link.href)) link.href = link.href.replace(/\.css$/, ".old.css");
      });
      [].forEach.call(doc.querySelectorAll(".piece, .pitch"), function (part) {
        measured.observe(part); // a second time changes nothing
      });
    }).observe(doc.documentElement, { childList: true, subtree: true });
  }

  // ---- the question ----
  // What you type never leaves your browser, also when you are faster than the rest of the page. Behind the # no host sees it.
  doc.addEventListener(
    "submit",
    function (e) {
      if (!("quiet" in e.target.dataset)) return;
      e.preventDefault();
      var topic = e.target.elements.topic.value.trim();
      location.href = e.target.action + (topic ? "#ask-" + encodeURIComponent(topic) : "#new");
    },
    true,
  );

  // ---- a file that doesn't come ----
  // In a crowd a host now and then answers "try later", and a weak line drops a connection. Without one of its scripts the page
  // would stay empty, so it loads itself again, up to three times a minute. What did arrive comes from the browser's memory.
  var KEY = "loaded-again",
    PAUSES = [300, 1200, 4000],
    asked = location.hash.indexOf("#ask-") === 0 && location.href, // the studio takes the question out of the address
    going = false;
  addEventListener(
    "error",
    function (e) {
      var it = e.target,
        times;
      if (going || !(it instanceof Element) || !it.matches("script, link[rel=stylesheet]")) return;
      if ((it.src || it.href).indexOf(location.origin + "/") !== 0) return; // what YouTube owes is asked for again by the lesson
      going = true;
      try {
        times = JSON.parse(sessionStorage.getItem(KEY) || "[]").filter(function (at) {
          return Date.now() - at < 60000;
        });
        sessionStorage.setItem(KEY, JSON.stringify(times.concat(Date.now())));
      } catch (_) {
        times = PAUSES; // nothing can be kept here, and a page that loads for ever is worse than one with a gap
      }
      if (times.length >= PAUSES.length) return tell("This page didn't arrive completely. Load it again in a minute.");
      setTimeout(
        function () {
          // Asked past the memory: a browser may have kept the refusal.
          var missing = [it.src || it.href];
          performance.getEntriesByType("resource").forEach(function (r) {
            if (r.responseStatus >= 400 && r.name.indexOf(location.origin + "/") === 0 && missing.indexOf(r.name) < 0)
              missing.push(r.name);
          });
          function again() {
            if (asked) history.replaceState(null, "", asked);
            location.reload();
          }
          Promise.all(
            missing.map(function (url) {
              return fetch(url, { cache: "reload" }).catch(function () {});
            }),
          ).then(again);
        },
        PAUSES[times.length] * (0.8 + Math.random() * 0.4),
      );
    },
    true,
  );
})();
