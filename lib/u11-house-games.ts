// Stars house-league results kept in git.
// The league-wide skater, goalie, and standings snapshot stays in league_stats
// (key u11_house_2026-27). The House stats page adds these playoff results to
// that snapshot so the existing tables show one season total. U11 Select is a
// different key and is not combined here.
//
// Public names are first name plus one last initial ("Will B.").
// Opponent players are jersey numbers ("#4").
// assists: null means unknown. An array means the helpers are known (empty = unassisted).
// shots: null means not recorded.
// goalie / penalty player / goal scorer / goal clock: null means unknown.
// An empty penalty list means the penalties were not recorded, not that the game had none.
// Goal times are stored as printed. They rank who scored first only when the game clock says time remaining.

import { houseLogData } from "./u11-house-2026-27.js"

const PUBLIC_NAME = /^[A-Z][a-z]+ [A-Z]\.$/
const JERSEY = /^#\d{1,2}$/
const CLOCK = /^\d{2}:\d{2}$/
const MARKS = new Set(["game-winning", "shorthanded", "power-play"])

export interface HouseGoal {
  team: string
  period: number
  clock: string | null
  scorer: string | null
  assists: string[] | null
  marks: string[]
}

export interface HousePenalty {
  team: string
  period: number
  clock: string
  infraction: string
  minutes: number
  player: string | null
}

export interface HouseGame {
  id: string
  phase: string
  starts_at: string
  venue: string
  home: string
  away: string
  home_goals: number
  away_goals: number
  periods: { home: number[]; away: number[] }
  clock: string
  goalie: string | null
  shots: number | null
  sources: { league: string; gamesheet: string }
  goals: HouseGoal[]
  unmatched_scorers: { team: string; name: string; goals: number }[]
  penalties: HousePenalty[]
}

export interface HouseStanding {
  team: string
  gp: number
  w: number
  l: number
  t: number
  pts: number
  gf: number | null
  ga: number | null
}

export interface HouseUpcoming {
  date: string
  time: string
  ha: "@" | "vs"
  opponent: string
}

export interface HouseLog {
  season: string
  team: string
  points_for_a_win: number
  points_for_a_tie: number
  regular_season_games: HouseGame[]
  jerseys: { name: string; number: number }[]
  playoff_standings: HouseStanding[]
  games: HouseGame[]
  upcoming: HouseUpcoming[]
}

export interface HouseAudit {
  errors: string[]
  gaps: string[]
}

const log = houseLogData as HouseLog

export function houseLog(): HouseLog {
  return log
}

