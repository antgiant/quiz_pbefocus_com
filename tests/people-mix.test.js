import { describe, expect, it } from "vitest";
import { mixPeopleQuestions, splitEvenly } from "../assets/js/people-mix.js";

// A person who owns `pool` questions, handing out as many as asked for (all of them at most)
function person(prefix, size) {
  const pool = Array.from({ length: size }, (_, i) => ({ id: `${prefix}${i}` }));
  return async (_, count) => ({ questions: pool.slice(0, count) });
}
const run = (total, makers) => mixPeopleQuestions(total, makers, (index, count) => makers[index](index, count));

describe("splitEvenly", () => {
  it("splits as evenly as whole questions allow, the first people taking the extras", () => {
    expect(splitEvenly(30, 2)).toEqual([15, 15]);
    expect(splitEvenly(30, 3)).toEqual([10, 10, 10]);
    expect(splitEvenly(31, 3)).toEqual([11, 10, 10]);
    expect(splitEvenly(5, 2)).toEqual([3, 2]);
    expect(splitEvenly(1, 3)).toEqual([1, 0, 0]);
  });
});

describe("mixPeopleQuestions", () => {
  it("gives the asked-for total, split evenly between everyone", async () => {
    const result = await run(30, [person("a", 100), person("b", 100)]);
    expect(result.map((r) => r.questions.length)).toEqual([15, 15]);

    const three = await run(30, [person("a", 100), person("b", 100), person("c", 100)]);
    expect(three.map((r) => r.questions.length)).toEqual([10, 10, 10]);
  });

  it("hands a short person's unfilled share to the others, keeping the total", async () => {
    const result = await run(30, [person("a", 100), person("b", 4)]);
    expect(result.map((r) => r.questions.length)).toEqual([26, 4]);
  });

  it("counts a question two people both drew once, and makes up for it", async () => {
    // Both draw the same first questions from identical content
    const same = (size) => async (_, count) => ({ questions: Array.from({ length: Math.min(count, size) }, (_, i) => ({ id: `q${i}` })) });
    const result = await run(10, [same(100), same(100)]);
    const ids = result.flatMap((r) => r.questions.map((q) => q.id));
    expect(ids).toHaveLength(10);
    expect(new Set(ids).size).toBe(10);
  });

  it("gives everything there is when the people together have fewer than asked", async () => {
    const result = await run(30, [person("a", 5), person("b", 4)]);
    expect(result.map((r) => r.questions.length)).toEqual([5, 4]);
  });

  it("keeps whatever else the generator returned for each person", async () => {
    const result = await mixPeopleQuestions(4, ["x", "y"], async (index, count) => ({
      name: ["x", "y"][index],
      questions: Array.from({ length: count }, (_, i) => ({ id: `${index}-${i}` })),
    }));
    expect(result.map((r) => r.name)).toEqual(["x", "y"]);
  });
});
