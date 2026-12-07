// Step "samtale": a text conversation in Beskeder where she has to answer.
// Someone (week 3: Brian) writes, "…" while typing, and ends with a riddle; she
// answers in a real iMessage field at the bottom. A wrong answer gets a teasing
// reply (a near miss its own), the right one his "rigtig" texts. With "næste"
// more riddles follow, in the same thread; after the last one the step is done.
// It is not an app on the home screen: it lives in Beskeder in the dock, and
// with "efter" a banner announces it a moment after that step is done.
//
//   { "type": "samtale", "navn": "Brian", "fra": "Brian", "avatar": "🧖‍♂️",
//     "efter": "innercise", "klaret": "I er rykket ind fra ventelisten!",
//     "beskeder": ["Hej Anne …", "Kun de modige …"],   his texts, the riddle last
//     "svar": ["kilt"],                                 accepted answers
//     "næsten": { "skørt": "Det er IKKE et skørt 😤" },  near misses (after cleaning)
//     "forkert": ["Nej 😏", "Haha nej 🔥"],              wrong answers, in turn
//     "rigtig": ["KILT! …"],                            his texts after the right answer
//     "næste": [ { "beskeder": […], "svar": […], "næsten": {…}, "forkert": […], "rigtig": […] } ] }
//
// Answers ignore case, spaces, punctuation and emoji. A "næsten" key matches
// when the answer contains it. Progress is kept (advent:<uge>:samtale): once
// read, the conversation opens with everything so far already there, and a
// solved riddle stays solved.

import { h, button, store } from "/felles.js";
import { beep } from "/trin.js";

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const norm = (s) => String(s ?? "").toLocaleLowerCase("da").replace(/[^\p{L}\p{N}]/gu, "");
const list = (x) => [].concat(x ?? []);

export default function samtale(cfg, { slug, done }) {
  const rounds = [cfg, ...list(cfg.næste)].map((r) => ({
    beskeder: list(r.beskeder),
    answers: list(r.svar).map(norm).filter(Boolean),
    near: Object.entries(r.næsten ?? {}).map(([k, v]) => [norm(k), v]).filter(([k]) => k),
    wrong: list(r.forkert ?? "Nej 😏 Prøv igen."),
    right: list(r.rigtig ?? "Rigtigt! 🎉"),
  }));
  // { runde: riddles solved, svar: her right answers, set: the first texts were read }
  const saved = store(`advent:${slug}:samtale`);
  const was = saved.get();
  const state = was && typeof was === "object"
    ? { runde: Math.min(was.runde ?? 0, rounds.length), svar: list(was.svar), set: !!was.set }
    : { runde: 0, svar: [], set: !!was };
  const save = () => saved.set(state);
  let misses = 0;
  let busy = false; // he is typing: her answer waits

  const root = h("div", "app samtale");
  // (Not .sms-thread: Finn's thread on the same phone hides those.)
  const thread = h("div", "samtale-thread");
  const head = h("div", "sms-head");
  // ‹ = the phone's own home indicator (back to the home screen).
  const back = button("‹", "sms-back", () => root.closest(".iph-screen")?.querySelector(".iph-homebar")?.click());
  back.setAttribute("aria-label", "Tilbage");
  head.append(back, h("span", "sms-avatar", cfg.avatar ?? "🙂"), h("span", "sms-name", cfg.fra ?? cfg.navn ?? ""));
  const msgs = h("div", "sms-list");
  const form = h("form", "sms-input samtale-input");
  const plus = h("span", "sms-plus", "+");
  const input = h("input", "sms-field samtale-field");
  Object.assign(input, { type: "text", placeholder: "iMessage", autocomplete: "off", spellcheck: false, enterKeyHint: "send" });
  input.setAttribute("aria-label", "Skriv en besked");
  input.setAttribute("autocapitalize", "sentences");
  const send = h("button", "samtale-send");
  send.type = "submit";
  send.setAttribute("aria-label", "Send");
  send.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 4.5 5.5 11l1.4 1.4 4.1-4.1V19.5h2V8.3l4.1 4.1 1.4-1.4z"/></svg>';
  form.append(plus, input, send);
  thread.append(head, msgs, form);
  root.append(thread);

  // A tap in the thread skips the wait. When she leaves, the element is
  // dropped: the loop may run on unseen (state is saved), but stays quiet.
  let skip = null;
  const wait = (ms) => new Promise((r) => {
    const t = setTimeout(r, reducedMotion ? 0 : ms);
    skip = () => { clearTimeout(t); r(); };
  });
  msgs.addEventListener("click", () => skip?.());
  const here = () => root.isConnected;
  const toBottom = () => { msgs.scrollTop = msgs.scrollHeight; };
  const time = () => new Date().toLocaleTimeString("da-DK", { hour: "2-digit", minute: "2-digit" }).replace(".", ":");
  const bubble = (text, mine = false, animate = true) => h("div", `sms-bubble${mine ? " me" : ""}${animate ? " pop" : ""}`, text);
  const finishedAll = () => state.runde >= rounds.length;
  const sync = () => { send.disabled = busy || finishedAll() || !input.value.trim(); };
  input.addEventListener("input", sync);

  /** His texts, one by one with "…" in between. */
  async function type(texts) {
    busy = true;
    sync();
    for (const text of list(texts)) {
      const typing = h("div", "sms-bubble sms-typing");
      typing.append(h("i"), h("i"), h("i"));
      msgs.append(typing);
      toBottom();
      await wait(Math.min(2200, 600 + text.length * 16));
      typing.replaceWith(bubble(text));
      if (here()) beep(880, 40);
      toBottom();
      await wait(450);
    }
    busy = false;
    sync();
  }

  async function finish() {
    await wait(1200);
    if (here()) done();
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || busy || finishedAll()) return;
    const r = rounds[state.runde];
    input.value = "";
    busy = true; // nothing more until he has answered
    sync();
    msgs.querySelector(".samtale-leveret")?.remove();
    msgs.append(bubble(text, true), h("p", "sms-day samtale-leveret", "Leveret"));
    beep(1320, 50);
    toBottom();
    await wait(700);
    const a = norm(text);
    if (r.answers.includes(a)) {
      state.svar[state.runde] = text;
      state.runde++;
      save();
      misses = 0;
      const next = rounds[state.runde];
      if (!next) input.blur();
      await type([...r.right, ...(next?.beskeder ?? [])]);
      if (!next) return finish();
    } else {
      const hit = r.near.find(([k]) => a.includes(k));
      await type(hit ? hit[1] : r.wrong[misses++ % r.wrong.length]);
    }
    if (here()) input.focus({ preventScroll: true });
  });

  async function start() {
    msgs.replaceChildren(h("p", "sms-day", `I dag ${time()}`));
    // Everything so far, as it was.
    const shown = (texts, mine = false) => msgs.append(...list(texts).map((t) => bubble(t, mine, false)));
    for (let i = 0; i < state.runde; i++) {
      shown(rounds[i].beskeder);
      shown(state.svar[i] ?? "", true);
      shown(rounds[i].right);
    }
    if (finishedAll()) {
      requestAnimationFrame(toBottom);
      sync();
      return finish(); // she left before it was done
    }
    if (state.set) {
      shown(rounds[state.runde].beskeder);
      requestAnimationFrame(toBottom);
      sync();
      return;
    }
    await wait(500);
    await type(rounds[0].beskeder);
    state.set = true;
    save();
  }
  sync();
  start();

  return { el: root };
}