export function houseLogAudit(data: HouseLog = log): HouseAudit {
  const errors: string[] = []
  const gaps: string[] = []
  const focus = data.team

  if (!Array.isArray(data.regular_season_games) || data.regular_season_games.length === 0) {
    gaps.push(
      "No regular-season game-by-game log is in the repo, so player totals cannot be checked against games and the 12 GP, 10-2-0 record cannot be checked for duplicate or missing games."
    )
    gaps.push(
      "Regular-season goals against are not stored in the repo. GameSheet has 61 and the league site has 60, both with 104 goals for. This repo supports neither figure."
    )
  }

  const numbers = new Map<number, string>()
  for (const jersey of data.jerseys || []) {
    if (!PUBLIC_NAME.test(jersey.name)) errors.push(`Jersey name must be first name and one initial: ${jersey.name}`)
    if (!Number.isInteger(jersey.number) || jersey.number < 0 || jersey.number > 99) {
      errors.push(`Jersey number out of range for ${jersey.name}`)
    }
    const prior = numbers.get(jersey.number)
    if (prior) errors.push(`Jersey ${jersey.number} is listed for ${prior} and ${jersey.name}`)
    numbers.set(jersey.number, jersey.name)
  }

  const ids = new Set<string>()
  const games = [...(data.regular_season_games || []), ...(data.games || [])]
  for (const game of games) checkGame(game, focus, errors)
  for (const game of data.games || []) {
    if (ids.has(game.id)) errors.push(`Duplicate game ${game.id}`)
    ids.add(game.id)
    if (game.phase !== "playoff") errors.push(`${game.id} is in the playoff list with phase ${game.phase}`)
  }
  for (const game of data.regular_season_games || []) {
    if (ids.has(game.id)) errors.push(`Duplicate game ${game.id}`)
    ids.add(game.id)
    if (game.phase === "playoff") errors.push(`${game.id} is a playoff game in the regular-season list`)
  }

  const played = new Map<string, { gp: number; w: number; l: number; t: number; gf: number; ga: number }>()
  for (const game of data.games || []) {
    for (const side of [game.home, game.away]) {
      const row = played.get(side) || { gp: 0, w: 0, l: 0, t: 0, gf: 0, ga: 0 }
      const gf = side === game.home ? game.home_goals : game.away_goals
      const ga = side === game.home ? game.away_goals : game.home_goals
      row.gp += 1
      row.gf += gf
      row.ga += ga
      if (gf > ga) row.w += 1
      else if (gf < ga) row.l += 1
      else row.t += 1
      played.set(side, row)
    }
  }

  const seenTeams = new Set<string>()
  for (const row of data.playoff_standings || []) {
    if (seenTeams.has(row.team)) errors.push(`Duplicate playoff standing for ${row.team}`)
    seenTeams.add(row.team)
    const expectedPts = row.w * data.points_for_a_win + row.t * data.points_for_a_tie
    if (row.pts !== expectedPts) errors.push(`${row.team} playoff points are ${row.pts}, expected ${expectedPts}`)
    if (row.gp !== row.w + row.l + row.t) errors.push(`${row.team} playoff GP does not match W-L-T`)
    const fromGames = played.get(row.team)
    if (fromGames) {
      if (row.gf === null || row.ga === null) {
        errors.push(`${row.team} playoff goals do not match the games in this log`)
      } else {
        const extraGp = row.gp - fromGames.gp
        const extraW = row.w - fromGames.w
        const extraL = row.l - fromGames.l
        const extraT = row.t - fromGames.t
        const extraGf = row.gf - fromGames.gf
        const extraGa = row.ga - fromGames.ga
        const recordCovered =
          extraGp >= 0 && extraW >= 0 && extraL >= 0 && extraT >= 0 && extraGp === extraW + extraL + extraT
        const goalsCovered = extraGf >= 0 && extraGa >= 0 && (extraGp > 0 || (extraGf === 0 && extraGa === 0))
        if (!recordCovered || !goalsCovered) {
          errors.push(`${row.team} playoff record does not match the games in this log`)
        } else if (extraGp > 0) {
          gaps.push(
            `${row.team} playoff standings include ${extraGp} ${extraGp === 1 ? "game" : "games"} (${extraW}-${extraL}-${extraT}, ${extraGf} goals for, ${extraGa} against) with no box score in the repo.`
          )
        }
      }
    } else if (row.gp > 0 && (row.gf === null || row.ga === null)) {
      gaps.push(`${row.team} are ${row.w}-${row.l}-${row.t} in the playoff standings and the score of that game is not in the repo.`)
    } else if (row.gp > 0) {
      gaps.push(`${row.team} playoff result ${row.gf}-${row.ga} is recorded from the verified standings and has no box score in the repo.`)
    }
  }

  for (const team of played.keys()) {
    if (!seenTeams.has(team)) errors.push(`${team} has playoff games and no standing`)
  }

  const upcomingKeys = new Set<string>()
  for (const game of data.upcoming || []) {
    const key = `${game.date}|${game.ha}|${game.opponent}`
    if (upcomingKeys.has(key)) errors.push(`Duplicate upcoming game ${key}`)
    upcomingKeys.add(key)
    if (game.ha !== "@" && game.ha !== "vs") errors.push(`Upcoming ${key} needs @ or vs`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(game.date)) errors.push(`Upcoming date ${game.date}`)
    if (game.time !== "18:00") errors.push(`Upcoming ${key} is not 6:00 PM`)
  }

  for (const game of data.games || []) {
    const open = game.goals.filter((goal) => goal.team === focus && goal.scorer === null)
    if (open.length) {
      const who = game.unmatched_scorers
        .filter((row) => row.team === focus)
        .map((row) => `${row.name} (${row.goals})`)
        .join(", ")
      gaps.push(
        `${game.id} has ${open.length} ${focus} goals with no scorer (${open.map((goal) => `${goal.clock} period ${goal.period}`).join(", ")}). Assignment unknown: ${who}.`
      )
    }
    const unknownAssists = game.goals.filter((goal) => goal.assists === null).length
    if (unknownAssists) {
      gaps.push(
        `${game.id} assists are unknown on ${unknownAssists} ${unknownAssists === 1 ? "goal" : "goals"}. Fill goals[].assists in later; null means unknown, not zero.`
      )
    }
    const noClock = game.goals.filter((goal) => goal.clock === null)
    if (noClock.length) {
      const where = noClock.map((goal) => `${goal.team} period ${goal.period}`).join(", ")
      gaps.push(`${game.id} has ${noClock.length} goals with no clock (${where}).`)
    }
    if (game.goalie === null) gaps.push(`${game.id} goalie is unknown.`)
    if (game.penalties.length === 0) gaps.push(`${game.id} penalties are not recorded.`)
    if (game.penalties.some((penalty) => penalty.player === null)) {
      const mins = game.penalties.reduce((sum, penalty) => sum + penalty.minutes, 0)
      gaps.push(
        `${game.id} penalty takers are unknown (${game.penalties.length} penalties, ${mins} minutes). Those minutes are not added to a player.`
      )
    }
  }

  const missingNumbers = [
    ...new Set(
      (data.games || [])
        .flatMap((game) => game.unmatched_scorers.map((row) => row.name))
        .filter((name) => !data.jerseys.some((jersey) => jersey.name === name))
    ),
  ]
  if (missingNumbers.length) {
    gaps.push(
      `No single sweater is stored for ${missingNumbers.join(", ")}. Shared initials and first names that are not already public are omitted.`
    )
  }

  return { errors, gaps }
}

