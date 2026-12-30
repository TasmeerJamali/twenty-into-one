// Coming in: a private session in this browser, a shared password, or an account with passkeys.
// With passkeys the device keeps the private key; only the public answer is sent.
import { $, h, api, state, plain, sure, on401 } from "./kit.js";
let joining = false,
  channel = null,
  expiry = 0,
  busy = false,
  after = null,
  preview = null;
const able = () =>
  typeof PublicKeyCredential !== "undefined" &&
  ["parseCreationOptionsFromJSON", "parseRequestOptionsFromJSON"].every(
    (n) => typeof PublicKeyCredential[n] === "function",
  ) &&
  typeof PublicKeyCredential.prototype.toJSON === "function";
const members = () => state.config?.access === "passkeys";

function choose(isNew) {
  joining = isNew;
  $("inviteCode").value = "";
  $("invited").hidden = !isNew;
  $("inviteCode").required = isNew;
  $("useKey").setAttribute("aria-pressed", String(!isNew));
  $("inviteTab").setAttribute("aria-pressed", String(isNew));
  $("gateTitle").textContent = isNew ? "Join the studio." : "Welcome back.";
  $("openStudio").textContent = isNew ? "Create a passkey" : "Sign in with a passkey";
  $("gateError").hidden = true;
  $("gateIntro").textContent = isNew
    ? "Enter your invite and create a passkey. Your device will ask you to confirm."
    : "Your passkey opens your own lessons. Each one stays for seven days.";
  if (!able()) {
    $("gateError").textContent =
      "This browser can't use passkeys here. Open the studio in a current browser, over HTTPS.";
    $("gateError").hidden = false;
    $("openStudio").disabled = true;
  }
}
/** Leave everything behind: another tab or the server ended this session. */
export function leave(tell = true) {
  clearTimeout(expiry);
  if (tell) channel?.postMessage("changed");
  for (const d of document.querySelectorAll("dialog[open]")) d.close();
  document.querySelectorAll("video").forEach((v) => v.pause());
  document.body.hidden = true;
  location.replace("/studio");
}
function showMember() {
  const a = state.config?.account;
  if (!a) return;
  $("accountBar").hidden = false;
  $("memberName").textContent = "Passkeys for " + a.alias;
  $("shelfNotice").textContent = "These lessons belong to your account. Each one stays for seven days.";
  clearTimeout(expiry);
  if (a.remaining > 0) expiry = setTimeout(() => leave(false), a.remaining * 1000 + 250); // the server checks its own clock too
}
async function ceremony(payload) {
  if (!able()) throw Error("This browser can't use passkeys.");
  let step = await api("/auth/begin", payload);
  for (let i = 0; i < 2; i++) {
    const creating = step.operation === "create",
      publicKey = PublicKeyCredential[
        creating ? "parseCreationOptionsFromJSON" : "parseRequestOptionsFromJSON"
      ](step.options);
    let key;
    try {
      key = creating
        ? await navigator.credentials.create({ publicKey })
        : await navigator.credentials.get({ publicKey });
    } catch (e) {
      throw Error(
        e.name === "InvalidStateError"
          ? "This passkey is already registered. Use another device or password manager."
          : "The passkey wasn't confirmed. Try again with a device you registered.",
      );
    }
    if (!key) throw Error("No passkey was chosen.");
    step = await api("/auth/finish", { credential: key.toJSON() });
    if (step.ok) return step;
    if (step.operation !== "create") break;
  }
  throw Error("Start signing in again.");
}
async function signIn() {
  const code = $("inviteCode").value.trim(),
    isNew = joining,
    lock = (on) => {
      for (const id of ["inviteTab", "useKey"]) $(id).disabled = on;
    };
  lock(true);
  $("openStudio").textContent = "Waiting for your device…";
  try {
    const reply = await ceremony({
      purpose: isNew ? "register" : "signin",
      invite: isNew ? code : "",
      agree: true,
    });
    state.config.account = reply.account;
    state.config.signed = true;
    showMember();
    channel?.postMessage("changed");
    return reply;
  } finally {
    lock(false);
    $("openStudio").textContent = isNew ? "Create a passkey" : "Sign in with a passkey";
  }
}
/** Asks once, then goes on with what you wanted. A prepared lesson can come back with the session itself. */
export function enter(action, prepared = null) {
  if (state.logged) return action();
  after = action;
  preview = state.config?.prepared?.includes(prepared) ? prepared : null;
  $("gateError").hidden = true;
  if (members()) {
    $("login").reset();
    choose(false);
  }
  if (!$("gate").open) $("gate").showModal();
}
export function setupGate({ openJob }) {
  if (state.config.free) return; // nobody signs in there
  $("pass").hidden = !state.config.locked || members();
  $("login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const b = $("openStudio");
    if (b.disabled) return;
    b.disabled = true;
    $("gateError").hidden = true;
    let reply;
    try {
      reply = members()
        ? await signIn()
        : await api("/session", { password: $("password").value, agree: true, preview });
    } catch (err) {
      $("gateError").textContent = err.message;
      $("gateError").hidden = false;
      return;
    } finally {
      b.disabled = false;
    }
    $("gate").close();
    $("password").value = $("inviteCode").value = "";
    state.logged = true;
    reply.lesson ? openJob(reply.lesson.id, reply.lesson) : after?.();
  });
  $("gate").addEventListener("cancel", (e) => {
    if (!state.logged) e.preventDefault();
  }); // there is nothing behind it to go back to
  // Pressed twice, Escape closes it all the same.
  $("gate").addEventListener("close", () => !state.logged && !busy && $("gate").showModal());
  on401.run = () => {
    if (state.config?.account) return leave(false);
    state.logged = false;
    const back = after;
    enter(back || (() => location.reload()));
  };
  if (members()) accounts();
}
async function refresh() {
  const m = await api("/account");
  $("keySummary").textContent =
    `Studio ${m.alias}. You are signed in ${m.sessions > 1 ? `in ${m.sessions} places` : "only here"}.`;
  $("keyList").replaceChildren(
    ...m.keys.map((k) =>
      h(
        "li.keyRow",
        h(
          "div",
          h("strong", k.current ? "The passkey you are using" : "Passkey " + k.ref.slice(-5)),
          h("small", "Added " + new Date(k.created * 1000).toLocaleString()),
        ),
        m.keys.length > 1 &&
          plain("Remove", () =>
            act(async () => {
              if (
                !(await sure(
                  "Remove this passkey?",
                  "Remove it",
                  "You confirm with another passkey, and every device is signed out.",
                ))
              )
                return;
              await ceremony({ purpose: "remove", key: k.ref });
              leave();
            }),
            { "aria-label": k.current ? "Remove the passkey you are using" : `Remove passkey ${k.ref.slice(-5)}` },
          ),
      ),
    ),
  );
  $("addKey").hidden = m.keys.length >= 5;
}
async function act(run) {
  if (busy) return;
  busy = true;
  $("memberStatus").textContent = "";
  const all = $("accountPanel").querySelectorAll("button");
  for (const b of all) b.disabled = true;
  try {
    await run();
  } catch (e) {
    $("memberStatus").textContent = e.message;
  } finally {
    busy = false;
    for (const b of $("accountPanel").querySelectorAll("button")) b.disabled = false;
  }
}
function accounts() {
  $("keyChoices").hidden = false;
  $("storageNotice").textContent =
    "The studio stores a random member code, your public passkey records and session identifiers. Your device keeps the private key. Sessions last 12 hours. Files, captions and projects expire after seven days. Delete projects or the account in My lessons. Accounts expire after 90 days without signing in. Anyone with your active session cookie can open your lessons.";
  $("useKey").onclick = () => choose(false);
  $("inviteTab").onclick = () => {
    choose(true);
    $("inviteCode").focus();
  };
  $("manageKeys").onclick = () => {
    $("keyList").replaceChildren();
    $("keySummary").textContent = "Looking up your passkeys…";
    $("accountPanel").querySelector("details").open = false;
    $("accountPanel").showModal();
    act(refresh);
  };
  $("closeAccount").onclick = () => $("accountPanel").close();
  $("accountPanel").addEventListener("cancel", (e) => busy && e.preventDefault());
  $("addKey").onclick = () =>
    act(async () => {
      $("memberStatus").textContent = "Confirm your passkey, then save the new one.";
      await ceremony({ purpose: "authorize_add" });
      await refresh();
      $("memberStatus").textContent = "Passkey added.";
    });
  $("deleteMember").onclick = () =>
    act(async () => {
      if (
        !(await sure(
          "Delete your account?",
          "Delete everything",
          "All your lessons and passkeys go with it. This can't be undone.",
        ))
      )
        return;
      await ceremony({ purpose: "delete" });
      leave();
    });
  $("signout").onclick = async () => {
    await api("/session/end", {});
    leave();
  };
  $("signoutAll").onclick = () =>
    act(async () => {
      await api("/session/end", { everywhere: true });
      leave();
    });
  if ("BroadcastChannel" in window) {
    channel = new BroadcastChannel("twenty-into-one-access");
    channel.onmessage = () => leave(false);
  }
  addEventListener("pageshow", (e) => e.persisted && leave(false));
  document.addEventListener("visibilitychange", async () => {
    if (document.hidden || !state.config?.account) return;
    try {
      const now = await api("/config");
      if (now.account?.page !== state.config.account.page) leave(false);
    } catch {
      /* a dropped connection does not end the session */
    }
  });
  showMember();
}
