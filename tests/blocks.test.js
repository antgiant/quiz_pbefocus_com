// Run with `npm run test:node` (Node's own test runner; no packages needed)
// Blocks for each person: nothing anyone saved is lost (assets/js/blocks.js)
import assert from "node:assert/strict";
import { emptyState, putSeason, putBlock, remove } from "../assets/js/teams/model.js";
import {
  assignBlocks, useOwnChapters, keepHandEdit, refreshFromBlocks, matchingBlock, picksForBlocks, blockWeights, seasonOptions, usesBlocks,
} from "../assets/js/blocks.js";
import { loadState } from "../assets/js/storage.js";

function shared() {
  let s = putSeason(emptyState(), { id: "s27", name: "2026-2027", yearId: "2026-current" }, 1);
  s = putBlock(s, { id: "b1", seasonId: "s27", name: "Block 1", order: 0, ranges: [{ book: "41-mark", chapter: 1 }, { book: "41-mark", chapter: 2 }, { book: "41-mark", chapter: 3 }] }, 1);
  s = putBlock(s, { id: "b2", seasonId: "s27", name: "Block 2", order: 1, ranges: [{ book: "41-mark", chapter: 4 }, { book: "41-mark", chapter: 5 }, { book: "41-mark", chapter: 6 }] }, 1);
  s = putBlock(s, { id: "b4", seasonId: "s27", name: "Block 4", order: 3, ranges: [{ book: "41-mark", chapter: 10 }, { book: "41-mark", chapter: 11 }, { book: "41-mark", chapter: 12 }] }, 1);
  return s;
}

// The four kinds of people in the examples
const people = () => ({
  wholeChapters: { id: "p1", name: "Person 1", settings: { yearId: "2026-current" }, selectedScope: { "41-mark": [4, 5, 6] }, selectedVerses: {} },
  versesAndWeights: { id: "p2", name: "Person 2", settings: { yearId: "2026-current" }, selectedScope: { "41-mark": [7, 8] }, selectedVerses: { "41-mark:7": Array.from({ length: 23 }, (_, i) => i + 1) }, chapterWeights: { "41-mark:8": 70 } },
  studyTool: { id: "p3", name: "Study tool settings", settings: { yearId: "custom-all", selectedTypes: ["fill_in_blank"], fillInBlank: { mode: "custom", unit: "count", minBlanks: 2, maxBlanks: 4 } }, selectedScope: { "41-mark": [1, 2, 3] }, selectedVerses: { "41-mark:1": [1, 2, 3] } },
  willGetBlocks: { id: "p4", name: "Person 3", settings: { yearId: "2026-current" }, selectedScope: { "41-mark": [10, 11] }, selectedVerses: {}, chapterWeights: {} },
});

test("people saved before blocks load exactly as they were", () => {
  const saved = { schemaVersion: 2, activeProfileId: "p1", profiles: Object.values(people()), selectedPrintPeopleIds: ["p1"] };
  const storage = new Map([["pbe_quiz_profiles_v1", JSON.stringify(saved)]]);
  globalThis.localStorage = { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) };
  const loaded = loadState();
  assert.deepEqual(loaded.profiles, saved.profiles);
  for (const p of loaded.profiles) assert.equal(usesBlocks(p), false);
});

test("nothing changes for anyone who isn't given blocks, even when blocks change", () => {
  const before = people();
  const after = people();
  const state = shared();
  for (const p of Object.values(after)) assert.equal(refreshFromBlocks(p, state), false);
  assert.deepEqual(after, before);
});

test("Quiz offers the matching block for whole-chapter picks, and only for those", () => {
  const p = people();
  assert.equal(matchingBlock(p.wholeChapters, shared(), "s27")?.id, "b2");
  assert.equal(matchingBlock(p.versesAndWeights, shared(), "s27"), null);
  assert.equal(matchingBlock(p.willGetBlocks, shared(), "s27"), null);
});