function checkGame(game: HouseGame, focus: string, errors: string[]): void {
  if (!game.id) errors.push("Game is missing an id")
  const homeSum = sum(game.periods?.home)
  const awaySum = sum(game.periods?.away)
  if (homeSum !== game.home_goals) errors.push(`${game.id} home period goals do not add up`)
  if (awaySum !== game.away_goals) errors.push(`${game.id} away period goals do not add up`)
  for (const side of ["home", "away"] as const) {
    const team = side === "home" ? game.home : game.away
    const buckets = game.periods[side]
    for (let period = 1; period <= buckets.length; period += 1) {
      const counted = game.goals.filter((goal) => goal.team === team && goal.period === period).length
      if (counted !== buckets[period - 1]) errors.push(`${game.id} ${team} period ${period} has ${counted} goals, expected ${buckets[period - 1]}`)
    }
  }
  const byTeam = new Map<string, number>()
  for (const goal of game.goals || []) {
    byTeam.set(goal.team, (byTeam.get(goal.team) || 0) + 1)
    if (goal.clock !== null && !CLOCK.test(goal.clock)) errors.push(`${game.id} clock ${goal.clock}`)
    if (![1, 2, 3].includes(goal.period)) errors.push(`${game.id} period ${goal.period}`)
    if (goal.scorer !== null && !playerRef(goal.scorer, goal.team, focus)) errors.push(`${game.id} scorer ${goal.scorer}`)
    if (goal.assists !== null) {
      if (!Array.isArray(goal.assists)) errors.push(`${game.id} assists must be null or a list of names`)
      else for (const name of goal.assists) if (!playerRef(name, goal.team, focus)) errors.push(`${game.id} assist ${name}`)
    }
    for (const mark of goal.marks || []) if (!MARKS.has(mark)) errors.push(`${game.id} mark ${mark}`)
  }
  if ((byTeam.get(game.home) || 0) !== game.home_goals) errors.push(`${game.id} home goal events do not match the score`)
  if ((byTeam.get(game.away) || 0) !== game.away_goals) errors.push(`${game.id} away goal events do not match the score`)

  const unmatched = new Map<string, number>()
  for (const row of game.unmatched_scorers || []) {
    if (row.team !== focus) errors.push(`${game.id} unmatched scorers are only recorded for ${focus}`)
    if (!PUBLIC_NAME.test(row.name)) errors.push(`${game.id} unmatched scorer ${row.name}`)
    if (!Number.isInteger(row.goals) || row.goals < 1) errors.push(`${game.id} unmatched goals for ${row.name}`)
    unmatched.set(row.team, (unmatched.get(row.team) || 0) + row.goals)
  }
  const open = (game.goals || []).filter((goal) => goal.team === focus && goal.scorer === null).length
  if ((unmatched.get(focus) || 0) !== open) {
    errors.push(`${game.id} has ${open} ${focus} goals without a scorer and ${unmatched.get(focus) || 0} unmatched goals`)
  }

  for (const penalty of game.penalties || []) {
    if (!CLOCK.test(penalty.clock)) errors.push(`${game.id} penalty clock ${penalty.clock}`)
    if (![1, 2, 3].includes(penalty.period)) errors.push(`${game.id} penalty period`)
    if (!Number.isInteger(penalty.minutes) || penalty.minutes < 0) errors.push(`${game.id} penalty minutes`)
    if (penalty.player !== null && !playerRef(penalty.player, penalty.team, focus)) errors.push(`${game.id} penalty player ${penalty.player}`)
  }
  if (game.goalie !== null && !PUBLIC_NAME.test(game.goalie)) errors.push(`${game.id} goalie ${game.goalie}`)
  if (game.shots !== null && (!Number.isInteger(game.shots) || game.shots < 0)) errors.push(`${game.id} shots`)
}

