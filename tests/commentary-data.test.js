import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const load = (book) => JSON.parse(readFileSync(`questions/v1/by-chapter/${book}/000.json`, "utf8"));

const BOOKS = [
  {
    id: "41-mark",
    name: "Mark",
    count: 36,
    leadFor: (section) => `ABC commentary in the ${section} of Mark`,
    refFor: (section) => `the ABC commentary in the ${section} of Mark`,
    sections: { 1: "Title and Authorship", 2: "Date", 3: "Backgrounds", 4: "Theology & Purpose" },
    points: [1, 1, 1, 5, 2, 3, 1, 5, 2, 1, 2, 2, 4, 4, 1, 1, 3, 2, 4, 3, 1, 3, 7, 8, 3, 2, 3, 3, 3, 1, 3, 5, 3, 5, 3, 4],
  },
  {
    id: "60-1-peter",
    name: "1 Peter",
    count: 24,
    leadFor: (section) => `ABC 1 Peter ${section}`,
    refFor: (section) => `the ABC 1 Peter ${section}`,
    sections: { 1: "Title & Authorship", 2: "Date", 3: "Backgrounds", 4: "Theology and Purpose" },
    points: [2, 4, 7, 2, 1, 1, 5, 2, 14, 2, 2, 3, 3, 4, 3, 4, 10, 3, 7, 4, 1, 4, 4, 13],
  },
  {
    id: "61-2-peter",
    name: "2 Peter",
    count: 36,
    leadFor: (section) => `ABC 2 Peter ${section}`,
    refFor: (section) => `the ABC 2 Peter ${section}`,
    sections: { 1: "Title and Authorship", 2: "Date", 3: "Backgrounds", 4: "Theology and Purpose" },
    points: [1, 1, 3, 1, 1, 2, 1, 1, 1, 5, 5, 1, 1, 2, 12, 2, 1, 1, 1, 1, 8, 2, 2, 1, 9, 3, 8, 3, 8, 7, 2, 6, 5, 9, 3, 9],
  },
  {
    id: "62-1-john",
    name: "1 John",
    count: 57,
    leadFor: (section) => `ABC 1 John ${section}`,
    refFor: (section) => `the ABC 1 John ${section}`,
    sections: { 1: "Title and Authorship", 2: "Date", 3: "Backgrounds", 4: "Theology and Purpose" },
    points: [1, 1, 2, 2, 6, 2, 2, 3, 7, 1, 1, 2, 6, 1, 4, 4, 11, 3, 7, 2, 1, 1, 4, 3, 1, 7, 1, 1, 7, 5, 3, 1, 2, 2, 6, 3, 4, 2, 8, 3, 3, 1, 8, 4, 2, 3, 2, 11, 2, 2, 4, 7, 4, 2, 1, 1, 8],
  },
  {
    id: "63-2-john",
    name: "2 John",
    count: 52,
    leadFor: (section) => `ABC 2 John ${section}`,
    refFor: (section) => `the ABC 2 John ${section}`,
    sections: { 1: "Title and Authorship", 2: "Date", 3: "Backgrounds", 4: "Theology and Purpose" },
    points: [1, 2, 5, 1, 3, 3, 1, 1, 2, 1, 2, 3, 3, 7, 2, 1, 1, 4, 3, 1, 7, 1, 1, 7, 5, 3, 1, 2, 2, 6, 3, 4, 2, 8, 3, 3, 1, 8, 4, 2, 3, 2, 11, 2, 2, 4, 7, 4, 2, 1, 1, 8],
  },
  {
    id: "64-3-john",
    name: "3 John",
    count: 101,
    leadFor: (section) => `ABC 3 John ${section}`,
    refFor: (section) => `the ABC 3 John ${section}`,
    sections: { 1: "Title and Authorship", 2: "Date", 3: "Backgrounds", 4: "Theology and Purpose" },
    points: [2, 1, 1, 1, 1, 2, 7, 8, 3, 1, 1, 1, 8, 2, 1, 1, 2, 1, 1, 2, 12, 4, 2, 2, 1, 1, 1, 8, 1, 1, 1, 1, 3, 6, 1, 2, 2, 2, 2, 9, 2, 2, 2, 1, 1, 1, 1, 2, 1, 1, 3, 2, 1, 5, 2, 2, 2, 2, 3, 2, 2, 1, 1, 4, 1, 1, 3, 1, 3, 2, 1, 2, 1, 3, 1, 1, 2, 3, 1, 4, 4, 1, 3, 2, 3, 1, 2, 6, 1, 2, 2, 1, 3, 5, 1, 3, 2, 4, 3, 2, 6],
  },
];

describe.each(BOOKS)("$name ABC commentary questions", (book) => {
  const file = load(book.id);

  it("are chapter 0 of the book, with one byVerse entry per question", () => {
    expect(file.bookId).toBe(book.id);
    expect(file.book).toBe(book.name);
    expect(file.chapter).toBe(0);
    expect(file.questions).toHaveLength(book.count);
    expect(new Set(file.questions.map((q) => q.id)).size).toBe(book.count);
    expect(Object.values(file.byVerse).flat().sort()).toEqual(file.questions.map((q) => q.id).sort());
  });

  it("number the sections 1-4 and name them in each question", () => {
    for (const q of file.questions) {
      const section = book.sections[q.ref.startVerse];
      expect(section).toBeTruthy();
      expect(q.question).toContain(book.leadFor(section));
      expect(q.refLabel).toBe(book.refFor(section));
      expect(q.question).not.toMatch(/\bfor \d+ pts?\./i);
      expect(q.answer.trim()).not.toBe("");
    }
  });

  it("keep the point values from the source list", () => {
    expect(file.questions.map((q) => q.points)).toEqual(book.points);
  });

  it("give a fill-in-the-blank question one point per blank", () => {
    const blanked = file.questions.filter((q) => /_{3,}/.test(q.question));
    expect(blanked.length).toBeGreaterThan(0);
    for (const q of blanked) {
      expect(q.points).toBe(q.question.match(/_{3,}/g).length);
    }
  });

  it("each carry the sentence of the commentary they come from", () => {
    for (const q of file.questions) {
      expect(q.sourceText.length).toBeGreaterThan(20);
      expect(q.sourceText).toMatch(/[.”]$/);
    }
  });

  it("show a fill-in sentence whose answer words all come from its source sentence", () => {
    const words = (text) => text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
    for (const q of file.questions.filter((item) => item.type === "other")) {
      const source = new Set(words(q.sourceText));
      const missing = words(q.answer).filter((word) => !source.has(word));
      // Only answers that restate the sentence ("Based on this terminology, ...") may differ, by a word or two
      expect(missing.length).toBeLessThanOrEqual(3);
    }
  });
});

describe("2 John theology questions", () => {
  it("are 1 John's, since the two commentaries share that section word for word", () => {
    const theology = (id) => load(id).questions.filter((q) => q.ref.startVerse === 4);
    const first = theology("62-1-john");
    const second = theology("63-2-john");
    expect(second).toHaveLength(first.length);
    second.forEach((q, i) => {
      expect(q.question).toBe(first[i].question.replace("1 John Theology", "2 John Theology"));
      expect(q.answer).toBe(first[i].answer);
      expect(q.points).toBe(first[i].points);
    });
  });
});
