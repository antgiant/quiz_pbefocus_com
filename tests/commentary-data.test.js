import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const file = JSON.parse(readFileSync("questions/v1/by-chapter/41-mark/000.json", "utf8"));

describe("Mark ABC commentary questions", () => {
  it("are chapter 0 of Mark, with one entry per question in byVerse", () => {
    expect(file.bookId).toBe("41-mark");
    expect(file.chapter).toBe(0);
    expect(file.questions).toHaveLength(36);
    expect(new Set(file.questions.map((q) => q.id)).size).toBe(36);
    expect(Object.values(file.byVerse).flat().sort()).toEqual(file.questions.map((q) => q.id).sort());
  });

  it("number the sections 1-4 and name them in each question", () => {
    const names = { 1: "Title and Authorship", 2: "Date", 3: "Backgrounds", 4: "Theology & Purpose" };
    for (const q of file.questions) {
      expect(names[q.ref.startVerse]).toBeTruthy();
      expect(q.question).toContain(`ABC commentary in the ${names[q.ref.startVerse]} of Mark`);
      expect(q.refLabel).toBe(`the ABC commentary in the ${names[q.ref.startVerse]} of Mark`);
      expect(q.question).not.toMatch(/\bfor \d+ pts?\./i);
      expect(q.answer.trim()).not.toBe("");
    }
  });

  it("keeps the point values from the source list", () => {
    expect(file.questions.map((q) => q.points)).toEqual([
      1, 1, 1, 5, 2, 3, 1, 5, 2, 1, 2, 2, 4, 4, 4, 1, 3, 2, 4, 3, 1, 3, 7, 8, 3, 2, 3, 3, 3, 1, 3, 5, 3, 5, 3, 4,
    ]);
  });
});