function playerRef(name: string, team: string, focus: string): boolean {
  return team === focus ? PUBLIC_NAME.test(name) : JERSEY.test(name)
}

function sum(values: number[] | undefined): number {
  return (values || []).reduce((total, value) => total + value, 0)
}

function jerseyFor(data: HouseLog, name: string): number | null {
  const row = data.jerseys.find((jersey) => jersey.name === name)
  return row ? row.number : null
}

export interface PlayoffSkaterTotal {
  name: string
  number: number | null
  gp: number
  g: number
  a: number | null
  pts: number | null
}

function clockSeconds(clock: string | null): number {
  if (!clock) return -1
  const match = clock.match(/^(\d+):(\d{2})$/)
  if (!match) return 0
  return Number(match[1]) * 60 + Number(match[2])
}

export interface HouseSeasonSkater {
  rank: number
  number: number | null
  first_name: string
  team: string
  GP: number
  G: number
  A: number
  PTS: number
  PIM: number
  PPG: number
  SHG: number
  GWG: number
}

export interface HouseSeasonGoalie {
  number: number | null
  first_name: string
  team: string
  GP: number
  GA: number
  GAA: number
  W: number
  L: number
  T: number
  SO: number
}

export interface HouseSeasonStanding {
  team: string
  GP: number
  W: number
  L: number
  T: number
  PTS: number
  GF: number
  GA: number
}

export interface HouseSeasonPayload {
  focus_team?: string
  skaters: HouseSeasonSkater[]
  team_skaters?: HouseSeasonSkater[]
  goalies: HouseSeasonGoalie[]
  standings: HouseSeasonStanding[]
  source?: string
  pulled_at?: string
}

interface PlayoffSkaterDelta {
  name: string
  number: number | null
  gp: number
  g: number
  a: number
  pim: number
  ppg: number
  shg: number
  gwg: number
}

interface PlayoffGoalieDelta {
  name: string
  gp: number
  ga: number
  w: number
  l: number
  t: number
  so: number
}

function publicFirst(name: string): string {
  return name.trim().split(/\s+/)[0] || ""
}

function publicInitial(name: string): string | null {
  const match = name.trim().match(/^[A-Z][a-z]+ ([A-Z])\.$/)
  return match ? match[1] ?? null : null
}

function firstNameCounts(names: string[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const name of names) {
    const first = publicFirst(name)
    counts.set(first, (counts.get(first) || 0) + 1)
  }
  return counts
}

function jerseyNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null
  const n = typeof value === "number" ? value : Number(value)
  return Number.isInteger(n) ? n : null
}

