// Finds the finished lesson for a question, in the visitor's own browser. These are the rules of library.py, one by one;
// tests/test_free_site.py asks both the same few thousand questions and compares the answers. The word lists come from
// ops/free_site.py, so there is only one place to change them. No lookbehind here: iPhones before iOS 16.4 don't know it.
const ERRORS = "attribute|import|indentation|index|key|name|syntax|type|value";
const TYPED = [
  [/\bjava\s+script\b/g, "javascript"],
  [/\breact\.?\s?js\b/g, "react"],
  [/\b(?:python|phyton|phython|py)(?:\s?[23](?:\.\d+)*)?\b/g, "python"],
  [/\bhtml\s?5\b/g, "html"],
  [/\bcss\s?3\b/g, "css"],
  [/\bpsql\b/g, "postgresql"],
  [/\bgit hub\b/g, "github"],
  [/\bchat gpt\b/g, "chatgpt"],
  [/\ba\.i\b\.?/g, "ai"],
  [/\bcicd\b/g, "ci cd"],
  [/\bdata base/g, "database"],
  [/\bdsa\b/g, "data structures"],
  [/\blink(?:ed)?\s?list/g, "linked list"],
  [/\b(for|while)loop/g, "$1 loop"],
  [/\bifelse\b/g, "if else"],
  [/\bbigo\b/g, "big o"],
  [/\bttest\b/g, "t test"],
  [/\bchi[\s-]?squared?\b/g, "chi square"],
  [/\bkmeans\b/g, "k means"],
  [/\bstd\.?\s?dev(?:iation)?\b/g, "standard deviation"],
  [/\blin\.?\s?alg\b\.?/g, "linear algebra"],
  [/\bprob\b/g, "probability"],
  [/\beigen (value|vector)/g, "eigen$1"],
  [/\bgradient decent\b/g, "gradient descent"],
  [/\bback propagation\b/g, "backpropagation"],
  [/\bweb\s?dev\b/g, "web development"],
  [/\b(front|back)end\b/g, "$1 end"],
  [/\bfullstack\b/g, "full stack"],
  [/\binheritence\b/g, "inheritance"],
  [/\bmalwear\b/g, "malware"],
  [/\b(?:wat|wut)\b/g, "what"],
  [/\btherom\b|\btheorm\b/g, "theorem"],
  [/\ba\s?\*(?!\w)/g, "a star"],
  [/(^|[^=<>!])={2,3}(?!=)/g, "$1 equality operator "],
  [/\b0?\.1\s*\+\s*0?\.2\b.*/g, "floating point"],
  [/\butf[\s-]?(?:8|16|32)\b/g, "unicode"],
  [/\b(?:2|two)[\s-]?factor\b(?: auth\b)?/g, "two factor authentication"],
  [/\bauthentication authentication\b/g, "authentication"],
  [/\btwos complement\b/g, "two's complement"],
  [/(?:\b(?:binary )?tree )?(?:\btraversal )?\b(in|pre|post)-?order\b(?: traversal)?/g, "$1 order traversal"],
  [/\b3rd\b/g, "third"],
  [/\bmod arithmetic\b/g, "modular arithmetic"],
  [/\bdata\s?frame/g, "data frame"],
  [/\bgarbage collector\b/g, "garbage collection"],
  [/\bimaginary numbers?\b/g, "complex numbers"],
  [/\bloop(?:ing)? (?:through|over)\b/g, "iterate over"],
  [/\bundo (?:the |my |a )?(?:last )?commit\b/g, "git reset"],
  [new RegExp(`\\b(${ERRORS})(?:error\\b.*| error\\s*:.*)`, "g"), "$1 error"],
  [/\bindentation error\b/g, "indentation"],
];
const ELSEWHERE =
  /(?:^|[^\w+#])(?:c\+\+|c#|\.net|f#|objective.c|java|kotlin|swift|rust|golang|go lang|ruby|php|typescript|scala|perl|matlab|next\.?js|node\.?\s?js|vue(?:\.?js)?|angular|svelte|laravel|spring boot|unity|unreal|blender|photoshop|figma|excel|solidity|flutter|dart|decimals? (?:numbers? )?(?:in)?to binary)(?![\w+#])/i;
const BARE = "algorithms?|methods?|techniques?|statements?|commands?|keywords?|syntax|concepts?|attacks?|relationships?";
const ADDED = new RegExp(`(?: (?:${BARE}))+$`),
  ONLY = new RegExp(`^(?:${BARE})$`);

/** A question the way the lectures would write it, in small letters. */
export function written(topic) {
  let text = topic
    .replace(/[’‘]/g, "'")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  for (const [typed, meant] of TYPED) text = text.replace(typed, meant);
  return text;
}
export const tidy = (topic) =>
  written(topic)
    .replace(/\bi\/o\b/g, "input output")
    .replace(/(^|[^.\w])io\b/g, "$1input output")
    .replace(/\bci\/cd\b/g, "ci")
    .replace(/\bo\(\s*[n1 log^*²]+\s*\)/g, "big o")
    .replace(/'s\b|'/g, "")
    .match(/[a-z0-9]+/g) || [];

const KEYS = {};
["qwertyuiop", "asdfghjkl", "zxcvbnm"].forEach((letters, row) =>
  [...letters].forEach((letter, column) => (KEYS[letter] = [row, column + row / 2])),
);
const ALIKE = ["ck", "cs", "sz"],
  VOWEL = /[aeiouy]/;
/** Two letters somebody may mix up: neighbours on the keyboard, or alike by ear. */
const mistaken = (a, b) => {
  if ((VOWEL.test(a) && VOWEL.test(b)) || ALIKE.includes(a < b ? a + b : b + a)) return true;
  const [r, x] = KEYS[a],
    [s, y] = KEYS[b];
  return Math.abs(r - s) <= 1 && Math.abs(x - y) <= 1;
};
/** One letter missing, one too many, one mistaken, or two swapped. */
function slip(typed, meant) {
  if (typed.length === meant.length) {
    const wrong = [...typed].flatMap((a, n) => (a === meant[n] ? [] : [n]));
    if (wrong.length === 2 && wrong[1] === wrong[0] + 1)
      return typed[wrong[0]] === meant[wrong[1]] && typed[wrong[1]] === meant[wrong[0]];
    return wrong.length === 1 && mistaken(typed[wrong[0]], meant[wrong[0]]);
  }
  const [short, long] = typed.length < meant.length ? [typed, meant] : [meant, typed];
  for (let n = 0; n < long.length; n++) if (long.slice(0, n) + long.slice(n + 1) === short) return true;
  return false;
}
const once = (list) => [...new Set(list)];

/** `lists` is open/words.json, `lessons` is open/list.json in its own order, `said` gives the words the lectures use. */
export function finder(lists, lessons, said) {
  const filler = new Set(lists.filler),
    keep = lists.keep,
    aliases = new Map(Object.entries(lists.aliases)),
    whole = new Map(lists.whole.map(([a, b, c]) => [a + " " + b, c])),
    places = new Map(Object.entries(lists.places)),
    single = new Map(Object.entries(lists.single)),
    entire = new Set(lists.entire),
    phrases = new Set(lists.phrases);

  function root(word) {
    if (entire.has(word)) return word;
    if (word.endsWith("ies") && word.length > 5) word = word.slice(0, -3) + "y";
    else if (word.endsWith("es") && word.length > 4) word = word.slice(0, -2);
    else if (word.endsWith("s") && !word.endsWith("ss") && word.length > 3) word = word.slice(0, -1);
    if (word.endsWith("ing") && word.length > 5) word = word.slice(0, -3);
    if (word.endsWith("e") && word.length > 3) word = word.slice(0, -1);
    if (word.length > 3 && word.at(-1) === word.at(-2) && !"aeiousz".includes(word.at(-1))) word = word.slice(0, -1);
    return word;
  }
  /** Splits a request into places (languages) and the ideas it is about. */
  function parse(topic) {
    const words = tidy(topic);
    let ideas = [],
      where = [],
      run = [],
      taken = false;
    const flush = () => {
      for (let i = 0; i < run.length; ) {
        let size = Math.min(4, run.length - i),
          phrase;
        for (; size > 0; size--) {
          phrase = run.slice(i, i + size).join(" ");
          if (size === 1 || aliases.has(phrase) || phrases.has(phrase)) break;
        }
        ideas.push(phrase);
        i += size;
      }
      run = [];
    };
    words.forEach((word, n) => {
      const before = n ? words[n - 1] : "";
      if (taken) return void (taken = false);
      const pair = whole.get(word + " " + words[n + 1]);
      if (pair) {
        flush();
        ideas.push(pair);
        taken = true;
      } else if (keep[word]?.includes(before)) run.push(word);
      else if (
        filler.has(word) ||
        ((word === "language" || word === "lang") && (places.has(before) || single.has(before)))
      ) {
        if (run.length && ["of", "in", "the", "and", "to", "first"].includes(word)) return;
        flush();
      } else if (
        places.has(word) ||
        (single.has(word) && words.length > 1 && (before === "in" || before === "" || n === words.length - 1))
      ) {
        flush();
        where.push(places.get(word) || single.get(word));
      } else run.push(word);
    });
    flush();
    ideas = once(ideas);
    where = once(where).filter((p) => !ideas.includes(p));
    return ideas.length ? [ideas, where] : [where, []];
  }
  const key = (ideas, where) =>
      ideas.length
        ? ideas
            .map((idea) => tidy(aliases.get(idea) ?? idea).map(root).join(" "))
            .sort()
            .join("+") + "@" + [...where].sort().join("+")
        : "",
    bag = (ideas, where) =>
      once(ideas.flatMap((idea) => idea.split(" ").map(root)))
        .sort()
        .join(" ") + "@" + [...where].sort().join(" "),
    bare = (name) => name.replace(ADDED, "");

  // Finished lessons by the very words somebody types, by the ideas in them, and by their words in any order. The first
  // lesson that claims a name keeps it.
  const typed = new Map(),
    known = new Map(),
    loose = new Map(),
    first = (map, k, n) => map.has(k) || map.set(k, n);
  lessons.forEach((l, n) => {
    for (const name of [l.topic, ...l.names, l.title]) {
      const [ideas, where] = parse(name),
        k = key(ideas, where);
      first(typed, tidy(name).join(" "), n);
      if (k) {
        first(known, k, n);
        first(loose, bag(ideas, where), n);
      }
    }
  });
  lessons.forEach((l, n) => {
    for (const name of [l.topic, ...l.names]) {
      const short = bare(tidy(name).join(" "));
      if (short) first(typed, short, n);
    }
  });
  /** Is this lesson in the language asked for? */
  const taught = (n, where) => where.every((place) => lessons[n].in.includes(place));
  function finished(ideas, where) {
    for (const [map, name] of [
      [known, key],
      [loose, bag],
    ]) {
      let n = map.get(name(ideas, where));
      if (n !== undefined) return n;
      if (where.length) {
        n = map.get(name(ideas, []));
        if (n !== undefined && taught(n, where)) return n;
      }
    }
    const short = ideas.filter((i) => !ONLY.test(i)).map(bare);
    return short.length && short.join("|") !== ideas.join("|") ? finished(short, where) : undefined;
  }
  function find(topic) {
    const words = tidy(topic).join(" "),
      [ideas, where] = parse(topic);
    if (!typed.has(words) && (ELSEWHERE.test(written(topic)) || !ideas.length || ideas.length > 8)) return undefined;
    return typed.get(words) ?? finished(ideas.length ? ideas : [words], where);
  }

  /** "Pyhton loops" as "python loops". Only for a word nobody says in all these lectures and that is one slip away from the
      name of a topic. */
  let vocabulary = null;
  async function spelled(topic) {
    const all = tidy(topic);
    if (!all.some((w) => w.length > 4) || all.length > 12) return topic;
    const strange = (topic.match(/[A-Za-z]{5,}/g) || []).filter((w) => {
      const k = w.toLowerCase();
      return !places.has(k) && !filler.has(k) && !aliases.has(k);
    });
    if (!strange.length) return topic;
    const heard = await said();
    vocabulary ??= new Map(lists.vocabulary);
    return topic.replace(/[A-Za-z]{5,}/g, (typed) => {
      const word = typed.toLowerCase();
      if (!strange.includes(typed) || heard.has(word)) return typed;
      let near = [...vocabulary.keys()].filter(
        (w) => w[0] === word[0] && Math.abs(w.length - word.length) < 2 && slip(word, w),
      );
      if (word.length === 5)
        near = near.filter((w) => w.length > 5 || [...w].sort().join("") === [...word].sort().join(""));
      return near.length ? near.reduce((a, b) => (vocabulary.get(b) > vocabulary.get(a) ? b : a)) : typed;
    });
  }

  // Lessons whose names share the rare words of a question, for when there is none on exactly that. A word that only a step
  // mentions is no reason: "limits" would bring up shortest paths.
  const bags = lessons.map((l) => new Set([l.title, l.topic, ...l.names].flatMap(tidy).map(root))),
    titles = lessons.map((l) => new Set(tidy(l.title).map(root))),
    often = new Map();
  for (const b of bags) for (const w of b) often.set(w, (often.get(w) || 0) + 1);
  const weight = (w) => Math.log(1 + lessons.length / (often.get(w) || 0.5));
  function near(topic) {
    const words = once(tidy(topic).filter((w) => !filler.has(w)).map(root)),
      all = words.reduce((s, w) => s + weight(w), 0);
    if (!all) return [];
    return bags
      .map((b, n) => [n, words.reduce((s, w) => s + (b.has(w) ? weight(w) : 0), 0) / all])
      .filter(([, share]) => share >= 0.6)
      // Among equals the ones that carry the words in their title, where the visitor can see them.
      .map(([n, share]) => [n, share, words.filter((w) => titles[n].has(w)).length])
      .sort((a, b) => b[1] - a[1] || b[2] - a[2] || lessons[a[0]].names.length - lessons[b[0]].names.length)
      .slice(0, 3)
      .map(([n]) => n);
  }

  /** The number of the lesson for a question, how the question was read, and what is close to it. */
  async function answer(topic) {
    const read = await spelled(topic).catch(() => topic),
      n = find(read);
    return { n, read: read === topic ? null : read, near: n === undefined ? near(read) : [] };
  }
  return { answer, find, spelled, near, parse };
}
