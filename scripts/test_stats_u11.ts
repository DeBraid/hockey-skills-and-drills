import assert from "node:assert/strict"
import fs from "node:fs"
import { JSDOM } from "jsdom"
import adminHandler from "../api/admin.js"
import {
  combineHouseSeason,
  houseLog,
  houseLogAudit,
  playoffGoalieDeltas,
  playoffSkaterDeltas,
  playoffSkaterTotals,
} from "../lib/u11-house-games.js"
import {
  handleStatsHub,
  handleU11SelectStats,
  handleU11Stats,
  renderStatsHubPage,
  renderU11StatsPage,
  U11_SELECT_CONFIG,
  type LeagueStatsRecord,
} from "../lib/stats-u11.js"

function openStats(html: string): JSDOM {
  return new JSDOM(html, {
    url: "https://hockey.derekbraid.com/stats/u11",
    runScripts: "dangerously",
    pretendToBeVisual: true,
  })
}

function focusedTeams(dom: JSDOM, selector: string): string[] {
  return [...dom.window.document.querySelectorAll(`${selector}.is-focus`)].map(
    (el) => el.getAttribute("data-team") || ""
  )
}

function assertFocusedTeam(dom: JSDOM, selector: string, team: string): void {
  const teams = focusedTeams(dom, selector)
  assert.ok(teams.length > 0, `expected ${selector} to highlight ${team}`)
  assert.ok(
    teams.every((value) => value === team),
    `expected every ${selector} highlight to be ${team}, got ${teams.join(", ")}`
  )
}

function contentOrder(html: string): string[] {
  const dom = new JSDOM(html)
  const main = dom.window.document.querySelector("main.sheet")
  assert.ok(main)
  const order = [...main.children].map((el) => {
    if (el.tagName === "NAV") return "nav"
    if (el.tagName === "HEADER") return "header"
    if (el.tagName === "FOOTER") return "footer"
    if (el.id) return el.id
    return el.getAttribute("aria-labelledby") || el.getAttribute("aria-label") || el.tagName.toLowerCase()
  })
  dom.window.close()
  return order
}

function standingsRow(dom: JSDOM, team: string): HTMLElement {
  const row = dom.window.document.querySelector(`.st-row[data-team="${team}"]`)
  assert.ok(row, `missing standings row for ${team}`)
  return row as HTMLElement
}

const SAMPLE: LeagueStatsRecord = {
  source: "GameSheet, Sample League 2026-27, U11",
  pulledAt: "2026-11-25T20:27:44.000Z",
  payload: {
    skaters: [
      { rank: 1, number: 91, first_name: "SkaterOne", team: "Stars", GP: 10, G: 18, A: 8, PTS: 26, PIM: 2, PPG: 1, SHG: 1, GWG: 1 },
      { rank: 2, number: 88, first_name: "SkaterTwo", team: "Mustangs", GP: 10, G: 10, A: 12, PTS: 22, PIM: 0, PPG: 0, SHG: 0, GWG: 0 },
      { rank: 3, number: 77, first_name: "SkaterThree", team: "Falcons", GP: 9, G: 0, A: 7, PTS: 7, PIM: 4, PPG: 0, SHG: 0, GWG: 0 },
    ],
    goalies: [
      { number: 30, first_name: "GoalieAlpha", team: "Stars", GP: 5, GA: 12, GAA: 2.4, W: 4, L: 1, T: 0, SO: 0 },
      { number: 31, first_name: "GoalieBeta", team: "Mustangs", GP: 5, GA: 19, GAA: 3.8, W: 3, L: 2, T: 0, SO: 0 },
    ],
    standings: [
      { team: "Stars", GP: 10, W: 8, L: 2, T: 0, PTS: 16, GF: 55, GA: 30 },
      { team: "Mustangs", GP: 10, W: 7, L: 2, T: 1, PTS: 15, GF: 42, GA: 31 },
      { team: "Falcons", GP: 10, W: 2, L: 7, T: 1, PTS: 5, GF: 21, GA: 48 },
    ],
  },
}