function findNamedRow<T extends { first_name: string; team: string; number: number | null }>(
  rows: T[],
  team: string,
  name: string,
  number: number | null,
  playoffFirstCounts: Map<string, number>
): T | undefined {
  const teamRows = rows.filter((row) => row.team === team)
  const wanted = jerseyNumber(number)
  if (wanted !== null) {
    const byNumber = teamRows.filter((row) => jerseyNumber(row.number) === wanted)
    if (byNumber.length === 1) return byNumber[0]
  }
  const exact = teamRows.filter((row) => row.first_name === name)
  if (exact.length === 1) return exact[0]

  const first = publicFirst(name)
  const initial = publicInitial(name)
  const snapshotFirstCounts = firstNameCounts(teamRows.map((row) => row.first_name))
  const candidates = teamRows.filter((row) => {
    if (publicFirst(row.first_name) !== first) return false
    const rowInitial = publicInitial(row.first_name)
    if (rowInitial && initial) return rowInitial === initial
    if (rowInitial && !initial) return false
    return (snapshotFirstCounts.get(first) || 0) === 1 && (playoffFirstCounts.get(first) || 0) === 1
  })
  if (candidates.length === 1) return candidates[0]
  return undefined
}

function playoffGames(data: HouseLog): HouseGame[] {
  return (data.games || []).filter((game) => game.phase === "playoff")
}

// Known playoff goals, assists, penalties, and box-score appearances.
// assists: null is unknown and is not counted as zero.
export function playoffSkaterDeltas(data: HouseLog = log): PlayoffSkaterDelta[] {
  const focus = data.team
  const rows = new Map<string, PlayoffSkaterDelta & { games: Set<string> }>()
  const touch = (name: string) => {
    let row = rows.get(name)
    if (!row) {
      row = {
        name,
        number: jerseyFor(data, name),
        gp: 0,
        g: 0,
        a: 0,
        pim: 0,
        ppg: 0,
        shg: 0,
        gwg: 0,
        games: new Set(),
      }
      rows.set(name, row)
    }
    return row
  }

  for (const game of playoffGames(data)) {
    for (const goal of game.goals) {
      if (goal.team !== focus) continue
      if (goal.scorer) {
        const row = touch(goal.scorer)
        row.g += 1
        row.games.add(game.id)
        if (goal.marks.includes("power-play")) row.ppg += 1
        if (goal.marks.includes("shorthanded")) row.shg += 1
        if (goal.marks.includes("game-winning")) row.gwg += 1
      }
      if (Array.isArray(goal.assists)) {
        for (const name of goal.assists) {
          const row = touch(name)
          row.a += 1
          row.games.add(game.id)
        }
      }
    }
    for (const scorer of game.unmatched_scorers) {
      if (scorer.team !== focus) continue
      const row = touch(scorer.name)
      row.g += scorer.goals
      row.games.add(game.id)
    }
    for (const penalty of game.penalties) {
      if (penalty.team !== focus || !penalty.player) continue
      const row = touch(penalty.player)
      row.pim += penalty.minutes
      row.games.add(game.id)
    }
  }

  return [...rows.values()].map(({ games, ...row }) => ({ ...row, gp: games.size }))
}

export function playoffGoalieDeltas(data: HouseLog = log): PlayoffGoalieDelta[] {
  const focus = data.team
  const rows = new Map<string, PlayoffGoalieDelta>()
  for (const game of playoffGames(data)) {
    if (!game.goalie) continue
    const row = rows.get(game.goalie) || { name: game.goalie, gp: 0, ga: 0, w: 0, l: 0, t: 0, so: 0 }
    const gf = game.home === focus ? game.home_goals : game.away_goals
    const ga = game.home === focus ? game.away_goals : game.home_goals
    row.gp += 1
    row.ga += ga
    if (gf > ga) row.w += 1
    else if (gf < ga) row.l += 1
    else row.t += 1
    if (ga === 0) row.so += 1
    rows.set(game.goalie, row)
  }
  return [...rows.values()]
}

function applySkaterDelta(row: HouseSeasonSkater, delta: PlayoffSkaterDelta): void {
  row.GP += delta.gp
  row.G += delta.g
  row.A += delta.a
  row.PTS = row.G + row.A
  row.PIM += delta.pim
  row.PPG += delta.ppg
  row.SHG += delta.shg
  row.GWG += delta.gwg
  if (row.number === null && delta.number !== null) row.number = delta.number
}

