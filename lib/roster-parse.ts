// Parse pasted or uploaded roster lists in memory, and reduce them to
// first name + optional last initial + optional number and position.
// Full last names are never kept. An initial is not invented when none is present.
// This module has no database imports and is safe to reuse in tests.

export const MAX_IMPORT = 50

export interface ImportPlayer {
  firstName: string
  lastInitial: string
  number: number | null
  position: string | null
}

export interface ParseResult {
  players: ImportPlayer[]
  errors: string[]
}

const POSITION_RE = /^(F|D|G)$/
const NUMBER_RE = /^#?\s*(\d{1,2})$/

const FIRST_HEADERS = new Set(["first", "first name", "firstname", "given", "given name", "givenname"])
const LAST_HEADERS = new Set(["last", "last name", "lastname", "surname", "family", "family name"])
const INITIAL_HEADERS = new Set(["initial", "initials", "last initial", "lastinitial"])
const NAME_HEADERS = new Set(["name", "player", "player name", "playername", "full name", "fullname", "athlete", "skater"])
const NUMBER_HEADERS = new Set(["number", "no", "jersey", "jersey number", "jersey no", "sweater", "game number", "game no"])
const POSITION_HEADERS = new Set(["position", "pos", "role"])

const POSITION_WORDS: Record<string, "F" | "D" | "G"> = {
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
  GK: "G",
}

export function parseRosterText(text: string): ParseResult {
  const errors: string[] = []
  const players: ImportPlayer[] = []
  const seen = new Set<string>()
  if (typeof text !== "string" || !text.trim()) return { players, errors }

  const lines = text.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/)
  const nonEmpty = lines.map((line, index) => ({ line, index })).filter((row) => row.line.trim())
  if (!nonEmpty.length) return { players, errors }

  const delimiter = detectDelimiter(nonEmpty.map((row) => row.line))
  const firstCells = delimiter ? splitDelimited(nonEmpty[0].line, delimiter) : [nonEmpty[0].line.trim()]
  const header = mapHeader(firstCells)
  const start = header ? 1 : 0

  for (const { line } of nonEmpty.slice(start)) {
    const cells = delimiter ? splitDelimited(line, delimiter) : [line.trim()]
    if (cells.every((cell) => !cell)) continue
    const parsed = header ? rowFromHeader(cells, header) : rowFromFields(cells)
    if (!parsed) continue
    const player = sanitizePlayer(parsed)
    if (!player) {
      errors.push("Skipped a row that had no first name.")
      continue
    }
    const key = playerKey(player)
    if (seen.has(key)) continue
    seen.add(key)
    players.push(player)
  }

  if (players.length > MAX_IMPORT) {
    return {
      players: players.slice(0, MAX_IMPORT),
      errors: [`Only the first ${MAX_IMPORT} players will be imported.`],
    }
  }
  return { players, errors }
}

export function sanitizePlayer(input: unknown): ImportPlayer | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null
  const body = input as Record<string, unknown>
  const split = splitDisplayName(body.firstName ?? body.name, body.lastInitial)
  if (!split) return null
  return {
    firstName: split.firstName,
    lastInitial: split.lastInitial,
    number: optionalNumber(body.number),
    position: optionalPosition(body.position),
  }
}

// Reduce a first name / last name payload to a first name plus at most one
// last initial. A combined string such as "SkaterA LastnameZ" or "LastnameZ, SkaterA"
// never keeps the full last name. An initial is not invented when none is present.
export function splitDisplayName(firstName: unknown, lastInitial: unknown): { firstName: string; lastInitial: string } | null {
  let initial = initialFrom(lastInitial)
  let name = typeof firstName === "string" ? firstName.trim().replace(/\s+/g, " ") : ""
  if (!name) return null

  if (name.includes(",")) {
    const comma = name.indexOf(",")
    const left = name.slice(0, comma).trim()
    const right = name.slice(comma + 1).trim()
    if (right) {
      if (!initial) initial = initialFrom(left)
      name = right
    }
  }

  const parts = name.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    const last = parts.pop() || ""
    if (!initial) initial = initialFrom(last)
    name = parts.join(" ")
  }

  name = name.trim()
  if (!name) return null
  if (name.length > 24) name = name.slice(0, 24).trim()
  if (!/^[\p{L}][\p{L} .'-]{0,23}$/u.test(name)) return null
  return { firstName: name, lastInitial: initial }
}

function playerKey(player: ImportPlayer): string {
  return `${player.firstName.toLowerCase()}|${player.lastInitial}|${player.number ?? ""}|${player.position ?? ""}`
}

function initialFrom(value: unknown): string {
  if (typeof value !== "string") return ""
  const letters = value.replace(/[^A-Za-z]/g, "")
  return letters ? letters[0].toUpperCase() : ""
}

function optionalNumber(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null
  const raw = typeof value === "number" ? String(value) : String(value).trim()
  const match = NUMBER_RE.exec(raw)
  if (!match) return null
  const number = Number(match[1])
  if (!Number.isInteger(number) || number < 0 || number > 99) return null
  return number
}

function optionalPosition(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null
  if (typeof value !== "string") return null
  const key = value.trim().toUpperCase().replace(/[.]/g, "")
  return POSITION_WORDS[key] || (POSITION_RE.test(key) ? key : null)
}

function detectDelimiter(lines: string[]): string {
  const sample = lines.slice(0, 5)
  if (sample.some((line) => line.includes("\t"))) return "\t"
  if (sample.some((line) => line.includes(","))) return ","
  if (sample.some((line) => line.includes(";"))) return ";"
  return ""
}

export function splitDelimited(line: string, delimiter: string): string[] {
  const out: string[] = []
  let current = ""
  let inQuotes = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        current += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      out.push(current.trim())
      current = ""
    } else {
      current += ch
    }
  }
  out.push(current.trim())
  return out
}

