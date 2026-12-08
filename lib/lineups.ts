import { randomBytes } from "node:crypto"
import { getPool } from "./db.js"
import { isUuid } from "./plans.js"
import { splitDisplayName } from "./roster-parse.js"
import { resolveTeamScheduleUrl } from "./schedule.js"

// Private team lineups. Callers must already know the viewer is a member of
// the team (see lib/lineup-routes.ts). The one public read is
// getSharedLineup(token), which returns a single lineup and only the players
// placed in it, as number + first name + last initial. Coach's notes are
// left out of that read unless share_notes is on. Three stars are included.

export const POSITIONS = ["LW", "C", "RW", "LD", "RD", "OUT"] as const
export type Position = (typeof POSITIONS)[number]
export type Slots = Record<Position, string[]>

const MAX_TITLE = 80
const MAX_NOTES = 5000
const MAX_PER_SLOT = 30
const MAX_LINEUPS = 300
const MAX_PLAYERS = 60
const TOKEN_RE = /^[A-Za-z0-9_-]{32,64}$/
const POSITION_RE = /^(F|D|G)$/

export interface Team {
  id: string
  name: string
  scheduleUrl: string | null
  ageGroup: string
  season: string
}

const TEAM_RE = /^[a-z0-9-]{1,32}$/

export async function listTeams(): Promise<Team[]> {
  const result = await getPool().query(
    `SELECT id, name, schedule_url, age_group, season FROM teams ORDER BY sort, name`
  )
  return result.rows.map(toTeam)
}

export async function getTeam(id: string): Promise<Team | null> {
  if (!TEAM_RE.test(id)) return null
  const result = await getPool().query(
    `SELECT id, name, schedule_url, age_group, season FROM teams WHERE id = $1`,
    [id]
  )
  return result.rows[0] ? toTeam(result.rows[0]) : null
}

export function toTeam(row: Record<string, unknown>): Team {
  const id = String(row.id)
  const stored = row.schedule_url ? String(row.schedule_url) : null
  return {
    id,
    name: String(row.name ?? ""),
    scheduleUrl: resolveTeamScheduleUrl(id, stored),
    ageGroup: String(row.age_group ?? ""),
    season: String(row.season ?? ""),
  }
}

export interface Player {
  id: string
  number: number
  firstName: string
  lastInitial: string
  goalie: boolean
  active: boolean
  preferred: string
  practiceNumber: number | null
  position: string
}

export interface Lineup {
  id: string
  teamId: string
  title: string
  slots: Slots
  shareToken: string | null
  shareNotes: boolean
  notes: string
  stars: (string | null)[]
  createdAt: string
  updatedAt: string
}

export interface LineupSummary {
  id: string
  title: string
  placed: number
  out: number
  shared: boolean
  stars: (string | null)[]
  updatedAt: string
}

export class LineupInputError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "LineupInputError"
  }
}

export function isShareToken(value: string): boolean {
  return TOKEN_RE.test(value)
}

export function playerLabel(player: Pick<Player, "number" | "firstName" | "lastInitial">): string {
  return [String(player.number), player.firstName, player.lastInitial].filter(Boolean).join(" ")
}

export function emptySlots(): Slots {
  return { LW: [], C: [], RW: [], LD: [], RD: [], OUT: [] }
}

// ---------- players ----------

export async function listPlayers(teamId: string, includeInactive = false): Promise<Player[]> {
  const result = await getPool().query(
    `SELECT id, number, first_name, last_initial, goalie, active, preferred_positions, practice_number, position
     FROM players
     WHERE team_id = $1 ${includeInactive ? "" : "AND active"}
     ORDER BY goalie, number, first_name`,
    [teamId]
  )
  return result.rows.map(toPlayer)
}