function newSkaterFromDelta(delta: PlayoffSkaterDelta, team: string): HouseSeasonSkater {
  return {
    rank: 0,
    number: delta.number,
    first_name: delta.name,
    team,
    GP: delta.gp,
    G: delta.g,
    A: delta.a,
    PTS: delta.g + delta.a,
    PIM: delta.pim,
    PPG: delta.ppg,
    SHG: delta.shg,
    GWG: delta.gwg,
  }
}

function rankSkaters(rows: HouseSeasonSkater[]): HouseSeasonSkater[] {
  const ranked = [...rows].sort(
    (left, right) =>
      right.PTS - left.PTS || right.G - left.G || right.A - left.A || left.first_name.localeCompare(right.first_name)
  )
  return ranked.map((row, index) => ({ ...row, rank: index + 1 }))
}

function mergeStandings(standings: HouseSeasonStanding[], data: HouseLog): HouseSeasonStanding[] {
  const rows = standings.map((row) => ({ ...row }))
  for (const playoff of data.playoff_standings || []) {
    const current = rows.find((row) => row.team === playoff.team)
    const gf = playoff.gf ?? 0
    const ga = playoff.ga ?? 0
    if (current) {
      current.GP += playoff.gp
      current.W += playoff.w
      current.L += playoff.l
      current.T += playoff.t
      current.PTS += playoff.pts
      current.GF += gf
      current.GA += ga
    } else {
      rows.push({
        team: playoff.team,
        GP: playoff.gp,
        W: playoff.w,
        L: playoff.l,
        T: playoff.t,
        PTS: playoff.pts,
        GF: gf,
        GA: ga,
      })
    }
  }
  return rows.sort(
    (left, right) =>
      right.PTS - left.PTS ||
      right.W - left.W ||
      right.GF - right.GA - (left.GF - left.GA) ||
      right.GF - left.GF ||
      left.team.localeCompare(right.team)
  )
}

function cloneSkater(row: HouseSeasonSkater): HouseSeasonSkater {
  return {
    ...row,
    number: jerseyNumber(row.number),
    first_name: String(row.first_name ?? ""),
    team: String(row.team ?? ""),
    GP: Number(row.GP) || 0,
    G: Number(row.G) || 0,
    A: Number(row.A) || 0,
    PTS: Number(row.PTS) || 0,
    PIM: Number(row.PIM) || 0,
    PPG: Number(row.PPG) || 0,
    SHG: Number(row.SHG) || 0,
    GWG: Number(row.GWG) || 0,
  }
}

function mergeSkaters(
  skaters: HouseSeasonSkater[],
  teamSkaters: HouseSeasonSkater[] | undefined,
  data: HouseLog
): { skaters: HouseSeasonSkater[]; team_skaters?: HouseSeasonSkater[] } {
  const focus = data.team
  const league = skaters.map(cloneSkater)
  const roster = Array.isArray(teamSkaters) ? teamSkaters.map(cloneSkater) : undefined
  const deltas = playoffSkaterDeltas(data)
  const playoffFirstCounts = firstNameCounts(deltas.map((delta) => delta.name))

  for (const delta of deltas) {
    const leagueRow = findNamedRow(league, focus, delta.name, delta.number, playoffFirstCounts)
    if (leagueRow) applySkaterDelta(leagueRow, delta)
    const rosterRow = roster ? findNamedRow(roster, focus, delta.name, delta.number, playoffFirstCounts) : undefined
    if (rosterRow) applySkaterDelta(rosterRow, delta)
    if (!leagueRow && rosterRow) league.push({ ...rosterRow })
    if (!leagueRow && !rosterRow) league.push(newSkaterFromDelta(delta, focus))
    if (roster && !rosterRow) roster.push(newSkaterFromDelta(delta, focus))
  }

  if (roster) {
    for (const row of roster) {
      if (!findNamedRow(league, focus, row.first_name, row.number, playoffFirstCounts)) league.push({ ...row })
    }
  }

  // Rank the full merged pool first so a Stars player who gains playoff points
  // can move into the top 40. Slice only after that ranking.
  return {
    skaters: rankSkaters(league).slice(0, 40),
    team_skaters: roster ? rankSkaters(roster) : undefined,
  }
}

