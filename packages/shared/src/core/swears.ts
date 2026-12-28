import type { DgResults, DgWord } from "./transcript";

/** Never an innocent word, whatever language Deepgram thinks it heard. */
const ALWAYS = [/fuck/, /shit(?!ake)/, /bitch/, /assh?oles?$/, /^(dumb|jack|bad|smart)ass(es)?$/, /^cocksuck/, /^cunts?$/, /^nigg(a|er)[sz]?$/];

/** Swearing in English, but ordinary words elsewhere ("Hell" and "dick" in German). */
const ENGLISH = [
  /^(god)?dam(n|ned|nit|mit)$/,
  /^hell$/,
  /^ass(es)?$/,
  /^arse(s|holes?)?$/,
  /bastard/,
  /^crap(s|py|ped)?$/,
  /^piss/,
  /^(prick|cock|tit)s?$/,
  /^titties$/,
  /^(pussy|pussies)$/,
  /^(slut|whore|twat)(s|ty)?$/,
  /^wank(er|ers|ing)?$/,
  /^fag(s|got|gots)?$/,
  /^retard(s|ed)?$/,
];

/** Deepgram's own profanity filter isn't used: it misses words ("hell") and hides names ("Dick Van Dyke"). */
export function isSwear(word: DgWord, spokenLanguage = "multi"): boolean {
  const language = word.language ?? spokenLanguage;
  const english = language === "multi" || language.startsWith("en");
  const text = word.word.toLowerCase().replace(/[^a-z-]/g, "");
  return [text.replace(/-/g, ""), ...text.split("-")].some((part) => {
    if (!part) return false;
    if (ALWAYS.some((r) => r.test(part))) return true;
    if (!english) return false;
    // A capital means the name.
    if (/^dicks?$/.test(part)) return !/^\W*D/.test(word.punctuated_word ?? "");
    return ENGLISH.some((r) => r.test(part));
  });
}

/** The same results with every swear shown as "…" (which dubbing reads as a pause). */
export function maskSwears(msg: DgResults, isMasked: (word: DgWord) => boolean): DgResults {
  const alt = msg.channel?.alternatives?.[0];
  if (!alt?.words?.some((w) => isMasked(w))) return msg;
  const words = alt.words.map((w) => {
    if (!isMasked(w)) return w;
    const ending = /[.,!?]+$/.exec(w.punctuated_word ?? "")?.[0] ?? "";
    return { ...w, word: "…", punctuated_word: `…${ending}` };
  });
  const transcript = words.map((w) => w.punctuated_word ?? w.word).join(" ");
  return { ...msg, channel: { ...msg.channel, alternatives: [{ ...alt, words, transcript }] } };
}
