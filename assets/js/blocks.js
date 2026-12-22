// Blocks for each person on the People list. A person can take a primary block, a secondary block
// and a third; their chapters and verses then come from those blocks, with the primary block getting
// about twice the questions of each other block. Nothing a person picked by hand is thrown away:
// their own chapters are kept in `ownPicks` while blocks are on, and come back with "My own chapters".
//
// Pure functions on the saved profile and the shared team list (assets/js/teams/model.js), no DOM.

import { toQuizScope, blocksOf } from "./teams/model.js";

// The primary block's share against each other block's
export const PRIMARY_SHARE = 2;

function chapterKeys(block) {
  return [...new Set(block.ranges.map((r) => `${r.book}:${r.chapter}`))];
}

// chapterWeights in Quiz's percent form: each block's share spread evenly over its chapters
export function blockWeights(blocks) {
  if (blocks.length < 2) return {};
  const shares = blocks.map((_, i) => (i === 0 ? PRIMARY_SHARE : 1));
  const total = shares.reduce((a, b) => a + b, 0);
  const weights = {};
  blocks.forEach((block, i) => {
    const keys = chapterKeys(block);
    if (!keys.length) return;
    const each = (shares[i] / total) * 100 / keys.length;
    for (const key of keys) weights[key] = Math.round(((weights[key] || 0) + each) * 100) / 100;
  });
  return weights;
}

export function picksForBlocks(blocks) {
  const { selectedScope, selectedVerses } = toQuizScope(blocks);
  return { selectedScope, selectedVerses, chapterWeights: blockWeights(blocks) };
}

export function blocksById(state, ids) {
  return (ids || []).map((id) => state.blocks.find((b) => b.id === id)).filter(Boolean);
}

function currentPicks(profile) {
  return structuredClone({
    selectedScope: profile.selectedScope || {},
    selectedVerses: profile.selectedVerses || {},
    chapterWeights: profile.chapterWeights || {},
  });
}

function setPicks(profile, picks) {
  profile.selectedScope = picks.selectedScope;
  profile.selectedVerses = picks.selectedVerses;
  profile.chapterWeights = picks.chapterWeights;
}

export function usesBlocks(profile) {
  return Array.isArray(profile.blockIds) && profile.blockIds.length > 0;
}

// Gives a person blocks (primary first). Their own chapters are saved first, the moment blocks go on.
export function assignBlocks(profile, state, blockIds, yearIds = []) {
  const ids = [...new Set((blockIds || []).filter(Boolean))];
  const blocks = blocksById(state, ids);
  if (!blocks.length) return useOwnChapters(profile);
  if (!usesBlocks(profile)) profile.ownPicks = currentPicks(profile);
  profile.blockIds = blocks.map((b) => b.id);
  setPicks(profile, picksForBlocks(blocks));
  // Blocks belong to a season: show that season's chapters, when Quiz has it
  const season = state.seasons.find((s) => s.id === blocks[0].seasonId);
  if (season?.yearId && yearIds.includes(season.yearId) && profile.settings) profile.settings.yearId = season.yearId;
  return true;
}

// Back to the chapters the person picked by hand before blocks went on
export function useOwnChapters(profile) {
  const had = usesBlocks(profile);
  profile.blockIds = [];
  if (had && profile.ownPicks) setPicks(profile, structuredClone(profile.ownPicks));
  return had;
}

// A hand edit to chapters or weights while blocks are on: the edited chapters become the person's own
export function keepHandEdit(profile) {
  if (!usesBlocks(profile)) return false;
  profile.blockIds = [];
  return true;
}

// After someone changes blocks (here or on another site): bring the person's chapters up to date.
// A block that was deleted is dropped; if all are gone, the person keeps the chapters they have now.
// `settled` is false while the shared list is still loading: then a missing block is not yet a
// deleted one, so nothing is dropped. A list with no blocks at all never drops anything either.
export function refreshFromBlocks(profile, state, { settled = true } = {}) {
  if (!usesBlocks(profile)) return false;
  const blocks = blocksById(state, profile.blockIds);
  if (!settled || !state.blocks.length) {
    if (blocks.length < profile.blockIds.length) return false;
  }
  if (!blocks.length) {
    profile.blockIds = [];
    return true;
  }
  const next = picksForBlocks(blocks);
  const changed =
    blocks.length !== profile.blockIds.length ||
    JSON.stringify(next) !== JSON.stringify(currentPicks(profile));
  profile.blockIds = blocks.map((b) => b.id);
  if (changed) setPicks(profile, next);
  return changed;
}

function sameScope(a, b) {
  const norm = (scope) =>
    JSON.stringify(Object.keys(scope || {}).sort().map((k) => [k, [...(scope[k] || [])].sort((x, y) => x - y)]));
  return norm(a) === norm(b);
}

// A block whose chapters are exactly this person's own whole-chapter picks, to offer "Use Block 2 instead?"
export function matchingBlock(profile, state, seasonId) {
  if (usesBlocks(profile) || Object.keys(profile.selectedVerses || {}).length) return null;
  if (!Object.keys(profile.selectedScope || {}).length) return null;
  return (
    blocksOf(state, seasonId).find((block) => {
      const scope = toQuizScope([block]);
      return !Object.keys(scope.selectedVerses).length && sameScope(scope.selectedScope, profile.selectedScope);
    }) || null
  );
}

// The seasons Quiz can offer the builders: each year it knows, with that year's books and chapters
export function seasonOptions(years, manifest) {
  return (years || []).map((year) => {
    const scope = year.scope || {};
    return {
      yearId: year.id,
      name: year.name,
      scope,
      books: (manifest?.books || [])
        .filter((book) => scope[book.id])
        .map((book) => ({ id: book.id, name: book.name, chapters: book.chapters.map((c) => ({ number: c.number, verses: c.verses })) })),
    };
  });
}
