import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "../assets/js/constants.js";
import { blankableWordCount, difficultyForPercent } from "../assets/js/blank-engine.js";
import { finalizeFillInBlank, generateQuestions, reblankQuestions } from "../assets/js/quiz-engine.js";

const LONG = "For God so loved the world that He gave His only begotten Son that whoever believes in Him should not perish but have everlasting life";
const verses = Array.from({ length: 12 }, (_, i) => ({
  verse: i + 1,
  text: `${LONG} number ${i + 1}`,
}));

function authored(verse, type = "what", difficulty = "easy") {
  return {
    id: `a-${verse}-${type}`,
    ref: { startVerse: verse, endVerse: verse },
    bookId: "b",
    book: "Book",
    chapter: 1,
    startVerse: verse,
    endVerse: verse,
    question: `According to Book 1:${verse}, q`,
    answer: "a",
    type,
    points: 1,
    difficulty,
    createdBy: "human",
    validatedBy: "human",
  };
}

function service({ questions = [], chapterVerses = verses, intro = false } = {}) {
  return {
    loadChapter: vi.fn(async () => questions),
    loadNkjvChapterWithRetry: vi.fn(async () => chapterVerses),
    bookName: () => "Book",
    hasIntro: () => intro,
  };
}

function run(overrides = {}, dataService = service(), extra = {}) {
  return generateQuestions({
    dataService,
    year: { id: "y" },
    selectedScope: { b: [1] },
    selectedVerses: {},
    chapterWeights: {},
    settings: {
      ...DEFAULT_SETTINGS,
      totalCount: 10,
      perVerse: 1,
      selectedTypes: ["fill_in_blank"],
      ...overrides,
    },
    seed: 42,
    ...extra,
  });
}

