// Stars house-league results kept in git.
// The league-wide skater, goalie, and standings snapshot stays in league_stats
// (key u11_house_2026-27) and is not modified here. U11 Select is a different key.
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
const TIME_ZONE = "America/Toronto"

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

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function clockLabel(clock: string | null): string {
  if (!clock) return "time not recorded"
  const match = clock.match(/^0*(\d+):(\d{2})$/)
  if (!match) return clock
  return `${Number(match[1])}:${match[2]}`
}

function periodLabel(period: number): string {
  if (period === 1) return "1st"
  if (period === 2) return "2nd"
  if (period === 3) return "3rd"
  return String(period)
}

function formatWhen(iso: string): string {
  const date = new Date(iso)
  const part = (options: Intl.DateTimeFormatOptions) => date.toLocaleString("en-US", { timeZone: TIME_ZONE, ...options })
  return `${part({ weekday: "short" })} ${part({ month: "short" })} ${part({ day: "numeric" })}, ${part({ hour: "numeric", minute: "2-digit" })} ET`
}

function formatUpcoming(game: HouseUpcoming): string {
  const date = new Date(`${game.date}T${game.time}:00-05:00`)
  const part = (options: Intl.DateTimeFormatOptions) => date.toLocaleString("en-US", { timeZone: TIME_ZONE, ...options })
  return `${part({ weekday: "short" })} ${part({ month: "short" })} ${part({ day: "numeric" })}, ${part({ hour: "numeric", minute: "2-digit" })} ET`
}

function jerseyFor(data: HouseLog, name: string): number | null {
  const row = data.jerseys.find((jersey) => jersey.name === name)
  return row ? row.number : null
}

function playerLabel(data: HouseLog, name: string): string {
  const number = jerseyFor(data, name)
  return number === null ? name : `${name} #${number}`
}

function record(row: HouseStanding): string {
  return `${row.w}–${row.l}–${row.t}`
}

