import {
  AUDIO_CUE_KEYS,
  AUDIO_STYLES,
  audioCueKey,
  DEFAULT_AUDIO_STYLE,
  DEFAULT_FILL_IN_BLANK,
  DEFAULT_SETTINGS,
  QUESTION_DIFFICULTIES,
  QUESTION_SOURCES,
  QUESTION_TYPE_GROUP_IDS,
  QUIZ_STYLES,
  normalizeSelectedTypeGroups,
  quizStyleForTypes,
  questionTypeGroupId,
  LEGACY_TIMER_MODES,
  OWN_QUESTION_MODES,
  SHARE_REPO,
  TIMER_PRESETS,
  normalizeOwnQuestionMode,
} from "./constants.js";
import { AnalysisStore } from "./analysis-store.js";
import {
  analysisSize,
  analyzeVerse,
  exportAnalysis,
  hasAnalysis,
  importAnalysis,
  validateCustomBlanks,
} from "./blank-engine.js";
import { launchConfetti } from "./confetti.js";
import { mixPeopleQuestions } from "./people-mix.js";
import { CustomStore } from "./custom-store.js";
import {
  buildShareIssueUrl,
  customSignature,
  mergeCustomQuestions,
  rowsToQuestions,
} from "./custom-questions.js";
import { DataService, pickDefaultYear, pickVisibleYears } from "./data-service.js";
import { decodeImportHash, studyPresetsToProfiles } from "./import-study.js";
import { exportPowerPoint } from "./exporters.js";
import { loadVendor } from "./lazy-vendor.js";
import { blocksOf } from "./teams/model.js";
import {
  assignBlocks,
  keepHandEdit,
  matchingBlock,
  refreshFromBlocks,
  seasonOptions,
  useOwnChapters,
  usesBlocks,
} from "./blocks.js";
import { registerServiceWorker } from "./sw-register.js";
import { generateQuestions, reblankQuestions } from "./quiz-engine.js";
import {
  countedBlanks,
  createPrintSheets,
  gradeBlanks,
  interactivePossiblePoints,
  interactiveProgressText,
  interactiveTimerText,
  renderDifficultyCheckboxes,
  renderInteractive,
  renderPeopleList,
  renderPreview,
  renderPreviewMeta,
  renderSourceCheckboxes,
  renderScopeSelector,
  renderTypeCheckboxes,
  renderVerseText,
  renderYearOptionsWithScope,
} from "./renderers.js";
import {
  addImportedProfiles,
  addProfile,
  deleteActiveProfile,
  getActiveProfile,
  loadState,
  moveProfile,
  saveState,
} from "./storage.js";
import { gradeWritten, wordClassifier } from "./answer-grader.js";
import { readingSeconds } from "./reading-time.js";
import { confusableWords, matchesWithSlips } from "./answer-match.js";
import {
  commentaryPassage,
  formatInteractiveAnswer,
  hasVerseText,
  isCommentaryQuestion,
  secondsForQuestion,
} from "./question-formatters.js";
import { formatNumberRanges, normalizeAnswer, normalizeText, questionPassesSourceFilter, shuffle } from "./utils.js";

const dataService = new DataService();
const customStore = new CustomStore();
// Read at once; the page waits for it in bootstrap
const customQuestionsReady = customStore.get();
const appState = {
  teams: null, // the shared team and block list (assets/js/teams/client.js), once loaded
  storage: loadState(),
  custom: [],
  years: [],
  manifest: null,
  generatedQuestions: [],
  fibContext: null,
  generationRun: 0,
  unmet: [],
  interactive: {
    questions: [],
    index: 0,
    results: [],
    complete: false,
  },
  generationTimer: null,
};

const el = {
  questionBankStats: document.getElementById("questionBankStats"),
  yearSelect: document.getElementById("yearSelect"),
  countModeSelect: document.getElementById("countModeSelect"),
  totalCountLabel: document.getElementById("totalCountLabel"),
  perVerseLabel: document.getElementById("perVerseLabel"),
  perVerseText: document.getElementById("perVerseText"),
  perVerseHelp: document.getElementById("perVerseHelp"),
  totalCountInput: document.getElementById("totalCountInput"),
  perVerseInput: document.getElementById("perVerseInput"),
  difficultyCheckboxes: document.getElementById("difficultyCheckboxes"),
  sourceCheckboxes: document.getElementById("sourceCheckboxes"),
  typeCheckboxes: document.getElementById("typeCheckboxes"),
  scopeSelector: document.getElementById("scopeSelector"),
  regenerateBtn: document.getElementById("regenerateBtn"),
  editingBanner: document.getElementById("editingBanner"),
  editingBannerName: document.getElementById("editingBannerName"),
  resetWeightsBtn: document.getElementById("resetWeightsBtn"),
  setAllWeightsBtn: document.getElementById("setAllWeightsBtn"),
  setAllWeightsInput: document.getElementById("setAllWeightsInput"),
  newProfileBtn: document.getElementById("newProfileBtn"),
  deleteProfileBtn: document.getElementById("deleteProfileBtn"),
  profileNameInput: document.getElementById("profileNameInput"),
  peopleList: document.getElementById("peopleList"),
  peopleAnnouncer: document.getElementById("peopleAnnouncer"),
  blocksFieldset: document.getElementById("blocksFieldset"),
  primaryBlockSelect: document.getElementById("primaryBlockSelect"),
  secondaryBlockSelect: document.getElementById("secondaryBlockSelect"),
  thirdBlockSelect: document.getElementById("thirdBlockSelect"),
  blocksMatch: document.getElementById("blocksMatch"),
  blocksMatchText: document.getElementById("blocksMatchText"),
  useMatchBtn: document.getElementById("useMatchBtn"),
  editBlocksBtn: document.getElementById("editBlocksBtn"),
  editTeamsBtn: document.getElementById("editTeamsBtn"),
  blocksStatus: document.getElementById("blocksStatus"),
  typeMixHelp: document.getElementById("typeMixHelp"),
  fillInBlankFieldset: document.getElementById("fillInBlankFieldset"),
  blankModeRadios: document.querySelectorAll('input[name="blankMode"]'),
  blankCustomFields: document.getElementById("blankCustomFields"),
  blankUnitCountBtn: document.getElementById("blankUnitCountBtn"),
  blankUnitPercentBtn: document.getElementById("blankUnitPercentBtn"),
  blankMinLabel: document.getElementById("blankMinLabel"),
  blankMaxLabel: document.getElementById("blankMaxLabel"),
  blankMinInput: document.getElementById("blankMinInput"),
  blankMaxInput: document.getElementById("blankMaxInput"),
  blankError: document.getElementById("blankError"),
  blankCustomNote: document.getElementById("blankCustomNote"),
  modeSimpleBtn: document.getElementById("modeSimpleBtn"),
  modeAdvancedBtn: document.getElementById("modeAdvancedBtn"),
  styleSelect: document.getElementById("styleSelect"),
  ownQuestionsLabel: document.getElementById("ownQuestionsLabel"),
  ownQuestionsSelect: document.getElementById("ownQuestionsSelect"),
  customTemplateBtn: document.getElementById("customTemplateBtn"),
  customUploadBtn: document.getElementById("customUploadBtn"),
  customClearBtn: document.getElementById("customClearBtn"),
  customFileInput: document.getElementById("customFileInput"),
  customStatus: document.getElementById("customStatus"),
  customIssues: document.getElementById("customIssues"),
  customShareNotice: document.getElementById("customShareNotice"),
  customShareText: document.getElementById("customShareText"),
  customShareBtn: document.getElementById("customShareBtn"),
  customShareDismissBtn: document.getElementById("customShareDismissBtn"),
  simpleSummary: document.getElementById("simpleSummary"),
  customizeBtn: document.getElementById("customizeBtn"),
  printBtn: document.getElementById("printBtn"),
  pptBtn: document.getElementById("pptBtn"),
  startInteractiveBtn: document.getElementById("startInteractiveBtn"),
  statusMessage: document.getElementById("statusMessage"),
  printRoot: document.getElementById("printRoot"),
  previewBody: document.getElementById("previewBody"),
  quizTitle: document.getElementById("quizTitle"),
  previewMeta: document.getElementById("previewMeta"),
  previewList: document.getElementById("previewList"),
  settingsToggle: document.getElementById("settingsToggle"),
  settingsRegion: document.getElementById("settingsRegion"),
  settingsSummary: document.getElementById("settingsSummary"),
  quizItem: document.getElementById("quizItem"),
  quizToggle: document.getElementById("quizToggle"),
  quizRegion: document.getElementById("quizRegion"),
  quizSummary: document.getElementById("quizSummary"),
  interactiveContainer: document.getElementById("interactiveContainer"),
  questionCardTemplate: document.getElementById("questionCardTemplate"),
  printTemplate: document.getElementById("printTemplate"),
};

// Verse tagging (the slow part of blanking) is saved between visits. Until enough is
// saved, the NLP library downloads right away; once a season's verses are all saved
// it is never loaded at all.
const ANALYSIS_WARM_ENTRIES = 100;
const ANALYSIS_FILL_LIMIT = 3000;
const analysisStore = new AnalysisStore();
let analysisSavedSize = 0;
let analysisFillRun = 0;

const analysisReady = analysisStore.get().then((entries) => {
  importAnalysis(entries);
  analysisSavedSize = analysisSize();
  if (analysisSavedSize < ANALYSIS_WARM_ENTRIES) {
    loadVendor("compromise").catch(() => {});
  }
});

function saveAnalysis() {
  if (analysisSize() !== analysisSavedSize) {
    analysisSavedSize = analysisSize();
    analysisStore.set(exportAnalysis());
  }
}

function whenIdle(callback) {
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(callback, { timeout: 2000 });
  } else {
    setTimeout(() => callback({ timeRemaining: () => 10 }), 50);
  }
}

// Tags the season's verses in idle time so the next visit needs no NLP library
function scheduleAnalysisFill(texts) {
  if (!Array.isArray(texts) || texts.length > ANALYSIS_FILL_LIMIT) {
    return;
  }
  const pending = texts.filter((text) => !hasAnalysis(text));
  if (pending.length === 0) {
    saveAnalysis();
    return;
  }

  analysisFillRun += 1;
  const run = analysisFillRun;
  loadVendor("compromise")
    .then(() => {
      let index = 0;
      const step = (deadline) => {
        if (run !== analysisFillRun) {
          return;
        }
        while (index < pending.length && deadline.timeRemaining() > 4) {
          analyzeVerse(pending[index]);
          index += 1;
        }
        if (index < pending.length) {
          whenIdle(step);
        } else {
          saveAnalysis();
        }
      };
      whenIdle(step);
    })
    .catch(() => {});
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    saveAnalysis();
  }
});

function setStatus(message, mode = "") {
  el.statusMessage.textContent = message;
  el.statusMessage.className = mode ? `status ${mode}` : "status";
}

function formatQuestionBankStats(stats) {
  const questionCount = Number(stats?.questionCount) || 0;
  const bookCount = Number(stats?.bookCount) || 0;
  const questionLabel = questionCount === 1 ? "question" : "questions";
  const bookLabel = bookCount === 1 ? "book" : "books";

  return `${questionCount.toLocaleString()} ${questionLabel} across ${bookCount.toLocaleString()} ${bookLabel}`;
}

function renderQuestionBankStats(stats) {
  el.questionBankStats.textContent = formatQuestionBankStats(stats);
}

function normalizeSelectedDifficulties(selectedDifficulties, legacyDifficulty) {
  if (Array.isArray(selectedDifficulties)) {
    return selectedDifficulties.filter((difficulty) => QUESTION_DIFFICULTIES.includes(difficulty));
  }

  if (QUESTION_DIFFICULTIES.includes(legacyDifficulty)) {
    return [legacyDifficulty];
  }

  return [...QUESTION_DIFFICULTIES];
}

function normalizeSelectedSources(selectedSources, legacyHumanReviewedOnly) {
  if (Array.isArray(selectedSources)) {
    return selectedSources.filter((source) => QUESTION_SOURCES.includes(source));
  }

  if (legacyHumanReviewedOnly === true) {
    return ["ai_human_reviewed", "human_generated"];
  }

  return [...QUESTION_SOURCES];
}

function ensureProfileState() {
  const active = getActiveProfile(appState.storage);
  const savedSelectedDifficulties = active.settings?.selectedDifficulties;
  const savedDifficulty = active.settings?.difficulty;
  const savedSelectedSources = active.settings?.selectedSources;
  const savedHumanReviewedOnly = active.settings?.humanReviewedOnly;
  active.settings = { ...DEFAULT_SETTINGS, ...active.settings };
  active.settings.selectedDifficulties = normalizeSelectedDifficulties(
    savedSelectedDifficulties,
    savedDifficulty
  );
  active.settings.selectedSources = normalizeSelectedSources(
    savedSelectedSources,
    savedHumanReviewedOnly
  );
  delete active.settings.difficulty;
  delete active.settings.humanReviewedOnly;

  active.settings.ownQuestions = normalizeOwnQuestionMode(active.settings.ownQuestions);
  // Without any questions of their own there is nothing to use "only" for
  if (!appState.custom.length) {
    active.settings.ownQuestions = "include";
  }

  active.settings.selectedTypes = normalizeSelectedTypeGroups(active.settings.selectedTypes);
  if (!active.settings.selectedTypes.length) {
    active.settings.selectedTypes = [...QUESTION_TYPE_GROUP_IDS];
  }
  if (!active.settings.difficultyWeights || typeof active.settings.difficultyWeights !== "object") {
    active.settings.difficultyWeights = {};
  }
  if (!active.settings.typeWeights || typeof active.settings.typeWeights !== "object") {
    active.settings.typeWeights = {};
  }
  active.settings.fillInBlank = { ...DEFAULT_FILL_IN_BLANK, ...(active.settings.fillInBlank || {}) };

  if (!active.selectedScope || typeof active.selectedScope !== "object") {
    active.selectedScope = {};
  }

  if (!active.selectedVerses || typeof active.selectedVerses !== "object") {
    active.selectedVerses = {};
  }

  if (active.settings.selectorMode !== "chapter" && active.settings.selectorMode !== "verse") {
    active.settings.selectorMode = "chapter";
  }

  if (!Array.isArray(appState.storage.selectedPrintPeopleIds)) {
    appState.storage.selectedPrintPeopleIds = [active.id];
  }
}

function getActiveYear(active = getActiveProfile(appState.storage)) {
  return appState.years.find((year) => year.id === active.settings.yearId) || appState.years[0] || null;
}

// Start from everything the year covers, including verse ranges within a chapter
function seedScopeFromYear(active) {
  const year = getActiveYear(active);
  active.selectedScope = structuredClone(year?.scope || {});
  active.selectedVerses = structuredClone(year?.verses || {});
}