export async function addPlayer(teamId: string, input: unknown): Promise<Player> {
  const body = asObject(input, "Could not read that player.")
  const number = cleanNumber(body.number)
  const split = splitDisplayName(body.firstName, body.lastInitial)
  if (!split) throw new LineupInputError("Enter a first name (letters only, up to 24).")
  const firstName = split.firstName
  const lastInitial = split.lastInitial
  let position = cleanPosition(body.position)
  const goalie = body.goalie === true || position === "G"
  if (goalie) position = "G"
  const practiceNumber = cleanOptionalNumber(body.practiceNumber)
  const preferred = cleanPreferred(body.preferred)
  const pool = getPool()
  const count = await pool.query(`SELECT count(*)::int AS n FROM players WHERE active AND team_id = $1`, [teamId])
  if (Number(count.rows[0]?.n || 0) >= MAX_PLAYERS) throw new LineupInputError("The roster is full.")
  const taken = await pool.query(`SELECT 1 FROM players WHERE active AND team_id = $2 AND number = $1`, [number, teamId])
  if (taken.rowCount) throw new LineupInputError(`Number ${number} is already on the roster.`)
  const result = await pool.query(
    `INSERT INTO players (number, first_name, last_initial, goalie, team_id, practice_number, position, preferred_positions)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, number, first_name, last_initial, goalie, active, preferred_positions, practice_number, position`,
    [number, firstName, lastInitial, goalie, teamId, practiceNumber, position, preferred]
  )
  return toPlayer(result.rows[0])
}

// Preferred positions: short codes only (C, W, D, G, F), e.g. "C/W". Empty clears it.
export async function setPreferred(teamId: string, id: string, input: unknown): Promise<boolean> {
  if (!isUuid(id)) return false
  const body = asObject(input, "Could not read that update.")
  const raw = typeof body.preferred === "string" ? body.preferred.toUpperCase() : ""
  const codes = raw.split(/[^A-Z]+/).filter(Boolean)
  if (codes.some((c) => !["C", "W", "D", "G", "F", "LW", "RW", "LD", "RD"].includes(c)) || codes.length > 3) {
    throw new LineupInputError("Preferred positions: use C, W, D, G, or F, like C/W.")
  }
  const value = codes.length ? codes.join("/") : null
  const result = await getPool().query(`UPDATE players SET preferred_positions = $3 WHERE id = $1 AND team_id = $2`, [id, teamId, value])
  return (result.rowCount ?? 0) > 0
}

// Removing a player keeps the row (inactive) so saved lineups still show them.
export async function removePlayer(teamId: string, id: string): Promise<boolean> {
  if (!isUuid(id)) return false
  const result = await getPool().query(`UPDATE players SET active = false WHERE id = $1 AND team_id = $2 AND active`, [id, teamId])
  return (result.rowCount ?? 0) > 0
}

// ---------- lineups ----------

export async function listLineups(teamId: string): Promise<LineupSummary[]> {
  const result = await getPool().query(
    `SELECT id, title, slots, share_token, stars, updated_at FROM lineups WHERE team_id = $1 ORDER BY updated_at DESC, id DESC`,
    [teamId]
  )
  return result.rows.map((row) => {
    const slots = parseSlots(row.slots)
    const placed = POSITIONS.filter((p) => p !== "OUT").reduce((sum, p) => sum + slots[p].length, 0)
    return {
      id: String(row.id),
      title: String(row.title ?? ""),
      placed,
      out: slots.OUT.length,
      shared: Boolean(row.share_token),
      stars: parseStars(row.stars),
      updatedAt: toIso(row.updated_at),
    }
  })
}

export async function getLineup(id: string): Promise<Lineup | null> {
  if (!isUuid(id)) return null
  const result = await getPool().query(
    `SELECT id, team_id, title, slots, share_token, notes, stars, share_notes, created_at, updated_at FROM lineups WHERE id = $1`,
    [id]
  )
  return result.rows[0] ? toLineup(result.rows[0]) : null
}

