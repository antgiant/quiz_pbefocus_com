// The shared Blocks and Team builders (assets/js/teams, copied from the pbefocus.com repo) in a DOM
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { connectTeams } from "../assets/js/teams/client.js";
import { openBlocksBuilder, openTeamBuilder } from "../assets/js/teams/builders.js";
import { blocksOf } from "../assets/js/teams/model.js";
import { seasonOptions } from "../assets/js/blocks.js";

// The same Yjs build the page loads (it sets window.Y)
vm.runInThisContext(readFileSync("assets/vendor/yjs-bundle.min.js", "utf8"));
const Y = globalThis.Y ?? window.Y;

const markVerses = [45, 28, 35, 41, 43, 56, 37, 38, 50, 52, 33, 44, 37, 72, 47, 20];
const years = [{ id: "2026-current", name: "2026-2027", scope: { "41-mark": markVerses.map((_, i) => i + 1) } }];
const manifest = { books: [{ id: "41-mark", name: "Mark", chapters: markVerses.map((v, i) => ({ number: i + 1, verses: v })) }] };

function memory() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
}

function click(root, text) {
  const button = [...root.querySelectorAll("button")].find((b) => b.textContent === text);
  if (!button) throw new Error(`No button ${text}`);
  button.click();
}

beforeEach(() => {
  document.body.innerHTML = "";
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  }
});

test("the Blocks builder suggests six blocks for Quiz's season and saves them", () => {
  const teams = connectTeams({ document: null, storage: memory(), Y });
  openBlocksBuilder({ teams, seasons: seasonOptions(years, manifest) });
  const dialog = document.querySelector("dialog.pbe-builder");
  expect(dialog.querySelectorAll(".pbe-builder-block")).toHaveLength(6);
  const name = dialog.querySelector('input[aria-label="Name of block 1"]');
  name.value = "Beginnings";
  name.dispatchEvent(new Event("input"));
  click(dialog, "Save blocks");
  const blocks = blocksOf(teams.state, teams.state.seasons[0].id);
  expect(blocks.map((b) => b.name)[0]).toBe("Beginnings");
  expect(blocks.flatMap((b) => b.ranges)).toHaveLength(16);
  expect(document.querySelector("dialog.pbe-builder")).toBeNull();
  teams.close();
});

test("the Team builder offers Quiz's people as names and saves a team", () => {
  const teams = connectTeams({ document: null, storage: memory(), Y });
  openBlocksBuilder({ teams, seasons: seasonOptions(years, manifest) });
  click(document.querySelector("dialog.pbe-builder"), "Save blocks");
  const [b1, b2] = blocksOf(teams.state, teams.state.seasons[0].id);
  openTeamBuilder({ teams, seasons: seasonOptions(years, manifest), people: ["Person 1", "Person 2"] });
  const dialog = document.querySelector("dialog.pbe-builder");
  expect([...dialog.querySelectorAll("datalist option")].map((o) => o.value)).toEqual(["Person 1", "Person 2"]);
  const member = dialog.querySelector('input[aria-label="Member 1 name"]');
  member.value = "Person 1";
  member.dispatchEvent(new Event("input"));
  const primary = dialog.querySelector('select[aria-label="Member 1 primary block"]');
  primary.value = b1.id;
  primary.dispatchEvent(new Event("change"));
  const secondary = dialog.querySelector('select[aria-label="Member 1 secondary block"]');
  secondary.value = b2.id;
  secondary.dispatchEvent(new Event("change"));
  click(dialog, "Save team");
  const slot = teams.state.teams[0].slots[0];
  expect(slot.name).toBe("Person 1");
  expect(slot.blockIds).toEqual([b1.id, b2.id]);
  teams.close();
});

test("the page has the Blocks controls in the People panel", () => {
  const html = readFileSync("index.html", "utf8");
  for (const id of ["blocksFieldset", "primaryBlockSelect", "secondaryBlockSelect", "thirdBlockSelect", "useMatchBtn", "editBlocksBtn", "editTeamsBtn", "blocksStatus"]) {
    expect(html).toContain(`id="${id}"`);
  }
});