function getScopeForActive(active = getActiveProfile(appState.storage)) {
  const year = getActiveYear(active);
  const yearScope = year?.scope || {};

  const hasCustomScope = Object.keys(active.selectedScope || {}).length > 0;
  return hasCustomScope ? active.selectedScope : structuredClone(yearScope);
}

// A number for each verse replaces the total (and shows in simple setup too); otherwise the
// per-verse box stays an advanced limit on one verse's share of a fixed total
function renderCountMode(settings) {
  const perVerse = settings.countMode === "perVerse";
  el.countModeSelect.value = perVerse ? "perVerse" : "total";
  el.totalCountLabel.hidden = perVerse;
  el.perVerseLabel.toggleAttribute("data-advanced", !perVerse);
  el.perVerseText.textContent = perVerse ? "Questions per verse" : "Number per verse";
  el.perVerseHelp.hidden = !perVerse;
}

function renderControls() {
  const active = getActiveProfile(appState.storage);
  const settings = active.settings;
  settings.selectedDifficulties = normalizeSelectedDifficulties(settings.selectedDifficulties);

  // Only this season and the next, plus any season a person has saved settings for
  const savedYearIds = appState.storage.profiles.map((profile) => profile.settings?.yearId).filter(Boolean);
  renderYearOptionsWithScope(el.yearSelect, pickVisibleYears(appState.years, [...savedYearIds, settings.yearId]), appState.manifest);
  el.yearSelect.value = settings.yearId;
  el.totalCountInput.value = settings.totalCount;
  el.perVerseInput.value = settings.perVerse;
  renderCountMode(settings);

  renderDifficultyCheckboxes(
    el.difficultyCheckboxes,
    QUESTION_DIFFICULTIES,
    settings.selectedDifficulties,
    settings.difficultyWeights
  );
  renderSourceCheckboxes(el.sourceCheckboxes, QUESTION_SOURCES, settings.selectedSources);
  renderTypeCheckboxes(el.typeCheckboxes, QUESTION_TYPE_GROUP_IDS, settings.selectedTypes, settings.typeWeights);
  renderFillInBlankControls(settings);
  renderScopeSelector(el.scopeSelector, appState.manifest, getScopeForActive(), {
    scopeLimit: getActiveYear()?.scope || {},
    selectorMode: settings.selectorMode,
    chapterWeights: active.chapterWeights,
    selectedVerses: active.selectedVerses,
  });
  el.scopeSelector.scrollTop = 0;
  renderStyleSelect(settings);
  renderOwnQuestionsSelect(settings);
  updateSimpleSummary();
}

// --- Simple and advanced setup ---

const SETUP_MODE_KEY = "pbe_quiz_setup_mode_v1";

function readSetupMode() {
  try {
    return window.localStorage.getItem(SETUP_MODE_KEY) === "advanced" ? "advanced" : "simple";
  } catch {
    return "simple";
  }
}

// Simple shows a few solid choices; advanced shows every setting. Both edit the same
// saved settings, so switching never loses anything.
function setSetupMode(mode, { focus = false } = {}) {
  const advanced = mode === "advanced";
  el.settingsRegion.classList.toggle("is-advanced", advanced);
  el.settingsRegion.classList.toggle("is-simple", !advanced);
  el.modeSimpleBtn.classList.toggle("is-active", !advanced);
  el.modeAdvancedBtn.classList.toggle("is-active", advanced);
  el.modeSimpleBtn.setAttribute("aria-pressed", String(!advanced));
  el.modeAdvancedBtn.setAttribute("aria-pressed", String(advanced));
  try {
    window.localStorage.setItem(SETUP_MODE_KEY, mode);
  } catch {
    // Remembering the choice is a convenience only
  }
  if (focus) {
    el.scopeSelector.closest("fieldset")?.scrollIntoView({ block: "start" });
  }
}

function renderStyleSelect(settings) {
  const current = quizStyleForTypes(settings.selectedTypes);
  el.styleSelect.innerHTML = "";
  for (const style of QUIZ_STYLES) {
    el.styleSelect.append(new Option(style.label, style.id));
  }
  if (current === "custom") {
    el.styleSelect.append(new Option("Custom (set in Advanced)", "custom"));
  }
  el.styleSelect.value = current;
}

// Shown in both simple and advanced setup, once the person has questions of their own
function renderOwnQuestionsSelect(settings) {
  el.ownQuestionsLabel.hidden = appState.custom.length === 0;
  if (!el.ownQuestionsSelect.options.length) {
    for (const mode of OWN_QUESTION_MODES) {
      el.ownQuestionsSelect.append(new Option(mode.label, mode.id));
    }
  }
  el.ownQuestionsSelect.value = normalizeOwnQuestionMode(settings.ownQuestions);
}

function applyQuizStyle(styleId) {
  const style = QUIZ_STYLES.find((candidate) => candidate.id === styleId);
  if (!style) {
    return;
  }
  const settings = getActiveProfile(appState.storage).settings;
  settings.selectedTypes = [...style.types];
  // A percent mix only makes sense for the types it was written for
  settings.typeWeights = {};
  saveState(appState.storage);
  renderControls();
  refreshScopeThenGenerate();
}

function updateSimpleSummary() {
  const active = getActiveProfile(appState.storage);
  const scope = buildScopeLabel(active).replace(/^Scope /, "");
  const people = appState.storage.profiles.length > 1 ? `${active.name} \u00b7 ` : "";
  el.simpleSummary.textContent = `${people}${buildSettingsLabel(active)} \u00b7 ${scope}`;
}

// --- Fill in the Blank settings ---

function renderFillInBlankControls(settings) {
  const config = settings.fillInBlank;
  const visible = settings.selectedTypes.includes("fill_in_blank");
  el.fillInBlankFieldset.hidden = !visible;
  el.typeMixHelp.hidden = settings.selectedTypes.length < 2;

  el.blankModeRadios.forEach((radio) => {
    radio.checked = radio.value === config.mode;
  });
  el.blankCustomFields.hidden = config.mode !== "custom";

  const percent = config.unit === "percent";
  el.blankUnitCountBtn.classList.toggle("is-active", !percent);
  el.blankUnitPercentBtn.classList.toggle("is-active", percent);
  el.blankUnitCountBtn.setAttribute("aria-pressed", percent ? "false" : "true");
  el.blankUnitPercentBtn.setAttribute("aria-pressed", percent ? "true" : "false");
  el.blankMinLabel.textContent = percent ? "Smallest percent of words" : "Fewest blanks";
  el.blankMaxLabel.textContent = percent ? "Largest percent of words" : "Most blanks";
  el.blankMinInput.max = percent ? "100" : "";
  el.blankMaxInput.max = percent ? "100" : "";
  el.blankMinInput.value = String(percent ? config.minPercent : config.minBlanks);
  el.blankMaxInput.value = String(percent ? config.maxPercent : config.maxBlanks);
  el.blankCustomNote.textContent = percent
    ? "Each verse blanks a random share between these, rounded to whole words. Questions are still labelled easy, medium or hard by the share blanked, and only the difficulties you ticked are used."
    : "Each verse blanks a random number of words between these (never more than the verse has). Questions are still labelled easy, medium or hard by the share blanked, and only the difficulties you ticked are used.";
  showBlankErrors(config);
}

function showBlankErrors(config) {
  const errors = validateCustomBlanks(config);
  const showing = config.mode === "custom";
  el.blankError.textContent = showing ? errors.max || errors.min || "" : "";
  el.blankMinInput.setAttribute("aria-invalid", showing && errors.min ? "true" : "false");
  el.blankMaxInput.setAttribute("aria-invalid", showing && errors.max ? "true" : "false");
  return showing ? Object.keys(errors).length === 0 : true;
}

function syncFillInBlankFromControls(settings) {
  const config = { ...DEFAULT_FILL_IN_BLANK, ...(settings.fillInBlank || {}) };
  const checked = Array.from(el.blankModeRadios).find((radio) => radio.checked);
  config.mode = checked?.value === "custom" ? "custom" : "difficulty";

  const min = Number(el.blankMinInput.value);
  const max = Number(el.blankMaxInput.value);
  if (config.unit === "percent") {
    config.minPercent = min;
    config.maxPercent = max;
  } else {
    config.minBlanks = min;
    config.maxBlanks = max;
  }
  settings.fillInBlank = config;
  return showBlankErrors(config);
}

function chapterScopeKey(bookId, chapter) {
  return `${bookId}:${chapter}`;
}

function getSelectedVersesForChapter(bookId, chapter) {
  const active = getActiveProfile(appState.storage);
  const selected = active.selectedVerses?.[chapterScopeKey(bookId, chapter)];
  if (!Array.isArray(selected)) {
    return null;
  }

  return selected
    .map((value) => Number(value))
    .filter((value) => Number.isInteger(value) && value > 0)
    .sort((a, b) => a - b);
}

function scheduleNkjvLoadForChapter(bookId, chapter) {
  const active = getActiveProfile(appState.storage);
  const selectedChapters = active.selectedScope?.[bookId] || [];
  if (!selectedChapters.includes(chapter)) {
    return;
  }

  const selectedVerses = getSelectedVersesForChapter(bookId, chapter);
  if (Array.isArray(selectedVerses) && selectedVerses.length === 0) {
    return;
  }

  dataService.preloadNkjvForSelection(bookId, chapter, selectedVerses).catch((error) => {
    console.warn(`Unable to load NKJV data for ${bookId} ${chapter}`, error);
  });
}

function scheduleNkjvLoadsForBook(bookId) {
  const active = getActiveProfile(appState.storage);
  const selectedChapters = active.selectedScope?.[bookId] || [];
  for (const chapter of selectedChapters) {
    scheduleNkjvLoadForChapter(bookId, chapter);
  }
}

function pruneSelectedVersesToScope(selectedVerses, scope) {
  const pruned = {};

  for (const [key, verses] of Object.entries(selectedVerses || {})) {
    const [bookId, chapterText] = key.split(":");
    const chapter = Number(chapterText);
    if (!bookId || !Number.isInteger(chapter)) {
      continue;
    }

    if (!(scope[bookId] || []).includes(chapter)) {
      continue;
    }

    if (!Array.isArray(verses)) {
      continue;
    }

    const normalized = Array.from(
      new Set(verses.map((value) => Number(value)).filter((value) => Number.isInteger(value) && value > 0))
    ).sort((a, b) => a - b);

    pruned[key] = normalized;
  }

  return pruned;
}

function questionMatchesAvailabilityFilters(question, settings) {
  const typeSet = new Set(settings.selectedTypes || []);
  const difficultySet = new Set(settings.selectedDifficulties || []);
  const ownOnly = settings.ownQuestions === "only";
  if (!(ownOnly && question.custom) && !typeSet.has(questionTypeGroupId(question.type))) {
    return false;
  }

  if (!questionPassesSourceFilter(question, settings)) {
    return false;
  }

  if (!difficultySet.has(question.difficulty)) {
    return false;
  }

  return true;
}

async function buildAvailabilityMap(settings) {
  const availability = new Map();
  const year = getActiveYear();
  await dataService.loadYearPack(year);
  const yearScope = year?.scope || {};

  // Fill-in-the-blank is made from the verses themselves, so every chapter qualifies
  if (
    settings.selectedTypes.includes("fill_in_blank") &&
    settings.selectedDifficulties.length > 0 &&
    settings.ownQuestions !== "only"
  ) {
    for (const book of appState.manifest.books) {
      for (const chapter of book.chapters) {
        availability.set(`${book.id}:${chapter.number}`, true);
      }
    }
    return availability;
  }

  await Promise.all(
    appState.manifest.books.flatMap((book) =>
      // The selector lists the season's chapters and the book's commentary, so only those need checking
      book.chapters.filter((chapter) => chapter.number === 0 || yearScope[book.id]?.includes(chapter.number)).map(async (chapter) => {
        let chapterQuestions = [];
        try {
          chapterQuestions = await dataService.loadChapter(book.id, chapter.number);
        } catch {
          chapterQuestions = [];
        }
        const hasAnyMatch = chapterQuestions.some((question) =>
          questionMatchesAvailabilityFilters(question, settings)
        );
        availability.set(`${book.id}:${chapter.number}`, hasAnyMatch);
      })
    )
  );

  return availability;
}

function pruneScopeToAvailability(scope, availability) {
  const pruned = {};

  for (const [bookId, chapters] of Object.entries(scope)) {
    const kept = chapters.filter((chapter) => availability.get(`${bookId}:${chapter}`) !== false);
    if (kept.length > 0) {
      pruned[bookId] = kept;
    }
  }

  return pruned;
}

async function refreshScopeSelectorForFilters() {
  const active = getActiveProfile(appState.storage);
  const scope = getScopeForActive();
  const settings = active.settings;
  settings.selectedDifficulties = normalizeSelectedDifficulties(settings.selectedDifficulties);

  if (
    !settings.selectedTypes ||
    settings.selectedTypes.length === 0 ||
    settings.selectedDifficulties.length === 0 ||
    (settings.ownQuestions !== "only" && (!settings.selectedSources || settings.selectedSources.length === 0))
  ) {
    active.selectedScope = {};
    active.selectedVerses = {};
    saveState(appState.storage);
    renderScopeSelector(el.scopeSelector, appState.manifest, {}, {
      chapterAvailability: new Map(),
      hideUnavailable: true,
      scopeLimit: getActiveYear()?.scope || {},
      selectorMode: settings.selectorMode,
    chapterWeights: active.chapterWeights,
      selectedVerses: {},
    });
    return;
  }

  const shouldFilterAvailability =
    settings.ownQuestions === "only" ||
    settings.ownQuestions === "exclude" ||
    settings.selectedSources.length < QUESTION_SOURCES.length ||
    settings.selectedDifficulties.length < QUESTION_DIFFICULTIES.length ||
    settings.selectedTypes.length < QUESTION_TYPE_GROUP_IDS.length;

  if (!shouldFilterAvailability) {
    renderScopeSelector(el.scopeSelector, appState.manifest, scope, {
      scopeLimit: getActiveYear()?.scope || {},
      selectorMode: settings.selectorMode,
    chapterWeights: active.chapterWeights,
      selectedVerses: active.selectedVerses,
    });
    return;
  }

  const availability = await buildAvailabilityMap(settings);
  const prunedScope = pruneScopeToAvailability(scope, availability);
  const prunedSelectedVerses = pruneSelectedVersesToScope(active.selectedVerses, prunedScope);

  active.selectedScope = prunedScope;
  active.selectedVerses = prunedSelectedVerses;
  saveState(appState.storage);

  renderScopeSelector(el.scopeSelector, appState.manifest, prunedScope, {
    chapterAvailability: availability,
    hideUnavailable: true,
    scopeLimit: getActiveYear()?.scope || {},
    selectorMode: settings.selectorMode,
    chapterWeights: active.chapterWeights,
    selectedVerses: prunedSelectedVerses,
  });
}