test("blocks set the chapters, the primary gets twice the share, and own picks come back exactly", () => {
  const p = people().willGetBlocks;
  const original = structuredClone(p);
  assignBlocks(p, shared(), ["b4", "b1"], ["2026-current"]);
  assert.deepEqual(p.selectedScope, { "41-mark": [1, 2, 3, 10, 11, 12] });
  const w = p.chapterWeights;
  const primary = w["41-mark:10"] + w["41-mark:11"] + w["41-mark:12"];
  const secondary = w["41-mark:1"] + w["41-mark:2"] + w["41-mark:3"];
  assert.ok(Math.abs(primary - 2 * secondary) < 0.1, `${primary} vs ${secondary}`);
  useOwnChapters(p);
  delete p.ownPicks;
  assert.deepEqual({ ...p, blockIds: undefined }, { ...original, blockIds: undefined });
});

test("verse picks and weights survive a round trip through blocks", () => {
  const p = people().versesAndWeights;
  const original = structuredClone(p);
  assignBlocks(p, shared(), ["b1"], []);
  assignBlocks(p, shared(), ["b2", "b4"], []); // changing blocks keeps the first saved picks
  useOwnChapters(p);
  assert.deepEqual(p.selectedScope, original.selectedScope);
  assert.deepEqual(p.selectedVerses, original.selectedVerses);
  assert.deepEqual(p.chapterWeights, original.chapterWeights);
});

test("a Study Tool person keeps its fill-in-the-blank settings when given blocks", () => {
  const p = people().studyTool;
  const settings = structuredClone(p.settings);
  assignBlocks(p, shared(), ["b1"], ["2026-current"]);
  assert.deepEqual({ ...p.settings, yearId: settings.yearId }, settings);
});

test("a hand edit while blocks are on keeps the edited chapters as the person's own", () => {
  const p = people().willGetBlocks;
  assignBlocks(p, shared(), ["b1"], []);
  p.selectedScope = { "41-mark": [1, 2] }; // unticked chapter 3 by hand
  assert.equal(keepHandEdit(p), true);
  assert.equal(refreshFromBlocks(p, shared()), false);
  assert.deepEqual(p.selectedScope, { "41-mark": [1, 2] });
});

test("blocks changed on another site update the people who use them", () => {
  const p = people().willGetBlocks;
  let state = shared();
  assignBlocks(p, state, ["b1"], []);
  state = putBlock(state, { ...state.blocks.find((b) => b.id === "b1"), ranges: [{ book: "41-mark", chapter: 1, from: 1, to: 20 }] }, 5);
  assert.equal(refreshFromBlocks(p, state), true);
  assert.deepEqual(p.selectedVerses, { "41-mark:1": Array.from({ length: 20 }, (_, i) => i + 1) });
});

test("if a person's blocks are deleted, they keep the chapters they had", () => {
  const p = people().willGetBlocks;
  let state = shared();
  assignBlocks(p, state, ["b1"], []);
  const had = structuredClone(p.selectedScope);
  state = remove(state, "b1", 9);
  refreshFromBlocks(p, state);
  assert.equal(usesBlocks(p), false);
  assert.deepEqual(p.selectedScope, had);
});

test("one block gives no weights; two or more do", () => {
  const s = shared();
  assert.deepEqual(blockWeights([s.blocks[0]]), {});
  assert.deepEqual(Object.keys(picksForBlocks(s.blocks.slice(0, 2)).chapterWeights).length, 6);
});

test("season options come from Quiz's years and manifest", () => {
  const years = [{ id: "2026-current", name: "2026-2027", scope: { "41-mark": [1, 2] } }];
  const manifest = { books: [{ id: "41-mark", name: "Mark", chapters: [{ number: 0, verses: 4, path: "x" }, { number: 1, verses: 45 }] }, { id: "60-1peter", name: "1 Peter", chapters: [] }] };
  const [option] = seasonOptions(years, manifest);
  assert.equal(option.books.length, 1);
  assert.deepEqual(option.books[0].chapters[1], { number: 1, verses: 45 });
});

test("while the shared list is still loading, nobody loses their blocks", () => {
  const p = people().willGetBlocks;
  assignBlocks(p, shared(), ["b1", "b2"], []);
  const picks = structuredClone(p.selectedScope);
  assert.equal(refreshFromBlocks(p, emptyState(), { settled: false }), false);
  assert.equal(refreshFromBlocks(p, emptyState()), false, "an empty list never drops blocks");
  assert.deepEqual(p.blockIds, ["b1", "b2"]);
  assert.deepEqual(p.selectedScope, picks);
});