export async function createLineup(teamId: string, input: unknown): Promise<Lineup> {
  const body = asObject(input, "Could not read that lineup.")
  const pool = getPool()
  const count = await pool.query(`SELECT count(*)::int AS n FROM lineups WHERE team_id = $1`, [teamId])
  if (Number(count.rows[0]?.n || 0) >= MAX_LINEUPS) {
    throw new LineupInputError(`You can keep up to ${MAX_LINEUPS} lineups. Delete an old one first.`)
  }
  let title = cleanTitle(body.title)
  let slots = emptySlots()
  if (typeof body.copyFrom === "string" && body.copyFrom) {
    const source = await getLineup(body.copyFrom)
    if (!source || source.teamId !== teamId) throw new LineupInputError("The lineup to copy was not found.")
    slots = source.slots
    if (!title) title = `${source.title || "Lineup"} (copy)`.slice(0, MAX_TITLE)
  } else if (body.slots !== undefined) {
    slots = await cleanSlots(body.slots, teamId)
  }
  const notes = cleanNotes(body.notes)
  const stars = body.stars === undefined ? [null, null, null] : await cleanStars(body.stars, teamId)
  // A duplicate leaves notes off the share link unless this request sets shareNotes.
  const shareNotes = Object.prototype.hasOwnProperty.call(body, "shareNotes") ? cleanShareNotes(body.shareNotes) : false
  const result = await pool.query(
    `INSERT INTO lineups (title, slots, team_id, notes, stars, share_notes) VALUES ($1, $2::jsonb, $3, $4, $5::jsonb, $6)
     RETURNING id, team_id, title, slots, share_token, notes, stars, share_notes, created_at, updated_at`,
    [title, JSON.stringify(slots), teamId, notes, JSON.stringify(stars), shareNotes]
  )
  return toLineup(result.rows[0])
}

export async function updateLineup(id: string, input: unknown): Promise<Lineup | null> {
  if (!isUuid(id)) return null
  const body = asObject(input, "Could not read that lineup.")
  const current = await getLineup(id)
  if (!current) return null
  const title = Object.prototype.hasOwnProperty.call(body, "title") ? cleanTitle(body.title) : current.title
  const slots = Object.prototype.hasOwnProperty.call(body, "slots") ? await cleanSlots(body.slots, current.teamId) : current.slots
  const notes = Object.prototype.hasOwnProperty.call(body, "notes") ? cleanNotes(body.notes) : current.notes
  const stars = Object.prototype.hasOwnProperty.call(body, "stars") ? await cleanStars(body.stars, current.teamId) : current.stars
  const shareNotes = Object.prototype.hasOwnProperty.call(body, "shareNotes") ? cleanShareNotes(body.shareNotes) : current.shareNotes
  const result = await getPool().query(
    `UPDATE lineups SET title = $2, slots = $3::jsonb, notes = $4, stars = $5::jsonb, share_notes = $6 WHERE id = $1
     RETURNING id, team_id, title, slots, share_token, notes, stars, share_notes, created_at, updated_at`,
    [id, title, JSON.stringify(slots), notes, JSON.stringify(stars), shareNotes]
  )
  return result.rows[0] ? toLineup(result.rows[0]) : null
}

export async function deleteLineup(id: string): Promise<boolean> {
  if (!isUuid(id)) return false
  const result = await getPool().query(`DELETE FROM lineups WHERE id = $1`, [id])
  return (result.rowCount ?? 0) > 0
}

// Creates a link token, or replaces it when regenerate is true (the old link stops working).
export async function ensureShareToken(id: string, regenerate: boolean): Promise<string | null> {
  if (!isUuid(id)) return null
  const token = randomBytes(24).toString("base64url") // 32 chars, 192 bits
  const result = await getPool().query(
    regenerate
      ? `UPDATE lineups SET share_token = $2 WHERE id = $1 RETURNING share_token`
      : `UPDATE lineups SET share_token = COALESCE(share_token, $2) WHERE id = $1 RETURNING share_token`,
    [id, token]
  )
  return result.rows[0]?.share_token ? String(result.rows[0].share_token) : null
}

export async function clearShareToken(id: string): Promise<boolean> {
  if (!isUuid(id)) return false
  const result = await getPool().query(`UPDATE lineups SET share_token = NULL WHERE id = $1`, [id])
  return (result.rowCount ?? 0) > 0
}

export interface SharedLineup {
  title: string
  updatedAt: string
  goalies: string[]
  slots: Record<Position, string[]>
  // Empty unless this lineup's share_notes flag is on. Never the private text.
  notes: string
  stars: string[]
}