function renderProfileArea() {
  const active = getActiveProfile(appState.storage);
  el.profileNameInput.value = active.name;

  renderPeopleList(
    el.peopleList,
    appState.storage.profiles,
    appState.storage.activeProfileId,
    appState.storage.selectedPrintPeopleIds
  );

  // Say whose settings the controls are changing whenever there is more than one person
  const several = appState.storage.profiles.length > 1;
  el.editingBanner.hidden = !several;
  el.editingBannerName.textContent = active.name;
  renderBlocksArea();
}

// --- Blocks and teams, shared with the other PBEfocus.com sites (assets/js/teams, blocks.js) ---

// The shared list loads after the app is ready, so it never slows the first questions down
async function startSharedTeams() {
  try {
    await loadVendor("yjs");
    const { connectTeams } = await import("./teams/client.js");
    appState.teams = connectTeams();
    appState.teams.subscribe((state, status) => onSharedTeamsChange(state, status !== "connecting"));
  } catch (error) {
    el.blocksStatus.textContent = "Blocks and teams couldn't load. Everything else works as usual.";
  }
}

function onSharedTeamsChange(state, settled) {
  const activeId = appState.storage.activeProfileId;
  let changed = false;
  let activeChanged = false;
  for (const profile of appState.storage.profiles) {
    if (refreshFromBlocks(profile, state, { settled })) {
      changed = true;
      if (profile.id === activeId) activeChanged = true;
    }
  }
  if (changed) saveState(appState.storage);
  renderBlocksArea();
  if (activeChanged) {
    renderControls();
    refreshScopeThenGenerate();
  }
}

// Seasons for the builders, the one being edited first
function builderSeasons() {
  const active = getActiveProfile(appState.storage);
  const options = seasonOptions(pickVisibleYears(appState.years, [active.settings.yearId]), appState.manifest);
  return options.sort((a, b) => (b.yearId === active.settings.yearId) - (a.yearId === active.settings.yearId));
}

// The season whose blocks this person can pick: the one their blocks are in, else their year's
function seasonForProfile(state, profile) {
  const own = state.blocks.find((b) => b.id === profile.blockIds?.[0]);
  if (own) return state.seasons.find((s) => s.id === own.seasonId) || null;
  return state.seasons.find((s) => s.yearId === profile.settings.yearId) || null;
}

function fillBlockSelect(select, blocks, value, firstLabel) {
  select.replaceChildren(new Option(firstLabel, ""), ...blocks.map((b) => new Option(b.name, b.id)));
  select.value = value || "";
}

function renderBlocksArea() {
  if (!el.blocksFieldset) return;
  const teams = appState.teams;
  const ready = Boolean(teams);
  el.editBlocksBtn.disabled = !ready || !appState.years.length;
  el.editTeamsBtn.disabled = !ready;
  if (!ready) {
    [el.primaryBlockSelect, el.secondaryBlockSelect, el.thirdBlockSelect].forEach((select) => (select.disabled = true));
    return;
  }
  const state = teams.state;
  const active = getActiveProfile(appState.storage);
  const season = seasonForProfile(state, active);
  const blocks = season ? blocksOf(state, season.id) : [];
  const ids = usesBlocks(active) ? active.blockIds : [];
  fillBlockSelect(el.primaryBlockSelect, blocks, ids[0], "My own chapters");
  fillBlockSelect(el.secondaryBlockSelect, blocks, ids[1], "None");
  fillBlockSelect(el.thirdBlockSelect, blocks, ids[2], "None");
  el.primaryBlockSelect.disabled = !blocks.length;
  el.secondaryBlockSelect.disabled = !ids.length;
  el.thirdBlockSelect.disabled = ids.length < 2;

  const match = season ? matchingBlock(active, state, season.id) : null;
  el.blocksMatch.hidden = !match;
  if (match) {
    el.blocksMatchText.textContent = `${active.name}'s chapters match ${match.name}.`;
    el.useMatchBtn.textContent = `Use ${match.name} instead`;
    el.useMatchBtn.dataset.blockId = match.id;
  }

  if (!blocks.length) {
    el.blocksStatus.textContent = "No blocks yet. Set up blocks once and Score, Flash Cards and the other PBEfocus.com sites get them too.";
  } else if (ids.length) {
    const names = ids.map((id) => blocks.find((b) => b.id === id)?.name).filter(Boolean);
    el.blocksStatus.textContent = `Chapters come from ${names.join(", ")}. ${active.name}'s own chapters are saved; pick "My own chapters" to go back to them.`;
  } else {
    el.blocksStatus.textContent = "";
  }
}

function onBlockSelectChange() {
  const state = appState.teams?.state;
  if (!state) return;
  const active = getActiveProfile(appState.storage);
  const ids = [el.primaryBlockSelect.value, el.secondaryBlockSelect.value, el.thirdBlockSelect.value];
  if (!ids[0]) {
    useOwnChapters(active);
  } else {
    assignBlocks(active, state, ids, appState.years.map((year) => year.id));
  }
  saveState(appState.storage);
  renderControls();
  renderBlocksArea();
  refreshScopeThenGenerate();
}

// Ticking chapters or changing weights by hand makes them the person's own picks again
function noteHandEdit() {
  const active = getActiveProfile(appState.storage);
  if (!keepHandEdit(active)) return;
  saveState(appState.storage);
  renderBlocksArea();
  setStatus(`${active.name} now uses their own chapters, since you changed them by hand.`, "ok");
}

async function openBuilder(kind) {
  if (!appState.teams) return;
  const { openBlocksBuilder, openTeamBuilder } = await import("./teams/builders.js");
  const seasons = builderSeasons();
  if (kind === "blocks") {
    openBlocksBuilder({ teams: appState.teams, seasons });
  } else {
    openTeamBuilder({ teams: appState.teams, seasons, people: appState.storage.profiles.map((profile) => profile.name) });
  }
}

function announcePeople(message) {
  el.peopleAnnouncer.textContent = "";
  // Re-setting the text on the next frame makes screen readers repeat a message
  window.requestAnimationFrame(() => {
    el.peopleAnnouncer.textContent = message;
  });
}

function activateProfile(id) {
  appState.storage.activeProfileId = id;
  ensureProfileState();
  saveState(appState.storage);
  renderProfileArea();
  renderControls();
  refreshScopeThenGenerate();
}

function reorderPerson(id, toIndex, focusRole = null) {
  if (!moveProfile(appState.storage, id, toIndex)) {
    return;
  }
  saveState(appState.storage);
  renderProfileArea();

  const profiles = appState.storage.profiles;
  const position = profiles.findIndex((profile) => profile.id === id);
  const row = el.peopleList.querySelector(`.person-row[data-id="${id}"]`);
  const target =
    (focusRole && row?.querySelector(`[data-role="${focusRole}"]:not(:disabled)`)) ||
    row?.querySelector('[data-role="drag-handle"]');
  target?.focus();
  announcePeople(`${profiles[position].name} moved to position ${position + 1} of ${profiles.length}.`);
}

// Where a dragged person would land: before or after the row under the pointer
// (the pointer is captured by the handle, so look up what is really under it)
function dropTarget(event) {
  const row = document.elementFromPoint(event.clientX, event.clientY)?.closest?.(".person-row");
  if (!row) {
    return null;
  }
  const box = row.getBoundingClientRect();
  return { row, after: event.clientY > box.top + box.height / 2 };
}

function clearDropMarkers() {
  el.peopleList.querySelectorAll(".drop-before, .drop-after, .is-dragging").forEach((node) => {
    node.classList.remove("drop-before", "drop-after", "is-dragging");
  });
}

function wirePeopleList() {
  let draggedId = null;

  el.peopleList.addEventListener("change", (event) => {
    const target = event.target;
    if (target.dataset.role === "person-print") {
      const selected = Array.from(
        el.peopleList.querySelectorAll('input[data-role="person-print"]:checked')
      ).map((checkbox) => checkbox.value);

      if (!selected.length) {
        selected.push(appState.storage.activeProfileId);
        const activeBox = el.peopleList.querySelector(
          `input[data-role="person-print"][value="${appState.storage.activeProfileId}"]`
        );
        if (activeBox) {
          activeBox.checked = true;
        }
      }

      appState.storage.selectedPrintPeopleIds = selected;
      saveState(appState.storage);
    }
  });

  // Picking a name chooses whose settings the controls above edit; who is included in
  // the outputs is separate, so it is left alone
  el.peopleList.addEventListener("click", (event) => {
    const button = event.target.closest?.('[data-role="person-edit"]');
    if (!button || button.dataset.id === appState.storage.activeProfileId) {
      return;
    }
    activateProfile(button.dataset.id);
    el.peopleList.querySelector(`[data-role="person-edit"][data-id="${button.dataset.id}"]`)?.focus();
  });

  // Dragging uses pointer events so it works the same with a mouse, finger or pen
  el.peopleList.addEventListener("pointerdown", (event) => {
    const handle = event.target.closest?.('[data-role="drag-handle"]');
    if (!handle || (event.pointerType === "mouse" && event.button !== 0)) {
      return;
    }
    const row = handle.closest(".person-row");
    draggedId = row.dataset.id;
    handle.setPointerCapture?.(event.pointerId);
    row.classList.add("is-dragging");
    event.preventDefault();
  });

  el.peopleList.addEventListener("pointermove", (event) => {
    if (!draggedId) {
      return;
    }
    const target = dropTarget(event);
    el.peopleList.querySelectorAll(".drop-before, .drop-after").forEach((node) => {
      node.classList.remove("drop-before", "drop-after");
    });
    if (target && target.row.dataset.id !== draggedId) {
      target.row.classList.add(target.after ? "drop-after" : "drop-before");
    }
  });

  el.peopleList.addEventListener("pointerup", (event) => {
    if (!draggedId) {
      return;
    }
    const target = dropTarget(event);
    const id = draggedId;
    draggedId = null;
    clearDropMarkers();
    if (!target || target.row.dataset.id === id) {
      return;
    }

    const ids = appState.storage.profiles.map((profile) => profile.id).filter((other) => other !== id);
    const targetIndex = ids.indexOf(target.row.dataset.id);
    reorderPerson(id, targetIndex + (target.after ? 1 : 0), "drag-handle");
  });

  el.peopleList.addEventListener("pointercancel", () => {
    draggedId = null;
    clearDropMarkers();
  });

  el.peopleList.addEventListener("keydown", (event) => {
    const handle = event.target.closest?.('[data-role="drag-handle"]');
    if (!handle || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) {
      return;
    }
    event.preventDefault();
    const id = handle.closest(".person-row").dataset.id;
    const index = appState.storage.profiles.findIndex((profile) => profile.id === id);
    reorderPerson(id, index + (event.key === "ArrowUp" ? -1 : 1), "drag-handle");
  });
}

function syncSettingsFromControls() {
  const active = getActiveProfile(appState.storage);
  active.settings.yearId = el.yearSelect.value;
  active.settings.countMode = el.countModeSelect.value === "perVerse" ? "perVerse" : "total";
  active.settings.totalCount = Math.max(1, Number(el.totalCountInput.value) || 1);
  active.settings.perVerse = Math.max(1, Number(el.perVerseInput.value) || 1);
  active.settings.selectedSources = Array.from(
    el.sourceCheckboxes.querySelectorAll('input[type="checkbox"]:checked')
  ).map((checkbox) => checkbox.value);
  if (!el.ownQuestionsLabel.hidden) {
    active.settings.ownQuestions = normalizeOwnQuestionMode(el.ownQuestionsSelect.value);
  }
  active.settings.selectedDifficulties = Array.from(
    el.difficultyCheckboxes.querySelectorAll('input[type="checkbox"]:checked')
  ).map((checkbox) => checkbox.value);
  delete active.settings.difficulty;
  const difficultyWeights = {};
  el.difficultyCheckboxes.querySelectorAll('input[data-role="difficulty-weight"]').forEach((input) => {
    const value = parseFloat(input.value);
    if (!input.disabled && Number.isFinite(value) && value >= 0) {
      difficultyWeights[input.dataset.difficulty] = Math.min(value, 100);
    }
  });
  active.settings.difficultyWeights = difficultyWeights;

  active.settings.selectedTypes = Array.from(
    el.typeCheckboxes.querySelectorAll('input[type="checkbox"]:checked')
  ).map((checkbox) => checkbox.value);
  const typeWeights = {};
  el.typeCheckboxes.querySelectorAll('input[data-role="type-weight"]').forEach((input) => {
    const value = parseFloat(input.value);
    if (!input.disabled && Number.isFinite(value) && value >= 0) {
      typeWeights[input.dataset.type] = Math.min(value, 100);
    }
  });
  active.settings.typeWeights = typeWeights;
  syncFillInBlankFromControls(active.settings);

  saveState(appState.storage);
}

function queueRealtimeGenerate() {
  if (appState.generationTimer) {
    clearTimeout(appState.generationTimer);
  }

  appState.generationTimer = window.setTimeout(() => {
    appState.generationTimer = null;
    generateAndRender().catch((error) => setStatus(error.message, "warn"));
  }, 180);
}

function refreshScopeThenGenerate() {
  refreshScopeSelectorForFilters()
    .then(() => {
      syncScopeFromControls();
      queueRealtimeGenerate();
    })
    .catch((error) => setStatus(error.message, "warn"));
}

function syncScopeFromControls() {
  const active = getActiveProfile(appState.storage);
  const scope = {};
  const selectedVerses = {};
  const previousVerses = active.selectedVerses || {};

  el.scopeSelector.querySelectorAll('[data-role="chapter-toggle"]').forEach((toggle) => {
    if (!toggle.checked) {
      return;
    }

    const bookId = toggle.dataset.bookId;
    const chapter = Number(toggle.dataset.chapter);
    if (!scope[bookId]) {
      scope[bookId] = [];
    }
    scope[bookId].push(chapter);

    const verseToggles = Array.from(
      el.scopeSelector.querySelectorAll(
        `input[data-role="verse-toggle"][data-book-id="${bookId}"][data-chapter="${chapter}"]`
      )
    );

    // Chapter mode shows no verse boxes: keep any verse choices (e.g. from the year) as they were
    if (!verseToggles.length) {
      const kept = previousVerses[chapterScopeKey(bookId, chapter)];
      if (Array.isArray(kept)) {
        selectedVerses[chapterScopeKey(bookId, chapter)] = kept;
      }
      return;
    }

    const totalVerses = Number(verseToggles[0].dataset.totalVerses || verseToggles.length);
    const checkedVerses = verseToggles
      .filter((verseToggle) => verseToggle.checked)
      .map((verseToggle) => Number(verseToggle.dataset.verse))
      .filter((verse) => Number.isInteger(verse))
      .sort((a, b) => a - b);

    if (checkedVerses.length !== totalVerses) {
      selectedVerses[chapterScopeKey(bookId, chapter)] = checkedVerses;
    }
  });

  const chapterWeights = {};
  el.scopeSelector.querySelectorAll('[data-role="chapter-weight"]').forEach((input) => {
    const value = parseFloat(input.value);
    if (input.disabled || !Number.isFinite(value) || value < 0) {
      return;
    }
    chapterWeights[chapterScopeKey(input.dataset.bookId, input.dataset.chapter)] = Math.min(value, 100);
  });

  active.selectedScope = scope;
  active.selectedVerses = selectedVerses;
  active.chapterWeights = chapterWeights;
  saveState(appState.storage);
}

