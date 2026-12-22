// The Blocks builder and the Team builder: the same two screens on every PBEfocus.com site.
// Each opens as a <dialog> and saves through the site's connectTeams() client.
//
//   import { openBlocksBuilder, openTeamBuilder } from "./teams/builders.js";
//   openBlocksBuilder({ teams, seasons: [seasonOption], bookName });
//   openTeamBuilder({ teams, seasons: [seasonOption], people: ["Ana", "Ben"] });
//
// A season option is described in drafts.js. Styles: builders.css (uses the site's brand.css colors).

import { blocksOf, describeRanges, teamsOf, remove } from "./model.js";
import {
  blocksDraft, resizeBlocks, moveRange, splitRange, verseCount, suggestSplit, seasonChapters,
  applyBlocksDraft, teamDraft, applyTeamDraft,
} from "./drafts.js";

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else if (key === "className") el.className = value;
    else el.setAttribute(key, value === true ? "" : value);
  }
  for (const child of children.flat()) if (child != null && child !== false) el.append(child);
  return el;
}

function openDialog(title, build) {
  const dialog = h("dialog", { className: "pbe-builder", "aria-labelledby": "pbe-builder-title" });
  const body = h("div", { className: "pbe-builder-body" });
  const close = () => {
    dialog.close();
    dialog.remove();
  };
  dialog.append(h("h2", { id: "pbe-builder-title" }, title), body);
  dialog.addEventListener("cancel", close);
  document.body.append(dialog);
  build(body, close);
  dialog.showModal();
  return close;
}

function bookNameFrom(option) {
  const names = new Map((option.books || []).map((b) => [b.id, b.name]));
  return (id) => names.get(id) || id;
}

function rangeLabel(range, bookName) {
  return describeRanges([range], bookName);
}

// --- Blocks builder ---

export function openBlocksBuilder({ teams, seasons, onSaved }) {
  let option = seasons[0];
  let draft = blocksDraft(teams.state, option);
  let splitAt = null; // { block, index } of the range whose split box is open

  return openDialog("Blocks", (body, close) => {
    const render = () => {
      const bookName = bookNameFrom(option);
      const total = (b) => b.ranges.reduce((n, r) => n + verseCount(r, option.books), 0);
      const placed = new Set(draft.blocks.flatMap((b) => b.ranges.filter((r) => r.from == null).map((r) => `${r.book}:${r.chapter}`)));
      const unplaced = seasonChapters(option).filter((c) => !placed.has(`${c.book}:${c.chapter}`) && !draft.blocks.some((b) => b.ranges.some((r) => r.book === c.book && r.chapter === c.chapter)));

      body.replaceChildren(
        h("div", { className: "pbe-builder-row" },
          seasons.length > 1 &&
            h("label", {}, "Season ",
              h("select", { onchange: (e) => { option = seasons[Number(e.target.value)]; draft = blocksDraft(teams.state, option); render(); } },
                seasons.map((s, i) => h("option", { value: String(i), selected: s === option }, s.name)))),
          h("label", {}, "Number of blocks ",
            h("input", { type: "number", min: "1", max: "20", value: String(draft.blocks.length), className: "pbe-builder-count",
              onchange: (e) => { draft = resizeBlocks(draft, Number(e.target.value)); render(); } })),
          h("button", { type: "button", onclick: () => {
            const groups = suggestSplit(seasonChapters(option), draft.blocks.length);
            draft = { ...draft, blocks: draft.blocks.map((b, i) => ({ ...b, ranges: groups[i] })) };
            render();
          } }, "Split for me")),
        h("p", { className: "pbe-builder-hint" }, "Split for me keeps each chapter whole and evens out the verses. Move a chapter with its menu, or split it at a verse to move part of it."),
        h("ol", { className: "pbe-builder-blocks" },
          draft.blocks.map((block, bi) =>
            h("li", { className: "pbe-builder-block" },
              h("div", { className: "pbe-builder-row" },
                h("input", { type: "text", value: block.name, "aria-label": `Name of block ${bi + 1}`, maxlength: "60",
                  oninput: (e) => { block.name = e.target.value; } }),
                h("span", { className: "pbe-builder-total" }, `${total(block)} verses`)),
              block.ranges.length === 0 && h("p", { className: "pbe-builder-hint" }, "No chapters yet."),
              h("ul", {},
                block.ranges.map((range, ri) =>
                  h("li", { className: "pbe-builder-range" },
                    h("span", {}, rangeLabel(range, bookName)),
                    h("label", {}, h("span", { className: "visually-hidden" }, "Move to"),
                      h("select", { "aria-label": `Move ${rangeLabel(range, bookName)} to`, onchange: (e) => { draft = moveRange(draft, bi, ri, Number(e.target.value)); render(); } },
                        draft.blocks.map((b, i) => h("option", { value: String(i), selected: i === bi }, b.name || `Block ${i + 1}`)))),
                    splitAt?.block === bi && splitAt?.index === ri
                      ? h("span", {},
                          h("input", { type: "number", min: "2", className: "pbe-builder-count", "aria-label": "Split at verse", id: "pbe-split-verse" }),
                          h("button", { type: "button", onclick: () => {
                            const verse = Number(document.getElementById("pbe-split-verse").value);
                            const parts = splitRange(range, verse, option.books);
                            block.ranges.splice(ri, 1, ...parts);
                            splitAt = null;
                            render();
                          } }, "Split"))
                      : h("button", { type: "button", className: "pbe-builder-link", onclick: () => { splitAt = { block: bi, index: ri }; render(); } }, "Split at a verse"))))))),
        unplaced.length > 0 &&
          h("p", { className: "pbe-builder-hint" }, `Not in any block: ${describeRanges(unplaced, bookName)}. Split for me puts every chapter in a block.`),
        h("div", { className: "pbe-builder-actions" },
          h("button", { type: "button", onclick: close }, "Cancel"),
          h("button", { type: "button", className: "pbe-builder-primary", onclick: () => {
            teams.update((state) => applyBlocksDraft(state, draft));
            onSaved?.();
            close();
          } }, "Save blocks")));
    };
    render();
  });
}