function normalizeHeader(cell: string): string {
  const raw = cell.trim()
  if (raw === "#" || /^no\.?$/i.test(raw)) return "number"
  return raw
    .toLowerCase()
    .replace(/[#.]/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
}

type HeaderMap = {
  first?: number
  last?: number
  initial?: number
  name?: number
  number?: number
  position?: number
}

function mapHeader(cells: string[]): HeaderMap | null {
  const map: HeaderMap = {}
  let hits = 0
  cells.forEach((cell, index) => {
    const header = normalizeHeader(cell)
    if (!header) return
    if (FIRST_HEADERS.has(header)) {
      map.first = index
      hits += 1
    } else if (LAST_HEADERS.has(header)) {
      map.last = index
      hits += 1
    } else if (INITIAL_HEADERS.has(header)) {
      map.initial = index
      hits += 1
    } else if (NAME_HEADERS.has(header)) {
      map.name = index
      hits += 1
    } else if (NUMBER_HEADERS.has(header)) {
      map.number = index
      hits += 1
    } else if (POSITION_HEADERS.has(header)) {
      map.position = index
      hits += 1
    }
  })
  return hits ? map : null
}

function cell(cells: string[], index: number | undefined): string {
  if (index == null || index < 0 || index >= cells.length) return ""
  return cells[index] || ""
}

function rowFromHeader(cells: string[], header: HeaderMap): Record<string, unknown> | null {
  const number = optionalNumber(cell(cells, header.number))
  const position = optionalPosition(cell(cells, header.position))
  if (header.first != null || header.last != null || header.initial != null) {
    const first = cell(cells, header.first)
    const last = cell(cells, header.last)
    const initial = cell(cells, header.initial)
    if (!first && header.name == null) {
      // A last name with no first name is not enough — do not store a surname as a first name.
      if (!last && !initial) return rowFromFields(cells)
      if (!last && initial) return null
      if (!first) return null
    }
    const name = first || cell(cells, header.name)
    if (!name) return null
    return { firstName: name, lastInitial: initial || last, number, position }
  }
  if (header.name != null) {
    return { firstName: cell(cells, header.name), lastInitial: cell(cells, header.initial), number, position }
  }
  return rowFromFields(cells)
}

function rowFromFields(cells: string[]): Record<string, unknown> | null {
  const fields = cells.map((value) => value.trim()).filter((value) => value !== "")
  if (!fields.length) return null
  if (fields.length === 1) return parseFreeform(fields[0])

  let number: number | null = null
  let position: string | null = null
  const names: string[] = []
  for (const field of fields) {
    if (number == null && optionalNumber(field) != null && !looksLikeName(field)) {
      number = optionalNumber(field)
      continue
    }
    if (position == null && optionalPosition(field) && isStandalonePosition(field)) {
      position = optionalPosition(field)
      continue
    }
    names.push(field)
  }
  if (!names.length) return parseFreeform(fields.join(" "))

  // "LastnameZ, SkaterA, 12, G" (unquoted) becomes two name fields plus number and pos.
  if (names.length >= 2 && !names[0].includes(" ") && !names[1].includes(" ")) {
    return { firstName: `${names[0]}, ${names[1]}`, lastInitial: "", number, position }
  }
  if (names.length === 1) return { firstName: names[0], lastInitial: "", number, position }
  return { firstName: names.join(" "), lastInitial: "", number, position }
}

function looksLikeName(value: string): boolean {
  return /[A-Za-z]{3,}/.test(value) && !NUMBER_RE.test(value)
}

function isStandalonePosition(value: string): boolean {
  const key = value.trim().toUpperCase().replace(/[.]/g, "")
  return Object.prototype.hasOwnProperty.call(POSITION_WORDS, key)
}

function parseFreeform(line: string): Record<string, unknown> | null {
  const raw = line.trim()
  if (!raw) return null
  const hash = raw.match(/^#\s*(\d{1,2})\b[,\s]+(.+)$/)
  if (hash) {
    const rest = hash[2].trim()
    const parts = rest.split(/\s+/)
    const last = parts[parts.length - 1]
    const pos = last && isStandalonePosition(last) ? optionalPosition(parts.pop() as string) : null
    return { firstName: parts.join(" "), lastInitial: "", number: Number(hash[1]), position: pos }
  }
  const leading = raw.match(/^(\d{1,2})\s+(.+)$/)
  if (leading && !raw.includes(",")) {
    const rest = leading[2].trim()
    const parts = rest.split(/\s+/)
    const last = parts[parts.length - 1]
    const pos = last && isStandalonePosition(last) ? optionalPosition(parts.pop() as string) : null
    return { firstName: parts.join(" "), lastInitial: "", number: Number(leading[1]), position: pos }
  }
  return { firstName: raw, lastInitial: "", number: null, position: null }
}


export interface ImportCounts {
  added: number
  skipped: number
  alreadyOnRoster: number
  numberTaken: number
  invalid: number
}

export function importSummary(result: ImportCounts): string {
  if (!result.added && !result.skipped) return "No players found in that list."
  const parts: string[] = []
  if (result.alreadyOnRoster) parts.push(`${result.alreadyOnRoster} already on roster`)
  if (result.numberTaken) parts.push(`${result.numberTaken} number already in use`)
  if (result.invalid) parts.push(`${result.invalid} could not be added`)
  const skipText = parts.length ? ` (${parts.join(", ")} skipped)` : ""
  if (!result.added) return `No new players added${skipText}.`
  const noun = result.added === 1 ? "player" : "players"
  return `Added ${result.added} ${noun}${skipText}.`
}
