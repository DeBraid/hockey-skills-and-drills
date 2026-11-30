import assert from "node:assert/strict"
import { parseRosterText, sanitizePlayer, splitDisplayName, importSummary, MAX_IMPORT } from "../lib/roster-parse.js"

function names(text: string) {
  return parseRosterText(text).players.map((row) => ({
    firstName: row.firstName,
    lastInitial: row.lastInitial,
    number: row.number,
    position: row.position,
  }))
}

function main(): void {
  // CSV with First / Last / Number / Position headers. Full last name becomes one initial.
  assert.deepEqual(
    names("First Name, Last Name, Number, Position\nSkaterA, LastnameZ, 12, F\nGoalieB, LastnameY, 1, G"),
    [
      { firstName: "SkaterA", lastInitial: "L", number: 12, position: "F" },
      { firstName: "GoalieB", lastInitial: "L", number: 1, position: "G" },
    ]
  )

  // Last, First header order.
  assert.deepEqual(
    names("Last Name, First Name, #\nLastnameZ, ForwardC, 9"),
    [{ firstName: "ForwardC", lastInitial: "L", number: 9, position: null }]
  )

  // Name + jersey header, "Last, First" in one quoted field.
  assert.deepEqual(
    names('Name, Jersey, Pos\n"LastnameZ, DefenseD", 4, D'),
    [{ firstName: "DefenseD", lastInitial: "L", number: 4, position: "D" }]
  )

  // Tab-separated spreadsheet paste.
  assert.deepEqual(
    names("First Name\tLast Name\tNumber\tPos\nSkaterA\tLastnameZ\t12\tF\nPlayerOne\t\t7\tD"),
    [
      { firstName: "SkaterA", lastInitial: "L", number: 12, position: "F" },
      { firstName: "PlayerOne", lastInitial: "", number: 7, position: "D" },
    ]
  )

  // Headerless rows.
  assert.deepEqual(names("12, SkaterA M, F"), [{ firstName: "SkaterA", lastInitial: "M", number: 12, position: "F" }])
  assert.deepEqual(names("SkaterA LastnameZ, 12, D"), [{ firstName: "SkaterA", lastInitial: "L", number: 12, position: "D" }])
  assert.deepEqual(names("LastnameZ, ForwardC, 12, G"), [{ firstName: "ForwardC", lastInitial: "L", number: 12, position: "G" }])
  assert.deepEqual(names("PlayerOne"), [{ firstName: "PlayerOne", lastInitial: "", number: null, position: null }])
  assert.deepEqual(names("#12 SkaterA M."), [{ firstName: "SkaterA", lastInitial: "M", number: 12, position: null }])

  // First-name-only must not invent an initial.
  assert.equal(splitDisplayName("PlayerOne", "").lastInitial, "")
  assert.equal(splitDisplayName("PlayerOne", null)?.lastInitial, "")
  assert.equal(sanitizePlayer({ firstName: "PlayerOne" })?.lastInitial, "")

  // Full last names truncate to one letter; never stored in firstName.
  const reduced = splitDisplayName("SkaterA LastnameZ", "")
  assert.equal(reduced?.firstName, "SkaterA")
  assert.equal(reduced?.lastInitial, "L")
  assert.doesNotMatch(reduced?.firstName || "", /LastnameZ/i)
  assert.equal(splitDisplayName("ForwardC", "LastnameZ")?.lastInitial, "L")
  assert.equal(splitDisplayName("ForwardC", "Jo")?.lastInitial, "J")
  assert.equal(sanitizePlayer({ firstName: "GoalieB", lastInitial: "Smithy" })?.lastInitial, "S")

  // Combined string in firstName with an existing initial keeps that initial,
  // and still drops the last name from firstName.
  const existing = splitDisplayName("SkaterA LastnameZ", "Q")
  assert.equal(existing?.firstName, "SkaterA")
  assert.equal(existing?.lastInitial, "Q")

  // Blank rows and exact duplicates in the list are skipped.
  const parsed = parseRosterText("\n\nSkaterA B, 3, F\n\nSkaterA B, 3, F\nPlayerOne\n")
  assert.equal(parsed.players.length, 2)
  assert.equal(parsed.players[0].firstName, "SkaterA")
  assert.equal(parsed.players[1].firstName, "PlayerOne")

  // Cap.
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
  const many = Array.from({ length: MAX_IMPORT + 5 }, (_, i) => `Spare${letters[Math.floor(i / 26)]}${letters[i % 26]}`).join("\n")
  const capped = parseRosterText(many)
  assert.equal(capped.players.length, MAX_IMPORT)
  assert.match(capped.errors[0] || "", /50/)

  // Summary copy.
  const summary = {
    added: 14,
    skipped: 2,
    alreadyOnRoster: 2,
    numberTaken: 0,
    invalid: 0,
  }
  assert.equal(importSummary(summary), "Added 14 players (2 already on roster skipped).")

  const privacy = names("First Name, Last Name\nSkaterA, VeryLongSurname")
  assert.equal(privacy[0].lastInitial.length, 1)
  assert.doesNotMatch(JSON.stringify(privacy), /VeryLongSurname/)

  console.log("roster import parse ok")
}

main()