describe("generated fill-in-the-blank", () => {
  it("produces questions with blanks, answers and point values", async () => {
    const { questions } = await run();
    expect(questions).toHaveLength(10);
    for (const question of questions) {
      expect(question.type).toBe("fill_in_blank");
      expect(question.segments.filter((s) => s.blank)).toHaveLength(question.points);
      expect(question.answer.split("; ")).toHaveLength(question.points);
      expect(question.question).toMatch(/^According to Book 1:\d+, fill in the blanks?:/);
      expect(question.question).toContain("__________");
    }
  });

  it("assigns each question to the difficulty band its blank share falls in", async () => {
    const { questions } = await run();
    for (const question of questions) {
      const share = (question.points / blankableWordCount(question.verseText)) * 100;
      expect(difficultyForPercent(share)).toBe(question.difficulty);
    }
  });

  it("only makes the selected difficulties", async () => {
    const { questions } = await run({ selectedDifficulties: ["hard"], totalCount: 6 });
    expect(new Set(questions.map((q) => q.difficulty))).toEqual(new Set(["hard"]));
    for (const question of questions) {
      const share = (question.points / blankableWordCount(question.verseText)) * 100;
      expect(share).toBeGreaterThan(40);
      expect(share).toBeLessThanOrEqual(80);
    }
  });

  it("honours difficulty percentages", async () => {
    const { questions } = await run({
      totalCount: 10,
      difficultyWeights: { easy: 50, medium: 30, hard: 20 },
    });
    const counts = (d) => questions.filter((q) => q.difficulty === d).length;
    expect([counts("easy"), counts("medium"), counts("hard")]).toEqual([5, 3, 2]);
  });

  it("is reproducible for a seed and different for another", async () => {
    const a = await run();
    const b = await run();
    const c = await run({}, service(), { seed: 7 });
    expect(a.questions.map((q) => q.question)).toEqual(b.questions.map((q) => q.question));
    expect(a.questions.map((q) => q.question)).not.toEqual(c.questions.map((q) => q.question));
  });

  it("can be overridden with a number of blanks", async () => {
    const { questions } = await run({
      fillInBlank: { mode: "custom", unit: "count", minBlanks: 2, maxBlanks: 2, minPercent: 10, maxPercent: 40 },
    });
    expect(questions.length).toBeGreaterThan(0);
    for (const question of questions) {
      expect(question.points).toBe(2);
    }
  });

  it("can be overridden with a percent of the words, labelling difficulty from the result", async () => {
    const { questions } = await run({
      selectedDifficulties: ["hard"],
      fillInBlank: { mode: "custom", unit: "percent", minPercent: 50, maxPercent: 50, minBlanks: 1, maxBlanks: 3 },
    });
    expect(questions.length).toBeGreaterThan(0);
    for (const question of questions) {
      expect(question.difficulty).toBe("hard");
      expect(question.points).toBe(Math.round(blankableWordCount(question.verseText) / 2));
    }
  });

  it("limits to the selected verses", async () => {
    const { questions } = await run({}, service(), { selectedVerses: { "b:1": [2, 3] } });
    expect(new Set(questions.map((q) => q.startVerse))).toEqual(new Set([2, 3]));
  });

  it("is not removed by the source filter", async () => {
    const { questions } = await run({ selectedSources: ["ai_unreviewed"] });
    expect(questions.length).toBeGreaterThan(0);
  });

  it("respects the per-verse cap across difficulties", async () => {
    const { questions } = await run({ perVerse: 1, totalCount: 40 });
    const perVerse = new Map();
    for (const q of questions) perVerse.set(q.startVerse, (perVerse.get(q.startVerse) || 0) + 1);
    expect(Math.max(...perVerse.values())).toBe(1);
    expect(questions).toHaveLength(12);
  });

  it("reports chapters whose verses could not be downloaded", async () => {
    const { questions, unmet } = await run({}, service({ chapterVerses: [] }));
    expect(questions).toEqual([]);
    expect(unmet.join(" ")).toMatch(/Couldn't download verses for Book 1/);
  });

  it("reports download progress", async () => {
    const onProgress = vi.fn();
    await run({}, service(), { selectedScope: { b: [1, 2] }, onProgress });
    expect(onProgress).toHaveBeenLastCalledWith({ done: 2, total: 2 });
  });

  it("labels intro passages", async () => {
    const intro = [{ verse: 1, text: "<strong>Title.</strong> Ruth was a Moabitish woman who lived long ago.", label: "Title" }];
    const { questions } = await run(
      { totalCount: 1, selectedDifficulties: ["medium", "hard", "easy"] },
      service({ chapterVerses: intro }),
      { selectedScope: { b: [0] } }
    );
    expect(questions[0].question).toMatch(/^According to Book ABC Commentary: Title, fill in/);
  });

  it("re-blanks the same verses with new words", async () => {
    const first = await run({ totalCount: 8 });
    const again = reblankQuestions(first.questions, first.fibContext, 999);
    expect(again.map((q) => q.id)).toEqual(first.questions.map((q) => q.id));
    expect(again.map((q) => q.answer)).not.toEqual(first.questions.map((q) => q.answer));
  });

  it("leaves written questions untouched when finalizing", () => {
    const question = authored(1);
    expect(finalizeFillInBlank([question], {}, 1)[0]).toBe(question);
  });
});

describe("mixing with written questions", () => {
  const written = Array.from({ length: 12 }, (_, i) => authored(i + 1, "what", "medium"));

  it("mixes written and generated questions", async () => {
    const { questions } = await run(
      { selectedTypes: ["short_answer", "fill_in_blank"], totalCount: 12, perVerse: 2 },
      service({ questions: written })
    );
    expect(questions.some((q) => q.generated)).toBe(true);
    expect(questions.some((q) => !q.generated)).toBe(true);
  });

  it("honours a question type mix", async () => {
    const { questions } = await run(
      {
        selectedTypes: ["short_answer", "fill_in_blank"],
        typeWeights: { short_answer: 75, fill_in_blank: 25 },
        totalCount: 8,
        perVerse: 2,
      },
      service({ questions: written })
    );
    expect(questions.filter((q) => q.generated)).toHaveLength(2);
    expect(questions.filter((q) => !q.generated)).toHaveLength(6);
  });

  it("fills in from another type when one runs out", async () => {
    const { questions, unmet } = await run(
      {
        selectedTypes: ["short_answer", "fill_in_blank"],
        typeWeights: { short_answer: 100, fill_in_blank: 0 },
        totalCount: 20,
        perVerse: 1,
      },
      service({ questions: written })
    );
    expect(questions).toHaveLength(12);
    expect(unmet.join(" ")).toMatch(/Requested 20/);
  });

  it("keeps generated questions from crowding out written ones by default", async () => {
    // 12 verses x 3 difficulties = 36 generated candidates against 12 written ones
    const { questions } = await run(
      { selectedTypes: ["short_answer", "fill_in_blank"], totalCount: 12, perVerse: 3 },
      service({ questions: written })
    );
    const generated = questions.filter((q) => q.generated).length;
    expect(generated).toBeGreaterThan(0);
    expect(generated).toBeLessThanOrEqual(8);
  });

  it("does not generate fill-in-the-blank unless that type is selected", async () => {
    const dataService = service({ questions: written });
    const { questions } = await run({ selectedTypes: ["short_answer"] }, dataService);
    expect(questions.every((q) => !q.generated)).toBe(true);
    expect(dataService.loadNkjvChapterWithRetry).not.toHaveBeenCalled();
  });
});

describe("questions per verse", () => {
  const written = Array.from({ length: 12 }, (_, i) => authored(i + 1, "what", "medium"));
  const perVerseRun = (overrides, dataService, extra) =>
    run({ countMode: "perVerse", totalCount: 3, ...overrides }, dataService, extra);
  const countByVerse = (questions) => {
    const counts = new Map();
    for (const q of questions) counts.set(q.startVerse, (counts.get(q.startVerse) || 0) + 1);
    return counts;
  };

  it("gives every verse the same number and ignores the typed total", async () => {
    const { questions } = await perVerseRun({ perVerse: 2 });
    expect(questions).toHaveLength(24);
    const counts = countByVerse(questions);
    expect(counts.size).toBe(12);
    expect([...counts.values()].every((n) => n === 2)).toBe(true);
  });

  it("uses different kinds of question within a verse when it has them", async () => {
    const { questions } = await perVerseRun(
      { perVerse: 2, selectedTypes: ["short_answer", "fill_in_blank"] },
      service({ questions: written })
    );
    expect(questions).toHaveLength(24);
    for (let verse = 1; verse <= 12; verse += 1) {
      const kinds = new Set(questions.filter((q) => q.startVerse === verse).map((q) => q.type));
      expect(kinds.size).toBe(2);
    }
  });

  it("gives a verse all it has when it has fewer than asked, and says so", async () => {
    const { questions, unmet } = await perVerseRun(
      { perVerse: 2, selectedTypes: ["short_answer"] },
      service({ questions: written })
    );
    expect(questions).toHaveLength(12);
    expect(unmet.join(" ")).toMatch(/12 verses have fewer than 2/);
    expect(unmet.join(" ")).not.toMatch(/Requested/);
  });

  it("only covers the verses that were picked", async () => {
    const { questions } = await perVerseRun({ perVerse: 2 }, service(), { selectedVerses: { "b:1": [2, 3, 4] } });
    expect(questions).toHaveLength(6);
    expect([...countByVerse(questions).keys()].sort((a, b) => a - b)).toEqual([2, 3, 4]);
  });

  it("is seeded, so the same settings give the same quiz", async () => {
    const first = await perVerseRun({ perVerse: 2 });
    const second = await perVerseRun({ perVerse: 2 });
    expect(second.questions.map((q) => q.id)).toEqual(first.questions.map((q) => q.id));
  });

  it("notes that chapter percentages are not used", async () => {
    const { unmet } = await perVerseRun({ perVerse: 1 }, service(), { chapterWeights: { "b:1": 100 } });
    expect(unmet.join(" ")).toMatch(/Chapter percentages are ignored/);
  });

  it("leaves the total-count behaviour alone by default", async () => {
    const { questions } = await run({ perVerse: 2, totalCount: 5 });
    expect(questions).toHaveLength(5);
  });

describe("question count", () => {
  it("returns exactly the number asked for when a type's share rounds to zero questions", async () => {
    // 40 "what", 1 true/false and 12 verses: the true/false share is under one question at 10
    const written = [
      ...Array.from({ length: 40 }, (_, i) => authored(1 + (i % 12), "what", ["easy", "medium", "hard"][i % 3])),
      authored(2, "true_false", "easy"),
    ];
    for (const totalCount of [8, 10, 12, 20]) {
      const { questions } = await run(
        { selectedTypes: ["short_answer", "true_false", "fill_in_blank"], totalCount, perVerse: 5 },
        service({ questions: written })
      );
      expect(questions).toHaveLength(totalCount);
    }
  });
});
});