function updateChapterVerseSummary(bookId, chapter) {
  const details = el.scopeSelector.querySelector(
    `.scope-verse-details[data-book-id="${bookId}"][data-chapter="${chapter}"]`
  );
  if (!details) {
    return;
  }

  const summaryNode = details.querySelector('summary[data-role="verse-summary"]');
  if (!summaryNode) {
    return;
  }

  const verseToggles = Array.from(
    details.querySelectorAll('input[data-role="verse-toggle"]')
  );

  if (!verseToggles.length) {
    summaryNode.textContent = "Verses: No verse metadata";
    return;
  }

  // A commentary lists named sections where a chapter lists verse numbers
  const named = Boolean(verseToggles[0].dataset.label);
  const unit = named ? "Sections" : "Verses";
  const totalVerses = Number(verseToggles[0].dataset.totalVerses || verseToggles.length);
  const checked = verseToggles.filter((verseToggle) => verseToggle.checked);
  const checkedVerses = checked
    .map((verseToggle) => Number(verseToggle.dataset.verse))
    .filter((verse) => Number.isInteger(verse));

  if (checkedVerses.length === 0) {
    summaryNode.textContent = named ? "Sections: None" : "Verses: No verses";
    return;
  }

  if (checkedVerses.length === totalVerses) {
    summaryNode.textContent = named ? "Sections: All" : "Verses: All verses";
    return;
  }

  summaryNode.textContent = named
    ? `Sections: ${checked.map((verseToggle) => verseToggle.dataset.label).join(", ")}`
    : `Verses: v${formatNumberRanges(checkedVerses)}`;
}

function getChapterVerseControls(bookId, chapter) {
  const details = el.scopeSelector.querySelector(
    `.scope-verse-details[data-book-id="${bookId}"][data-chapter="${chapter}"]`
  );
  if (!details) {
    return null;
  }

  const verseToggles = Array.from(details.querySelectorAll('input[data-role="verse-toggle"]'));
  const rangeStart = details.querySelector('input[data-role="verse-range-start"]');
  const rangeEnd = details.querySelector('input[data-role="verse-range-end"]');
  const actionButtons = Array.from(
    details.querySelectorAll('button[data-role="verse-select-all"], button[data-role="verse-clear-all"], button[data-role="verse-apply-range"]')
  );

  return {
    details,
    verseToggles,
    rangeStart,
    rangeEnd,
    actionButtons,
  };
}

function applyChapterVerseSelection(bookId, chapter, mode) {
  noteHandEdit();
  const controls = getChapterVerseControls(bookId, chapter);
  if (!controls || !controls.verseToggles.length) {
    return;
  }

  if (mode === "all") {
    controls.verseToggles.forEach((toggle) => {
      toggle.checked = true;
    });
  }

  if (mode === "clear") {
    controls.verseToggles.forEach((toggle) => {
      toggle.checked = false;
    });
  }

  if (mode === "range") {
    const maxVerse = Number(controls.verseToggles[0].dataset.totalVerses || controls.verseToggles.length);
    const rawStart = Number(controls.rangeStart?.value);
    const rawEnd = Number(controls.rangeEnd?.value);

    if (!Number.isInteger(rawStart) || !Number.isInteger(rawEnd)) {
      setStatus("Enter valid range start and end verse numbers.", "warn");
      return;
    }

    const start = Math.max(1, Math.min(maxVerse, Math.min(rawStart, rawEnd)));
    const end = Math.max(1, Math.min(maxVerse, Math.max(rawStart, rawEnd)));

    controls.verseToggles.forEach((toggle) => {
      const verse = Number(toggle.dataset.verse);
      toggle.checked = verse >= start && verse <= end;
    });

    if (controls.rangeStart) {
      controls.rangeStart.value = String(start);
    }
    if (controls.rangeEnd) {
      controls.rangeEnd.value = String(end);
    }
  }

  if (controls.verseToggles.some((toggle) => toggle.checked)) {
    ensureChapterChecked(bookId, chapter);
  }
  updateChapterVerseSummary(bookId, chapter);
  syncScopeFromControls();
  scheduleNkjvLoadForChapter(bookId, chapter);
  queueRealtimeGenerate();
}

// Picking verses in a chapter that was not ticked ticks it, so the choice takes effect
function ensureChapterChecked(bookId, chapter) {
  const toggle = el.scopeSelector.querySelector(
    `input[data-role="chapter-toggle"][data-book-id="${bookId}"][data-chapter="${chapter}"]`
  );
  if (!toggle || toggle.checked) {
    return;
  }
  toggle.checked = true;
  setChapterWeightEnabled(bookId, chapter, true);
  if (Number(chapter) === 0) {
    const commentary = el.scopeSelector.querySelectorAll('input[data-role="chapter-toggle"][data-chapter="0"]');
    const commentaryToggle = el.scopeSelector.querySelector('input[data-role="commentary-toggle"]');
    if (commentaryToggle) {
      commentaryToggle.checked = Array.from(commentary).every((box) => box.checked);
    }
  } else {
    const book = el.scopeSelector.querySelectorAll(
      `input[data-role="chapter-toggle"][data-book-id="${bookId}"]:not([data-chapter="0"])`
    );
    const bookToggle = el.scopeSelector.querySelector(
      `input[data-role="book-toggle"][data-book-id="${bookId}"]`
    );
    if (bookToggle) {
      bookToggle.checked = Array.from(book).every((box) => box.checked);
    }
  }
  scheduleNkjvLoadForChapter(bookId, chapter);
}

function setChapterWeightEnabled(bookId, chapter, enabled) {
  const input = el.scopeSelector.querySelector(
    `input[data-role="chapter-weight"][data-book-id="${bookId}"][data-chapter="${chapter}"]`
  );
  if (input) {
    input.disabled = !enabled;
  }
}

function wireScopeEvents() {
  el.scopeSelector.addEventListener("change", (event) => {
    const target = event.target;
    // The set-all box only acts when "Set all" is pressed
    if (!(target instanceof HTMLInputElement) || target === el.setAllWeightsInput) {
      return;
    }
    if (["book-toggle", "commentary-toggle", "chapter-toggle", "verse-toggle", "chapter-weight"].includes(target.dataset.role)) {
      noteHandEdit();
    }

    if (target.dataset.role === "book-toggle") {
      const bookId = target.dataset.bookId;
      const chapterToggles = el.scopeSelector.querySelectorAll(
        `input[data-role="chapter-toggle"][data-book-id="${bookId}"]`
      );
      chapterToggles.forEach((toggle) => {
        // A book's commentary has its own box, in the ABC Commentary block
        if (toggle.dataset.chapter === "0") {
          return;
        }
        toggle.checked = target.checked;
        setChapterWeightEnabled(bookId, Number(toggle.dataset.chapter), target.checked);
      });
    }

    if (target.dataset.role === "commentary-toggle") {
      el.scopeSelector.querySelectorAll('input[data-role="chapter-toggle"][data-chapter="0"]').forEach((toggle) => {
        toggle.checked = target.checked;
        setChapterWeightEnabled(toggle.dataset.bookId, 0, target.checked);
      });
    }

    if (target.dataset.role === "chapter-toggle") {
      const bookId = target.dataset.bookId;
      const chapter = Number(target.dataset.chapter);
      setChapterWeightEnabled(bookId, chapter, target.checked);
    }

    if (target.dataset.role === "verse-toggle") {
      const bookId = target.dataset.bookId;
      const chapter = Number(target.dataset.chapter);
      updateChapterVerseSummary(bookId, chapter);
      if (target.checked) {
        ensureChapterChecked(bookId, chapter);
      }
    }

    syncScopeFromControls();

    if (target.dataset.role === "book-toggle" && target.checked) {
      scheduleNkjvLoadsForBook(target.dataset.bookId);
    }

    if (target.dataset.role === "chapter-toggle" && target.checked) {
      scheduleNkjvLoadForChapter(target.dataset.bookId, Number(target.dataset.chapter));
    }

    if (target.dataset.role === "verse-toggle" && target.checked) {
      scheduleNkjvLoadForChapter(target.dataset.bookId, Number(target.dataset.chapter));
    }

    queueRealtimeGenerate();
  });

  el.scopeSelector.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement)) {
      return;
    }

    const bookId = target.dataset.bookId;
    const chapter = Number(target.dataset.chapter);
    if (!bookId || !Number.isInteger(chapter)) {
      return;
    }

    if (target.dataset.role === "verse-select-all") {
      applyChapterVerseSelection(bookId, chapter, "all");
    }

    if (target.dataset.role === "verse-clear-all") {
      applyChapterVerseSelection(bookId, chapter, "clear");
    }

    if (target.dataset.role === "verse-apply-range") {
      applyChapterVerseSelection(bookId, chapter, "range");
    }
  });
}

function buildSettingsLabel(active = getActiveProfile(appState.storage)) {
  const year = getActiveYear(active);
  const own = active.settings.ownQuestions === "only" ? " | My own questions" : "";
  return `Year ${year?.name || "Unknown"}${own}`;
}

function buildScopeLabel(active = getActiveProfile(appState.storage)) {
  const scope = getScopeForActive(active);
  const selectedVerses = active.selectedVerses || {};
  const parts = [];

  for (const book of appState.manifest.books) {
    const selectedChapters = [...(scope[book.id] || [])].sort((a, b) => a - b);
    if (!selectedChapters.length) {
      continue;
    }

    const chapterRanges = [];
    const verseParts = [];

    for (const chapter of selectedChapters) {
      const selectedForChapter = selectedVerses[chapterScopeKey(book.id, chapter)];
      if (!Array.isArray(selectedForChapter)) {
        chapterRanges.push(chapter);
        continue;
      }

      if (!selectedForChapter.length) {
        verseParts.push(`${chapter}(none)`);
        continue;
      }

      verseParts.push(`${chapter}(v${formatNumberRanges(selectedForChapter)})`);
    }

    const chapterLabel = formatNumberRanges(chapterRanges);
    const details = [];
    if (chapterLabel) {
      details.push(chapterLabel);
    }
    details.push(...verseParts);

    parts.push(details.length ? `${book.name} ${details.join(", ")}` : book.name);
  }

  return parts.length ? `Scope ${parts.join("; ")}` : "Scope None selected";
}

// A change a moment ago may not have produced its questions yet: finish that first
async function ensureFreshQuestions() {
  if (appState.generationTimer) {
    clearTimeout(appState.generationTimer);
    appState.generationTimer = null;
    await generateAndRender();
  }
}

function selectedPeople() {
  const selectedIds = appState.storage.selectedPrintPeopleIds;
  return appState.storage.profiles.filter((profile) => selectedIds.includes(profile.id));
}

// Questions for every selected person; the active profile reuses the
// already-generated set, others are generated from their own profile.
async function buildSelectedPeopleEntries() {
  const activeId = getActiveProfile(appState.storage).id;
  return Promise.all(
    selectedPeople().map(async (profile) => {
      let questions = appState.generatedQuestions;
      let fibContext = appState.fibContext;
      if (profile.id !== activeId) {
        const result = await generateQuestions({
          dataService,
          year: getActiveYear(profile),
          selectedScope: getScopeForActive(profile),
          selectedVerses: profile.selectedVerses || {},
          chapterWeights: profile.chapterWeights || {},
          settings: profile.settings,
          seed: Date.now() + Math.floor(Math.random() * 1e6),
        });
        questions = result.questions;
        fibContext = result.fibContext || null;
      }
      return {
        person: profile,
        questions,
        fibContext,
        settingsLabel: buildSettingsLabel(profile),
        scopeLabel: buildScopeLabel(profile),
      };
    })
  );
}

// Questions for one shared quiz or deck: when several people are included, the total asked for in
// the box is split evenly between them (each share drawn from that person's own checked content)
// rather than every person adding their own full set on top. A single person is unchanged.
async function buildMixedPeopleEntries() {
  const people = selectedPeople();
  const active = getActiveProfile(appState.storage);
  if (people.length < 2 || active.settings.countMode === "perVerse") {
    return buildSelectedPeopleEntries();
  }

  const total = Math.max(1, Number(active.settings.totalCount) || 1);
  const fibContexts = new Map();
  const results = await mixPeopleQuestions(total, people, async (index, count) => {
    const profile = people[index];
    if (count < 1) {
      return { questions: [] };
    }
    const result = await generateQuestions({
      dataService,
      year: getActiveYear(profile),
      selectedScope: getScopeForActive(profile),
      selectedVerses: profile.selectedVerses || {},
      chapterWeights: profile.chapterWeights || {},
      settings: { ...profile.settings, countMode: "total", totalCount: count },
      seed: Date.now() + Math.floor(Math.random() * 1e6),
    });
    fibContexts.set(profile.id, result.fibContext || null);
    return { questions: result.questions };
  });

  return results.map((result, index) => ({
    person: people[index],
    questions: result.questions,
    fibContext: fibContexts.get(people[index].id) || null,
    settingsLabel: buildSettingsLabel(people[index]),
    scopeLabel: buildScopeLabel(people[index]),
  }));
}

// Word-importance scores are keyed by verse and chapter, so each person's can be combined
// (descriptors are copied so their lazy scoring stays lazy)
function mergeFibContexts(contexts) {
  const merged = { verseLevel: {}, chapterLevel: {} };
  for (const context of contexts) {
    for (const level of ["verseLevel", "chapterLevel"]) {
      Object.defineProperties(merged[level], Object.getOwnPropertyDescriptors(context?.[level] || {}));
    }
  }
  return merged;
}

async function openPrintView() {
  await ensureFreshQuestions();
  if (!appState.generatedQuestions.length) {
    setStatus("There are no questions to print yet. Adjust the setup above.", "warn");
    return;
  }

  let entries;
  try {
    entries = await buildSelectedPeopleEntries();
  } catch (error) {
    setStatus(error.message, "warn");
    return;
  }

  const sheets = createPrintSheets(el.printTemplate, entries);

  el.printRoot.innerHTML = "";
  el.printRoot.append(sheets);

  const cleanupPrintView = () => {
    document.body.classList.remove("printing");
    el.printRoot.innerHTML = "";
  };

  window.addEventListener("afterprint", cleanupPrintView, { once: true });
  document.body.classList.add("printing");
  window.print();
}