function mergeGoalies(goalies: HouseSeasonGoalie[], data: HouseLog): HouseSeasonGoalie[] {
  const focus = data.team
  const rows = goalies.map((row) => ({ ...row }))
  for (const delta of playoffGoalieDeltas(data)) {
    const current = findNamedRow(rows, focus, delta.name, null, firstNameCounts([delta.name]))
    if (current) {
      current.GP += delta.gp
      current.GA += delta.ga
      current.W += delta.w
      current.L += delta.l
      current.T += delta.t
      current.SO += delta.so
      current.GAA = current.GP > 0 ? current.GA / current.GP : 0
    } else {
      rows.push({
        number: null,
        first_name: delta.name,
        team: focus,
        GP: delta.gp,
        GA: delta.ga,
        GAA: delta.gp > 0 ? delta.ga / delta.gp : 0,
        W: delta.w,
        L: delta.l,
        T: delta.t,
        SO: delta.so,
      })
    }
  }
  return rows.sort((left, right) => left.GAA - right.GAA || left.GA - right.GA)
}

export function combineHouseSeason<T extends HouseSeasonPayload>(payload: T, data: HouseLog = log): T {
  const mergedSkaters = mergeSkaters(payload.skaters || [], payload.team_skaters, data)
  return {
    ...payload,
    standings: mergeStandings(payload.standings || [], data),
    skaters: mergedSkaters.skaters,
    team_skaters: mergedSkaters.team_skaters ?? payload.team_skaters,
    goalies: mergeGoalies(payload.goalies || [], data),
  }
}

// Playoff goals and assists for the focus team, from the log only.
// While any goal still has assists: null, every A and PTS stays null so unknown is never shown as zero.
export function playoffSkaterTotals(data: HouseLog = log): PlayoffSkaterTotal[] {
  const focus = data.team
  const games = data.games.filter((game) => game.phase === "playoff")
  const assistsKnown = games.every((game) => game.goals.every((goal) => Array.isArray(goal.assists)))
  const rows = new Map<
    string,
    { g: number; a: number; games: Set<string>; period: number; clock: number; order: number }
  >()
  let order = 0
  const touch = (name: string) => {
    let row = rows.get(name)
    if (!row) {
      row = { g: 0, a: 0, games: new Set(), period: 99, clock: -1, order: order++ }
      rows.set(name, row)
    }
    return row
  }
  for (const game of games) {
    // Higher clock is earlier only on a time-remaining sheet. An unconfirmed clock stays as printed and does not rank scorers.
    const countdown = game.clock.toLowerCase().includes("time remaining")
    for (const goal of game.goals) {
      if (goal.team === focus && goal.scorer) {
        const row = touch(goal.scorer)
        row.g += 1
        row.games.add(game.id)
        if (goal.period < row.period) {
          row.period = goal.period
          row.clock = countdown ? clockSeconds(goal.clock) : -1
        } else if (goal.period === row.period && countdown) {
          const clock = clockSeconds(goal.clock)
          if (clock > row.clock) row.clock = clock
        }
      }
      if (assistsKnown) {
        for (const name of goal.assists || []) {
          const row = touch(name)
          row.a += 1
          row.games.add(game.id)
        }
      }
    }
    for (const scorer of game.unmatched_scorers) {
      if (scorer.team !== focus) continue
      const row = touch(scorer.name)
      row.g += scorer.goals
      row.games.add(game.id)
    }
  }
  return [...rows.entries()]
    .map(([name, row]) => {
      const a = assistsKnown ? row.a : null
      return {
        name,
        number: jerseyFor(data, name),
        gp: row.games.size,
        g: row.g,
        a,
        pts: a === null ? null : row.g + a,
      }
    })
    .sort((left, right) => {
      if (right.g !== left.g) return right.g - left.g
      const a = rows.get(left.name)!
      const b = rows.get(right.name)!
      if (a.period !== b.period) return a.period - b.period
      if (a.clock !== b.clock) return b.clock - a.clock
      return a.order - b.order
    })
}