// --- Team builder ---

export function openTeamBuilder({ teams, seasons, people = [], teamId = null, onSaved }) {
  const option = seasons[0];
  const seasonOf = () => teams.state.seasons.find((s) => s.yearId === option?.yearId);
  let current = teamId;
  let draft = teamDraft(teams.state, current, seasonOf()?.id || null);

  return openDialog("Teams", (body, close) => {
    const render = () => {
      const season = seasonOf();
      const blocks = season ? blocksOf(teams.state, season.id) : [];
      const list = teamsOf(teams.state, season?.id);
      const blockSelect = (row, slot, label) =>
        h("select", { "aria-label": label, onchange: (e) => { row.blockIds[slot] = e.target.value; row.blockIds = row.blockIds.filter((id, i) => id || i < slot); } },
          h("option", { value: "" }, "None"),
          blocks.map((b) => h("option", { value: b.id, selected: row.blockIds[slot] === b.id }, b.name)));
      const memberRow = (row, index, kind) =>
        h("li", { className: "pbe-builder-member" },
          h("input", { type: "text", value: row.name, maxlength: "60", list: people.length ? "pbe-people" : null,
            "aria-label": `${kind} ${index + 1} name`, placeholder: `${kind} ${index + 1}`, oninput: (e) => { row.name = e.target.value; } }),
          blockSelect(row, 0, `${kind} ${index + 1} primary block`),
          blockSelect(row, 1, `${kind} ${index + 1} secondary block`),
          blockSelect(row, 2, `${kind} ${index + 1} third block`),
          h("button", { type: "button", className: "pbe-builder-link", "aria-label": `Remove ${kind.toLowerCase()} ${index + 1}`, onclick: () => {
            (kind === "Member" ? draft.members : draft.alternates).splice(index, 1);
            render();
          } }, "Remove"));

      body.replaceChildren(
        list.length > 0 &&
          h("div", { className: "pbe-builder-row" },
            h("label", {}, "Team ",
              h("select", { onchange: (e) => { current = e.target.value || null; draft = teamDraft(teams.state, current, season?.id || null); render(); } },
                h("option", { value: "", selected: !current }, "New team"),
                list.map((t) => h("option", { value: t.id, selected: t.id === current }, t.name))))),
        !blocks.length && h("p", { className: "pbe-builder-hint" }, "Set up blocks first to give each member a primary and a secondary block."),
        h("div", { className: "pbe-builder-row" },
          h("label", {}, "Team name ", h("input", { type: "text", value: draft.name, maxlength: "60", oninput: (e) => { draft.name = e.target.value; } })),
          h("label", {}, "Type ",
            h("select", { onchange: (e) => { draft.type = e.target.value; } },
              h("option", { value: "competition", selected: draft.type === "competition" }, "Competition"),
              h("option", { value: "practice", selected: draft.type === "practice" }, "Practice")))),
        people.length > 0 && h("datalist", { id: "pbe-people" }, people.map((name) => h("option", { value: name }))),
        h("h3", {}, "Members ", h("span", { className: "pbe-builder-hint" }, "up to 6: name, primary block, secondary block, and a third if needed")),
        h("ol", { className: "pbe-builder-members" }, draft.members.map((row, i) => memberRow(row, i, "Member"))),
        draft.members.length < 6 && h("button", { type: "button", onclick: () => { draft.members.push({ name: "", blockIds: [] }); render(); } }, "Add a member"),
        h("h3", {}, "Alternates ", h("span", { className: "pbe-builder-hint" }, "up to 2")),
        h("ol", { className: "pbe-builder-members" }, draft.alternates.map((row, i) => memberRow(row, i, "Alternate"))),
        draft.alternates.length < 2 && h("button", { type: "button", onclick: () => { draft.alternates.push({ name: "", blockIds: [] }); render(); } }, "Add an alternate"),
        h("div", { className: "pbe-builder-actions" },
          !draft.isNew && h("button", { type: "button", className: "pbe-builder-danger", onclick: () => {
            if (!window.confirm(`Delete the team ${draft.name}? It goes from every PBEfocus.com site on this device.`)) return;
            teams.update((state) => remove(state, draft.id));
            onSaved?.();
            close();
          } }, "Delete team"),
          h("button", { type: "button", onclick: close }, "Cancel"),
          h("button", { type: "button", className: "pbe-builder-primary", onclick: () => {
            teams.update((state) => applyTeamDraft(state, { ...draft, seasonId: draft.seasonId || seasonOf()?.id || null }));
            onSaved?.();
            close();
          } }, "Save team")));
    };
    render();
  });
}