// Public read by link token. Returns labels only (no ids, no roster beyond this lineup).
export async function getSharedLineup(token: string): Promise<SharedLineup | null> {
  if (!isShareToken(token)) return null
  const pool = getPool()
  // Blank the notes in SQL when the coach has not opted in, so the private
  // text is not returned to either public route (HTML page or JSON API).
  const result = await pool.query(
    `SELECT title, slots,
            CASE WHEN share_notes THEN notes ELSE '' END AS notes,
            stars, updated_at, team_id
     FROM lineups WHERE share_token = $1`,
    [token]
  )
  const row = result.rows[0]
  if (!row) return null
  const slots = parseSlots(row.slots)
  const starIds = parseStars(row.stars)
  const ids = [...POSITIONS.flatMap((p) => slots[p]), ...starIds.filter((id): id is string => Boolean(id))]
  const players = await pool.query(
    `SELECT id, number, first_name, last_initial, goalie, active FROM players
     WHERE (id = ANY($1::uuid[]) AND team_id = $2) OR (goalie AND active AND team_id = $2)`,
    [ids, String(row.team_id)]
  )
  const byId = new Map(players.rows.map((r) => [String(r.id), toPlayer(r)]))
  const labels = {} as Record<Position, string[]>
  for (const p of POSITIONS) {
    labels[p] = slots[p].flatMap((pid) => {
      const player = byId.get(pid)
      return player ? [playerLabel(player)] : []
    })
  }
  const out = new Set(slots.OUT)
  const goalies = [...byId.values()]
    .filter((p) => p.goalie && p.active && !out.has(p.id))
    .sort((a, b) => a.number - b.number)
    .map(playerLabel)
  // Stars keep their rank: "" marks an empty pick so the 1st star stays 1st.
  const stars = starIds.map((id) => {
    const player = id ? byId.get(id) : undefined
    return player ? playerLabel(player) : ""
  })
  return {
    title: String(row.title ?? ""),
    updatedAt: toIso(row.updated_at),
    goalies,
    slots: labels,
    notes: String(row.notes ?? ""),
    stars,
  }
}

// ---------- validation ----------

async function cleanSlots(value: unknown, teamId: string): Promise<Slots> {
  const body = asObject(value, "Could not read the lineup columns.")
  const slots = emptySlots()
  const seen = new Set<string>()
  for (const position of POSITIONS) {
    const list = body[position]
    if (list === undefined || list === null) continue
    if (!Array.isArray(list) || list.length > MAX_PER_SLOT) throw new LineupInputError("Could not read the lineup columns.")
    for (const id of list) {
      if (typeof id !== "string" || !isUuid(id)) throw new LineupInputError("A player in the lineup was not found.")
      if (seen.has(id)) throw new LineupInputError("A player is in the lineup twice.")
      seen.add(id)
      slots[position].push(id)
    }
  }
  if (seen.size) {
    const found = await getPool().query(`SELECT id, goalie FROM players WHERE id = ANY($1::uuid[]) AND team_id = $2`, [[...seen], teamId])
    if (found.rowCount !== seen.size) throw new LineupInputError("A player in the lineup was not found.")
    // Goalies stay in net unless marked Out; they never go in a skater column.
    const goalies = new Set(found.rows.filter((r) => r.goalie).map((r) => String(r.id)))
    for (const position of POSITIONS) {
      if (position === "OUT") continue
      if (slots[position].some((id) => goalies.has(id))) throw new LineupInputError("Goalies can only be moved to Out.")
    }
  }
  return slots
}

function cleanNotes(value: unknown): string {
  if (value === undefined || value === null) return ""
  if (typeof value !== "string") throw new LineupInputError("Coach's notes need to be text.")
  if (value.length > MAX_NOTES) throw new LineupInputError(`Coach's notes are too long (up to ${MAX_NOTES} characters).`)
  return value
}

function cleanShareNotes(value: unknown): boolean {
  if (typeof value !== "boolean") throw new LineupInputError("Could not read whether to include coach's notes on the share link.")
  return value
}

