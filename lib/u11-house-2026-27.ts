// Stars playoff log. Stars names are first name plus one initial. Opponent players are jersey numbers.
// Remaining unknowns:
//   U11-P1 goals[].assists — null means unknown, not zero. An array of public names means known. [] means unassisted.
//   U11-P4 Stars goals[].assists — null on the four later Stars goals until those helpers are matched.
//   shots stay null when GameSheet did not record them.

export const houseLogData = {
  "season": "2026-27",
  "team": "Stars",
  "points_for_a_win": 2,
  "points_for_a_tie": 1,
  "regular_season_games": [],
  "jerseys": [
    { "name": "Jack P.", "number": 2 },
    { "name": "Will B.", "number": 3 },
    { "name": "Knox M.", "number": 4 },
    { "name": "Marek T.", "number": 5 },
    { "name": "Jack E.", "number": 6 },
    { "name": "Will C.", "number": 7 },
    { "name": "Annika H.", "number": 8 },
    { "name": "Liam T.", "number": 9 },
    { "name": "Xavier G.", "number": 10 },
    { "name": "Lexa B.", "number": 12 },
    { "name": "Elliott P.", "number": 14 },
    { "name": "Bennett S.", "number": 15 },
    { "name": "Carson D.", "number": 16 },
    { "name": "Bennett J.", "number": 19 }
  ],
  "playoff_standings": [
    { "team": "Mustangs", "gp": 3, "w": 3, "l": 0, "t": 0, "pts": 6, "gf": 18, "ga": 7 },
    { "team": "Stars", "gp": 3, "w": 3, "l": 0, "t": 0, "pts": 6, "gf": 33, "ga": 17 },
    { "team": "Falcons", "gp": 3, "w": 2, "l": 1, "t": 0, "pts": 4, "gf": 22, "ga": 12 },
    { "team": "Lightning", "gp": 3, "w": 1, "l": 1, "t": 1, "pts": 3, "gf": 18, "ga": 19 },
    { "team": "Hurricanes", "gp": 3, "w": 0, "l": 2, "t": 1, "pts": 1, "gf": 16, "ga": 23 },
    { "team": "Spitfires", "gp": 3, "w": 0, "l": 3, "t": 0, "pts": 0, "gf": 11, "ga": 27 },
    { "team": "Top Guns", "gp": 2, "w": 0, "l": 2, "t": 0, "pts": 0, "gf": 5, "ga": 18 }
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
      "goalie": "Kieran O.",
      "shots": null,
      "sources": {
        "league": "https://westniagaraminorhockey.ca/Teams/2945/Games/57378/",
        "gamesheet": "https://gamesheetstats.com/seasons/15715/games/3220385"
      },
      "goals": [
        { "team": "Stars", "period": 1, "clock": "09:17", "scorer": "Will B.", "assists": null, "marks": [] },
        { "team": "Stars", "period": 1, "clock": "07:59", "scorer": "Xavier G.", "assists": null, "marks": [] },
        { "team": "Stars", "period": 1, "clock": "06:08", "scorer": "Annika H.", "assists": ["Jack P.", "Will B."], "marks": [] },
        { "team": "Stars", "period": 2, "clock": "09:05", "scorer": "Marek T.", "assists": ["Knox M.", "Bennett S."], "marks": ["game-winning"] },
        { "team": "Stars", "period": 2, "clock": "07:40", "scorer": "Knox M.", "assists": ["Annika H."], "marks": [] },
        { "team": "Lightning", "period": 2, "clock": "05:11", "scorer": "#12", "assists": [], "marks": [] },
        { "team": "Stars", "period": 2, "clock": "03:59", "scorer": "Knox M.", "assists": null, "marks": [] },
        { "team": "Stars", "period": 3, "clock": "14:16", "scorer": "Annika H.", "assists": ["Xavier G."], "marks": [] },
        { "team": "Stars", "period": 3, "clock": "12:47", "scorer": "Will B.", "assists": null, "marks": [] },
        { "team": "Stars", "period": 3, "clock": "11:56", "scorer": "Will B.", "assists": null, "marks": [] },
        { "team": "Stars", "period": 3, "clock": "08:52", "scorer": "Carson D.", "assists": null, "marks": ["shorthanded"] },
        { "team": "Lightning", "period": 3, "clock": "07:42", "scorer": "#2", "assists": ["#12"], "marks": [] },
        { "team": "Lightning", "period": 3, "clock": "03:02", "scorer": "#12", "assists": ["#16"], "marks": [] },
        { "team": "Stars", "period": 3, "clock": "00:52", "scorer": "Jack E.", "assists": ["Jack P."], "marks": [] },
        { "team": "Stars", "period": 3, "clock": "00:37", "scorer": "Jack P.", "assists": null, "marks": [] }
      ],
      "unmatched_scorers": [],
      "penalties": [
        { "team": "Stars", "period": 1, "clock": "02:56", "infraction": "Tripping", "minutes": 2, "player": "Knox M." },
        { "team": "Stars", "period": 2, "clock": "00:12", "infraction": "Tripping", "minutes": 2, "player": "Jack E." },
        { "team": "Stars", "period": 3, "clock": "09:54", "infraction": "Tripping", "minutes": 2, "player": "Annika H." }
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
      "clock": "GameSheet clock (time remaining)",
      "goalie": "Kieran O.",
      "shots": null,
      "sources": {
        "league": "https://westniagaraminorhockey.ca/Teams/2892/Games/57382/",
        "gamesheet": "https://gamesheetstats.com/seasons/15715/games/3233661"
      },
      "goals": [
        { "team": "Stars", "period": 1, "clock": "09:12", "scorer": "Bennett J.", "assists": ["Annika H.", "Carson D."], "marks": [] },
        { "team": "Stars", "period": 1, "clock": "02:51", "scorer": "Will B.", "assists": ["Annika H."], "marks": [] },
        { "team": "Hurricanes", "period": 2, "clock": "09:50", "scorer": "#12", "assists": [], "marks": [] },
        { "team": "Hurricanes", "period": 2, "clock": "08:10", "scorer": "#12", "assists": [], "marks": [] },
        { "team": "Stars", "period": 2, "clock": "01:40", "scorer": "Marek T.", "assists": ["Jack P."], "marks": [] },
        { "team": "Stars", "period": 2, "clock": "00:01", "scorer": "Bennett S.", "assists": ["Will B."], "marks": [] },
        { "team": "Stars", "period": 3, "clock": "12:36", "scorer": "Knox M.", "assists": ["Lexa B.", "Bennett J."], "marks": ["shorthanded"] },
        { "team": "Stars", "period": 3, "clock": "11:01", "scorer": "Jack E.", "assists": ["Bennett J."], "marks": [] },
        { "team": "Stars", "period": 3, "clock": "09:16", "scorer": "Knox M.", "assists": null, "marks": [] },
        { "team": "Hurricanes", "period": 3, "clock": "08:53", "scorer": "#12", "assists": [], "marks": [] },
        { "team": "Stars", "period": 3, "clock": "07:58", "scorer": "Marek T.", "assists": null, "marks": ["game-winning"] },
        { "team": "Hurricanes", "period": 3, "clock": "06:23", "scorer": "#3", "assists": ["#18"], "marks": [] },
        { "team": "Stars", "period": 3, "clock": "04:14", "scorer": "Will B.", "assists": null, "marks": [] },
        { "team": "Stars", "period": 3, "clock": "01:13", "scorer": "Carson D.", "assists": null, "marks": [] },
        { "team": "Hurricanes", "period": 3, "clock": "01:13", "scorer": "#14", "assists": ["#8"], "marks": [] },
        { "team": "Hurricanes", "period": 3, "clock": "00:16", "scorer": "#12", "assists": ["#19"], "marks": [] },
        { "team": "Hurricanes", "period": 3, "clock": "00:06", "scorer": "#12", "assists": [], "marks": [] }
      ],
      "unmatched_scorers": [],
      "penalties": [
        { "team": "Stars", "period": 3, "clock": "14:11", "infraction": "Tripping", "minutes": 2, "player": "Annika H." }
      ]
    },
    {
      "id": "U11-P10",
      "phase": "playoff",
      "starts_at": "2026-12-21T18:00:00-05:00",
      "venue": "West Lincoln Arena",
      "home": "Stars",
      "away": "Spitfires",
      "home_goals": 11,
      "away_goals": 7,
      "periods": { "home": [5, 1, 5], "away": [2, 1, 4] },
      "clock": "GameSheet clock (time remaining)",
      "goalie": "Kieran O.",
      "shots": null,
      "sources": {
        "league": "https://westniagaraminorhockey.ca/Teams/2945/Games/57386/",
        "gamesheet": "https://gamesheetstats.com/seasons/15715/games/3244284"
      },
      "goals": [
        { "team": "Stars", "period": 1, "clock": "09:03", "scorer": "Marek T.", "assists": [], "marks": [] },
        { "team": "Stars", "period": 1, "clock": "08:04", "scorer": "Will B.", "assists": [], "marks": [] },
        { "team": "Spitfires", "period": 1, "clock": "06:17", "scorer": "#4", "assists": ["#15", "#3"], "marks": [] },
        { "team": "Stars", "period": 1, "clock": "05:42", "scorer": "Will B.", "assists": [], "marks": [] },
        { "team": "Stars", "period": 1, "clock": "04:19", "scorer": "Xavier G.", "assists": ["Liam T."], "marks": [] },
        { "team": "Spitfires", "period": 1, "clock": "01:15", "scorer": "#14", "assists": ["#15"], "marks": [] },
        { "team": "Stars", "period": 1, "clock": "00:41", "scorer": "Will B.", "assists": ["Xavier G."], "marks": [] },
        { "team": "Stars", "period": 2, "clock": "04:00", "scorer": "Knox M.", "assists": [], "marks": [] },
        { "team": "Spitfires", "period": 2, "clock": "00:17", "scorer": "#4", "assists": ["#11", "#9"], "marks": [] },
        { "team": "Stars", "period": 3, "clock": "14:20", "scorer": "Will C.", "assists": ["Marek T.", "Knox M."], "marks": ["power-play"] },
        { "team": "Stars", "period": 3, "clock": "12:22", "scorer": "Xavier G.", "assists": ["Elliott P."], "marks": ["game-winning"] },
        { "team": "Spitfires", "period": 3, "clock": "11:23", "scorer": "#9", "assists": ["#11", "#3"], "marks": [] },
        { "team": "Spitfires", "period": 3, "clock": "09:45", "scorer": "#16", "assists": ["#14"], "marks": [] },
        { "team": "Stars", "period": 3, "clock": "05:25", "scorer": "Will B.", "assists": ["Xavier G.", "Knox M."], "marks": [] },
        { "team": "Stars", "period": 3, "clock": "04:31", "scorer": "Carson D.", "assists": [], "marks": [] },
        { "team": "Spitfires", "period": 3, "clock": "03:23", "scorer": "#9", "assists": [], "marks": [] },
        { "team": "Spitfires", "period": 3, "clock": "02:14", "scorer": "#16", "assists": ["#19"], "marks": [] },
        { "team": "Stars", "period": 3, "clock": "01:30", "scorer": "Marek T.", "assists": ["Will B."], "marks": [] }
      ],
      "unmatched_scorers": [],
      "penalties": [
        { "team": "Spitfires", "period": 3, "clock": "14:47", "infraction": "Slashing", "minutes": 2, "player": "#3" }
      ]
    }
  ],
  "upcoming": [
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
