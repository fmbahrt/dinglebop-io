// Step "samtale": a text conversation in Beskeder where she has to answer.
// Someone (week 3: Brian) writes, "…" while typing, and ends with a riddle; she
// answers in a real iMessage field at the bottom. A wrong answer gets a teasing
// reply (a near miss its own), the right one his last texts, then the step is
// done. It is not an app on the home screen: it lives in Beskeder in the dock,
// and with "efter" a banner announces it a moment after that step is done.
//
//   { "type": "samtale", "navn": "Brian", "fra": "Brian", "avatar": "🧖‍♂️",
//     "efter": "innercise", "klaret": "I er rykket ind fra ventelisten!",
//     "beskeder": ["Hej Anne …", "Kun de modige …"],   his texts, the riddle last
//     "svar": ["kilt"],                                 accepted answers
//     "næsten": { "skørt": "Det er IKKE et skørt 😤" },  near misses (after cleaning)
//     "forkert": ["Nej 😏", "Haha nej 🔥"],              wrong answers, in turn
//     "rigtig": ["KILT! …", "Husk at tjekke ind i Bruce …"] }
//
// Answers ignore case, spaces, punctuation and emoji. A "næsten" key matches
// when the answer contains it. Once read, the conversation opens with his
// texts already there (advent:<uge>:samtale).

import { h, button, store } from "/felles.js";
import { beep } from "/trin.js";

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const norm = (s) => String(s ?? "").toLocaleLowerCase("da").replace(/[^\p{L}\p{N}]/gu, "");

export default function samtale(cfg, { slug, done }) {
  const answers = [].concat(cfg.svar ?? []).map(norm).filter(Boolean);
  const near = Object.entries(cfg.næsten ?? {}).map(([k, v]) => [norm(k), v]).filter(([k]) => k);
  const wrong = [].concat(cfg.forkert ?? ["Nej 😏 Prøv igen."]);
  const seen = store(`advent:${slug}:samtale`);
  let misses = 0;
  let busy = false; // he is typing: her answer waits
  let solved = false;
  let alive = true;

  const root = h("div", "app samtale");
  // (Not .sms-thread: Finn's thread on the same phone hides those.)
  const thread = h("div", "samtale-thread");
  const head = h("div", "sms-head");
  // ‹ = the phone's own home indicator (back to the home screen).
  const back = button("‹", "sms-back", () => root.closest(".iph-screen")?.querySelector(".iph-homebar")?.click());
  back.setAttribute("aria-label", "Tilbage");
  head.append(back, h("span", "sms-avatar", cfg.avatar ?? "🙂"), h("span", "sms-name", cfg.fra ?? cfg.navn ?? ""));
  const list = h("div", "sms-list");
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
  thread.append(head, list, form);
  root.append(thread);

  let skip = null;
  const wait = (ms) => new Promise((r) => {
    const t = setTimeout(r, reducedMotion ? 0 : ms);
    skip = () => { clearTimeout(t); r(); };
  });
  list.addEventListener("click", () => skip?.());
  const toBottom = () => { list.scrollTop = list.scrollHeight; };
  const time = () => new Date().toLocaleTimeString("da-DK", { hour: "2-digit", minute: "2-digit" }).replace(".", ":");
  const bubble = (text, mine = false, animate = true) => h("div", `sms-bubble${mine ? " me" : ""}${animate ? " pop" : ""}`, text);
  const sync = () => { send.disabled = busy || solved || !input.value.trim(); };
  input.addEventListener("input", sync);

  /** His texts, one by one with "…" in between. */
  async function type(texts) {
    busy = true;
    sync();
    for (const text of [].concat(texts)) {
      if (!alive) return;
      const typing = h("div", "sms-bubble sms-typing");
      typing.append(h("i"), h("i"), h("i"));
      list.append(typing);
      toBottom();
      await wait(Math.min(2200, 600 + text.length * 16));
      if (!alive) return;
      typing.replaceWith(bubble(text));
      beep(880, 40);
      toBottom();
      await wait(450);
    }
    busy = false;
    sync();
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || busy || solved) return;
    input.value = "";
    sync();
    list.querySelector(".samtale-leveret")?.remove();
    list.append(bubble(text, true), h("p", "sms-day samtale-leveret", "Leveret"));
    beep(1320, 50);
    toBottom();
    await wait(700);
    const a = norm(text);
    if (answers.includes(a)) {
      solved = true;
      input.blur();
      await type(cfg.rigtig ?? ["Rigtigt! 🎉"]);
      if (!alive) return;
      await wait(1200);
      if (alive) done();
      return;
    }
    const hit = near.find(([k]) => a.includes(k));
    await type(hit ? hit[1] : wrong[misses++ % wrong.length]);
    if (alive) input.focus({ preventScroll: true });
  });

  async function start() {
    list.replaceChildren(h("p", "sms-day", `I dag ${time()}`));
    const texts = [].concat(cfg.beskeder ?? []);
    if (seen.get()) {
      // Read before: the riddle is already there, straight to answering.
      list.append(...texts.map((t) => bubble(t, false, false)));
      requestAnimationFrame(toBottom);
      sync();
      return;
    }
    await wait(500);
    await type(texts);
    seen.set(true);
  }
  sync();
  start();

  return {
    el: root,
    activate() { alive = true; },
    deactivate() { alive = false; skip?.(); },
  };
}
