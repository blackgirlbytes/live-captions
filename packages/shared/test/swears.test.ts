import { describe, expect, it } from "vitest";
import { isSwear, maskSwears } from "../src/core/swears";
import type { DgResults } from "../src/core/transcript";

const word = (punctuated: string, language?: string) => ({
  word: punctuated.toLowerCase().replace(/[.,!?]/g, ""),
  punctuated_word: punctuated,
  start: 0,
  end: 0.3,
  language,
});

describe("isSwear", () => {
  it.each(["fuck", "Motherfuckers!", "bullshit.", "damn", "goddamn", "hell", "ass", "bad-ass", "assholes", "bitch,", "crappy", "pissed", "dick", "hell's"])("catches %s", (w) => {
    expect(isSwear(word(w))).toBe(true);
  });

  it.each(["class", "hello", "shell", "Arsenal", "arsenic", "shiitake", "shitake", "assess", "cocktail", "peacock", "scrap", "Dick", "retardant", "title", "grass", "he'll", "he’ll"])("leaves %s alone", (w) => {
    expect(isSwear(word(w))).toBe(false);
  });

  it("only applies English-only swears to English", () => {
    expect(isSwear(word("hell", "de"))).toBe(false);
    expect(isSwear(word("hell"), "de")).toBe(false);
    expect(isSwear(word("hell"), "en")).toBe(true);
    expect(isSwear(word("fuck", "de"))).toBe(true);
  });
});

describe("maskSwears", () => {
  const results = (...words: ReturnType<typeof word>[]): DgResults => ({
    type: "Results",
    start: 0,
    duration: 1,
    channel: { alternatives: [{ transcript: words.map((w) => w.punctuated_word).join(" "), words }] },
  });

  it("replaces swears in the words and the transcript, keeping punctuation", () => {
    const alt = maskSwears(results(word("What"), word("the"), word("hell?")), isSwear).channel.alternatives[0]!;
    expect(alt.transcript).toBe("What the …?");
    expect(alt.words!.map((w) => w.punctuated_word)).toEqual(["What", "the", "…?"]);
  });

  it("returns clean results untouched", () => {
    const clean = results(word("Hello."));
    expect(maskSwears(clean, isSwear)).toBe(clean);
  });
});