// Loads whole chapters (shared and de-duplicated by the data service) rather
// than one request per verse, retrying since the Bible API can drop requests.
function loadChapterVerses(bookId, chapter) {
  return dataService.loadNkjvChapterWithRetry(bookId, chapter);
}

async function loadVersesForQuestions(questions) {
  const chapters = new Map();
  for (const question of questions) {
    // The person's own questions may have no verse to show
    if (!hasVerseText(question) || isCommentaryQuestion(question)) {
      continue;
    }
    const key = `${question.bookId}:${question.chapter}`;
    if (!chapters.has(key)) {
      chapters.set(key, loadChapterVerses(question.bookId, question.chapter));
    }
  }

  return Promise.all(
    questions.map(async (question) => {
      if (!hasVerseText(question)) {
        return [];
      }
      // A commentary question shows the sentence of the commentary it comes from
      if (isCommentaryQuestion(question)) {
        return commentaryPassage(question);
      }
      const chapterVerses = await chapters.get(`${question.bookId}:${question.chapter}`);
      const start = Number(question.startVerse) || 1;
      const end = Math.max(start, Number(question.endVerse) || start);
      return chapterVerses.filter((v) => v.verse >= start && v.verse <= end);
    })
  );
}

// The PowerPoint and interactive dialogs remember their choices separately
const POWERPOINT_DIALOG = {
  prefKey: "pbe_quiz_timer_pref_v1",
  title: "PowerPoint timer",
  question: "How would you like the timer on the question slide configured?",
  okLabel: "Download",
  showRealistic: false,
};
const INTERACTIVE_DIALOG = {
  prefKey: "pbe_quiz_interactive_timer_pref_v1",
  title: "Interactive quiz timer",
  question: "How would you like the timer on each question configured?",
  okLabel: "Start",
  showRealistic: true,
};

function readTimerPref(prefKey) {
  try {
    return JSON.parse(window.localStorage.getItem(prefKey)) || {};
  } catch {
    return {};
  }
}

function writeTimerPref(prefKey, pref) {
  try {
    window.localStorage.setItem(prefKey, JSON.stringify(pref));
  } catch {
    // Remembering the choice is a convenience only
  }
}

// Resolves to null (cancelled) or { timer, audio, realistic }: timer is null or { first, additional },
// audio is an AUDIO_STYLES key or null, realistic auto-submits the answer at time's up
// (audio and realistic only apply when there is a timer)
function askTimerOptions(config) {
  const dialog = document.getElementById("timerDialog");
  const form = document.getElementById("timerForm");
  const customFields = document.getElementById("timerCustomFields");
  const firstInput = document.getElementById("timerFirstInput");
  const extraInput = document.getElementById("timerExtraInput");
  const leadInRow = document.getElementById("timerLeadInRow");
  const leadInSelect = document.getElementById("timerLeadInSelect");
  const cancelBtn = document.getElementById("timerCancelBtn");
  const audioGroup = document.getElementById("timerAudioGroup");
  const audioCheck = document.getElementById("timerAudioCheck");
  const audioStyle = document.getElementById("timerAudioStyle");
  const realisticGroup = document.getElementById("timerRealisticGroup");
  const realisticCheck = document.getElementById("timerRealisticCheck");
  const modeInputs = [...form.querySelectorAll('input[name="timerMode"]')];

  document.getElementById("timerDialogTitle").textContent = config.title;
  document.getElementById("timerDialogQuestion").textContent = config.question;
  document.getElementById("timerOkBtn").textContent = config.okLabel;

  const pref = readTimerPref(config.prefKey);
  const savedMode = LEGACY_TIMER_MODES[pref.mode] || pref.mode;
  const mode = modeInputs.some((input) => input.value === savedMode) ? savedMode : "none";
  modeInputs.forEach((input) => {
    input.checked = input.value === mode;
  });
  firstInput.value = pref.first ?? TIMER_PRESETS.florida.first;
  extraInput.value = pref.additional ?? TIMER_PRESETS.florida.additional;
  // Only the interactive quiz waits for the question to be read
  leadInRow.hidden = !config.showRealistic;
  leadInSelect.value = pref.bilingual ? "bilingual" : "english";

  audioStyle.innerHTML = "";
  for (const [key, style] of Object.entries(AUDIO_STYLES)) {
    audioStyle.append(new Option(style.label, key));
  }
  audioStyle.value = AUDIO_STYLES[pref.audioStyle] ? pref.audioStyle : DEFAULT_AUDIO_STYLE;
  audioCheck.checked = Boolean(pref.audioEnabled);
  realisticCheck.checked = Boolean(pref.realistic);

  const selectedMode = () => modeInputs.find((input) => input.checked).value;
  const syncCustom = () => {
    customFields.hidden = selectedMode() !== "custom";
    audioGroup.hidden = selectedMode() === "none";
    realisticGroup.hidden = selectedMode() === "none" || !config.showRealistic;
    audioStyle.disabled = !audioCheck.checked;
  };
  syncCustom();

  return new Promise((resolve) => {
    const finish = (result) => {
      form.removeEventListener("change", syncCustom);
      form.removeEventListener("submit", onSubmit);
      cancelBtn.removeEventListener("click", onCancel);
      dialog.removeEventListener("cancel", onCancel);
      if (dialog.open) dialog.close();
      resolve(result);
    };

    const onCancel = (event) => {
      event.preventDefault();
      finish(null);
    };

    const onSubmit = (event) => {
      event.preventDefault();
      const chosen = selectedMode();
      let timer = null;
      if (chosen === "custom") {
        const first = Math.round(Number(firstInput.value));
        const additional = Math.round(Number(extraInput.value));
        if (!(first >= 1) || !(additional >= 0)) {
          firstInput.reportValidity();
          return;
        }
        timer = { first, additional, bilingual: leadInSelect.value === "bilingual" };
      } else if (chosen !== "none") {
        timer = TIMER_PRESETS[chosen];
      }
      writeTimerPref(config.prefKey, {
        mode: chosen,
        first: Number(firstInput.value),
        additional: Number(extraInput.value),
        bilingual: leadInSelect.value === "bilingual",
        audioEnabled: audioCheck.checked,
        audioStyle: audioStyle.value,
        realistic: realisticCheck.checked,
      });
      finish({
        timer,
        audio: timer && audioCheck.checked ? audioStyle.value : null,
        realistic: Boolean(timer && config.showRealistic && realisticCheck.checked),
      });
    };

    form.addEventListener("change", syncCustom);
    form.addEventListener("submit", onSubmit);
    cancelBtn.addEventListener("click", onCancel);
    dialog.addEventListener("cancel", onCancel);
    dialog.showModal();
  });
}

async function downloadPowerPoint() {
  await ensureFreshQuestions();
  if (!appState.generatedQuestions.length) {
    setStatus("There are no questions to export yet. Adjust the setup above.", "warn");
    return;
  }

  const options = await askTimerOptions(POWERPOINT_DIALOG);
  if (!options) {
    return;
  }

  try {
    setStatus("Preparing PowerPoint…", "ok");
    const entries = await buildMixedPeopleEntries();
    const questions = shuffle(
      entries.flatMap((entry) => entry.questions),
      Date.now()
    );
    if (!questions.length) {
      setStatus("No selected people have questions to export.", "warn");
      return;
    }

    const verses = await loadVersesForQuestions(questions);
    const missing = verses.filter(
      (list, index) => !list.length && !questions[index].generated && hasVerseText(questions[index])
    ).length;
    await exportPowerPoint({
      questions,
      verses,
      yearName: getActiveYear()?.name || "Current Year",
      timer: options.timer,
      audio: options.audio,
    });
    setStatus(
      `PowerPoint download started with ${questions.length} questions from ${entries.length} ${entries.length === 1 ? "person" : "people"}.` +
        (missing ? ` Verse text could not be loaded for ${missing} question(s).` : ""),
      missing ? "warn" : "ok"
    );
  } catch (error) {
    setStatus(error.message || "PowerPoint export failed.", "warn");
  }
}

// Words from the question and the quiz's other answers: a typed word that is one of these is a
// different answer, so it isn't forgiven as a misspelling
function confusablesFor(question) {
  const others = appState.interactive.questions.filter((other) => other !== question).map((other) => other.answer);
  return confusableWords([question.question, ...others], question.answer);
}

function evaluateAnswer(question, answer) {
  const typed = normalizeAnswer(answer);
  const expected = normalizeAnswer(question.answer);

  if (question.type === "true_false") {
    // An answer may carry its correction ("False, middle of the first century"): the verdict is the first word
    const verdict = (text) => text.match(/^(true|false)\b/)?.[1] ?? text;
    return verdict(typed) === verdict(expected);
  }

  if (question.type === "how_many") {
    const typedNumber = typed.match(/\d+/)?.[0] || "";
    const expectedNumber = expected.match(/\d+/)?.[0] || "";
    return typedNumber && typedNumber === expectedNumber;
  }

  if (typed === expected) {
    return true;
  }

  // A one-point answer may be a clear piece of the full answer; with several points a piece
  // earns only the points of its key words (see gradeWritten)
  if (interactivePossiblePoints(question) === 1 && expected.includes(typed) && typed.length >= 4) {
    return true;
  }

  return matchesWithSlips(typed, expected, confusablesFor(question));
}

const verseCache = new Map();

// Setup and the second section take turns. That section is the question preview until an
// interactive quiz is started, then it is the quiz (so the questions can't be peeked at);
// "Generate new Question set" turns it back into the preview. Opening the quiz tucks setup
// away so the quiz gets the page; the quiz keeps its time while setup is open and only runs
// while it is the section being looked at.
const accordionOpen = { settings: true, quiz: false };

const quizIsActive = () => appState.interactive.questions.length > 0;

function applyAccordion() {
  const { settings, quiz } = accordionOpen;
  const inQuiz = quizIsActive();
  el.settingsToggle.setAttribute("aria-expanded", String(settings));
  el.settingsRegion.hidden = !settings;
  el.quizToggle.setAttribute("aria-expanded", String(quiz));
  el.quizRegion.hidden = !quiz;
  el.previewBody.hidden = inQuiz;
  el.interactiveContainer.hidden = !inQuiz;
  el.quizTitle.textContent = inQuiz ? "Interactive Quiz" : "Question preview";
  document.body.classList.toggle("quiz-open", quiz && inQuiz);

  if (quiz && inQuiz && !settings) {
    showInteractive();
  } else {
    stopQuestionTimer();
    updateQuizSummary();
  }
}

function setAccordion(open) {
  if (open === "quiz") {
    accordionOpen.quiz = true;
    accordionOpen.settings = false;
    applyAccordion();
    window.scrollTo({ top: 0 });
  } else {
    accordionOpen.settings = true;
    applyAccordion();
  }
}

function toggleSection(name) {
  if (name === "quiz") {
    accordionOpen.quiz = !accordionOpen.quiz;
    // Setup steps aside only while a quiz is on screen
    if (accordionOpen.quiz && quizIsActive()) {
      accordionOpen.settings = false;
      window.scrollTo({ top: 0 });
    }
  } else {
    accordionOpen.settings = !accordionOpen.settings;
  }
  applyAccordion();
}

// Back to the question preview, dropping any quiz in progress
function resetInteractive() {
  stopQuestionTimer();
  appState.interactive = { questions: [], index: 0, results: [], complete: false };
}

function updateQuizSummary() {
  const state = appState.interactive;
  const count = appState.generatedQuestions.length;
  el.quizSummary.textContent = state.questions.length
    ? `${state.complete ? "Finished" : interactiveProgressText(state)} - open to ${state.complete ? "review" : "resume"}`
    : count
      ? `${count} ${count === 1 ? "question" : "questions"}`
      : "No questions yet";
}

function showInteractive() {
  clearTypingRoom();
  stopQuestionTimer();
  renderInteractive(el.interactiveContainer, appState.interactive);
  bindInteractiveControls();
  startQuestionTimer();
  updateQuizSummary();
}

// Keeps an answer box above the on-screen keyboard without scrolling the question off the
// top. iOS Safari doesn't shrink the page for the keyboard, only the visual viewport, and it
// pans the page itself (usually too far) while the keyboard slides in, so the position is
// settled once the keyboard has opened and again after it stops moving.
function keepBoxClear(box) {
  const viewport = window.visualViewport;
  // iOS draws a prev/next/done bar above the keyboard that isn't part of the visual viewport
  const ACCESSORY_BAR = 64;
  const settle = () => {
    const visibleHeight = viewport ? viewport.height : window.innerHeight;
    const offsetTop = viewport ? viewport.offsetTop : 0;
    const boxRect = box.getBoundingClientRect();
    const card = el.interactiveContainer.querySelector(".interactive-wrap") || box;
    const cardTop = card.getBoundingClientRect().top - offsetTop;
    // Scrolling down by `need` just clears the keyboard; scrolling by `allowed` puts the top of
    // the question at the top of the screen. The box wins when both can't be had.
    const need = boxRect.bottom - offsetTop + 12 - (visibleHeight - ACCESSORY_BAR);
    const allowed = cardTop - 8;
    const delta = need > allowed ? need : Math.min(Math.max(0, need), allowed);
    if (Math.abs(delta) >= 1) {
      // A short page can't scroll far enough: add just the missing room at the bottom
      const spare = document.documentElement.scrollHeight - (window.scrollY + window.innerHeight);
      if (delta > spare) {
        const room = parseFloat(document.body.style.paddingBottom) || 0;
        document.body.style.paddingBottom = `${room + delta - Math.max(0, spare) + 8}px`;
      }
      window.scrollBy({ top: delta });
    }
  };
  settle();
  if (viewport) {
    const onResize = () => {
      viewport.removeEventListener("resize", onResize);
      settle();
    };
    viewport.addEventListener("resize", onResize);
    window.setTimeout(() => viewport.removeEventListener("resize", onResize), 1500);
  }
  window.setTimeout(settle, 350);
  window.setTimeout(settle, 700);
}

// Focusing a box also settles its position (see the focusin handler below)
function focusBlankBox(box) {
  box.focus({ preventScroll: true });
}

// The extra bottom room (see keepBoxClear) only lasts while a box is being typed in. It is dropped
// when the box loses focus and whenever the quiz re-renders, because a box removed from the page
// while focused (on submit, say) never reports losing focus.
const ANSWER_BOX = ".fib-input, #interactiveAnswerInput";
function clearTypingRoom() {
  document.body.style.paddingBottom = "";
}
document.addEventListener("focusin", (event) => {
  if (!event.target.matches?.(ANSWER_BOX)) return;
  keepBoxClear(event.target);
});
document.addEventListener("focusout", () => {
  window.setTimeout(() => {
    if (!document.activeElement?.matches?.(ANSWER_BOX)) clearTypingRoom();
  }, 150);
});

