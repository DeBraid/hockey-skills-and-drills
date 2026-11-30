/* Generated from lib/roster-parse.ts. Do not edit by hand. */
"use strict";
var HsdRosterImport = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // lib/roster-parse.ts
  var roster_parse_exports = {};
  __export(roster_parse_exports, {
    MAX_IMPORT: () => MAX_IMPORT,
    importSummary: () => importSummary,
    parseRosterText: () => parseRosterText,
    sanitizePlayer: () => sanitizePlayer,
    splitDelimited: () => splitDelimited,
    splitDisplayName: () => splitDisplayName
  });
  var MAX_IMPORT = 50;
  var POSITION_RE = /^(F|D|G)$/;
  var NUMBER_RE = /^#?\s*(\d{1,2})$/;
  var FIRST_HEADERS = /* @__PURE__ */ new Set(["first", "first name", "firstname", "given", "given name", "givenname"]);
  var LAST_HEADERS = /* @__PURE__ */ new Set(["last", "last name", "lastname", "surname", "family", "family name"]);
  var INITIAL_HEADERS = /* @__PURE__ */ new Set(["initial", "initials", "last initial", "lastinitial"]);
  var NAME_HEADERS = /* @__PURE__ */ new Set(["name", "player", "player name", "playername", "full name", "fullname", "athlete", "skater"]);
  var NUMBER_HEADERS = /* @__PURE__ */ new Set(["number", "no", "jersey", "jersey number", "jersey no", "sweater", "game number", "game no"]);
  var POSITION_HEADERS = /* @__PURE__ */ new Set(["position", "pos", "role"]);
  var POSITION_WORDS = {
    F: "F",
    FORWARD: "F",
    FORWARDS: "F",
    W: "F",
    WING: "F",
    WINGER: "F",
    LW: "F",
    RW: "F",
    C: "F",
    CENTRE: "F",
    CENTER: "F",
    D: "D",
    DEFENSE: "D",
    DEFENCE: "D",
    DEFENSEMAN: "D",
    DEFENCEMAN: "D",
    LD: "D",
    RD: "D",
    G: "G",
    GOAL: "G",
    GOALIE: "G",
    GOALTENDER: "G",
    GK: "G"
  };
  function parseRosterText(text) {
    const errors = [];
    const players = [];
    const seen = /* @__PURE__ */ new Set();
    if (typeof text !== "string" || !text.trim()) return { players, errors };
    const lines = text.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/);
    const nonEmpty = lines.map((line, index) => ({ line, index })).filter((row) => row.line.trim());
    if (!nonEmpty.length) return { players, errors };
    const delimiter = detectDelimiter(nonEmpty.map((row) => row.line));
    const firstCells = delimiter ? splitDelimited(nonEmpty[0].line, delimiter) : [nonEmpty[0].line.trim()];
    const header = mapHeader(firstCells);
    const start = header ? 1 : 0;
    for (const { line } of nonEmpty.slice(start)) {
      const cells = delimiter ? splitDelimited(line, delimiter) : [line.trim()];
      if (cells.every((cell2) => !cell2)) continue;
      const parsed = header ? rowFromHeader(cells, header) : rowFromFields(cells);
      if (!parsed) continue;
      const player = sanitizePlayer(parsed);
      if (!player) {
        errors.push("Skipped a row that had no first name.");
        continue;
      }
      const key = playerKey(player);
      if (seen.has(key)) continue;
      seen.add(key);
      players.push(player);
    }
    if (players.length > MAX_IMPORT) {
      return {
        players: players.slice(0, MAX_IMPORT),
        errors: [`Only the first ${MAX_IMPORT} players will be imported.`]
      };
    }
    return { players, errors };
  }
  function sanitizePlayer(input) {
    var _a;
    if (!input || typeof input !== "object" || Array.isArray(input)) return null;
    const body = input;
    const split = splitDisplayName((_a = body.firstName) != null ? _a : body.name, body.lastInitial);
    if (!split) return null;
    return {
      firstName: split.firstName,
      lastInitial: split.lastInitial,
      number: optionalNumber(body.number),
      position: optionalPosition(body.position)
    };
  }
  function splitDisplayName(firstName, lastInitial) {
    let initial = initialFrom(lastInitial);
    let name = typeof firstName === "string" ? firstName.trim().replace(/\s+/g, " ") : "";
    if (!name) return null;
    if (name.includes(",")) {
      const comma = name.indexOf(",");
      const left = name.slice(0, comma).trim();
      const right = name.slice(comma + 1).trim();
      if (right) {
        if (!initial) initial = initialFrom(left);
        name = right;
      }
    }
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      const last = parts.pop() || "";
      if (!initial) initial = initialFrom(last);
      name = parts.join(" ");
    }
    name = name.trim();
    if (!name) return null;
    if (name.length > 24) name = name.slice(0, 24).trim();
    if (!/^[\p{L}][\p{L} .'-]{0,23}$/u.test(name)) return null;
    return { firstName: name, lastInitial: initial };
  }
  function playerKey(player) {
    var _a, _b;
    return `${player.firstName.toLowerCase()}|${player.lastInitial}|${(_a = player.number) != null ? _a : ""}|${(_b = player.position) != null ? _b : ""}`;
  }
  function initialFrom(value) {
    if (typeof value !== "string") return "";
    const letters = value.replace(/[^A-Za-z]/g, "");
    return letters ? letters[0].toUpperCase() : "";
  }
  function optionalNumber(value) {
    if (value === void 0 || value === null || value === "") return null;
    const raw = typeof value === "number" ? String(value) : String(value).trim();
    const match = NUMBER_RE.exec(raw);
    if (!match) return null;
    const number = Number(match[1]);
    if (!Number.isInteger(number) || number < 0 || number > 99) return null;
    return number;
  }
  function optionalPosition(value) {
    if (value === void 0 || value === null || value === "") return null;
    if (typeof value !== "string") return null;
    const key = value.trim().toUpperCase().replace(/[.]/g, "");
    return POSITION_WORDS[key] || (POSITION_RE.test(key) ? key : null);
  }
  function detectDelimiter(lines) {
    const sample = lines.slice(0, 5);
    if (sample.some((line) => line.includes("	"))) return "	";
    if (sample.some((line) => line.includes(","))) return ",";
    if (sample.some((line) => line.includes(";"))) return ";";
    return "";
  }
  function splitDelimited(line, delimiter) {
    const out = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"') {
          if (line[i + 1] === '"') {
            current += '"';
            i += 1;
          } else {
            inQuotes = false;
          }
        } else {
          current += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        out.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    out.push(current.trim());
    return out;
  }
  function normalizeHeader(cell2) {
    const raw = cell2.trim();
    if (raw === "#" || /^no\.?$/i.test(raw)) return "number";
    return raw.toLowerCase().replace(/[#.]/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
  }
  function mapHeader(cells) {
    const map = {};
    let hits = 0;
    cells.forEach((cell2, index) => {
      const header = normalizeHeader(cell2);
      if (!header) return;
      if (FIRST_HEADERS.has(header)) {
        map.first = index;
        hits += 1;
      } else if (LAST_HEADERS.has(header)) {
        map.last = index;
        hits += 1;
      } else if (INITIAL_HEADERS.has(header)) {
        map.initial = index;
        hits += 1;
      } else if (NAME_HEADERS.has(header)) {
        map.name = index;
        hits += 1;
      } else if (NUMBER_HEADERS.has(header)) {
        map.number = index;
        hits += 1;
      } else if (POSITION_HEADERS.has(header)) {
        map.position = index;
        hits += 1;
      }
    });
    return hits ? map : null;
  }
  function cell(cells, index) {
    if (index == null || index < 0 || index >= cells.length) return "";
    return cells[index] || "";
  }
  function rowFromHeader(cells, header) {
    const number = optionalNumber(cell(cells, header.number));
    const position = optionalPosition(cell(cells, header.position));
    if (header.first != null || header.last != null || header.initial != null) {
      const first = cell(cells, header.first);
      const last = cell(cells, header.last);
      const initial = cell(cells, header.initial);
      if (!first && header.name == null) {
        if (!last && !initial) return rowFromFields(cells);
        if (!last && initial) return null;
        if (!first) return null;
      }
      const name = first || cell(cells, header.name);
      if (!name) return null;
      return { firstName: name, lastInitial: initial || last, number, position };
    }
    if (header.name != null) {
      return { firstName: cell(cells, header.name), lastInitial: cell(cells, header.initial), number, position };
    }
    return rowFromFields(cells);
  }
  function rowFromFields(cells) {
    const fields = cells.map((value) => value.trim()).filter((value) => value !== "");
    if (!fields.length) return null;
    if (fields.length === 1) return parseFreeform(fields[0]);
    let number = null;
    let position = null;
    const names = [];
    for (const field of fields) {
      if (number == null && optionalNumber(field) != null && !looksLikeName(field)) {
        number = optionalNumber(field);
        continue;
      }
      if (position == null && optionalPosition(field) && isStandalonePosition(field)) {
        position = optionalPosition(field);
        continue;
      }
      names.push(field);
    }
    if (!names.length) return parseFreeform(fields.join(" "));
    if (names.length >= 2 && !names[0].includes(" ") && !names[1].includes(" ")) {
      return { firstName: `${names[0]}, ${names[1]}`, lastInitial: "", number, position };
    }
    if (names.length === 1) return { firstName: names[0], lastInitial: "", number, position };
    return { firstName: names.join(" "), lastInitial: "", number, position };
  }
  function looksLikeName(value) {
    return /[A-Za-z]{3,}/.test(value) && !NUMBER_RE.test(value);
  }
  function isStandalonePosition(value) {
    const key = value.trim().toUpperCase().replace(/[.]/g, "");
    return Object.prototype.hasOwnProperty.call(POSITION_WORDS, key);
  }
  function parseFreeform(line) {
    const raw = line.trim();
    if (!raw) return null;
    const hash = raw.match(/^#\s*(\d{1,2})\b[,\s]+(.+)$/);
    if (hash) {
      const rest = hash[2].trim();
      const parts = rest.split(/\s+/);
      const last = parts[parts.length - 1];
      const pos = last && isStandalonePosition(last) ? optionalPosition(parts.pop()) : null;
      return { firstName: parts.join(" "), lastInitial: "", number: Number(hash[1]), position: pos };
    }
    const leading = raw.match(/^(\d{1,2})\s+(.+)$/);
    if (leading && !raw.includes(",")) {
      const rest = leading[2].trim();
      const parts = rest.split(/\s+/);
      const last = parts[parts.length - 1];
      const pos = last && isStandalonePosition(last) ? optionalPosition(parts.pop()) : null;
      return { firstName: parts.join(" "), lastInitial: "", number: Number(leading[1]), position: pos };
    }
    return { firstName: raw, lastInitial: "", number: null, position: null };
  }
  function importSummary(result) {
    if (!result.added && !result.skipped) return "No players found in that list.";
    const parts = [];
    if (result.alreadyOnRoster) parts.push(`${result.alreadyOnRoster} already on roster`);
    if (result.numberTaken) parts.push(`${result.numberTaken} number already in use`);
    if (result.invalid) parts.push(`${result.invalid} could not be added`);
    const skipText = parts.length ? ` (${parts.join(", ")} skipped)` : "";
    if (!result.added) return `No new players added${skipText}.`;
    const noun = result.added === 1 ? "player" : "players";
    return `Added ${result.added} ${noun}${skipText}.`;
  }
  return __toCommonJS(roster_parse_exports);
})();
