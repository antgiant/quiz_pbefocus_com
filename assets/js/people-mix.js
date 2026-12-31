// An even mix of questions across several people for one shared quiz or deck: the requested total
// is split evenly between them, each person's share comes from their own checked content, and
// nobody's question appears twice. Pure (no DOM, no storage) so it can be tested on its own.

// `total` whole parts, as even as they can be; the first people get the odd ones out
export function splitEvenly(total, parts) {
  const base = Math.floor(total / parts);
  const extra = total - base * parts;
  return Array.from({ length: parts }, (_, index) => base + (index < extra ? 1 : 0));
}

// Each person's questions with anything an earlier person already has taken out
function withoutRepeats(results) {
  const seen = new Set();
  return results.map(({ questions }) =>
    questions.filter((question) => {
      if (question.id == null) return true;
      if (seen.has(question.id)) return false;
      seen.add(question.id);
      return true;
    })
  );
}

const count = (lists) => lists.reduce((sum, list) => sum + list.length, 0);

// `generate(index, howMany)` resolves to { questions, ...anything else to keep } for that person.
// Returns each person's result with `questions` set to the ones that made the mix, which adds up
// to `total` unless the people between them don't have that many.
export async function mixPeopleQuestions(total, people, generate) {
  const asked = splitEvenly(total, people.length);
  let results = await Promise.all(people.map((_, index) => generate(index, asked[index])));

  // A person with too little content leaves their share unfilled, and a question two people
  // both drew only counts once. The others make up the difference, up to six rounds.
  for (let round = 0; round < 6; round += 1) {
    const deficit = total - count(withoutRepeats(results));
    if (deficit <= 0) break;

    const able = people.map((_, index) => index).filter((index) => results[index].questions.length >= asked[index]);
    if (!able.length) break;

    const more = splitEvenly(deficit, able.length);
    const regenerated = await Promise.all(
      able.map((index, slot) => {
        asked[index] += more[slot];
        return generate(index, asked[index]);
      })
    );
    results = results.map((result, index) => (able.includes(index) ? regenerated[able.indexOf(index)] : result));
  }

  const kept = withoutRepeats(results);
  // Draws can overshoot when repeats were fewer than expected: trim from whoever has the most
  while (count(kept) > total) {
    const biggest = kept.reduce((best, list, index) => (list.length > kept[best].length ? index : best), 0);
    kept[biggest].pop();
  }
  return results.map((result, index) => ({ ...result, questions: kept[index] }));
}