// After an answer is shown, keep the whole answer on screen: the question and answer
// together when they fit, otherwise the whole answer
function keepAnswerInView() {
  const panel = document.getElementById("interactiveAnswerPanel");
  const wrap = el.interactiveContainer.querySelector(".interactive-wrap");
  if (!panel || panel.hidden || !wrap) {
    return;
  }

  if (wrap.getBoundingClientRect().height <= window.innerHeight) {
    wrap.scrollIntoView({ block: "nearest" });
  } else {
    panel.scrollIntoView({ block: panel.getBoundingClientRect().height <= window.innerHeight ? "end" : "start" });
  }
}

// Leaving a timed question without answering stops its clock. Realistic mode gives one chance, so
// there it counts as the time running out; otherwise the question starts over when the player
// comes back, so notes taken on another question never use up this one's time.
function expireCurrentQuestion() {
  const state = appState.interactive;
  if (!state.options?.timer || state.complete) return;

  const result = state.results[state.index];
  if (result && result.status === "unanswered" && !result.expired) {
    stopQuestionTimer();
    if (state.options.realistic) {
      result.expired = true;
      result.timerStarted = true;
      result.remainingMs = 0;
      result.playedTen = true;
      result.playedUp = true;
    } else {
      result.timerStarted = false;
      result.remainingMs = null;
      result.readRemainingMs = null;
      result.playedTen = false;
      result.playedUp = false;
    }
  }
}

function goToInteractiveQuestion(index) {
  expireCurrentQuestion();
  const state = appState.interactive;
  const wasComplete = state.complete;
  state.complete = index >= state.questions.length;
  if (state.complete && !wasComplete) {
    launchConfetti();
  }
  state.index = Math.max(0, Math.min(index, state.questions.length - 1));
  showInteractive();
}

// Fill in the full verse text under the reference once it has loaded
async function fillInteractiveVerse(question, index) {
  const target = document.getElementById("interactiveVerseText");
  if (!target || !hasVerseText(question)) {
    return;
  }

  if (!verseCache.has(question)) {
    verseCache.set(question, loadVersesForQuestions([question]).then(([verses]) => verses));
  }

  const verses = await verseCache.get(question);
  const current = document.getElementById("interactiveVerseText");
  if (current && appState.interactive.index === index && !appState.interactive.complete) {
    const result = appState.interactive.results[index];
    const classify = wordClassifier(question.answer, result.input ?? "", confusablesFor(question), Boolean(result.autoCorrect));
    renderVerseText(current, verses, question.answer, classify);
  }
}

// What a quiz was made from: each included person's year, chapters, verses and settings, kept when
// the quiz starts so "New questions" draws from the same setup even after the controls have changed
function snapshotQuizPlan() {
  const people = selectedPeople();
  const active = getActiveProfile(appState.storage);
  const mixed = people.length >= 2 && active.settings.countMode !== "perVerse";
  return {
    total: mixed ? Math.max(1, Number(active.settings.totalCount) || 1) : null,
    people: people.map((person) => ({
      year: getActiveYear(person),
      scope: structuredClone(getScopeForActive(person)),
      selectedVerses: structuredClone(person.selectedVerses || {}),
      chapterWeights: structuredClone(person.chapterWeights || {}),
      settings: structuredClone(person.settings),
    })),
  };
}

// Draws a fresh set of questions from a quiz plan, the way the quiz was first drawn (one person's set,
// everyone's mixed to the asked-for total, or each person's own)
async function questionsFromPlan(plan) {
  const draw = (person, settings) =>
    generateQuestions({
      dataService,
      year: person.year,
      selectedScope: person.scope,
      selectedVerses: person.selectedVerses,
      chapterWeights: person.chapterWeights,
      settings,
      seed: Date.now() + Math.floor(Math.random() * 1e6),
    });
  const contexts = [];
  let lists;
  if (plan.total) {
    const mixed = await mixPeopleQuestions(plan.total, plan.people, async (index, count) => {
      if (count < 1) return { questions: [] };
      const result = await draw(plan.people[index], { ...plan.people[index].settings, countMode: "total", totalCount: count });
      contexts[index] = result.fibContext || null;
      return { questions: result.questions };
    });
    lists = mixed.map((result) => result.questions);
  } else {
    const results = await Promise.all(plan.people.map((person) => draw(person, person.settings)));
    results.forEach((result, index) => {
      contexts[index] = result.fibContext || null;
    });
    lists = results.map((result) => result.questions);
  }
  if (lists.length === 1) return { questions: lists[0], fibContext: contexts[0] || null };
  return { questions: shuffle(lists.flat(), Date.now()), fibContext: mergeFibContexts(contexts) };
}

// The Practice again choice: the same questions, or new ones. Resolves to { kind, reblank } or null
function askPracticeAgain(canReblank) {
  const dialog = document.getElementById("practiceAgainDialog");
  if (typeof dialog?.showModal !== "function") return Promise.resolve({ kind: "same", reblank: false });
  const form = document.getElementById("practiceAgainForm");
  const reblank = document.getElementById("practiceReblank");
  const row = document.getElementById("practiceReblankRow");
  row.hidden = !canReblank;
  reblank.checked = false;
  form.elements.practiceKind.value = "same";
  const sync = () => {
    reblank.disabled = form.elements.practiceKind.value !== "same";
    if (reblank.disabled) reblank.checked = false;
  };
  sync();
  return new Promise((resolve) => {
    let chosen = null;
    const done = () => {
      dialog.close();
      resolve(chosen);
    };
    form.onchange = sync;
    form.onsubmit = () => {
      chosen = { kind: form.elements.practiceKind.value, reblank: reblank.checked };
    };
    document.getElementById("practiceCancelBtn").onclick = done;
    dialog.addEventListener("close", () => resolve(chosen), { once: true });
    dialog.showModal();
  });
}

// Go through the quiz again: the same questions in a new order (optionally with new blanks), or
// new questions drawn with the settings the quiz was made with
async function practiceAgain() {
  const state = appState.interactive;
  const choice = await askPracticeAgain(state.questions.some((question) => question.generated));
  if (!choice) return;
  const seed = Date.now();
  stopQuestionTimer();
  let questions;
  let fibContext = state.fibContext;
  if (choice.kind === "new") {
    setStatus("Drawing new questions…");
    try {
      const made = await questionsFromPlan(state.plan || snapshotQuizPlan());
      questions = made.questions;
      fibContext = made.fibContext;
    } catch (error) {
      setStatus(error.message || "New questions could not be drawn.", "warn");
      return;
    }
    if (!questions.length) {
      setStatus("The setup this quiz was made with has no questions to draw.", "warn");
      return;
    }
  } else {
    questions = shuffle(choice.reblank ? reblankQuestions(state.questions, state.fibContext, seed) : state.questions, seed);
  }
  appState.interactive = {
    ...state,
    questions,
    fibContext,
    index: 0,
    complete: false,
    timerRun: null,
    results: questions.map(newInteractiveResult),
  };
  showInteractive();
  setStatus(
    choice.kind === "new"
      ? "New questions ready, drawn with the same settings."
      : choice.reblank
        ? "Same questions with new blanks."
        : "Same questions, in a new order.",
    "ok"
  );
}

function newInteractiveResult() {
  return {
    input: "",
    opened: [],
    peeked: [],
    status: "unanswered",
    autoCorrect: false,
    awarded: 0,
    remainingMs: null,
    timerStarted: false,
    readRemainingMs: null,
    expired: false,
    playedTen: false,
    playedUp: false,
  };
}

function bindInteractiveControls() {
  const state = appState.interactive;
  const prevBtn = document.getElementById("interactivePrevBtn");

  document.getElementById("interactiveRestartBtn")?.addEventListener("click", () => {
    const started = state.results.some((result) => result.status !== "unanswered");
    if (
      started &&
      !state.complete &&
      !window.confirm("Restart the quiz? Your answers so far will be lost and new questions will be drawn.")
    ) {
      return;
    }
    startInteractiveQuiz(state.options);
  });

  if (state.complete) {
    prevBtn?.addEventListener("click", () => goToInteractiveQuestion(state.questions.length - 1));
    document.getElementById("interactivePracticeAgainBtn")?.addEventListener("click", practiceAgain);
    return;
  }

  const submitBtn = document.getElementById("interactiveSubmitBtn");
  const panel = document.getElementById("interactiveAnswerPanel");

  const index = state.index;
  const question = state.questions[index];
  const result = state.results[index];
  const isBlankQuiz = Boolean(question.segments);
  const input = document.getElementById("interactiveAnswerInput");
  const blankInputs = Array.from(el.interactiveContainer.querySelectorAll(".fib-input"));

  if (!submitBtn || !prevBtn || !panel || (!isBlankQuiz && !input)) {
    return;
  }

  // Generated questions already carry their verse; written ones fetch the full text
  if (result.status !== "unanswered" && !isBlankQuiz) {
    fillInteractiveVerse(question, index);
  }

  // Re-render so the answer panel and running score reflect the new state
  const refresh = () => {
    showInteractive();
    keepAnswerInView();
  };

  // Blanks nobody has tapped yet have no box, so fall back to what is stored
  const readBlanks = () =>
    question.blankWords.map((_, i) => {
      const box = blankInputs.find((candidate) => Number(candidate.dataset.index) === i);
      return box ? box.value : result.inputs?.[i] || "";
    });

  if (isBlankQuiz) {
    blankInputs.forEach((box) => {
      const boxIndex = Number(box.dataset.index);
      box.addEventListener("input", () => {
        result.inputs[boxIndex] = box.value;
      });
      // Enter moves along the blanks and submits from the last one
      box.addEventListener("keydown", (event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        // Move to the next blank that still needs an answer, opening it if it hasn't been tapped;
        // only the last one submits
        for (let next = boxIndex + 1; next < question.blankWords.length; next += 1) {
          const nextBox = blankInputs.find((other) => Number(other.dataset.index) === next);
          if (nextBox?.readOnly) continue;
          if (nextBox) {
            focusBlankBox(nextBox);
          } else {
            result.inputs = readBlanks();
            if (!result.opened.includes(next)) result.opened.push(next);
            state.focusBlank = next;
            refresh();
          }
          return;
        }
        submitBtn.click();
      });
    });

    // Tapping an underscore opens a box to type in. So does typing a character while it has
    // focus (tabbing onto it, say): that character starts the answer instead of being lost.
    const openBlank = (blank, firstChar = "") => {
      if (result.status !== "unanswered") return;
      const blankIndex = Number(blank.dataset.index);
      result.inputs = readBlanks();
      if (firstChar) {
        result.inputs[blankIndex] = firstChar;
      }
      if (!result.opened.includes(blankIndex)) {
        result.opened.push(blankIndex);
      }
      state.focusBlank = blankIndex;
      refresh();
    };
    el.interactiveContainer.querySelectorAll(".fib-blank").forEach((blank) => {
      blank.addEventListener("click", () => openBlank(blank));
      blank.addEventListener("keydown", (event) => {
        // Space and Enter already press the button; shortcuts and keys like Tab are left alone
        if (event.key.length !== 1 || event.key === " " || event.ctrlKey || event.metaKey || event.altKey) return;
        event.preventDefault();
        openBlank(blank, event.key);
      });
    });

    // "?" once shows the first letter and length, twice fills in the whole word
    el.interactiveContainer.querySelectorAll(".fib-help").forEach((help) => {
      help.addEventListener("click", () => {
        if (result.status !== "unanswered") return;
        const blankIndex = Number(help.dataset.index);
        result.inputs = readBlanks();
        if (!result.hinted.includes(blankIndex)) {
          result.hinted.push(blankIndex);
          result.peeked.push(blankIndex);
        } else {
          result.peeked = result.peeked.filter((i) => i !== blankIndex);
          result.inputs[blankIndex] = question.blankWords[blankIndex];
          // Submitting reads the boxes, so the box must hold the word before the last blank submits
          const box = blankInputs.find((candidate) => Number(candidate.dataset.index) === blankIndex);
          if (box) box.value = question.blankWords[blankIndex];
        }
        state.focusBlank = blankIndex;
        // With every blank given away there is nothing left to answer
        if (result.hinted.length === question.blankWords.length && result.peeked.length === 0) {
          submitAnswer();
        }
        refresh();
      });
    });

    if (result.status === "unanswered" && !result.expired) {
      const wanted = blankInputs.find((box) => Number(box.dataset.index) === state.focusBlank);
      if (wanted) {
        focusBlankBox(wanted);
      } else if (state.focusBlank === undefined) {
        const empty = blankInputs.find((box) => !box.readOnly && !box.value);
        if (empty) focusBlankBox(empty);
      }
      state.focusBlank = undefined;
    }
  } else {
    input.addEventListener("input", () => {
      result.input = input.value;
    });

    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        submitBtn.click();
      }
    });
  }

  // Returns false when the click was ignored (nothing changed)
  const submitAnswer = () => {
    // Realistic mode: no late answers once time is up or the question was left
    if (state.options.realistic && result.expired && !result.autoSubmit) {
      return false;
    }

    if (isBlankQuiz) {
      const values = readBlanks();
      if (result.status === "submitted") {
        return false;
      }
      result.inputs = values;
      result.status = "submitted";
      // A blank filled by a hint holds the right word but doesn't score
      result.blankCorrect = gradeBlanks(question, values);
      const counted = countedBlanks(result.blankCorrect, result.hinted);
      result.autoCorrect = counted.every(Boolean);
      result.awarded = counted.filter(Boolean).length;
      return true;
    }

    // Re-submitting the same text must not wipe points the user already adjusted
    if (result.status === "submitted" && result.submittedInput === input.value) {
      return false;
    }
    result.input = input.value;
    result.submittedInput = input.value;
    result.status = "submitted";
    const possible = interactivePossiblePoints(question);
    let earned = 0;
    if (evaluateAnswer(question, input.value)) {
      earned = possible;
    } else if (question.type !== "true_false" && question.type !== "how_many") {
      // Not the whole answer, but the key words it got can still earn points
      earned = gradeWritten(question.answer, input.value, possible, confusablesFor(question)).awarded;
    }
    result.autoAwarded = earned;
    result.autoCorrect = earned === possible;
    result.awarded = earned;
    return true;
  };

  // One main button: it submits the answer, and once the answer is in, it moves on
  const timeIsUp = () => Boolean(state.options?.realistic && result.expired && !result.autoSubmit);
  submitBtn.addEventListener("click", () => {
    if (result.status === "unanswered" && !timeIsUp()) {
      if (submitAnswer()) {
        refresh();
      }
      return;
    }
    goToInteractiveQuestion(index + 1);
  });

  panel.addEventListener("change", (event) => {
    if (event.target.name === "interactivePoints") {
      result.awarded = Number(event.target.value);
      const progress = el.interactiveContainer.querySelector(".interactive-progress");
      if (progress) {
        progress.textContent = interactiveProgressText(state);
      }
      updateQuizSummary();
    }
  });

  prevBtn.addEventListener("click", () => goToInteractiveQuestion(index - 1));
}

