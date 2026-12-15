// Stars playoff log. Names are first name plus one initial.
// Fill in later on game U11-P1:
//   goals[].assists — null means unknown, not zero. An array of public names means known. [] means unassisted.
//   goals[].scorer — null on five Stars goals until the clock is matched, then remove that name from unmatched_scorers.
//   penalties[].player and goalie — null until known.
// Fill in later on game U11-P4:
//   goals[].assists — null means unknown.
//   Hurricanes goals[].clock and goals[].scorer — null until known. Those goals follow the Stars goals of the same period and are not a timeline.
//   Stars clock times stay as GameSheet printed them. Direction is unconfirmed, so they are not reordered.
//   penalties is [] because the list is unknown. goalie and shots are null.

export const houseLogData = {
  "season": "2026-27",
  "team": "Stars",
  "points_for_a_win": 2,
  "points_for_a_tie": 1,
  "regular_season_games": [],
  "jerseys": [
    { "name": "Will B.", "number": 3 },
    { "name": "Knox M.", "number": 4 },
    { "name": "Jack E.", "number": 6 },
    { "name": "Annika H.", "number": 8 },
    { "name": "Xavier G.", "number": 10 },
    { "name": "Carson D.", "number": 16 }
  ],
  "playoff_standings": [
    { "team": "Mustangs", "gp": 2, "w": 2, "l": 0, "t": 0, "pts": 4, "gf": 13, "ga": 4 },
    { "team": "Stars", "gp": 2, "w": 2, "l": 0, "t": 0, "pts": 4, "gf": 22, "ga": 10 },
    { "team": "Falcons", "gp": 1, "w": 1, "l": 0, "t": 0, "pts": 2, "gf": 9, "ga": 2 },
    { "team": "Hurricanes", "gp": 2, "w": 0, "l": 2, "t": 0, "pts": 0, "gf": 9, "ga": 16 },
    { "team": "Lightning", "gp": 1, "w": 0, "l": 1, "t": 0, "pts": 0, "gf": 3, "ga": 12 },
    { "team": "Spitfires", "gp": 2, "w": 0, "l": 2, "t": 0, "pts": 0, "gf": 4, "ga": 16 },
    { "team": "Top Guns", "gp": 0, "w": 0, "l": 0, "t": 0, "pts": 0, "gf": 0, "ga": 0 }
  ],
  "games": [
    {
      "id": "U11-P1",
      "phase": "playoff",
      "starts_at": "2026-12-07T18:00:00-05:00",
      "venue": "Grimsby Peach King Center East Pad",
      "home": "Stars",
      "away": "Lightning",
      "home_goals": 12,
      "away_goals": 3,
      "periods": { "home": [3, 3, 6], "away": [0, 1, 2] },
      "clock": "GameSheet clock (time remaining)",
      "goalie": null,
      "shots": null,
      "sources": {
        "league": "https://westniagaraminorhockey.ca/Teams/2945/Games/57378/",
        "gamesheet": "https://gamesheetstats.com/seasons/15715/games/3220385"
      },
      "goals": [
        { "team": "Stars", "period": 1, "clock": "09:17", "scorer": "Will B.", "assists": null, "marks": [] },
        { "team": "Stars", "period": 1, "clock": "07:59", "scorer": null, "assists": null, "marks": [] },
        { "team": "Stars", "period": 1, "clock": "06:08", "scorer": "Annika H.", "assists": null, "marks": [] },
        { "team": "Stars", "period": 2, "clock": "09:05", "scorer": null, "assists": null, "marks": ["game-winning"] },
        { "team": "Stars", "period": 2, "clock": "07:40", "scorer": "Knox M.", "assists": null, "marks": [] },
        { "team": "Lightning", "period": 2, "clock": "05:11", "scorer": null, "assists": null, "marks": [] },
        { "team": "Stars", "period": 2, "clock": "03:59", "scorer": "Knox M.", "assists": null, "marks": [] },
        { "team": "Stars", "period": 3, "clock": "14:16", "scorer": "Annika H.", "assists": null, "marks": [] },
        { "team": "Stars", "period": 3, "clock": "12:47", "scorer": "Will B.", "assists": null, "marks": [] },
        { "team": "Stars", "period": 3, "clock": "11:56", "scorer": "Will B.", "assists": null, "marks": [] },
        { "team": "Stars", "period": 3, "clock": "08:52", "scorer": null, "assists": null, "marks": ["shorthanded"] },
        { "team": "Lightning", "period": 3, "clock": "07:42", "scorer": null, "assists": null, "marks": [] },
        { "team": "Lightning", "period": 3, "clock": "03:02", "scorer": null, "assists": null, "marks": [] },
        { "team": "Stars", "period": 3, "clock": "00:52", "scorer": null, "assists": null, "marks": [] },
        { "team": "Stars", "period": 3, "clock": "00:37", "scorer": null, "assists": null, "marks": [] }
      ],
      "unmatched_scorers": [
        { "team": "Stars", "name": "Xavier G.", "goals": 1 },
        { "team": "Stars", "name": "Marek T.", "goals": 1 },
        { "team": "Stars", "name": "Carson D.", "goals": 1 },
        { "team": "Stars", "name": "Jack E.", "goals": 1 },
        { "team": "Stars", "name": "Jack P.", "goals": 1 }
      ],
      "penalties": [
        { "team": "Stars", "period": 1, "clock": "02:56", "infraction": "Tripping", "minutes": 2, "player": null },
        { "team": "Stars", "period": 2, "clock": "00:12", "infraction": "Tripping", "minutes": 2, "player": null },
        { "team": "Stars", "period": 3, "clock": "09:54", "infraction": "Tripping", "minutes": 2, "player": null }
      ]
    },
    {
      "id": "U11-P4",
      "phase": "playoff",
      "starts_at": "2026-12-14T18:00:00-05:00",
      "venue": "Grimsby Peach King Center East Pad",
      "home": "Hurricanes",
      "away": "Stars",
      "home_goals": 7,
      "away_goals": 10,
      "periods": { "home": [0, 2, 5], "away": [2, 2, 6] },
      "clock": "GameSheet clock (direction unconfirmed)",
      "goalie": null,
      "shots": null,
      "sources": {
        "league": "https://westniagaraminorhockey.ca/Teams/2892/Games/57382/",
        "gamesheet": "https://gamesheetstats.com/seasons/15715/games/3233661"
      },
      "goals": [
        { "team": "Stars", "period": 1, "clock": "02:51", "scorer": "Will B.", "assists": null, "marks": [] },
        { "team": "Stars", "period": 1, "clock": "09:12", "scorer": "Bennett J.", "assists": null, "marks": [] },
        { "team": "Stars", "period": 2, "clock": "00:01", "scorer": "Bennett S.", "assists": null, "marks": [] },
        { "team": "Stars", "period": 2, "clock": "01:40", "scorer": "Marek T.", "assists": null, "marks": [] },
        { "team": "Hurricanes", "period": 2, "clock": null, "scorer": null, "assists": null, "marks": [] },
        { "team": "Hurricanes", "period": 2, "clock": null, "scorer": null, "assists": null, "marks": [] },
        { "team": "Stars", "period": 3, "clock": "09:16", "scorer": "Knox M.", "assists": null, "marks": [] },
        { "team": "Stars", "period": 3, "clock": "07:58", "scorer": "Marek T.", "assists": null, "marks": [] },
        { "team": "Stars", "period": 3, "clock": "12:36", "scorer": "Knox M.", "assists": null, "marks": [] },
        { "team": "Stars", "period": 3, "clock": "04:14", "scorer": "Will B.", "assists": null, "marks": [] },
        { "team": "Stars", "period": 3, "clock": "11:01", "scorer": "Jack E.", "assists": null, "marks": [] },
        { "team": "Stars", "period": 3, "clock": "01:13", "scorer": "Carson D.", "assists": null, "marks": [] },
        { "team": "Hurricanes", "period": 3, "clock": null, "scorer": null, "assists": null, "marks": [] },
        { "team": "Hurricanes", "period": 3, "clock": null, "scorer": null, "assists": null, "marks": [] },
        { "team": "Hurricanes", "period": 3, "clock": null, "scorer": null, "assists": null, "marks": [] },
        { "team": "Hurricanes", "period": 3, "clock": null, "scorer": null, "assists": null, "marks": [] },
        { "team": "Hurricanes", "period": 3, "clock": null, "scorer": null, "assists": null, "marks": [] }
      ],
      "unmatched_scorers": [],
      "penalties": []
    }
  ],
  "upcoming": [
    { "date": "2026-12-21", "time": "18:00", "ha": "vs", "opponent": "Spitfires" },
    { "date": "2027-01-07", "time": "18:00", "ha": "vs", "opponent": "Falcons" },
    { "date": "2027-01-08", "time": "18:00", "ha": "@", "opponent": "Mustangs" },
    { "date": "2027-01-15", "time": "18:00", "ha": "@", "opponent": "Top Guns" },
    { "date": "2027-01-21", "time": "18:00", "ha": "vs", "opponent": "Hurricanes" },
    { "date": "2027-01-25", "time": "18:00", "ha": "@", "opponent": "Spitfires" },
    { "date": "2027-01-26", "time": "18:00", "ha": "@", "opponent": "Lightning" },
    { "date": "2027-02-05", "time": "18:00", "ha": "@", "opponent": "Falcons" },
    { "date": "2027-02-11", "time": "18:00", "ha": "vs", "opponent": "Mustangs" },
    { "date": "2027-02-15", "time": "18:00", "ha": "vs", "opponent": "Top Guns" }
  ]
}