function goalsCell(value: number | null): string {
  return value === null ? "—" : String(value)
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

export function renderHouseGameLog(data: HouseLog = log): string {
  const audit = houseLogAudit(data)
  if (audit.errors.length) {
    return `<section class="block" id="house-log" aria-labelledby="h-results">
      <div class="block-head">
        <h2 id="h-results">Stars playoff log</h2>
        <p class="legend">Playoff log withheld until the game file is consistent.</p>
      </div>
      <ul class="log-list">
        ${audit.errors.map((error) => `<li>${esc(error)}</li>`).join("\n")}
      </ul>
    </section>`
  }

  const games = data.games
    .map((game) => {
      const goals = game.goals
        .map((goal) => {
          const who =
            goal.scorer !== null
              ? esc(playerLabel(data, goal.scorer))
              : goal.team === data.team
                ? "scorer not confirmed"
                : "scorer not recorded"
          const marks = goal.marks.length ? ` · ${goal.marks.map((mark) => esc(mark)).join(" · ")}` : ""
          const assists = goal.assists === null ? "assists unknown" : goal.assists.length ? esc(goal.assists.join(", ")) : "unassisted"
          return `<li class="log-goal" data-team="${esc(goal.team)}" data-period="${goal.period}" data-clock="${esc(goal.clock)}" data-scorer="${esc(goal.scorer ?? "")}">${periodLabel(goal.period)} ${esc(clockLabel(goal.clock))} · ${esc(goal.team)} · ${who}${marks} · ${assists}</li>`
        })
        .join("\n")
      const unmatchedRows = game.unmatched_scorers
      const unmatched = unmatchedRows.map((row) => esc(playerLabel(data, row.name))).join(", ")
      const unmatchedLine = unmatchedRows.length
        ? `<p class="log-kicker" id="unmatched-scorers">${
            unmatchedRows.every((row) => row.goals === 1) ? "One goal each, clock not matched" : "Clock not matched"
          }: ${unmatched}.</p>`
        : ""
      const penalties = game.penalties
        .map(
          (penalty) =>
            `<li class="log-pen" data-player="${esc(penalty.player ?? "")}">${periodLabel(penalty.period)} ${esc(clockLabel(penalty.clock))} · ${esc(penalty.team)} · ${esc(penalty.infraction)} · ${penalty.minutes} min · ${penalty.player ? esc(playerLabel(data, penalty.player)) : "player unknown"}</li>`
        )
        .join("\n")
      const minutes = game.penalties.reduce((total, penalty) => total + penalty.minutes, 0)
      const takers = game.penalties.every((penalty) => penalty.player === null) ? ", players unknown" : ""
      const penaltyLine =
        game.penalties.length === 0
          ? "Penalties not recorded."
          : `${minutes} penalty minutes on this game${takers}.`
      const goalie = game.goalie ? esc(playerLabel(data, game.goalie)) : "Goalie unknown"
      const shots = game.shots === null ? "Shots not recorded" : `${game.shots} shots`
      return `<article class="log-game" data-game="${esc(game.id)}">
        <h3 class="log-h">${esc(formatWhen(game.starts_at))} · ${esc(game.id)}</h3>
        <p class="log-kicker">Playoff · ${esc(game.away)} ${game.away_goals} @ ${esc(game.home)} ${game.home_goals} · ${esc(game.venue)}</p>
        <p class="log-kicker">Periods: ${esc(game.home)} ${game.periods.home.join("–")}, ${esc(game.away)} ${game.periods.away.join("–")}. ${esc(game.clock)}.</p>
        <ul class="log-list">${goals}</ul>
        ${unmatchedLine}
        <ul class="log-list">${penalties}</ul>
        <p class="log-kicker">${penaltyLine} ${goalie}. ${shots}.</p>
        <p class="log-kicker">Fill in later on this game: assists on each goal (null means unknown), the scorer on each unconfirmed goal, the player on each penalty, and the goalie. File: lib/u11-house-2026-27.ts.</p>
        <p class="log-kicker"><a href="${esc(game.sources.league)}" rel="noreferrer">League game page</a> · <a href="${esc(game.sources.gamesheet)}" rel="noreferrer">GameSheet</a></p>
      </article>`
    })
    .join("\n")

  const skaterRows = playoffSkaterTotals(data)
    .map((skater) => {
      const assists = skater.a === null ? "—" : String(skater.a)
      const points = skater.pts === null ? "—" : String(skater.pts)
      return `<tr data-name="${esc(skater.name)}">
        <td>${esc(playerLabel(data, skater.name))}</td>
        <td>${skater.gp}</td>
        <td class="log-g">${skater.g}</td>
        <td class="log-a">${assists}</td>
        <td class="log-pts">${points}</td>
      </tr>`
    })
    .join("\n")

  const standings = data.playoff_standings
    .map(
      (row, index) => `<tr data-team="${esc(row.team)}">
        <td>${index + 1}</td>
        <td>${esc(row.team)}</td>
        <td>${row.gp}</td>
        <td>${record(row)}</td>
        <td>${row.pts}</td>
        <td>${goalsCell(row.gf)}</td>
        <td>${goalsCell(row.ga)}</td>
      </tr>`
    )
    .join("\n")

  const upcoming = data.upcoming
    .map(
      (game) =>
        `<li data-date="${esc(game.date)}" data-ha="${esc(game.ha)}" data-opponent="${esc(game.opponent)}">${esc(formatUpcoming(game))} ${esc(game.ha)} ${esc(game.opponent)}</li>`
    )
    .join("\n")

  return `<section class="block" id="house-log" aria-labelledby="h-results">
    <div class="block-head">
      <h2 id="h-results">Stars playoff log</h2>
      <p class="legend">Round robin results for the Stars. The league snapshot above keeps its own totals. Regular-season games are not in this log.</p>
    </div>
    ${games}
    <h3 class="log-h">Stars playoff scoring</h3>
    <p class="legend">Goals from this playoff log. A dash means assists are still unknown, so points are unknown too. Regular-season totals stay in the league snapshot.</p>
    <div class="log-scroll">
      <table class="log-table" id="playoff-skaters">
        <thead>
          <tr><th>Player</th><th>GP</th><th>G</th><th>A</th><th>PTS</th></tr>
        </thead>
        <tbody>
          ${skaterRows}
        </tbody>
      </table>
    </div>
    <h3 class="log-h">Playoff standings</h3>
    <p class="legend">Order is the verified league order. Points use the regular-season rule, ${data.points_for_a_win} for a win and ${data.points_for_a_tie} for a tie. A dash means the score is not in this log.</p>
    <div class="log-scroll">
      <table class="log-table" id="playoff-standings">
        <thead>
          <tr><th>Rank</th><th>Team</th><th>GP</th><th>W–L–T</th><th>PTS</th><th>GF</th><th>GA</th></tr>
        </thead>
        <tbody>
          ${standings}
        </tbody>
      </table>
    </div>
    <h3 class="log-h">Upcoming, 6:00 PM ET</h3>
    <ul class="log-list" id="playoff-upcoming">${upcoming}</ul>
  </section>`
}