const SELECT_SAMPLE: LeagueStatsRecord = {
  source: "GameSheet, OMHA Exhibition Select 2026-27, U11",
  pulledAt: "2026-11-26T00:15:00.000Z",
  payload: {
    focus_team: "West Niagara Flying Aces U11",
    skaters: [
      { rank: 1, number: 16, first_name: "SkaterTop", team: "WSMHA U11 Select", GP: 4, G: 5, A: 2, PTS: 7, PIM: 2, PPG: 0, SHG: 0, GWG: 1 },
      { rank: 4, number: 93, first_name: "SkaterAce", team: "West Niagara Flying Aces U11", GP: 3, G: 4, A: 1, PTS: 5, PIM: 0, PPG: 0, SHG: 1, GWG: 1 },
    ],
    goalies: [],
    standings: [
      { team: "WSMHA U11 Select", GP: 4, W: 3, L: 1, T: 0, PTS: 6, GF: 22, GA: 7 },
      { team: "West Niagara Flying Aces U11", GP: 3, W: 1, L: 2, T: 0, PTS: 2, GF: 10, GA: 18 },
    ],
  },
}

async function main(): Promise<void> {
  process.env.ADMIN_EMAILS = "coach@example.com"
  delete process.env.AUTH_SECRET

  // Logged-out GET /stats/, /stats/u11 and /stats/u11-select via admin dispatch and direct handlers must return 404.
  for (const view of ["stats", "u11", "u11-select"]) {
    const loggedOutViaAdmin = await adminHandler.fetch(new Request(`https://hockey.derekbraid.com/api/admin?__admin=${view}`))
    assert.equal(loggedOutViaAdmin.status, 404)
    assert.equal(loggedOutViaAdmin.headers.get("x-robots-tag"), "noindex, nofollow")
  }

  const loggedOutDirect = await handleU11Stats(new Request("https://hockey.derekbraid.com/stats/u11"))
  assert.equal(loggedOutDirect.status, 404)

  const loggedOutSelectDirect = await handleU11SelectStats(new Request("https://hockey.derekbraid.com/stats/u11-select"))
  assert.equal(loggedOutSelectDirect.status, 404)

  const loggedOutHubDirect = await handleStatsHub(new Request("https://hockey.derekbraid.com/stats/"))
  assert.equal(loggedOutHubDirect.status, 404)

  // Non-admin user must receive 404 on both routes.
  const otherUser = {
    id: "00000000-0000-4000-8000-000000000002",
    name: "Other Coach",
    email: "other@example.com",
    image: "",
  }
  assert.equal((await handleU11Stats(new Request("https://hockey.derekbraid.com/stats/u11"), otherUser)).status, 404)
  assert.equal(
    (await handleU11SelectStats(new Request("https://hockey.derekbraid.com/stats/u11-select"), otherUser)).status,
    404
  )
  assert.equal((await handleStatsHub(new Request("https://hockey.derekbraid.com/stats/"), otherUser)).status, 404)

  // POST method must receive 404 even with an admin user.
  const adminUser = {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Derek",
    email: "coach@example.com",
    image: "",
  }
  assert.equal(
    (await handleU11Stats(new Request("https://hockey.derekbraid.com/stats/u11", { method: "POST" }), adminUser)).status,
    404
  )
  assert.equal(
    (await handleU11SelectStats(new Request("https://hockey.derekbraid.com/stats/u11-select", { method: "POST" }), adminUser))
      .status,
    404
  )
  assert.equal(
    (await handleStatsHub(new Request("https://hockey.derekbraid.com/stats/", { method: "POST" }), adminUser)).status,
    404
  )

  // Empty ADMIN_EMAILS denies everyone.
  process.env.ADMIN_EMAILS = ""
  assert.equal((await handleU11Stats(new Request("https://hockey.derekbraid.com/stats/u11"), adminUser)).status, 404)
  assert.equal(
    (await handleU11SelectStats(new Request("https://hockey.derekbraid.com/stats/u11-select"), adminUser)).status,
    404
  )
  assert.equal((await handleStatsHub(new Request("https://hockey.derekbraid.com/stats/"), adminUser)).status, 404)

  // Rendered HTML for House includes key sections, noindex meta, Toronto timestamp, and omits SV%.
  const html = renderU11StatsPage(SAMPLE)
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/)
  assert.match(html, /Standings &amp; Goal Balance/)
  assert.match(html, /Top 40 Skaters/)
  assert.match(html, /Goalies/)
  assert.match(html, /SkaterOne/)
  assert.match(html, /GoalieAlpha/)
  assert.match(html, /2\.40/)
  assert.match(html, /Nov 25, 2026/)
  assert.match(html, /3:27/)
  assert.doesNotMatch(html, /SV%/)
  assert.doesNotMatch(html, /\b\d+pp\b/)
  assert.doesNotMatch(html, /\b\d+sh\b/)
  assert.doesNotMatch(html, /\b\d+gw\b/)
  assert.doesNotMatch(html, /GWG|SHG|PPG/)
  assert.match(html, /Stars/)
  assert.match(html, /Mustangs/)
  assert.match(html, /Falcons/)
  assert.doesNotMatch(html, /\bSTA\b/)
  assert.doesNotMatch(html, /\bMUS\b/)
  assert.doesNotMatch(html, /\bFAL\b/)
  assert.match(html, /@media \(min-width: 700px\)/)
  assert.match(html, /body \{ font-size: 17px; \}/)
  assert.match(html, /Regular season and playoffs combined/)
  assert.doesNotMatch(html, /The playoff log below keeps its own totals/)
  assert.doesNotMatch(html, /The league snapshot above keeps its own totals/)
  assert.doesNotMatch(html, /id="house-log"/)
  assert.doesNotMatch(html, /id="playoff-skaters"/)
  assert.doesNotMatch(html, /id="playoff-standings"/)
  assert.doesNotMatch(html, /Stars playoff log/)
  assert.deepEqual(contentOrder(html), [
    "nav",
    "header",
    "h-standings",
    "h-skaters",
    "h-teams",
    "h-goalies",
    "Season summary",
    "footer",
  ])

  // Rendered HTML for Select includes West Niagara focus, empty goalies fallback, and noindex.
  const selectHtml = renderU11StatsPage(SELECT_SAMPLE, U11_SELECT_CONFIG)
  assert.match(selectHtml, /<meta name="robots" content="noindex, nofollow">/)
  assert.match(selectHtml, /U11 Select · West Niagara Flying Aces/)
  assert.match(selectHtml, /West Niagara Flying Aces U11/)
  assert.match(selectHtml, /SkaterAce/)
  assert.match(selectHtml, /No goalie stats loaded yet/)
  assert.match(selectHtml, /7 team-gp/)
  assert.doesNotMatch(selectHtml, /otp/i)
  assert.doesNotMatch(selectHtml, /playoff log/)
  assert.deepEqual(contentOrder(selectHtml), [
    "nav",
    "header",
    "h-standings",
    "h-skaters",
    "h-teams",
    "h-goalies",
    "Season summary",
    "footer",
  ])

  // Goalie numeric coercion, omitted jersey numbers, and optional team roster.
  const selectFilled: LeagueStatsRecord = {
    source: "GameSheet, OMHA Exhibition Select 2026-27, U11",
    pulledAt: "2026-11-26T00:27:00.000Z",
    payload: {
      focus_team: "West Niagara Flying Aces U11",
      skaters: [
        { rank: 1, number: 16, first_name: "SkaterTop", team: "WSMHA U11 Select", GP: 4, G: 5, A: 2, PTS: 7, PIM: 2, PPG: 0, SHG: 0, GWG: 1 },
        { rank: 24, number: null, first_name: "SkaterBlank", team: "Quinte West", GP: 1, G: 2, A: 1, PTS: 3, PIM: 0, PPG: 0, SHG: 0, GWG: 1 },
      ],
      team_skaters: [
        { rank: 4, number: 93, first_name: "SkaterAce", team: "West Niagara Flying Aces U11", GP: 3, G: 4, A: 1, PTS: 5, PIM: 0, PPG: 0, SHG: 1, GWG: 1 },
      ],
      goalies: [
        {
          number: 5,
          first_name: "GoalieAce",
          team: "West Niagara Flying Aces U11",
          GP: "1" as unknown as number,
          GA: "1" as unknown as number,
          GAA: "2.19" as unknown as number,
          W: "0" as unknown as number,
          L: "0" as unknown as number,
          T: "0" as unknown as number,
          SO: "0" as unknown as number,
        },
      ],
      standings: [
        { team: "WSMHA U11 Select", GP: 4, W: 3, L: 1, T: 0, PTS: 6, GF: 22, GA: 7 },
        { team: "West Niagara Flying Aces U11", GP: 3, W: 1, L: 2, T: 0, PTS: 2, GF: 10, GA: 18 },
      ],
    },
  }
  const filledHtml = renderU11StatsPage(selectFilled, U11_SELECT_CONFIG)
  assert.match(filledHtml, /GoalieAce/)
  assert.match(filledHtml, /2\.19/)
  assert.match(filledHtml, /SkaterBlank/)
  assert.doesNotMatch(filledHtml, /#null/)
  assert.match(filledHtml, /id="h-roster"/)
  assert.match(filledHtml, /SkaterAce/)
  assert.deepEqual(contentOrder(filledHtml), [
    "nav",
    "header",
    "h-standings",
    "h-skaters",
    "h-teams",
    "h-roster",
    "h-goalies",
    "Season summary",
    "footer",
  ])
  assert.doesNotMatch(filledHtml, /SV%/)
  assert.doesNotMatch(filledHtml, /otp/i)

  // Standings rows are buttons; default highlight is the focus team (Stars / West Niagara).
  assert.match(html, /cursor: pointer/)
  assert.match(html, /id="st-list"/)
  const houseDom = openStats(html)
  const starsRow = standingsRow(houseDom, "Stars")
  const mustangsRow = standingsRow(houseDom, "Mustangs")
  assert.equal(starsRow.getAttribute("role"), "button")
  assert.equal(starsRow.getAttribute("tabindex"), "0")
  assert.equal(starsRow.getAttribute("aria-pressed"), "true")
  assert.equal(mustangsRow.getAttribute("role"), "button")
  assert.equal(mustangsRow.getAttribute("tabindex"), "0")
  assert.equal(mustangsRow.getAttribute("aria-pressed"), "false")
  assert.deepEqual(focusedTeams(houseDom, ".st-row"), ["Stars"])
  assertFocusedTeam(houseDom, "#sk-list .sk-row", "Stars")
  assertFocusedTeam(houseDom, ".gl-row", "Stars")
  assert.deepEqual(focusedTeams(houseDom, ".sm-card"), ["Stars"])

  mustangsRow.click()
  assert.deepEqual(focusedTeams(houseDom, ".st-row"), ["Mustangs"])
  assert.deepEqual(focusedTeams(houseDom, "#sk-list .sk-row"), ["Mustangs"])
  assert.deepEqual(focusedTeams(houseDom, ".gl-row"), ["Mustangs"])
  assert.deepEqual(focusedTeams(houseDom, ".sm-card"), ["Mustangs"])
  assert.equal(starsRow.getAttribute("aria-pressed"), "false")
  assert.equal(mustangsRow.getAttribute("aria-pressed"), "true")

  // Filter and sort stay independent of the standings highlight.
  const mustangFilter = houseDom.window.document.querySelector('#team-filters button[data-filter="Mustangs"]') as HTMLButtonElement
  const allFilter = houseDom.window.document.querySelector('#team-filters button[data-filter="all"]') as HTMLButtonElement
  const goalsSort = houseDom.window.document.querySelector('#skater-sorts button[data-sort="g"]') as HTMLButtonElement
  const pointsSort = houseDom.window.document.querySelector('#skater-sorts button[data-sort="rank"]') as HTMLButtonElement
  assert.ok(mustangFilter && allFilter && goalsSort && pointsSort)
  mustangFilter.click()
  const visibleAfterFilter = [...houseDom.window.document.querySelectorAll("#sk-list .sk-row")].filter((el) => !(el as HTMLElement).hidden)
  assert.deepEqual(visibleAfterFilter.map((el) => el.getAttribute("data-team")), ["Mustangs"])
  assert.deepEqual(focusedTeams(houseDom, "#sk-list .sk-row"), ["Mustangs"])
  allFilter.click()
  goalsSort.click()
  assert.deepEqual(focusedTeams(houseDom, ".st-row"), ["Mustangs"])
  assert.deepEqual(focusedTeams(houseDom, "#sk-list .sk-row"), ["Mustangs"])
  pointsSort.click()

  // Clicking the highlighted row again resets to Stars.
  mustangsRow.click()
  assert.deepEqual(focusedTeams(houseDom, ".st-row"), ["Stars"])
  assertFocusedTeam(houseDom, "#sk-list .sk-row", "Stars")
  assertFocusedTeam(houseDom, ".gl-row", "Stars")
  assert.equal(starsRow.getAttribute("aria-pressed"), "true")
  assert.equal(mustangsRow.getAttribute("aria-pressed"), "false")

  // Enter and Space also switch the highlight.
  const falconsRow = standingsRow(houseDom, "Falcons")
  falconsRow.dispatchEvent(new houseDom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
  assert.deepEqual(focusedTeams(houseDom, ".st-row"), ["Falcons"])
  assert.deepEqual(focusedTeams(houseDom, "#sk-list .sk-row"), ["Falcons"])
  falconsRow.dispatchEvent(new houseDom.window.KeyboardEvent("keydown", { key: " ", bubbles: true }))
  assert.deepEqual(focusedTeams(houseDom, ".st-row"), ["Stars"])
  houseDom.window.close()

  const selectDom = openStats(selectHtml)
  const acesRow = standingsRow(selectDom, "West Niagara Flying Aces U11")
  const wsmhaRow = standingsRow(selectDom, "WSMHA U11 Select")
  assert.equal(acesRow.getAttribute("aria-pressed"), "true")
  assert.deepEqual(focusedTeams(selectDom, ".st-row"), ["West Niagara Flying Aces U11"])
  assert.deepEqual(focusedTeams(selectDom, "#sk-list .sk-row"), ["West Niagara Flying Aces U11"])
  wsmhaRow.click()
  assert.deepEqual(focusedTeams(selectDom, ".st-row"), ["WSMHA U11 Select"])
  assert.deepEqual(focusedTeams(selectDom, "#sk-list .sk-row"), ["WSMHA U11 Select"])
  wsmhaRow.click()
  assert.deepEqual(focusedTeams(selectDom, ".st-row"), ["West Niagara Flying Aces U11"])
  selectDom.window.close()

  // Authorized GET/HEAD /stats/ serves the hub with House and Select links. No database.
  process.env.ADMIN_EMAILS = "coach@example.com"
  const hubGet = await handleStatsHub(new Request("https://hockey.derekbraid.com/stats/"), adminUser)
  assert.equal(hubGet.status, 200)
  assert.equal(hubGet.headers.get("cache-control"), "private, no-store")
  assert.equal(hubGet.headers.get("x-robots-tag"), "noindex, nofollow")
  const hubHtml = await hubGet.text()
  const hubFromRender = renderStatsHubPage()
  assert.equal(hubHtml, hubFromRender)
  assert.match(hubHtml, /<meta name="robots" content="noindex, nofollow">/)
  assert.match(hubHtml, /<meta name="color-scheme" content="light dark">/)
  assert.match(hubHtml, /prefers-color-scheme: dark/)
  assert.match(hubHtml, /href="\/stats\/u11"/)
  assert.match(hubHtml, /href="\/stats\/u11-select"/)
  assert.match(hubHtml, />House</)
  assert.match(hubHtml, />U11 Stars</)
  assert.match(hubHtml, />Select</)
  assert.match(hubHtml, />U11 Flying Aces</)
  assert.match(html, /href="\/stats\/"/)
  assert.match(selectHtml, /href="\/stats\/"/)

  const hubHead = await handleStatsHub(new Request("https://hockey.derekbraid.com/stats/", { method: "HEAD" }), adminUser)
  assert.equal(hubHead.status, 200)
  assert.equal(await hubHead.text(), "")

  const hubViaAdmin = await adminHandler.fetch(new Request("https://hockey.derekbraid.com/api/admin?__admin=stats"))
  assert.equal(hubViaAdmin.status, 404)

  // House tables combine the regular-season snapshot with the playoff log. Select is unchanged.
  const audit = houseLogAudit()
  assert.deepEqual(audit.errors, [])
  assert.ok(audit.gaps.some((gap) => gap.includes("10-2-0")))
  assert.ok(audit.gaps.some((gap) => gap.includes("supports neither")))
  assert.ok(audit.gaps.some((gap) => gap.includes("61") && gap.includes("60")))
  assert.ok(audit.gaps.some((gap) => gap.includes("Spitfires")))
  assert.ok(audit.gaps.some((gap) => gap.includes("assists are unknown")))
  assert.ok(audit.gaps.some((gap) => gap.includes("Hurricanes") && gap.includes("no box score")))

  const combinedSample = combineHouseSeason(SAMPLE.payload)
  const starsCombined = combinedSample.standings.find((row) => row.team === "Stars")
  assert.ok(starsCombined)
  assert.equal(starsCombined.GP, 13)
  assert.equal(starsCombined.W, 11)
  assert.equal(starsCombined.L, 2)
  assert.equal(starsCombined.T, 0)
  assert.equal(starsCombined.PTS, 22)
  assert.equal(starsCombined.GF, 88)
  assert.equal(starsCombined.GA, 47)
  const mustangsCombined = combinedSample.standings.find((row) => row.team === "Mustangs")
  assert.ok(mustangsCombined)
  assert.equal(mustangsCombined.GP, 13)
  assert.equal(mustangsCombined.PTS, 21)
  assert.equal(mustangsCombined.GF, 60)
  assert.equal(mustangsCombined.GA, 38)
  assert.deepEqual(
    combinedSample.standings.map((row) => row.team),
    ["Stars", "Mustangs", "Falcons", "Lightning", "Hurricanes", "Top Guns", "Spitfires"]
  )

  const deltas = playoffSkaterDeltas()
  assert.equal(deltas.reduce((sum, row) => sum + row.g, 0), 33)
  assert.equal(deltas.find((row) => row.name === "Will B.")?.g, 9)
  assert.equal(deltas.find((row) => row.name === "Will B.")?.a, 3)
  assert.equal(deltas.find((row) => row.name === "Marek T.")?.g, 5)
  assert.equal(deltas.find((row) => row.name === "Elliott P.")?.a, 1)
  assert.equal(deltas.find((row) => row.name === "Elliott P.")?.g, 0)
  const goalieDelta = playoffGoalieDeltas()
  assert.deepEqual(goalieDelta, [{ name: "Kieran O.", gp: 3, ga: 17, w: 3, l: 0, t: 0, so: 0 }])

  const will = combinedSample.skaters.find((row) => row.first_name === "Will B." && row.team === "Stars")
  assert.ok(will)
  assert.equal(will.G, 9)
  assert.equal(will.A, 3)
  assert.equal(will.PTS, 12)
  const sampleLeader = combinedSample.skaters.find((row) => row.first_name === "SkaterOne")
  assert.ok(sampleLeader)
  assert.equal(sampleLeader.PTS, 26)
  const kieran = combinedSample.goalies.find((row) => row.first_name === "Kieran O.")
  assert.ok(kieran)
  assert.equal(kieran.GP, 3)
  assert.equal(kieran.GA, 17)
  assert.equal(kieran.W, 3)
  assert.equal(Number(kieran.GAA.toFixed(2)), 5.67)

  const namedSample = combineHouseSeason({
    ...SAMPLE.payload,
    skaters: [
      { rank: 1, number: 3, first_name: "Will B.", team: "Stars", GP: 10, G: 8, A: 4, PTS: 12, PIM: 2, PPG: 0, SHG: 0, GWG: 1 },
      { rank: 2, number: 88, first_name: "SkaterTwo", team: "Mustangs", GP: 10, G: 10, A: 12, PTS: 22, PIM: 0, PPG: 0, SHG: 0, GWG: 0 },
    ],
    team_skaters: [
      { rank: 1, number: 3, first_name: "Will", team: "Stars", GP: 10, G: 8, A: 4, PTS: 12, PIM: 2, PPG: 0, SHG: 0, GWG: 1 },
    ],
    goalies: [
      { number: 1, first_name: "Kieran", team: "Stars", GP: 5, GA: 12, GAA: 2.4, W: 4, L: 1, T: 0, SO: 0 },
    ],
  })
  const namedWill = namedSample.skaters.find((row) => row.team === "Stars" && row.number === 3)
  assert.ok(namedWill)
  assert.equal(namedWill.GP, 13)
  assert.equal(namedWill.G, 17)
  assert.equal(namedWill.A, 7)
  assert.equal(namedWill.PTS, 24)
  const rosterWill = namedSample.team_skaters?.find((row) => row.number === 3)
  assert.ok(rosterWill)
  assert.equal(rosterWill.G, 17)
  assert.equal(rosterWill.A, 7)
  const namedKieran = namedSample.goalies.find((row) => row.team === "Stars")
  assert.ok(namedKieran)
  assert.equal(namedKieran.GP, 8)
  assert.equal(namedKieran.GA, 29)
  assert.equal(namedKieran.W, 7)

  // Real snapshot shape: Stars skaters are first name plus jersey number.
  const snapshotSkater = (
    rank: number,
    number: number,
    first_name: string,
    G: number,
    A: number,
    team = "Stars"
  ) => ({
    rank,
    number,
    first_name,
    team,
    GP: 12,
    G,
    A,
    PTS: G + A,
    PIM: 0,
    PPG: 0,
    SHG: 0,
    GWG: 0,
  })
  const realShape = combineHouseSeason({
    skaters: [
      snapshotSkater(1, 3, "William", 29, 7),
      snapshotSkater(2, 19, "Bennett", 15, 7),
      snapshotSkater(3, 88, "SkaterTwo", 10, 12, "Mustangs"),
      snapshotSkater(4, 2, "Jack", 5, 7),
      snapshotSkater(5, 15, "Bennett", 0, 7),
      snapshotSkater(6, 7, "William", 1, 5),
      snapshotSkater(7, 6, "Jack", 0, 0),
      snapshotSkater(8, 5, "Marek", 0, 0),
      snapshotSkater(9, 4, "Knox", 0, 0),
      snapshotSkater(10, 16, "Carson", 0, 0),
      snapshotSkater(11, 8, "Annika", 0, 0),
      snapshotSkater(12, 10, "Xavier", 0, 0),
      snapshotSkater(13, 12, "Lexa", 0, 0),
      snapshotSkater(14, 9, "Liam", 0, 0),
      ...Array.from({ length: 20 }, (_, index) =>
        snapshotSkater(15 + index, 40 + index, `League${index + 1}`, 1, 0, "Falcons")
      ),
    ],
    team_skaters: [
      snapshotSkater(1, 3, "William", 29, 7),
      snapshotSkater(2, 19, "Bennett", 15, 7),
      snapshotSkater(4, 2, "Jack", 5, 7),
      snapshotSkater(5, 15, "Bennett", 0, 7),
      snapshotSkater(6, 7, "William", 1, 5),
      snapshotSkater(7, 6, "Jack", 0, 0),
      snapshotSkater(8, 5, "Marek", 0, 0),
      snapshotSkater(9, 4, "Knox", 0, 0),
      snapshotSkater(10, 16, "Carson", 0, 0),
      snapshotSkater(11, 8, "Annika", 0, 0),
      snapshotSkater(12, 10, "Xavier", 0, 0),
      snapshotSkater(13, 12, "Lexa", 0, 0),
      snapshotSkater(14, 9, "Liam", 0, 0),
      snapshotSkater(41, 14, "Elliott", 0, 0),
    ],
    goalies: SAMPLE.payload.goalies,
    standings: SAMPLE.payload.standings,
  })
  const starsByNumber = (number: number) => realShape.skaters.find((row) => row.team === "Stars" && row.number === number)
  assert.deepEqual(
    [2, 19, 15, 7, 3].map((number) => {
      const row = starsByNumber(number)
      return row ? [row.number, row.first_name, row.G, row.A, row.PTS] : null
    }),
    [
      [2, "Jack", 6, 10, 16],
      [19, "Bennett", 16, 9, 25],
      [15, "Bennett", 1, 8, 9],
      [7, "William", 2, 5, 7],
      [3, "William", 38, 10, 48],
    ]
  )
  assert.equal(realShape.skaters.filter((row) => row.team === "Stars").length, 14)
  assert.ok(realShape.skaters.some((row) => row.team === "Stars" && row.number === 14 && row.PTS === 1))
  assert.equal(
    realShape.skaters.filter((row) => row.team === "Stars" && / [A-Z]\.$/.test(row.first_name)).length,
    0
  )
  assert.equal(new Set(realShape.skaters.filter((row) => row.team === "Stars").map((row) => row.number)).size, 14)
  assert.equal(realShape.team_skaters?.find((row) => row.number === 14)?.A, 1)

  const footerHtml = renderU11StatsPage({
    ...SAMPLE,
    source:
      "WNMH U11 regular-season standings, pulled Dec 21, 2026 (includes Dec 4 U11-R33, Top Guns 4 at Falcons 3). Playoff games are not included; the Stars playoff log on the stats page keeps its own totals. Skater and goalie stats are regular season only and remain as of Dec 3, 2026 (Stars & Lightning through the Dec 3 U11-R42 score sheet): the Dec 4 U11-R33 score sheet is not available from the Stars coach dashboard, and Oct 22 U11-R16 is still unposted in GameSheet.",
  })
  const footerDom = new JSDOM(footerHtml)
  const footerText = footerDom.window.document.querySelector("footer.colophon")?.textContent || ""
  footerDom.window.close()
  assert.doesNotMatch(footerHtml, /Playoff games are not included/)
  assert.doesNotMatch(footerHtml, /playoff log on the stats page keeps its own totals/)
  assert.doesNotMatch(footerHtml, /regular season only and remain as of Dec 3, 2026/)
  assert.doesNotMatch(footerText, /\.\s*\(Stars &(?:amp;)? Lightning/)
  assert.match(
    footerText,
    /Skater and goalie stats from the regular season run through Dec 3, 2026 \(Stars & Lightning through the Dec 3 U11-R42 score sheet\); the Dec 4 U11-R33 score sheet is not available from the Stars coach dashboard, and Oct 22 U11-R16 is still unposted in GameSheet\./
  )
  assert.match(footerHtml, /Other teams(?:'|&#39;) playoff player stats are not available/)
  assert.match(footerHtml, /Some Stars playoff assists are still unknown/)
  const selectFooter = renderU11StatsPage(
    {
      ...SELECT_SAMPLE,
      source:
        "GameSheet, OMHA Exhibition Select 2026-27, U11. Playoff games are not included; the Stars playoff log on the stats page keeps its own totals.",
    },
    U11_SELECT_CONFIG
  )
  assert.match(selectFooter, /Playoff games are not included/)

  assert.match(html, /11–2–0/)
  assert.match(html, /88–47/)
  assert.match(html, /Kieran O\./)
  assert.match(html, /Will B\./)
  assert.match(html, /Some Stars playoff assists are still unknown/)
  assert.doesNotMatch(html, /U11-P1/)
  assert.doesNotMatch(html, /assists unknown/)
  assert.doesNotMatch(html, /GWG|SHG|PPG/)
  assert.doesNotMatch(selectHtml, /id="house-log"/)
  assert.doesNotMatch(selectHtml, /Regular season and playoffs combined/)
  assert.doesNotMatch(selectHtml, /U11-P1/)
  assert.doesNotMatch(selectHtml, /Will B\./)
  assert.doesNotMatch(filledHtml, /id="house-log"/)
  assert.match(selectHtml, /1–2–0/)

  const tally = playoffSkaterTotals()
  assert.equal(tally.find((row) => row.name === "Marek T.")?.number, 5)
  assert.equal(tally.find((row) => row.name === "Jack P.")?.number, 2)
  assert.equal(tally.find((row) => row.name === "Bennett J.")?.number, 19)
  assert.equal(tally.find((row) => row.name === "Bennett S.")?.number, 15)
  assert.equal(tally.find((row) => row.name === "Will C.")?.number, 7)
  assert.deepEqual(
    tally.map((row) => [row.name, row.gp, row.g, row.a, row.pts]),
    [
      ["Will B.", 3, 9, null, null],
      ["Marek T.", 3, 5, null, null],
      ["Knox M.", 3, 5, null, null],
      ["Xavier G.", 2, 3, null, null],
      ["Carson D.", 3, 3, null, null],
      ["Annika H.", 1, 2, null, null],
      ["Jack E.", 2, 2, null, null],
      ["Bennett J.", 1, 1, null, null],
      ["Bennett S.", 1, 1, null, null],
      ["Will C.", 1, 1, null, null],
      ["Jack P.", 1, 1, null, null],
    ]
  )
  assert.equal(tally.reduce((sum, row) => sum + row.g, 0), 33)
  const filled = structuredClone(houseLog())
  for (const game of filled.games) {
    for (const goal of game.goals) {
      goal.assists = goal.scorer === "Will B." && goal.clock === "09:17" ? ["Knox M."] : []
    }
  }
  const filledTotals = playoffSkaterTotals(filled)
  assert.equal(filledTotals.find((row) => row.name === "Will B.")?.a, 0)
  assert.equal(filledTotals.find((row) => row.name === "Will B.")?.pts, 9)
  assert.equal(filledTotals.find((row) => row.name === "Knox M.")?.a, 1)
  assert.equal(filledTotals.find((row) => row.name === "Knox M.")?.pts, 6)
  assert.doesNotMatch(html, /Trach/)
  assert.doesNotMatch(html, /Marek T\. #9/)
  assert.match(html, /Marek T\. #5/)

  const jerseySql = fs.readFileSync(new URL("../db/migrations/014_stars_jersey_numbers.sql", import.meta.url), "utf8")
  assert.match(jerseySql, /team_id = 'stars'/)
  assert.doesNotMatch(jerseySql, /team_id = 'select'/)
  const assigned = [...jerseySql.matchAll(/\('([a-z]+)', '([A-Z])', (\d+)\)/g)].map((match) => [
    match[1],
    match[2],
    Number(match[3]),
  ])
  assert.deepEqual(assigned, [
    ["will", "B", 3],
    ["william", "B", 3],
    ["knox", "M", 4],
    ["jack", "E", 6],
    ["annika", "H", 8],
    ["xavier", "G", 10],
    ["carson", "D", 16],
  ])

  console.log("stats u11 ok")
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