// Three stars: [1st, 2nd, 3rd], each a player id on this team or null. No duplicates.
async function cleanStars(value: unknown, teamId: string): Promise<(string | null)[]> {
  if (!Array.isArray(value) || value.length > 3) throw new LineupInputError("Could not read the three stars.")
  const stars: (string | null)[] = [null, null, null]
  const seen = new Set<string>()
  value.forEach((id, i) => {
    if (id === null || id === "") return
    if (typeof id !== "string" || !isUuid(id)) throw new LineupInputError("A star player was not found.")
    if (seen.has(id)) throw new LineupInputError("A player can only be one of the three stars.")
    seen.add(id)
    stars[i] = id
  })
  if (seen.size) {
    const found = await getPool().query(`SELECT id FROM players WHERE id = ANY($1::uuid[]) AND team_id = $2`, [[...seen], teamId])
    if (found.rowCount !== seen.size) throw new LineupInputError("A star player was not found.")
  }
  return stars
}

function parseStars(value: unknown): (string | null)[] {
  const list = Array.isArray(value) ? value : []
  return [0, 1, 2].map((i) => (typeof list[i] === "string" && isUuid(list[i]) ? String(list[i]) : null))
}

function cleanTitle(value: unknown): string {
  if (value === undefined || value === null) return ""
  if (typeof value !== "string") throw new LineupInputError("The lineup name needs to be text.")
  const title = value.trim()
  if (title.length > MAX_TITLE) throw new LineupInputError("The lineup name is too long.")
  return title
}

function cleanNumber(value: unknown): number {
  const number = typeof value === "number" ? value : Number(String(value ?? "").trim())
  if (!Number.isInteger(number) || number < 0 || number > 99) throw new LineupInputError("Use a jersey number from 0 to 99.")
  return number
}

function cleanOptionalNumber(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null
  return cleanNumber(value)
}

function cleanPosition(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null
  if (typeof value !== "string" || !POSITION_RE.test(value.trim().toUpperCase())) {
    throw new LineupInputError("Position needs to be F, D, or G.")
  }
  return value.trim().toUpperCase()
}

function cleanPreferred(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null
  if (typeof value !== "string") throw new LineupInputError("Preferred positions: use C, W, D, G, or F, like C/W.")
  const codes = value.toUpperCase().split(/[^A-Z]+/).filter(Boolean)
  if (!codes.length) return null
  if (codes.some((code) => !["C", "W", "D", "G", "F", "LW", "RW", "LD", "RD"].includes(code)) || codes.length > 3) {
    throw new LineupInputError("Preferred positions: use C, W, D, G, or F, like C/W.")
  }
  return codes.join("/")
}

function asObject(value: unknown, message: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new LineupInputError(message)
  return value as Record<string, unknown>
}

function parseSlots(value: unknown): Slots {
  const slots = emptySlots()
  if (!value || typeof value !== "object" || Array.isArray(value)) return slots
  const body = value as Record<string, unknown>
  for (const position of POSITIONS) {
    const list = body[position]
    if (Array.isArray(list)) slots[position] = list.filter((id): id is string => typeof id === "string" && isUuid(id))
  }
  return slots
}

function toPlayer(row: Record<string, unknown>): Player {
  return {
    id: String(row.id),
    number: Number(row.number),
    firstName: String(row.first_name ?? ""),
    lastInitial: String(row.last_initial ?? ""),
    goalie: Boolean(row.goalie),
    active: Boolean(row.active),
    preferred: String(row.preferred_positions ?? ""),
    practiceNumber: row.practice_number == null ? null : Number(row.practice_number),
    position: String(row.position ?? ""),
  }
}

function toLineup(row: Record<string, unknown>): Lineup {
  return {
    id: String(row.id),
    teamId: String(row.team_id ?? "stars"),
    title: String(row.title ?? ""),
    slots: parseSlots(row.slots),
    shareToken: row.share_token ? String(row.share_token) : null,
    shareNotes: row.share_notes === true,
    notes: String(row.notes ?? ""),
    stars: parseStars(row.stars),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  }
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString()
  const date = new Date(String(value))
  return Number.isNaN(date.getTime()) ? "" : date.toISOString()
}
