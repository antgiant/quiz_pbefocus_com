import { describe, expect, it } from "vitest";
import { isNumberWord, mergeNumberWords, numbersToDigits, ordinalSuffix } from "../assets/js/number-words.js";
import { normalizeAnswer } from "../assets/js/utils.js";
import { matchesWithSlips } from "../assets/js/answer-match.js";
import { gradeWritten, wordClassifier } from "../assets/js/answer-grader.js";
import { gradeBlanks } from "../assets/js/renderers.js";

describe("numbersToDigits", () => {
  it("turns numbers in words into digits", () => {
    expect(numbersToDigits("three days")).toBe("3 days");
    expect(numbersToDigits("Forty Days and forty nights")).toBe("40 Days and 40 nights");
    expect(numbersToDigits("seventy times seven")).toBe("70 times 7");
    expect(numbersToDigits("zero")).toBe("0");
  });

  it("joins the words of one number, with a space or a hyphen", () => {
    expect(numbersToDigits("Twenty-one days")).toBe("21 days");
    expect(numbersToDigits("ninety nine")).toBe("99");
    expect(numbersToDigits("one hundred twenty-five")).toBe("125");
    expect(numbersToDigits("one hundred and twenty")).toBe("120");
    expect(numbersToDigits("two thousand five hundred")).toBe("2500");
    expect(numbersToDigits("a hundred men")).toBe("100 men");
    expect(numbersToDigits("a thousand")).toBe("1000");
  });

  it("keeps separate numbers separate", () => {
    expect(numbersToDigits("one two three")).toBe("1 2 3");
    expect(numbersToDigits("thirteen fourteen")).toBe("13 14");
    expect(numbersToDigits("one and two")).toBe("1 and 2");
  });

  it("handles ordinals, and leaves digits alone", () => {
    expect(numbersToDigits("the third day")).toBe("the 3rd day");
    expect(numbersToDigits("twenty first")).toBe("21st");
    expect(numbersToDigits("hundredth")).toBe("100th");
    expect(numbersToDigits("the 3rd")).toBe("the 3rd");
    expect(numbersToDigits("1,000 men")).toBe("1000 men");
    expect(numbersToDigits("Genesis 1:3")).toBe("Genesis 1:3");
  });

  it("knows which words are numbers, and the ordinal endings", () => {
    expect(isNumberWord("Twelve")).toBe(true);
    expect(isNumberWord("twelfth")).toBe(true);
    expect(isNumberWord("twin")).toBe(false);
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 102, 111].map(ordinalSuffix)).toEqual(["st", "nd", "rd", "th", "th", "th", "th", "st", "nd", "nd", "th"]);
  });
});

describe("mergeNumberWords", () => {
  it("joins the words of a number and says how many words it took", () => {
    expect(mergeNumberWords(["fed", "five", "thousand", "men"])).toEqual([
      { text: "fed", count: 1 },
      { text: "5000", count: 2 },
      { text: "men", count: 1 },
    ]);
    expect(mergeNumberWords(["one", "hundred", "and", "twenty", "days"])).toEqual([{ text: "120", count: 4 }, { text: "days", count: 1 }]);
    expect(mergeNumberWords(["one", "two"])).toEqual([{ text: "1", count: 1 }, { text: "2", count: 1 }]);
  });
});

describe("grading sees numbers in words and digits as the same", () => {
  it("normalizes both forms the same way", () => {
    expect(normalizeAnswer("Three")).toBe(normalizeAnswer("3"));
    expect(normalizeAnswer("twenty-one")).toBe("21");
  });

  it("accepts either form for a typed answer", () => {
    expect(matchesWithSlips("3", "three")).toBe(true);
    expect(matchesWithSlips("three", "3")).toBe(true);
    expect(matchesWithSlips("21 days", "twenty-one days")).toBe(true);
    expect(matchesWithSlips("twenty one days", "21 days")).toBe(true);
    expect(matchesWithSlips("4", "three")).toBe(false);
    expect(matchesWithSlips("22 days", "twenty-one days")).toBe(false);
  });

  it("gives partial credit the same way for either form", () => {
    expect(gradeWritten("five loaves and two fish", "5 loaves and 2 fish", 2).awarded).toBe(2);
    expect(gradeWritten("5 loaves and 2 fish", "five loaves and two fish", 2).awarded).toBe(2);
    expect(gradeWritten("five loaves and two fish", "5 loaves and 3 fish", 2).awarded).toBeLessThan(2);
    expect(gradeWritten("Twenty-one days", "21 days", 1).awarded).toBe(1);
    expect(gradeWritten("the third day", "3rd day", 1).awarded).toBe(1);
  });

  it("colors the answer's number words as matched when the digits were typed", () => {
    const classify = wordClassifier("Twenty-one days", "21 days");
    expect(classify("Twenty-one")).toBe("matched");
    expect(classify("days")).toBe("matched");
    const several = wordClassifier("one hundred twenty days", "120 days");
    expect(several("hundred")).toBe("matched");
    expect(wordClassifier("one hundred twenty days", "130 days")("hundred")).toBe("missed");
  });

  it("marks blanks right in either form", () => {
    const question = { segments: [{ text: "after" }, { word: "three" }, { text: "days" }], blankWords: ["three", "Twenty-one"] };
    expect(gradeBlanks(question, ["3", "21"])).toEqual([true, true]);
    expect(gradeBlanks(question, ["three", "twenty one"])).toEqual([true, true]);
    expect(gradeBlanks(question, ["4", "22"])).toEqual([false, false]);
  });
});
