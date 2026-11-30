import { addPlayer, listPlayers, LineupInputError, type Player } from "./lineups.js"
import { MAX_IMPORT, importSummary, sanitizePlayer } from "./roster-parse.js"

export { MAX_IMPORT, parseRosterText, sanitizePlayer, splitDisplayName, splitDelimited, importSummary } from "./roster-parse.js"
export type { ImportPlayer, ParseResult } from "./roster-parse.js"

export interface ImportResult {
  added: number
  skipped: number
  alreadyOnRoster: number
  numberTaken: number
  invalid: number
  players: Player[]
  message: string
}

export async function importPlayers(teamId: string, input: unknown): Promise<ImportResult> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new LineupInputError("Could not read that import.")
  }
  const raw = (input as { players?: unknown }).players
  if (!Array.isArray(raw)) throw new LineupInputError("Could not read that import.")
  if (raw.length > MAX_IMPORT) throw new LineupInputError(`Import up to ${MAX_IMPORT} players at a time.`)

  const existing = await listPlayers(teamId)
  const keys = new Set(existing.map((player) => `${player.firstName.toLowerCase()}|${player.lastInitial.toUpperCase()}`))
  const usedNumbers = new Set(existing.map((player) => player.number))
  const result: ImportResult = {
    added: 0,
    skipped: 0,
    alreadyOnRoster: 0,
    numberTaken: 0,
    invalid: 0,
    players: [],
    message: "",
  }

  for (const row of raw) {
    const player = sanitizePlayer(row)
    if (!player) {
      result.invalid += 1
      result.skipped += 1
      continue
    }
    const key = `${player.firstName.toLowerCase()}|${player.lastInitial.toUpperCase()}`
    if (keys.has(key)) {
      result.alreadyOnRoster += 1
      result.skipped += 1
      continue
    }
    let number = player.number
    if (number != null && usedNumbers.has(number)) {
      result.numberTaken += 1
      result.skipped += 1
      continue
    }
    if (number == null) {
      number = nextNumber(usedNumbers)
      if (number == null) {
        result.invalid += 1
        result.skipped += 1
        continue
      }
    }
    try {
      const created = await addPlayer(teamId, {
        firstName: player.firstName,
        lastInitial: player.lastInitial,
        number,
        position: player.position || "",
        goalie: player.position === "G",
      })
      keys.add(key)
      usedNumbers.add(created.number)
      result.players.push(created)
      result.added += 1
    } catch (error) {
      if (error instanceof LineupInputError && /already on the roster/i.test(error.message)) {
        result.numberTaken += 1
      } else if (error instanceof LineupInputError) {
        result.invalid += 1
      } else {
        throw error
      }
      result.skipped += 1
    }
  }
  result.message = importSummary(result)
  return result
}

function nextNumber(used: Set<number>): number | null {
  for (let n = 1; n <= 99; n += 1) if (!used.has(n)) return n
  if (!used.has(0)) return 0
  return null
}