// --- Interactive timer ---

function playInteractiveCue(kind) {
  const audio = appState.interactive.audioElements?.[kind];
  if (!audio) return;
  audio.currentTime = 0;
  audio.play().catch(() => {
    // Autoplay can be blocked; the countdown still works without sound
  });
}

function stopInteractiveAudio() {
  for (const audio of Object.values(appState.interactive.audioElements || {})) {
    audio.pause();
  }
}

// Pause the running countdown (keeping the time left) and silence any cue
function stopQuestionTimer() {
  const run = appState.interactive.timerRun;
  if (run) {
    clearInterval(run.handle);
    const result = appState.interactive.results[run.index];
    if (result && !result.expired) {
      const left = Math.max(0, run.deadline - Date.now());
      if (run.phase === "reading") {
        result.readRemainingMs = left;
      } else {
        result.remainingMs = left;
      }
    }
    appState.interactive.timerRun = null;
  }
  stopInteractiveAudio();
}

// Count down the current question, resuming from the time left if revisited
// Starts the answer clock for the question on screen once its reading time has run out. Tapping
// or typing in an answer box does not start it early: in competition the answer is written down
// while the question is still being read, and that reading time is still counted.
function beginAnswerClock() {
  const state = appState.interactive;
  if (!state.options?.timer || state.complete) return;
  const result = state.results[state.index];
  if (!result || result.timerStarted !== false || result.status !== "unanswered" || result.expired) return;
  stopQuestionTimer();
  result.timerStarted = true;
  result.readRemainingMs = 0;
  startQuestionTimer();
}

// A countdown only counts while it is the quiz's current one. Anything else (a run that lost its
// place, or one from a quiz that was replaced) switches itself off instead of writing into the
// timer of whatever question is on screen now.
function ownsTimerRun(state, run) {
  if (appState.interactive === state && state.timerRun === run) {
    return true;
  }
  clearInterval(run.handle);
  return false;
}

function startQuestionTimer() {
  const state = appState.interactive;
  const timer = state.options?.timer;
  if (!timer || state.complete) return;

  // Never leave an earlier run ticking behind the new one
  stopQuestionTimer();

  const index = state.index;
  const question = state.questions[index];
  const result = state.results[index];
  if (result.status !== "unanswered" || result.expired) return;

  // The clock doesn't run while the question is being read: it starts when the estimated reading
  // time is up (see beginAnswerClock)
  if (result.timerStarted === false) {
    if (result.readRemainingMs == null) {
      result.readRemainingMs = readingSeconds(question, timer) * 1000;
    }
    const readDeadline = Date.now() + result.readRemainingMs;
    const readRun = { index, deadline: readDeadline, phase: "reading", handle: null };
    const readTick = () => {
      if (!ownsTimerRun(state, readRun)) return;
      const left = Math.max(0, readDeadline - Date.now());
      result.readRemainingMs = left;
      const label = document.getElementById("interactiveTimer");
      if (label) {
        label.textContent = interactiveTimerText(result);
        label.classList.remove("urgent");
      }
      if (left <= 0) {
        beginAnswerClock();
      }
    };
    state.timerRun = readRun;
    readRun.handle = setInterval(readTick, 200);
    readTick();
    return;
  }

  const isLast = index === state.questions.length - 1;
  const totalMs = secondsForQuestion(question, timer) * 1000;
  if (result.remainingMs == null) {
    result.remainingMs = totalMs;
  }

  const deadline = Date.now() + result.remainingMs;
  const run = { index, deadline, handle: null };
  const tick = () => {
    if (!ownsTimerRun(state, run)) return;
    const remaining = Math.max(0, deadline - Date.now());
    result.remainingMs = remaining;

    const node = document.getElementById("interactiveTimer");
    if (node) {
      node.textContent = interactiveTimerText(result);
      node.classList.toggle("urgent", remaining <= 10000);
    }

    if (state.options.audio && !result.playedTen && totalMs >= 10000 && remaining <= 10000) {
      result.playedTen = true;
      playInteractiveCue(audioCueKey("tenSeconds", isLast));
    }

    if (remaining <= 0) {
      clearInterval(run.handle);
      state.timerRun = null;
      result.expired = true;
      if (node) {
        node.textContent = interactiveTimerText(result);
      }
      if (state.options.audio && !result.playedUp) {
        result.playedUp = true;
        playInteractiveCue(audioCueKey("timesUp", isLast));
      }
      if (state.options.realistic) {
        result.autoSubmit = true;
        document.getElementById("interactiveSubmitBtn")?.click();
        result.autoSubmit = false;
      }
    }
  };

  state.timerRun = run;
  run.handle = setInterval(tick, 200);
  tick();
}

// A restart passes the quiz's own timer options and draws a fresh set of questions from the setup
async function startInteractiveQuiz(restartOptions = null) {
  // Partial-credit grading of typed answers reads word types, which needs the NLP library
  loadVendor("compromise").catch(() => {});
  if (restartOptions) {
    stopQuestionTimer();
    await generateAndRender();
  } else {
    await ensureFreshQuestions();
  }
  if (!appState.generatedQuestions.length) {
    setStatus("There are no questions to practice yet. Adjust the setup above.", "warn");
    return;
  }

  const options = restartOptions || (await askTimerOptions(INTERACTIVE_DIALOG));
  if (!options) {
    return;
  }

  // Everyone who is included, mixed together; just the active set when it is only them
  let entries;
  try {
    entries = await buildMixedPeopleEntries();
  } catch (error) {
    setStatus(error.message, "warn");
    return;
  }
  const justActive = entries.length === 1 && entries[0].questions === appState.generatedQuestions;
  const questions = justActive
    ? appState.generatedQuestions
    : shuffle(
        entries.flatMap((entry) => entry.questions),
        Date.now()
      );
  const fibContext = justActive ? appState.fibContext : mergeFibContexts(entries.map((entry) => entry.fibContext));
  if (!questions.length) {
    setStatus("No selected people have questions to practice.", "warn");
    return;
  }

  stopQuestionTimer();

  const audioElements = {};
  if (options.audio) {
    const style = AUDIO_STYLES[options.audio];
    for (const kind of AUDIO_CUE_KEYS) {
      audioElements[kind] = new Audio(style[kind].path);
      audioElements[kind].preload = "auto";
    }
  }

  appState.interactive = {
    questions,
    fibContext,
    plan: snapshotQuizPlan(),
    index: 0,
    options,
    audioElements,
    timerRun: null,
    results: questions.map(newInteractiveResult),
    complete: false,
  };

  setAccordion("quiz");
  setStatus(
    entries.length > 1
      ? `Interactive quiz started with ${questions.length} questions from ${entries.length} people.`
      : "Interactive quiz started.",
    "ok"
  );
}

async function generateAndRender() {
  syncSettingsFromControls();
  syncScopeFromControls();

  const active = getActiveProfile(appState.storage);
  const year = getActiveYear();
  const scope = getScopeForActive();

  const config = active.settings.fillInBlank;
  const ownOnly = active.settings.ownQuestions === "only";
  if (!ownOnly && active.settings.selectedTypes.includes("fill_in_blank") && config.mode === "custom") {
    if (Object.keys(validateCustomBlanks(config)).length) {
      setStatus("Fix the Fill in the Blank settings to generate questions.", "warn");
      return;
    }
  }

  // Verse downloads can take a moment, so only the newest request may update the page
  appState.generationRun += 1;
  const run = appState.generationRun;
  const usesVerses = !ownOnly && active.settings.selectedTypes.includes("fill_in_blank");
  if (usesVerses) {
    setStatus("Preparing fill-in-the-blank questions…");
  }

  const result = await generateQuestions({
    dataService,
    year,
    selectedScope: scope,
    selectedVerses: active.selectedVerses || {},
    chapterWeights: active.chapterWeights || {},
    settings: active.settings,
    seed: Date.now(),
    onProgress: ({ done, total }) => {
      if (run === appState.generationRun && done < total) {
        setStatus(`Downloading verses… ${done} of ${total} chapters ready`);
      }
    },
  });

  if (run !== appState.generationRun) {
    return;
  }

  appState.generatedQuestions = result.questions;
  appState.fibContext = result.fibContext || null;
  scheduleAnalysisFill(result.verseTexts);
  appState.unmet = result.unmet;

  renderQuestionBankStats(result.stats);
  renderPreview(el.previewList, el.questionCardTemplate, result.questions);
  renderPreviewMeta(el.previewMeta, result.questions, active.settings, result.unmet);
  updateQuizSummary();

  const hasQuestions = result.questions.length > 0;
  for (const button of [el.printBtn, el.pptBtn, el.startInteractiveBtn]) {
    button.disabled = !hasQuestions;
    button.title = hasQuestions ? "" : "No questions match this setup yet";
  }
  updateSimpleSummary();

  if (result.questions.length) {
    setStatus(`Ready: ${result.questions.length} questions.`, "ok");
  } else {
    setStatus("No questions generated. Adjust filters and try again.", "warn");
  }
}

// --- My own questions ---

const CUSTOM_SHARED_KEY = "pbe_quiz_custom_shared_v1";
const CUSTOM_FILE_NAME = "my-pbe-questions.xlsx";
const MAX_ISSUES_SHOWN = 6;

function readSharedSignature() {
  try {
    return window.localStorage.getItem(CUSTOM_SHARED_KEY);
  } catch {
    return null;
  }
}

function writeSharedSignature(signature) {
  try {
    window.localStorage.setItem(CUSTOM_SHARED_KEY, signature);
  } catch {
    // The reminder just comes back next time
  }
}

function setCustomQuestions(questions) {
  appState.custom = questions;
  dataService.setCustomQuestions(questions);
}

// `message` shows what just happened; otherwise the panel says how many questions there are
function renderCustomPanel(message = "", mode = "") {
  const count = appState.custom.length;
  el.customClearBtn.hidden = count === 0;
  el.customStatus.textContent =
    message ||
    (count ? `You have ${count} of your own ${count === 1 ? "question" : "questions"} on this device.` : "");
  el.customStatus.className = mode ? `status ${mode}` : "status";

  const unshared = count > 0 && readSharedSignature() !== customSignature(appState.custom);
  el.customShareNotice.hidden = !unshared;
  el.customShareText.textContent = `Want to share your ${count === 1 ? "question" : `${count} questions`} with everyone? Other quiz writers could use ${count === 1 ? "it" : "them"} too.`;
}

function renderCustomIssues(issues) {
  el.customIssues.replaceChildren(
    ...issues.slice(0, MAX_ISSUES_SHOWN).map((issue) => {
      const item = document.createElement("li");
      const place = issue.row ? `Row ${issue.row}` : "Spreadsheet";
      item.textContent = `${place}${issue.skipped ? " (left out)" : ""}: ${issue.text}`;
      return item;
    })
  );
  if (issues.length > MAX_ISSUES_SHOWN) {
    const more = document.createElement("li");
    more.textContent = `…and ${issues.length - MAX_ISSUES_SHOWN} more.`;
    el.customIssues.append(more);
  }
  el.customIssues.hidden = issues.length === 0;
}

