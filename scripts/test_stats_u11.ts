import assert from "node:assert/strict"
import fs from "node:fs"
import { JSDOM } from "jsdom"
import adminHandler from "../api/admin.js"
import { houseLog, houseLogAudit, playoffSkaterTotals } from "../lib/u11-house-games.js"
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
  assert.match(html, /The playoff log below keeps its own totals/)
  assert.doesNotMatch(html, /The playoff log above/)
  assert.match(html, /The league snapshot above keeps its own totals/)
  assert.doesNotMatch(html, /The league snapshot below/)
  assert.deepEqual(contentOrder(html), [
    "nav",
    "header",
    "h-standings",
    "h-skaters",
    "h-teams",
    "h-goalies",
    "Season summary",
    "house-log",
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
  assert.deepEqual(focusedTeams(houseDom, "#sk-list .sk-row"), ["Stars"])
  assert.deepEqual(focusedTeams(houseDom, ".gl-row"), ["Stars"])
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
  assert.deepEqual(focusedTeams(houseDom, "#sk-list .sk-row"), ["Stars"])
  assert.deepEqual(focusedTeams(houseDom, ".gl-row"), ["Stars"])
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

  // House playoff log is separate from the league snapshot. Select is unchanged.
  const audit = houseLogAudit()
  assert.deepEqual(audit.errors, [])
  assert.ok(audit.gaps.some((gap) => gap.includes("10-2-0")))
  assert.ok(audit.gaps.some((gap) => gap.includes("supports neither")))
  assert.ok(audit.gaps.some((gap) => gap.includes("61") && gap.includes("60")))
  assert.ok(audit.gaps.some((gap) => gap.includes("Spitfires")))
  assert.ok(audit.gaps.some((gap) => gap.includes("assists are unknown")))
  assert.ok(audit.gaps.some((gap) => gap.includes("Hurricanes") && gap.includes("no box score")))

  assert.match(html, /id="house-log"/)
  assert.match(html, /8–2–0/)
  assert.match(html, /U11-P1/)
  assert.match(html, /Lightning 3 @ Stars 12/)
  assert.match(html, /Periods: Stars 3–3–6, Lightning 0–1–2/)
  assert.match(html, /assists unknown/)
  assert.match(html, /Kieran O\./)
  assert.match(html, /Shots not recorded/)
  assert.doesNotMatch(html, /Goalie unknown/)
  assert.doesNotMatch(html, /player unknown/)
  assert.match(html, /lib\/u11-house-2026-27\.ts/)
  assert.doesNotMatch(html, /0 assists/)
  assert.doesNotMatch(html, /GWG|SHG|PPG/)
  assert.doesNotMatch(selectHtml, /id="house-log"/)
  assert.doesNotMatch(selectHtml, /U11-P1/)
  assert.doesNotMatch(selectHtml, /Will B\./)
  assert.doesNotMatch(filledHtml, /id="house-log"/)

  const houseDomAgain = openStats(html)
  const p1 = houseDomAgain.window.document.querySelector('.log-game[data-game="U11-P1"]') as HTMLElement
  assert.ok(p1)
  const p1Goal = (clock: string) => p1.querySelector(`.log-goal[data-clock="${clock}"]`) as HTMLElement
  for (const clock of ["09:17", "12:47", "11:56"]) assert.equal(p1Goal(clock).getAttribute("data-scorer"), "Will B.")
  for (const clock of ["07:40", "03:59"]) assert.equal(p1Goal(clock).getAttribute("data-scorer"), "Knox M.")
  for (const clock of ["06:08", "14:16"]) assert.equal(p1Goal(clock).getAttribute("data-scorer"), "Annika H.")
  assert.equal(p1Goal("07:59").getAttribute("data-scorer"), "Xavier G.")
  assert.equal(p1Goal("09:05").getAttribute("data-scorer"), "Marek T.")
  assert.equal(p1Goal("08:52").getAttribute("data-scorer"), "Carson D.")
  assert.equal(p1Goal("00:52").getAttribute("data-scorer"), "Jack E.")
  assert.equal(p1Goal("00:37").getAttribute("data-scorer"), "Jack P.")
  assert.match(p1Goal("06:08").textContent || "", /Jack P\., Will B\./)
  assert.match(p1Goal("09:05").textContent || "", /Knox M\., Bennett S\./)
  assert.match(p1Goal("07:40").textContent || "", /Annika H\./)
  assert.match(p1Goal("14:16").textContent || "", /Xavier G\./)
  assert.match(p1Goal("00:52").textContent || "", /Jack P\./)
  assert.equal(p1Goal("05:11").getAttribute("data-team"), "Lightning")
  assert.equal(p1Goal("05:11").getAttribute("data-scorer"), "#12")
  assert.equal(p1Goal("07:42").getAttribute("data-scorer"), "#2")
  assert.match(p1Goal("07:42").textContent || "", /#12/)
  assert.equal(p1Goal("03:02").getAttribute("data-scorer"), "#12")
  assert.match(p1Goal("03:02").textContent || "", /#16/)
  assert.equal(p1.querySelector("#unmatched-scorers"), null)
  const p1Pens = [...p1.querySelectorAll(".log-pen")].map((row) => row.getAttribute("data-player"))
  assert.deepEqual(p1Pens, ["Knox M.", "Jack E.", "Annika H."])
  assert.match(p1.textContent || "", /6 penalty minutes/)
  assert.match(p1.textContent || "", /Kieran O\./)
  const playoffTeams = [...houseDomAgain.window.document.querySelectorAll("#playoff-standings tbody tr")].map(
    (row) => row.getAttribute("data-team")
  )
  assert.deepEqual(playoffTeams, ["Mustangs", "Stars", "Falcons", "Lightning", "Hurricanes", "Spitfires", "Top Guns"])
  const tally = playoffSkaterTotals()
  assert.equal(tally.find((row) => row.name === "Marek T.")?.number, null)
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
  const shown = [...houseDomAgain.window.document.querySelectorAll("#playoff-skaters tbody tr")].map((row) => ({
    name: row.getAttribute("data-name"),
    g: row.querySelector(".log-g")?.textContent,
    a: row.querySelector(".log-a")?.textContent,
    pts: row.querySelector(".log-pts")?.textContent,
  }))
  assert.deepEqual(
    shown.map((row) => row.name),
    tally.map((row) => row.name)
  )
  assert.deepEqual(shown.map((row) => row.g), ["9", "5", "5", "3", "3", "2", "2", "1", "1", "1", "1"])
  for (const row of shown) {
    assert.equal(row.a, "—")
    assert.equal(row.pts, "—")
    assert.notEqual(row.a, "0")
  }
  assert.doesNotMatch(selectHtml, /id="playoff-skaters"/)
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
  const starsPlayoff = houseDomAgain.window.document.querySelector('#playoff-standings tr[data-team="Stars"]')?.textContent || ""
  assert.match(starsPlayoff, /3–0–0/)
  assert.match(starsPlayoff, /33/)
  assert.match(starsPlayoff, /17/)
  const spitfires = houseDomAgain.window.document.querySelector('#playoff-standings tr[data-team="Spitfires"]')?.textContent || ""
  assert.match(spitfires, /0–3–0/)
  assert.match(spitfires, /11/)
  assert.match(spitfires, /27/)
  const upcoming = [...houseDomAgain.window.document.querySelectorAll("#playoff-upcoming li")].map(
    (row) => `${row.getAttribute("data-date")}|${row.getAttribute("data-ha")}|${row.getAttribute("data-opponent")}`
  )
  assert.deepEqual(upcoming, [
    "2027-01-07|vs|Falcons",
    "2027-01-08|@|Mustangs",
    "2027-01-15|@|Top Guns",
    "2027-01-21|vs|Hurricanes",
    "2027-01-25|@|Spitfires",
    "2027-01-26|@|Lightning",
    "2027-02-05|@|Falcons",
    "2027-02-11|vs|Mustangs",
    "2027-02-15|vs|Top Guns",
  ])
  assert.match(html, /Mon Dec 7, 6:00 PM ET/)
  assert.match(html, /Mon Dec 14, 6:00 PM ET · U11-P4/)
  assert.match(html, /Mon Dec 21, 6:00 PM ET · U11-P10/)
  assert.doesNotMatch(html, /2026-12-14/)
  assert.doesNotMatch(html, /2026-12-21\|vs\|Spitfires/)
  assert.doesNotMatch(html, /Trach/)
  assert.doesNotMatch(html, /Marek T\. #9/)
  assert.doesNotMatch(html, /Marek T\. #5/)
  const p4 = houseDomAgain.window.document.querySelector('.log-game[data-game="U11-P4"]') as HTMLElement
  assert.ok(p4)
  assert.match(p4.textContent || "", /Stars 10 @ Hurricanes 7/)
  assert.match(p4.textContent || "", /Periods: Hurricanes 0–2–5, Stars 2–2–6/)
  assert.match(p4.textContent || "", /time remaining/)
  assert.match(p4.textContent || "", /Annika H\./)
  assert.match(p4.textContent || "", /Kieran O\./)
  assert.doesNotMatch(p4.textContent || "", /Penalties not recorded/)
  assert.doesNotMatch(p4.textContent || "", /Goalie unknown/)
  assert.doesNotMatch(p4.textContent || "", /AJ D\.|Jack M\.|Nicholas D\./)
  const p4Goals = [...p4.querySelectorAll(".log-goal")].map((row) => ({
    team: row.getAttribute("data-team"),
    period: row.getAttribute("data-period"),
    clock: row.getAttribute("data-clock"),
    scorer: row.getAttribute("data-scorer"),
  }))
  assert.deepEqual(p4Goals, [
    { team: "Stars", period: "1", clock: "09:12", scorer: "Bennett J." },
    { team: "Stars", period: "1", clock: "02:51", scorer: "Will B." },
    { team: "Hurricanes", period: "2", clock: "09:50", scorer: "#12" },
    { team: "Hurricanes", period: "2", clock: "08:10", scorer: "#12" },
    { team: "Stars", period: "2", clock: "01:40", scorer: "Marek T." },
    { team: "Stars", period: "2", clock: "00:01", scorer: "Bennett S." },
    { team: "Stars", period: "3", clock: "12:36", scorer: "Knox M." },
    { team: "Stars", period: "3", clock: "11:01", scorer: "Jack E." },
    { team: "Stars", period: "3", clock: "09:16", scorer: "Knox M." },
    { team: "Hurricanes", period: "3", clock: "08:53", scorer: "#12" },
    { team: "Stars", period: "3", clock: "07:58", scorer: "Marek T." },
    { team: "Hurricanes", period: "3", clock: "06:23", scorer: "#3" },
    { team: "Stars", period: "3", clock: "04:14", scorer: "Will B." },
    { team: "Stars", period: "3", clock: "01:13", scorer: "Carson D." },
    { team: "Hurricanes", period: "3", clock: "01:13", scorer: "#14" },
    { team: "Hurricanes", period: "3", clock: "00:16", scorer: "#12" },
    { team: "Hurricanes", period: "3", clock: "00:06", scorer: "#12" },
  ])
  const p4Bennett = p4.querySelector('.log-goal[data-clock="09:12"]') as HTMLElement
  assert.match(p4Bennett.textContent || "", /Annika H\., Carson D\./)
  const p10 = houseDomAgain.window.document.querySelector('.log-game[data-game="U11-P10"]') as HTMLElement
  assert.ok(p10)
  assert.match(p10.textContent || "", /Spitfires 7 @ Stars 11/)
  assert.match(p10.textContent || "", /Periods: Stars 5–1–5, Spitfires 2–1–4/)
  assert.match(p10.textContent || "", /West Lincoln Arena/)
  assert.match(p10.textContent || "", /Kieran O\./)
  assert.equal((p10.querySelector('.log-goal[data-clock="12:22"]') as HTMLElement).getAttribute("data-scorer"), "Xavier G.")
  assert.match(p10.querySelector('.log-goal[data-clock="12:22"]')?.textContent || "", /game-winning/)
  assert.equal((p10.querySelector('.log-goal[data-clock="14:20"]') as HTMLElement).getAttribute("data-scorer"), "Will C.")
  assert.equal((p10.querySelector('.log-goal[data-clock="06:17"]') as HTMLElement).getAttribute("data-scorer"), "#4")
  assert.equal((p10.querySelector(".log-pen") as HTMLElement).getAttribute("data-player"), "#3")
  assert.match(p10.textContent || "", /Slashing/)
  houseDomAgain.window.close()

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