function downloadBytes(bytes, fileName, type) {
  const url = window.URL.createObjectURL(new Blob([bytes], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(url), 10000);
}

// The spreadsheet code is only needed when someone uses it, so it loads then
async function spreadsheetTools() {
  await loadVendor("jszip");
  return { ...(await import("./custom-xlsx.js")), JSZip: globalThis.JSZip };
}

async function downloadCustomTemplate() {
  if (!appState.manifest) {
    renderCustomPanel("The book list is still loading. Try again in a moment.", "warn");
    return;
  }
  try {
    const { buildWorkbook, XLSX_MIME, JSZip } = await spreadsheetTools();
    const bytes = await buildWorkbook(JSZip, { manifest: appState.manifest });
    downloadBytes(bytes, "pbe-quiz-questions.xlsx", XLSX_MIME);
    renderCustomPanel("Spreadsheet downloaded. Fill it in, then add it here.", "ok");
  } catch (error) {
    renderCustomPanel(`Couldn't make the spreadsheet: ${error.message}`, "warn");
  }
}

async function addCustomSpreadsheet(file) {
  renderCustomIssues([]);
  if (!appState.manifest) {
    renderCustomPanel("The book list is still loading. Try again in a moment.", "warn");
    return;
  }
  renderCustomPanel("Reading your spreadsheet…");
  try {
    const { readWorkbookRows, JSZip } = await spreadsheetTools();
    const rows = await readWorkbookRows(JSZip, await file.arrayBuffer());
    const result = rowsToQuestions(rows, { manifest: appState.manifest });
    if (result.error) {
      throw new Error(result.error);
    }
    renderCustomIssues(result.issues);
    if (!result.questions.length) {
      renderCustomPanel("No questions were added. Each row needs a question and an answer.", "warn");
      return;
    }

    const merged = mergeCustomQuestions(appState.custom, result.questions);
    const saved = await customStore.set(merged.questions);
    setCustomQuestions(merged.questions);

    const parts = [];
    if (merged.added) parts.push(`added ${merged.added}`);
    if (merged.updated) parts.push(`updated ${merged.updated}`);
    const skipped = result.issues.filter((issue) => issue.skipped).length;
    renderCustomPanel(
      `${parts.join(" and ").replace(/^./, (c) => c.toUpperCase())} ${merged.added + merged.updated === 1 ? "question" : "questions"}` +
        (skipped ? `, left out ${skipped}` : "") +
        `. They're mixed in with the other questions; choose "Only my own questions" to use just those.` +
        (saved ? "" : " They couldn't be saved on this device, so they'll be gone when you close this page."),
      saved ? "ok" : "warn"
    );
    renderControls();
    refreshScopeThenGenerate();
  } catch (error) {
    renderCustomPanel(error.message || "Couldn't read that spreadsheet.", "warn");
  }
}

async function removeCustomQuestions() {
  const count = appState.custom.length;
  if (!count || !window.confirm(`Remove all ${count} of your own questions from this device? This can't be undone.`)) {
    return;
  }
  await customStore.set([]);
  setCustomQuestions([]);
  for (const profile of appState.storage.profiles) {
    if (profile.settings) profile.settings.ownQuestions = "include";
    delete profile.stashedScope;
  }
  saveState(appState.storage);
  renderCustomIssues([]);
  renderCustomPanel("Removed your own questions.", "ok");
  renderControls();
  refreshScopeThenGenerate();
}

// GitHub can't attach a file from a link, so the issue opens and the spreadsheet downloads
// beside it, ready to drag in
async function shareCustomQuestions() {
  const questions = appState.custom;
  if (!questions.length || !appState.manifest) {
    return;
  }
  // Open the issue first, while the click still counts for the pop-up blocker
  window.open(buildShareIssueUrl(SHARE_REPO, questions, CUSTOM_FILE_NAME), "_blank", "noopener");
  try {
    const { buildWorkbook, XLSX_MIME, JSZip } = await spreadsheetTools();
    const bytes = await buildWorkbook(JSZip, { manifest: appState.manifest, questions });
    downloadBytes(bytes, CUSTOM_FILE_NAME, XLSX_MIME);
    writeSharedSignature(customSignature(questions));
    renderCustomPanel(`Thank you! ${CUSTOM_FILE_NAME} is downloading. Drag it into the GitHub issue that just opened to attach it.`, "ok");
  } catch (error) {
    renderCustomPanel(`The issue opened, but the spreadsheet couldn't be made: ${error.message}`, "warn");
  }
}

// Leaving "only my own", the chapters it narrowed the picker to would otherwise stay narrowed
function changeOwnQuestionsMode(next) {
  const active = getActiveProfile(appState.storage);
  const previous = active.settings.ownQuestions;
  if (next === "only" && previous !== "only") {
    active.stashedScope = {
      selectedScope: structuredClone(getScopeForActive(active)),
      selectedVerses: structuredClone(active.selectedVerses || {}),
    };
  } else if (previous === "only" && next !== "only" && active.stashedScope) {
    active.selectedScope = active.stashedScope.selectedScope;
    active.selectedVerses = active.stashedScope.selectedVerses;
    delete active.stashedScope;
  }
  active.settings.ownQuestions = next;
  saveState(appState.storage);
  renderControls();
  refreshScopeThenGenerate();
}

function wireCustomEvents() {
  el.ownQuestionsSelect.addEventListener("change", () =>
    changeOwnQuestionsMode(normalizeOwnQuestionMode(el.ownQuestionsSelect.value))
  );
  el.customTemplateBtn.addEventListener("click", downloadCustomTemplate);
  el.customUploadBtn.addEventListener("click", () => el.customFileInput.click());
  el.customFileInput.addEventListener("change", async () => {
    const file = el.customFileInput.files?.[0];
    if (file) {
      await addCustomSpreadsheet(file);
    }
    // So choosing the same file again still counts as a change
    el.customFileInput.value = "";
  });
  el.customClearBtn.addEventListener("click", removeCustomQuestions);
  el.customShareBtn.addEventListener("click", shareCustomQuestions);
  el.customShareDismissBtn.addEventListener("click", () => {
    writeSharedSignature(customSignature(appState.custom));
    renderCustomPanel();
  });
}

// Enter submits (and then moves on) for every question type. The answer and blank boxes handle
// it themselves; this covers focus sitting elsewhere, such as on the points radios or nowhere
// after an answer is in.
function wireInteractiveEnterKey() {
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.defaultPrevented || event.isComposing) return;
    if (el.interactiveContainer.hidden || document.querySelector("dialog[open]")) return;
    const target = event.target;
    const inQuiz = target === document.body || el.interactiveContainer.contains(target);
    if (!inQuiz || target.closest?.("button, a, select, textarea, summary")) return;
    if (target.matches?.('input:not([type="radio"]):not([type="checkbox"])')) return;
    const submitBtn = document.getElementById("interactiveSubmitBtn");
    if (submitBtn && !submitBtn.disabled) {
      event.preventDefault();
      submitBtn.click();
    }
  });
}

function wireEvents() {
  [el.primaryBlockSelect, el.secondaryBlockSelect, el.thirdBlockSelect].forEach((select) =>
    select?.addEventListener("change", onBlockSelectChange)
  );
  el.useMatchBtn?.addEventListener("click", () => {
    el.primaryBlockSelect.value = el.useMatchBtn.dataset.blockId;
    el.secondaryBlockSelect.value = "";
    el.thirdBlockSelect.value = "";
    onBlockSelectChange();
  });
  el.editBlocksBtn?.addEventListener("click", () => openBuilder("blocks"));
  el.editTeamsBtn?.addEventListener("click", () => openBuilder("teams"));
  el.settingsToggle.addEventListener("click", () => toggleSection("settings"));
  el.quizToggle.addEventListener("click", () => toggleSection("quiz"));
  el.modeSimpleBtn.addEventListener("click", () => setSetupMode("simple"));
  el.modeAdvancedBtn.addEventListener("click", () => setSetupMode("advanced"));
  el.customizeBtn.addEventListener("click", () => setSetupMode("advanced", { focus: true }));
  el.styleSelect.addEventListener("change", () => applyQuizStyle(el.styleSelect.value));
  el.regenerateBtn.addEventListener("click", () => {
    const state = appState.interactive;
    if (state.questions.length && !state.complete && !window.confirm("Start over with a new question set? Your quiz progress will be lost.")) {
      return;
    }
    if (state.questions.length) {
      resetInteractive();
      applyAccordion();
    }
    generateAndRender().catch((error) => setStatus(error.message, "warn"));
  });

  el.printBtn.addEventListener("click", openPrintView);
  el.pptBtn.addEventListener("click", downloadPowerPoint);
  el.startInteractiveBtn.addEventListener("click", () => startInteractiveQuiz());

  el.newProfileBtn.addEventListener("click", () => {
    const profile = addProfile(appState.storage, "");
    profile.name = `Person ${appState.storage.profiles.length}`;
    saveState(appState.storage);
    renderProfileArea();
    renderControls();
    refreshScopeThenGenerate();
    el.profileNameInput.focus();
    el.profileNameInput.select();
    setStatus("Created a new person. Type a name above.", "ok");
  });

  el.deleteProfileBtn.addEventListener("click", () => {
    if (appState.storage.profiles.length <= 1) {
      setStatus("At least one profile must remain.", "warn");
      return;
    }
    const name = getActiveProfile(appState.storage).name;
    if (!window.confirm(`Delete "${name}"? Their saved settings and scope will be lost and this can't be undone.`)) {
      return;
    }
    const removed = deleteActiveProfile(appState.storage);
    if (!removed) {
      setStatus("At least one profile must remain.", "warn");
      return;
    }
    saveState(appState.storage);
    renderProfileArea();
    renderControls();
    refreshScopeThenGenerate();
    setStatus("Deleted active profile.", "ok");
  });

  // Names save as you type; settings and scope already save as they change
  el.profileNameInput.addEventListener("input", () => {
    const active = getActiveProfile(appState.storage);
    const name = el.profileNameInput.value.trim();
    if (!name) {
      return;
    }
    active.name = name;
    saveState(appState.storage);
    const label = el.peopleList.querySelector(`.person-row[data-id="${active.id}"] .person-name`);
    if (label) {
      label.textContent = name;
    }
    el.editingBannerName.textContent = name;
  });

  // An emptied name goes back to the saved one. Don't redraw the list here:
  // that would swallow the click that caused the blur.
  el.profileNameInput.addEventListener("blur", () => {
    el.profileNameInput.value = getActiveProfile(appState.storage).name;
  });

  wirePeopleList();

  el.typeCheckboxes.addEventListener("change", (event) => {
    if (event.target.dataset.role === "type-weight") {
      syncSettingsFromControls();
      queueRealtimeGenerate();
      return;
    }
    // Keep each percent box enabled only while its type is checked
    el.typeCheckboxes.querySelectorAll(".chip").forEach((label) => {
      const box = label.querySelector('input[type="checkbox"]');
      const weight = label.querySelector('input[data-role="type-weight"]');
      if (weight) weight.disabled = !box.checked;
    });
    syncSettingsFromControls();
    renderFillInBlankControls(getActiveProfile(appState.storage).settings);
    refreshScopeThenGenerate();
  });

  el.blankModeRadios.forEach((radio) => {
    radio.addEventListener("change", () => {
      syncSettingsFromControls();
      renderFillInBlankControls(getActiveProfile(appState.storage).settings);
      queueRealtimeGenerate();
    });
  });

  const setBlankUnit = (unit) => {
    const settings = getActiveProfile(appState.storage).settings;
    if (settings.fillInBlank.unit === unit) {
      return;
    }
    syncSettingsFromControls();
    settings.fillInBlank.unit = unit;
    saveState(appState.storage);
    renderFillInBlankControls(settings);
    queueRealtimeGenerate();
  };
  el.blankUnitCountBtn.addEventListener("click", () => setBlankUnit("count"));
  el.blankUnitPercentBtn.addEventListener("click", () => setBlankUnit("percent"));

  [el.blankMinInput, el.blankMaxInput].forEach((input) => {
    // Show problems while typing, but only regenerate once the values are valid
    input.addEventListener("input", () => {
      syncSettingsFromControls();
    });
    input.addEventListener("change", () => {
      if (syncFillInBlankFromControls(getActiveProfile(appState.storage).settings)) {
        saveState(appState.storage);
        queueRealtimeGenerate();
      }
    });
  });

  el.difficultyCheckboxes.addEventListener("change", (event) => {
    if (event.target.dataset.role === "difficulty-weight") {
      syncSettingsFromControls();
      queueRealtimeGenerate();
      return;
    }
    // Keep each percent box enabled only while its difficulty is checked
    el.difficultyCheckboxes.querySelectorAll(".chip").forEach((label) => {
      const box = label.querySelector('input[type="checkbox"]');
      const weight = label.querySelector('input[data-role="difficulty-weight"]');
      if (weight) weight.disabled = !box.checked;
    });
    syncSettingsFromControls();
    refreshScopeThenGenerate();
  });

  el.sourceCheckboxes.addEventListener("change", () => {
    syncSettingsFromControls();
    refreshScopeThenGenerate();
  });

  el.yearSelect.addEventListener("change", () => {
    noteHandEdit();
    const active = getActiveProfile(appState.storage);
    active.settings.yearId = el.yearSelect.value;
    seedScopeFromYear(active);
    saveState(appState.storage);
    renderControls();
    refreshScopeThenGenerate();
  });

  el.setAllWeightsBtn.addEventListener("click", () => {
    const value = parseFloat(el.setAllWeightsInput.value);
    // Blank (auto) clears every percent, the same as Clear all
    if (!Number.isFinite(value) || value < 0) {
      el.resetWeightsBtn.click();
      return;
    }
    noteHandEdit();
    const shown = String(Math.min(value, 100));
    el.scopeSelector.querySelectorAll('[data-role="chapter-weight"]').forEach((input) => {
      // Unchecked chapters keep their box disabled and take no part in the mix
      if (!input.disabled) {
        input.value = shown;
      }
    });
    syncScopeFromControls();
    queueRealtimeGenerate();
  });

  el.setAllWeightsInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      el.setAllWeightsBtn.click();
    }
  });

  el.resetWeightsBtn.addEventListener("click", () => {
    noteHandEdit();
    const active = getActiveProfile(appState.storage);
    active.chapterWeights = {};
    saveState(appState.storage);
    el.scopeSelector.querySelectorAll('[data-role="chapter-weight"]').forEach((input) => {
      input.value = "";
    });
    queueRealtimeGenerate();
  });

  [el.countModeSelect, el.totalCountInput, el.perVerseInput].forEach(
    (control) => {
      control.addEventListener("change", () => {
        syncSettingsFromControls();
        renderCountMode(getActiveProfile(appState.storage).settings);
        refreshScopeThenGenerate();
      });
    }
  );

  wireScopeEvents();
  wireCustomEvents();
  wireInteractiveEnterKey();
}

// The study tool links here with its presets in the URL hash
function offerStudyToolImport() {
  const payload = decodeImportHash(window.location.hash);
  if (!payload) {
    return;
  }

  const dialog = document.getElementById("importDialog");
  const clearHash = () => window.history.replaceState(null, "", window.location.pathname + window.location.search);
  const profiles = studyPresetsToProfiles(payload, {
    manifest: appState.manifest,
    years: appState.years,
    existingNames: appState.storage.profiles.map((profile) => profile.name),
  });

  if (!profiles.length || typeof dialog?.showModal !== "function") {
    clearHash();
    if (!profiles.length) {
      setStatus("Nothing to import from the study tool: no chapters were selected there.", "warn");
    }
    return;
  }

  const list = document.getElementById("importList");
  list.replaceChildren(
    ...profiles.map((profile) => {
      const item = document.createElement("li");
      item.textContent = profile.name;
      return item;
    })
  );

  const close = () => {
    clearHash();
    dialog.close();
  };
  document.getElementById("importCancelBtn").onclick = close;
  dialog.addEventListener("cancel", clearHash, { once: true });
  document.getElementById("importForm").onsubmit = () => {
    addImportedProfiles(appState.storage, profiles);
    saveState(appState.storage);
    clearHash();
    ensureProfileState();
    renderProfileArea();
    renderControls();
    refreshScopeThenGenerate();
    setStatus(
      `Imported ${profiles.length} ${profiles.length === 1 ? "person" : "people"} from the study tool.`,
      "ok"
    );
  };
  dialog.showModal();
}

async function bootstrap() {
  // Buttons work from the start: a slow or failed data download must never leave them dead
  try {
    wireEvents();
    window.__pbeReady = true;
  } catch (error) {
    setStatus(`${error.message}. Try Reset app cache in the footer.`, "warn");
  }
  try {
    appState.manifest = await dataService.loadManifest();
    appState.years = await dataService.loadYears(appState.manifest);
    await analysisReady;
    setCustomQuestions(await customQuestionsReady);
    renderCustomPanel();

    ensureProfileState();

    const active = getActiveProfile(appState.storage);
    if (!active.settings.yearId || !appState.years.some((year) => year.id === active.settings.yearId)) {
      active.settings.yearId = pickDefaultYear(appState.years).id;
    }

    if (!Object.keys(active.selectedScope).length) {
      seedScopeFromYear(active);
    }

    renderProfileArea();
    renderControls();
    setSetupMode(readSetupMode());
    updateQuizSummary();
    await refreshScopeSelectorForFilters();
    await generateAndRender();

    setStatus("Ready. Questions update automatically as you change selections.", "ok");
    saveState(appState.storage);
    offerStudyToolImport();
    startSharedTeams();
  } catch (error) {
    setStatus(`${error.message}. If running from file://, regenerate local bundle first.`, "warn");
  }
}

// Start the downloads the first render needs before the rest of startup runs
dataService.prefetch();
// Reload for a new version on its own unless a quiz is under way (that offers a button instead)
registerServiceWorker({
  canReload: () => !appState.interactive.questions.length || appState.interactive.complete,
});

bootstrap();
