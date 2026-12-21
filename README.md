# Hockey Skills & Drills

A coaching library of on-ice drills. Each drill has a rink diagram, an HTML animation, the Excalidraw source, and the steps in plain language.

## How to read it

On GitHub, open a drill note below. The diagram, the steps, and the file links render on github.com.

The phone-friendly pages live in [`index.html`](index.html). Each drill page embeds the HTML animation and keeps the PNG as the still diagram and the home-page thumbnail. Clone the repo and open `index.html`, or from the repo root run `python3 -m http.server` and visit the site in a browser.

[`skating/index.html`](skating/index.html) is the U9–U13 skating guide for parents. [`skating/checklist/index.html`](skating/checklist/index.html) is the printable parent checklist. [`plan/index.html`](plan/index.html) is the practice plan. Add drills from the home page or a drill page. The plan stays in the browser. Share copies a link to the practice page ([`practice/index.html`](practice/index.html)) with the drill list, optional minutes, title, date, start time, and notes. That page plays each drill and shows a QR code. An older `/plan/?d=` link still opens the plan in the builder and does not replace a plan already saved in the browser until you choose Load into my plan. Share links work without an account.

## Accounts

On the Vercel deployment, a coach can sign in with Google or an email link and save plans. Setup is in [SETUP-VERCEL.md](SETUP-VERCEL.md). Until that is in place, including on GitHub Pages, the site stays a browser practice plan and the account buttons stay hidden.

## GitHub Pages

Leave GitHub Pages off once [https://hockey.derekbraid.com/](https://hockey.derekbraid.com/) is live. The steps are in [SETUP-VERCEL.md](SETUP-VERCEL.md). Pages does not run the account API.

Do not publish this repository's root folder. That folder also contains the API source and the database schema. The build writes a `public/` folder with only the site (pages, CSS, JS, and media). If you need a static fallback, publish `public/`, not the root.

## Drills

### [Follow the Pass](drills/follow-the-pass.md)

Full ice, two-sided. Lines along each goal line; the front player at the boards passes first. Catch at cone 3, drive, shoot, and join the other line.

**Tags:** `full-ice`, `passing`, `shooting`

[Note](drills/follow-the-pass.md) · [Drill page](drills/follow-the-pass/) · [Animation](media/follow-the-pass/follow-the-pass-anim.html) · [PNG](media/follow-the-pass/follow-the-pass.png) · [Excalidraw](media/follow-the-pass/follow-the-pass.excalidraw) · [Edit in Excalidraw](https://excalidraw.com/#json=yZtRxgmM5Zzl64BXsT1-y,DNP04A28RrNvco2lrc3lyQ)

### [Low-to-High: D Shot](drills/low-to-high-shot.md)

Half-ice zone entry. Carry in, drive to the dot, curl toward the boards, and pass up to the D. The D shoots and the forward drives the net.

**Tags:** `half-ice`, `zone-entry`, `passing`, `shooting`, `defence`

[Note](drills/low-to-high-shot.md) · [Drill page](drills/low-to-high-shot/) · [Animation](media/low-to-high-shot/low-to-high-shot-anim.html) · [PNG](media/low-to-high-shot/low-to-high-shot.png) · [Excalidraw](media/low-to-high-shot/low-to-high-shot.excalidraw)

### [Low-to-High: Give-and-Go](drills/low-to-high-give-and-go.md)

Same zone entry. After the low-to-high pass, the D gives it back to the forward cutting the slot, and the forward shoots.

**Tags:** `half-ice`, `zone-entry`, `passing`, `shooting`, `defence`

[Note](drills/low-to-high-give-and-go.md) · [Drill page](drills/low-to-high-give-and-go/) · [Animation](media/low-to-high-give-and-go/low-to-high-give-and-go-anim.html) · [PNG](media/low-to-high-give-and-go/low-to-high-give-and-go.png) · [Excalidraw](media/low-to-high-give-and-go/low-to-high-give-and-go.excalidraw) · [Edit in Excalidraw](https://excalidraw.com/#json=PKA09mlyorcRyYW7XvmM5,sz7tsIEBbCT4iNpaD84QZA)

### [Low-to-High: D-to-D](drills/low-to-high-d-to-d.md)

Same zone entry. The bottom D passes across to the top D, the top D shoots, and the forward screens.

**Tags:** `half-ice`, `zone-entry`, `passing`, `shooting`, `defence`

[Note](drills/low-to-high-d-to-d.md) · [Drill page](drills/low-to-high-d-to-d/) · [Animation](media/low-to-high-d-to-d/low-to-high-d-to-d-anim.html) · [PNG](media/low-to-high-d-to-d/low-to-high-d-to-d.png) · [Excalidraw](media/low-to-high-d-to-d/low-to-high-d-to-d.excalidraw) · [Edit in Excalidraw](https://excalidraw.com/#json=bSyjPWAizPxD8DlFI9vmA,zrpEIlD7lgwLffcBUvRNrA)

### [1 Up / 1 Down](drills/one-up-one-down.md)

Corner 1v1. On 'Go' the D touches the goal line and the F touches the blue line. The coach puts the puck in, the F attacks for a shot and a rebound, and the D gaps up and angles.

**Tags:** `defence`, `small-area-game`

[Note](drills/one-up-one-down.md) · [Drill page](drills/one-up-one-down/) · [Animation](media/one-up-one-down/one-up-one-down-anim.html) · [PNG](media/one-up-one-down/one-up-one-down.png) · [Excalidraw](media/one-up-one-down/one-up-one-down.excalidraw)

### [Olympic Breakout to 2-on-1](drills/olympic-breakout-pass.md)

A half-ice drill with three players: one D, a winger and a centre. The D gets the coach's rim and passes to the winger on the wall, who hits the centre curling low, and the forwards carry it up to the blue line while the D gaps up. The centre makes a tight turn around the cone on the blue line, the winger turns too, and they come back in on a 2-on-1 against the same D. Waiting lines stand in the neutral zone.

**Tags:** `half-ice`, `breakout`, `passing`, `shooting`

[Note](drills/olympic-breakout-pass.md) · [Drill page](drills/olympic-breakout-pass/) · [Animation](media/olympic-breakout-pass/olympic-breakout-pass-anim.html) · [PNG](media/olympic-breakout-pass/olympic-breakout-pass.png) · [Excalidraw](media/olympic-breakout-pass/olympic-breakout-pass.excalidraw)

### [Zone Exits: Bounce Pass](drills/zone-exit-bounce-pass.md)

Defensive-zone exits from a line in each corner. Start with a self-pass off the boards around a cone, swap the cone for a coach as a soft D, then finish with a bounce stretch pass to a teammate past the D holding the line.

**Tags:** `passing`, `breakout`

[Note](drills/zone-exit-bounce-pass.md) · [Drill page](drills/zone-exit-bounce-pass/) · [Animation](media/zone-exit-bounce-pass/zone-exit-bounce-pass-anim.html) · [PNG](media/zone-exit-bounce-pass/zone-exit-bounce-pass.png) · [Excalidraw](media/zone-exit-bounce-pass/zone-exit-bounce-pass.excalidraw) · [Edit in Excalidraw](https://excalidraw.com/#json=LYlXdSwxemY2ccKBTi6_0,j1BlMvOLs4v_knxBVl3tlQ)

### [Tip-and-Dig Shooting](drills/tip-and-dig-shooting.md)

Zone shooting with two nets: an empty net at the hash marks and the regular net with a goalie. Tip the point shot into the empty net, dig it out, and shoot on the goalie.

**Tags:** `shooting`

[Note](drills/tip-and-dig-shooting.md) · [Drill page](drills/tip-and-dig-shooting/) · [Animation](media/tip-and-dig-shooting/tip-and-dig-shooting-anim.html) · [PNG](media/tip-and-dig-shooting/tip-and-dig-shooting.png) · [Excalidraw](media/tip-and-dig-shooting/tip-and-dig-shooting.excalidraw) · [Edit in Excalidraw](https://excalidraw.com/#json=963ZHchOsI-Ys_CZvIBWr,mw1tUKfsvbjCyeP7MTChCA)

### [4-Lane Warm-up](drills/four-lane-warmup.md)

Full-ice warm-up. Cones split the ice into four lanes and one line starts in the corner. Skate lane 1 on inside edges, lane 2 with crossovers, then carry a puck two-handed in lane 3 and one-handed in lane 4, with a shot at the end of each.

**Tags:** `full-ice`, `skating`, `shooting`

[Note](drills/four-lane-warmup.md) · [Drill page](drills/four-lane-warmup/) · [Animation](media/four-lane-warmup/four-lane-warmup-anim.html) · [PNG](media/four-lane-warmup/four-lane-warmup.png) · [Excalidraw](media/four-lane-warmup/four-lane-warmup.excalidraw) · [Edit in Excalidraw](https://excalidraw.com/#json=6H_H1FHA3XMtYoFA_wdPI,jMK9cMTpa2-BUzVrkgGTMg)

### [Crossover Circles Race](drills/crossover-circles.md)

A skating race on the two end-zone faceoff circles. Each line stands on a neutral-zone faceoff dot near the blue line. Each circle has a two-cone gate at its top (the side nearest the blue line), and ONE puck sits in the middle of the ice between two cones, halfway between the blue line and the circles. Racers go in through their gate, skate around the circle with crossovers, and come out the same gate. Then they come over the top of the puck cones and tight-turn down to the puck. The first one there attacks; the loser plays D. 1-on-1 to the net and shoot. For the pivot version, see Crossover Circles: Pivot Race.

**Tags:** `skating`, `defence`, `shooting`

[Note](drills/crossover-circles.md) · [Drill page](drills/crossover-circles/) · [Animation](media/crossover-circles/crossover-circles-anim.html) · [PNG](media/crossover-circles/crossover-circles.png) · [Excalidraw](media/crossover-circles/crossover-circles.excalidraw)

### [Crossover Circles: Pivot Race](drills/crossover-circles-pivots.md)

The step-2 version of the Crossover Circles Race. Lines stand on the neutral-zone faceoff dots near the blue line, with one puck in the middle of the ice. Each racer skates into the zone and does ONE lap around the circle with a pivot at each of the 3 cones: forwards, backwards, forwards, backwards. Then turn forwards and race to the puck. First one there picks it up and shoots.

**Tags:** `skating`, `passing`, `shooting`

[Note](drills/crossover-circles-pivots.md) · [Drill page](drills/crossover-circles-pivots/) · [Animation](media/crossover-circles-pivots/crossover-circles-pivots-anim.html) · [PNG](media/crossover-circles-pivots/crossover-circles-pivots.png) · [Excalidraw](media/crossover-circles-pivots/crossover-circles-pivots.excalidraw)

### [Stops and Starts](drills/stops-and-starts.md)

Waves of skaters start on the goal line, sprint to the far blue line, stop hard, sprint back to the near blue line, stop, then finish at the far end-zone dots. The far net stays free for the goalies.

**Tags:** `skating`, `full-ice`

[Note](drills/stops-and-starts.md) · [Drill page](drills/stops-and-starts/) · [Animation](media/stops-and-starts/stops-and-starts-anim.html) · [PNG](media/stops-and-starts/stops-and-starts.png) · [Excalidraw](media/stops-and-starts/stops-and-starts.excalidraw)

### [Edges: Cone Weave](drills/cone-weave.md)

Three or four lanes of cones run from the blue line to the goal line. Skaters weave through their lane on deep edges, then return up the outside to their line.

**Tags:** `skating`

[Note](drills/cone-weave.md) · [Drill page](drills/cone-weave/) · [Animation](media/cone-weave/cone-weave-anim.html) · [PNG](media/cone-weave/cone-weave.png) · [Excalidraw](media/cone-weave/cone-weave.excalidraw)

### [Lateral Step-overs with Pivots](drills/lateral-step-overs.md)

Skaters move sideways down a lane with crossover step-overs, pivoting at each cone so they face the benches, then away from the benches, then the benches again.

**Tags:** `skating`

[Note](drills/lateral-step-overs.md) · [Drill page](drills/lateral-step-overs/) · [Animation](media/lateral-step-overs/lateral-step-overs-anim.html) · [PNG](media/lateral-step-overs/lateral-step-overs.png) · [Excalidraw](media/lateral-step-overs/lateral-step-overs.excalidraw)

### [Cone Relay with Pucks](drills/cone-relay-with-pucks.md)

Three or four lines race at once, each with 3 or 4 cones. At each cone the skater makes one pass to the next player in line and gets it back, alternating forwards with tight turns and backwards with pivots.

**Tags:** `skating`, `passing`

[Note](drills/cone-relay-with-pucks.md) · [Drill page](drills/cone-relay-with-pucks/) · [Animation](media/cone-relay-with-pucks/cone-relay-with-pucks-anim.html) · [PNG](media/cone-relay-with-pucks/cone-relay-with-pucks.png) · [Excalidraw](media/cone-relay-with-pucks/cone-relay-with-pucks.excalidraw)

### [2v2 Point Shot Small Area Game](drills/two-v-two-point-shot.md)

Groups of five at each corner net: 2 O, 2 D and a point player. The point dumps the puck in and the 2v2 starts. The team with the puck can use the point for shots. On a change of possession, regroup up to the point.

**Tags:** `small-area-game`, `shooting`, `defence`

[Note](drills/two-v-two-point-shot.md) · [Drill page](drills/two-v-two-point-shot/) · [Animation](media/two-v-two-point-shot/two-v-two-point-shot-anim.html) · [PNG](media/two-v-two-point-shot/two-v-two-point-shot.png) · [Excalidraw](media/two-v-two-point-shot/two-v-two-point-shot.excalidraw)

### [2v2 Hard Rim](drills/two-v-two-hard-rim.md)

Two lines of forwards with pucks at the hash marks and two D at the dots. The first forward rims the puck hard behind the net to the partner on the far wall, and it's 2 on 2. The D must touch the top of the circle before they can defend.

**Tags:** `small-area-game`, `passing`, `defence`

[Note](drills/two-v-two-hard-rim.md) · [Drill page](drills/two-v-two-hard-rim/) · [Animation](media/two-v-two-hard-rim/two-v-two-hard-rim-anim.html) · [PNG](media/two-v-two-hard-rim/two-v-two-hard-rim.png) · [Excalidraw](media/two-v-two-hard-rim/two-v-two-hard-rim.excalidraw)

### [3v3 Circle Game](drills/three-v-three-circle-game.md)

Two nets face each other inside a faceoff circle. It's 3 on 3, but only one player per team can be inside the circle. Outside players try to work a pass into their inside player, and they can shoot too.

**Tags:** `small-area-game`, `passing`, `shooting`

[Note](drills/three-v-three-circle-game.md) · [Drill page](drills/three-v-three-circle-game/) · [Animation](media/three-v-three-circle-game/three-v-three-circle-game-anim.html) · [PNG](media/three-v-three-circle-game/three-v-three-circle-game.png) · [Excalidraw](media/three-v-three-circle-game/three-v-three-circle-game.excalidraw)

### [Half-ice 3v3](drills/half-ice-3v3.md)

3 on 3 in half the ice. The O try to score. The D try to win the puck and pass it to the coach at the blue line. Then the D come off, the O flip to D, and three fresh skaters come on as O.

**Tags:** `small-area-game`, `half-ice`, `defence`

[Note](drills/half-ice-3v3.md) · [Drill page](drills/half-ice-3v3/) · [Animation](media/half-ice-3v3/half-ice-3v3-anim.html) · [PNG](media/half-ice-3v3/half-ice-3v3.png) · [Excalidraw](media/half-ice-3v3/half-ice-3v3.excalidraw)

### [Defend the Cone](drills/defend-the-cone.md)

A backup when you run out of nets: defend a cone instead. 1 on 1 around a faceoff circle with a cone on the dot. The attacker tries to touch the cone with the puck; the defender stays between the attacker and the cone.

**Tags:** `small-area-game`, `defence`

[Note](drills/defend-the-cone.md) · [Drill page](drills/defend-the-cone/) · [Animation](media/defend-the-cone/defend-the-cone-anim.html) · [PNG](media/defend-the-cone/defend-the-cone.png) · [Excalidraw](media/defend-the-cone/defend-the-cone.excalidraw)

### [Corner Pass to Half-Ice 1-on-1](drills/one-on-one-shooting-to-two-on-one.md)

A half-ice 1-on-1 drill with three lines. Two lines stand against the boards in the corners, and one line stands in the middle of the ice at a cone level with the tops of the faceoff circles, with the pucks. The centre player passes to the front of a corner line, then steps in to defend. The corner player carries up the wall and attacks 1-on-1, staying in their half of the zone (split down the middle), and shoots. The next rep goes to the other corner.

**Tags:** `half-ice`, `passing`, `shooting`, `defence`

[Note](drills/one-on-one-shooting-to-two-on-one.md) · [Drill page](drills/one-on-one-shooting-to-two-on-one/) · [Animation](media/one-on-one-shooting-to-two-on-one/one-on-one-shooting-to-two-on-one-anim.html) · [PNG](media/one-on-one-shooting-to-two-on-one/one-on-one-shooting-to-two-on-one.png) · [Excalidraw](media/one-on-one-shooting-to-two-on-one/one-on-one-shooting-to-two-on-one.excalidraw)

### [Mirror Angling 2v1](drills/mirror-angling-2v1.md)

A half-ice station. The F carries a loop around the cones while the D mirrors around the cone at the faceoff dot, working on angling. Then a second F joins and it's a quick 2v1 on net. Both attackers drive the net; the puck carrier can pass, shoot or delay on the wall. Uses 2 D and 4-6 F.

**Tags:** `small-area-game`, `defence`

[Note](drills/mirror-angling-2v1.md) · [Drill page](drills/mirror-angling-2v1/) · [Animation](media/mirror-angling-2v1/mirror-angling-2v1-anim.html) · [PNG](media/mirror-angling-2v1/mirror-angling-2v1.png) · [Excalidraw](media/mirror-angling-2v1/mirror-angling-2v1.excalidraw) · [Edit in Excalidraw](https://excalidraw.com/#json=PNj_Sj_tq-88-kGwGPLcF,9-JRM9DgIdxbd56pxisUjw)

### [1v1 Puck Race to 2v1](drills/puck-race-1v1-to-2v1.md)

Two players start side by side and race for a puck rimmed into the corner. The winner retrieves it and starts the attack with a low-to-high pass to a high player; the loser becomes the D. Then it's a 2v1 on net.

**Tags:** `small-area-game`, `defence`, `passing`

[Note](drills/puck-race-1v1-to-2v1.md) · [Drill page](drills/puck-race-1v1-to-2v1/) · [Animation](media/puck-race-1v1-to-2v1/puck-race-1v1-to-2v1-anim.html) · [PNG](media/puck-race-1v1-to-2v1/puck-race-1v1-to-2v1.png) · [Excalidraw](media/puck-race-1v1-to-2v1/puck-race-1v1-to-2v1.excalidraw) · [Edit in Excalidraw](https://excalidraw.com/#json=KL4tW9041BEB-XQh7Xgmf,-zxqXq6WmGDGtFSI1gIOYw)

### [Rebounds: In-tight Hands](drills/rebounds-in-tight.md)

A net-front station with small nets. Two cones sit on either side of the net. Facing the net, the player banks the puck off the net, gathers it in tight and shoots. A coach or the next player in line can bank it instead. 2-3 players per net.

**Tags:** `shooting`

[Note](drills/rebounds-in-tight.md) · [Drill page](drills/rebounds-in-tight/) · [Animation](media/rebounds-in-tight/rebounds-in-tight-anim.html) · [PNG](media/rebounds-in-tight/rebounds-in-tight.png) · [Excalidraw](media/rebounds-in-tight/rebounds-in-tight.excalidraw) · [Edit in Excalidraw](https://excalidraw.com/#json=u4NG-OQpm0b38sXS58YqP,Pr1iaBNiW94fWT4ydVqC0A)

### [Goalie Rebound Game](drills/goalie-rebound-game.md)

A goalie game for rebound control. Two nets sit side by side, each with a goalie. The coach shoots on one goalie, who tries to deflect the rebound into the other goalie's net. Switch nets after 5-10 shots and keep score.

**Tags:** `small-area-game`, `shooting`

[Note](drills/goalie-rebound-game.md) · [Drill page](drills/goalie-rebound-game/) · [Animation](media/goalie-rebound-game/goalie-rebound-game-anim.html) · [PNG](media/goalie-rebound-game/goalie-rebound-game.png) · [Excalidraw](media/goalie-rebound-game/goalie-rebound-game.excalidraw) · [Edit in Excalidraw](https://excalidraw.com/#json=kNeWmKZpnBiY3kItD8jnG,jPaA7y939n9TMuOjUR1B2A)

### [Rondo Passing Progressions](drills/rondo-passing.md)

A small-area passing game. 4-5 passers around a 20x20 ft circle (a faceoff circle works) keep the puck away from 1-2 defenders in the middle. A defender who intercepts swaps with the passer. Rotate defenders every 30-60 seconds; points for 5+ passes in a row. Build it up through the progressions.

**Tags:** `passing`, `small-area-game`

[Note](drills/rondo-passing.md) · [Drill page](drills/rondo-passing/) · [Animation](media/rondo-passing/rondo-passing-anim.html) · [PNG](media/rondo-passing/rondo-passing.png) · [Excalidraw](media/rondo-passing/rondo-passing.excalidraw) · [Edit in Excalidraw](https://excalidraw.com/#json=1iQYrQZ1I5S0RjrQhcTch,13-N7oyKVGGFOjJQSDirxg)

### [Zone Entries: Delay](drills/zone-entry-delay.md)

Two delay variations of the zone entry. Delay: carry in wide, stop and curl back up the wall to buy time, then attack the net. Delay, low-to-slot (dynamic): carry in and delay, then hit a catcher streaking to the net for a catch-and-shoot from the slot. The other two variations in this progression match Low-to-High: Give-and-Go and Low-to-High: D-to-D. Can also be run in the neutral zone or on small ice.

**Tags:** `zone-entry`, `half-ice`, `passing`, `shooting`

[Note](drills/zone-entry-delay.md) · [Drill page](drills/zone-entry-delay/) · [Animation](media/zone-entry-delay/zone-entry-delay-anim.html) · [PNG](media/zone-entry-delay/zone-entry-delay.png) · [Excalidraw](media/zone-entry-delay/zone-entry-delay.excalidraw) · [Edit in Excalidraw](https://excalidraw.com/#json=TJzl0IijD_CzkKYm4eW1D,6A0X16BgbiGJhEK0to_aoQ)

### [Give-and-Go to Shot](drills/give-and-go-shot.md)

A half-ice skate, pass and shoot combo built around the give-and-go, the first passing play U11s use in games. The player skates up the wall from the corner, takes a pass from the coach and gives it right back, rounds a pylon near the red line, takes a second pass from the coach and drives in for a shot. Adapted from Hockey Canada's U11 (Atom) skate/shoot combo.

**Tags:** `half-ice`, `passing`, `shooting`

[Note](drills/give-and-go-shot.md) · [Drill page](drills/give-and-go-shot/) · [Animation](media/give-and-go-shot/give-and-go-shot-anim.html) · [PNG](media/give-and-go-shot/give-and-go-shot.png) · [Excalidraw](media/give-and-go-shot/give-and-go-shot.excalidraw)

### [Stationary Partner Passing](drills/stationary-partner-passing.md)

The U11 starting point for passing. Everyone pairs up with one puck, standing 10-13 ft (3-4 m) apart. Pass forehand back and forth, then backhand, then switch sides so the other player works the backhand. Step further apart as the passes get crisp. Good as a quick station or warm-up; works anywhere on the ice.

**Tags:** `passing`

[Note](drills/stationary-partner-passing.md) · [Drill page](drills/stationary-partner-passing/) · [Animation](media/stationary-partner-passing/stationary-partner-passing-anim.html) · [PNG](media/stationary-partner-passing/stationary-partner-passing.png) · [Excalidraw](media/stationary-partner-passing/stationary-partner-passing.excalidraw) · [Edit in Excalidraw](https://excalidraw.com/#json=xMvVjvCJChlDuDz-PcGzO,udng8Sg37DOB2i0mem5KFw)

### [Breakout: D to the Wall](drills/d-to-wall-breakout.md)

The core breakout pattern with two players (Weiss Tech phase 1). The forward passes to the D on the dot, then loops low and opens up on the half-wall. The D skates the puck behind the net and passes to the forward on the wall, who carries up the boards and curls at a cone near the red line. The D doesn't stand still: after the pass the D steps up, then skates backwards and defends the forward 1-on-1 back into the zone.

**Tags:** `half-ice`, `breakout`, `passing`, `defence`

[Note](drills/d-to-wall-breakout.md) · [Drill page](drills/d-to-wall-breakout/) · [Animation](media/d-to-wall-breakout/d-to-wall-breakout-anim.html) · [PNG](media/d-to-wall-breakout/d-to-wall-breakout.png) · [Excalidraw](media/d-to-wall-breakout/d-to-wall-breakout.excalidraw)

### [D-to-Wall Breakout to 2-on-1](drills/d-to-wall-breakout-2-on-1.md)

The 2-on-1 version of Breakout: D to the Wall. Same start: the winger passes to the D on the dot and gets open on the half-wall, and the D skates it behind the net and hits the winger. Then the winger carries up the wall while a centre from the second line swings out with him. Both curl at a cone near the red line and attack 2-on-1 against the D who made the pass. The D steps up, then skates backwards and takes away the pass.

**Tags:** `half-ice`, `breakout`, `passing`, `defence`, `shooting`

[Note](drills/d-to-wall-breakout-2-on-1.md) · [Drill page](drills/d-to-wall-breakout-2-on-1/) · [Animation](media/d-to-wall-breakout-2-on-1/d-to-wall-breakout-2-on-1-anim.html) · [PNG](media/d-to-wall-breakout-2-on-1/d-to-wall-breakout-2-on-1.png) · [Excalidraw](media/d-to-wall-breakout-2-on-1/d-to-wall-breakout-2-on-1.excalidraw)

### [Controlled-Skating Breakout](drills/controlled-skating-breakout.md)

A timing and support drill for young players (Weiss Tech). The forward passes to the D, then skates slowly through four receiving spots marked with cones (high slot, low corner, half-wall, high on the wall), showing a target at each one. The D skates the puck behind the net and passes when the forward arrives at a spot, then the forward attacks 1-on-0. This half-ice version curls at a cone near the red line and attacks the same net.

**Tags:** `half-ice`, `breakout`, `passing`

[Note](drills/controlled-skating-breakout.md) · [Drill page](drills/controlled-skating-breakout/) · [Animation](media/controlled-skating-breakout/controlled-skating-breakout-anim.html) · [PNG](media/controlled-skating-breakout/controlled-skating-breakout.png) · [Excalidraw](media/controlled-skating-breakout/controlled-skating-breakout.excalidraw)

### [Wide Entry, Drive the Net](drills/wide-entry-drive-net.md)

The simplest U11 zone entry: wide with speed, then drive the net. The player carries the puck wide over the blue line, keeps their feet moving around a cone inside the zone, cuts to the net and shoots, then follows the shot for the rebound. Progression: add a D at the blue line for a 1-on-1. From a Hockey Canada U11 zone-entry station.

**Tags:** `half-ice`, `zone-entry`, `shooting`

[Note](drills/wide-entry-drive-net.md) · [Drill page](drills/wide-entry-drive-net/) · [Animation](media/wide-entry-drive-net/wide-entry-drive-net-anim.html) · [PNG](media/wide-entry-drive-net/wide-entry-drive-net.png) · [Excalidraw](media/wide-entry-drive-net/wide-entry-drive-net.excalidraw) · [Edit in Excalidraw](https://excalidraw.com/#json=QggkHSIQB9fxeKdPa58M0,oq0VSZv6oSIBDI1Ts_ZAvg)

### [Three-Lane Wave Shooting](drills/three-lane-wave-shooting.md)

Lots of shots and simple to run. Three lines wait at the red line (left, middle, right lanes), each with pucks. One player from each lane carries in and shoots, one after another, and clears out to the side so the next shooter has a clear lane. The goalie gets a short reset between waves. From a Hockey Canada U9 practice plan.

**Tags:** `half-ice`, `shooting`

[Note](drills/three-lane-wave-shooting.md) · [Drill page](drills/three-lane-wave-shooting/) · [Animation](media/three-lane-wave-shooting/three-lane-wave-shooting-anim.html) · [PNG](media/three-lane-wave-shooting/three-lane-wave-shooting.png) · [Excalidraw](media/three-lane-wave-shooting/three-lane-wave-shooting.excalidraw)

### [2-on-0 Wide and Middle](drills/two-on-zero-wide-and-middle.md)

Teaches one rule kids can remember: one goes wide, one drives the net. The puck carrier enters wide while the partner drives the middle lane to the back post. The carrier cuts in and shoots (or passes across to the back post), and both attackers go to the net for the rebound. Then switch lanes.

**Tags:** `half-ice`, `zone-entry`, `shooting`

[Note](drills/two-on-zero-wide-and-middle.md) · [Drill page](drills/two-on-zero-wide-and-middle/) · [Animation](media/two-on-zero-wide-and-middle/two-on-zero-wide-and-middle-anim.html) · [PNG](media/two-on-zero-wide-and-middle/two-on-zero-wide-and-middle.png) · [Excalidraw](media/two-on-zero-wide-and-middle/two-on-zero-wide-and-middle.excalidraw)

### [Figure-8s with Pivots](drills/figure-8-pivots.md)

A simple pivot drill. Players skate a figure-8 around the two end-zone circles: the top circle skating forwards, then on the bottom circle pivot from forwards to backwards at the first cone and back to forwards at the second. Pivots are the U10-U11 skill coaches most often skip, and they're needed for defence and for opening up to receive a pass. Add a puck once players are comfortable.

**Tags:** `skating`

[Note](drills/figure-8-pivots.md) · [Drill page](drills/figure-8-pivots/) · [Animation](media/figure-8-pivots/figure-8-pivots-anim.html) · [PNG](media/figure-8-pivots/figure-8-pivots.png) · [Excalidraw](media/figure-8-pivots/figure-8-pivots.excalidraw)

### [Full-Ice Figure-8 Shooting](drills/full-ice-figure-8-shot.md)

A full-ice skating drill with a puck and a shot. Each player carries up the wall, swings through centre ice, curls around the far circle and cuts to the net to shoot. Lines in opposite corners go at the same time, so the two paths make a figure-8 through the middle.

**Tags:** `full-ice`, `skating`, `shooting`

[Note](drills/full-ice-figure-8-shot.md) · [Drill page](drills/full-ice-figure-8-shot/) · [Animation](media/full-ice-figure-8-shot/full-ice-figure-8-shot-anim.html) · [PNG](media/full-ice-figure-8-shot/full-ice-figure-8-shot.png) · [Excalidraw](media/full-ice-figure-8-shot/full-ice-figure-8-shot.excalidraw)

### [Two-Line 2-on-0 Flow](drills/two-line-2-on-0-flow.md)

Partners pass back and forth in two lanes the whole length of the ice, then attack 2-on-0: the winger passes to the centre in the middle for the shot and drives the net. A pair from the other end goes at the same time on the other half of the ice, so everyone stays busy.

**Tags:** `full-ice`, `passing`, `shooting`

[Note](drills/two-line-2-on-0-flow.md) · [Drill page](drills/two-line-2-on-0-flow/) · [Animation](media/two-line-2-on-0-flow/two-line-2-on-0-flow-anim.html) · [PNG](media/two-line-2-on-0-flow/two-line-2-on-0-flow.png) · [Excalidraw](media/two-line-2-on-0-flow/two-line-2-on-0-flow.excalidraw)

### [Breakout to 1-on-1](drills/breakout-to-1-on-1.md)

A breakout pass that turns into a full-length 1-on-1. The D skates the puck out of the corner and passes to the forward on the wall, then pivots and skates backward. The forward carries up the ice and tries to beat the D for a shot on the far goalie.

**Tags:** `full-ice`, `breakout`, `passing`, `defence`, `shooting`

[Note](drills/breakout-to-1-on-1.md) · [Drill page](drills/breakout-to-1-on-1/) · [Animation](media/breakout-to-1-on-1/breakout-to-1-on-1-anim.html) · [PNG](media/breakout-to-1-on-1/breakout-to-1-on-1.png) · [Excalidraw](media/breakout-to-1-on-1/breakout-to-1-on-1.excalidraw)

### [Stickhandling Obstacle Course](drills/stickhandling-obstacle-course.md)

A puck-control course in one zone. Skaters weave a line of cones, pull the puck through a two-cone gate, slide the puck under a raised stick and step over it, then curl into the slot and shoot. The next skater goes when the one ahead reaches the gate.

**Tags:** `skating`, `stickhandling`, `shooting`

[Note](drills/stickhandling-obstacle-course.md) · [Drill page](drills/stickhandling-obstacle-course/) · [Animation](media/stickhandling-obstacle-course/stickhandling-obstacle-course-anim.html) · [PNG](media/stickhandling-obstacle-course/stickhandling-obstacle-course.png) · [Excalidraw](media/stickhandling-obstacle-course/stickhandling-obstacle-course.excalidraw)

### [Tight Turns Around the Dots](drills/tight-turns-dots.md)

A full-ice edge drill. Skaters start in the corner and skate the length of the ice, doing a full tight turn around five faceoff dots in a zig-zag: an end-zone dot, a neutral-zone dot, centre ice, the other neutral-zone dot, and the far end-zone dot. Run it without pucks first, then with pucks.

**Tags:** `full-ice`, `skating`

[Note](drills/tight-turns-dots.md) · [Drill page](drills/tight-turns-dots/) · [Animation](media/tight-turns-dots/tight-turns-dots-anim.html) · [PNG](media/tight-turns-dots/tight-turns-dots.png) · [Excalidraw](media/tight-turns-dots/tight-turns-dots.excalidraw)

### [Explosive Starts Race](drills/explosive-starts-race.md)

A quick race for first-step speed. Two lines stand on the goal line. A pair races to the blue line using a V-start, then glides back along the boards. Next round the pair uses a crossover start, standing sideways and crossing over on the first step.

**Tags:** `skating`

[Note](drills/explosive-starts-race.md) · [Drill page](drills/explosive-starts-race/) · [Animation](media/explosive-starts-race/explosive-starts-race-anim.html) · [PNG](media/explosive-starts-race/explosive-starts-race.png) · [Excalidraw](media/explosive-starts-race/explosive-starts-race.excalidraw)

### [Backward C-Cuts](drills/backward-c-cuts.md)

A full-ice backwards skating drill in waves. Four lanes start on the goal line and skate backwards with C-cuts to the far blue line, then glide back along the boards. Variation: skate forwards to the red line, pivot, then skate backwards to the far blue line.

**Tags:** `full-ice`, `skating`

[Note](drills/backward-c-cuts.md) · [Drill page](drills/backward-c-cuts/) · [Animation](media/backward-c-cuts/backward-c-cuts-anim.html) · [PNG](media/backward-c-cuts/backward-c-cuts.png) · [Excalidraw](media/backward-c-cuts/backward-c-cuts.excalidraw)

### [Triangle Passing on the Move](drills/triangle-passing-on-the-move.md)

A three-player passing rush. Three lines start at centre ice. The middle player passes to a wing, the wing passes across to the far wing, and the far wing passes back to the middle player driving the net, who shoots. Everyone switches lines.

**Tags:** `half-ice`, `passing`, `shooting`

[Note](drills/triangle-passing-on-the-move.md) · [Drill page](drills/triangle-passing-on-the-move/) · [Animation](media/triangle-passing-on-the-move/triangle-passing-on-the-move-anim.html) · [PNG](media/triangle-passing-on-the-move/triangle-passing-on-the-move.png) · [Excalidraw](media/triangle-passing-on-the-move/triangle-passing-on-the-move.excalidraw)

### [Backhand Shooting](drills/backhand-shooting.md)

A backhand-only shooting drill. One line comes into the slot and takes a backhand shot. The other line drives the net from the wing and puts a backhand on the far post. Switch lines after each shot.

**Tags:** `half-ice`, `shooting`

[Note](drills/backhand-shooting.md) · [Drill page](drills/backhand-shooting/) · [Animation](media/backhand-shooting/backhand-shooting-anim.html) · [PNG](media/backhand-shooting/backhand-shooting.png) · [Excalidraw](media/backhand-shooting/backhand-shooting.excalidraw)

### [Puck Protection in the Circle](drills/puck-protection-circle.md)

A 1-on-1 puck protection battle in both end-zone circles. The puck carrier must stay inside the circle and keep the puck for 10 seconds, using their body and edges. The defender tries to knock the puck out of the circle. Then switch roles and the next pair goes.

**Tags:** `small-area-game`, `defence`, `stickhandling`

[Note](drills/puck-protection-circle.md) · [Drill page](drills/puck-protection-circle/) · [Animation](media/puck-protection-circle/puck-protection-circle-anim.html) · [PNG](media/puck-protection-circle/puck-protection-circle.png) · [Excalidraw](media/puck-protection-circle/puck-protection-circle.excalidraw)

### [Sharks and Minnows](drills/sharks-and-minnows.md)

A fun stickhandling game. Minnows with pucks start on the blue line and try to cross the zone to the goal line. Sharks in the middle knock pucks away. Lose your puck and you become a shark. Go back and forth until one minnow is left.

**Tags:** `small-area-game`, `stickhandling`

[Note](drills/sharks-and-minnows.md) · [Drill page](drills/sharks-and-minnows/) · [Animation](media/sharks-and-minnows/sharks-and-minnows-anim.html) · [PNG](media/sharks-and-minnows/sharks-and-minnows.png) · [Excalidraw](media/sharks-and-minnows/sharks-and-minnows.excalidraw)

### [Edge Work Along the Boards](drills/edge-work-boards.md)

An edges drill using the boards as a guide. Skaters snake along the boards on inside and outside edges, use C-cuts around the corner, then glide on one foot from the goal line to the far faceoff dot. Switch sides so both feet get work.

**Tags:** `skating`

[Note](drills/edge-work-boards.md) · [Drill page](drills/edge-work-boards/) · [Animation](media/edge-work-boards/edge-work-boards-anim.html) · [PNG](media/edge-work-boards/edge-work-boards.png) · [Excalidraw](media/edge-work-boards/edge-work-boards.excalidraw)

### [Shooting in Stride](drills/shooting-in-stride.md)

A shooting drill for catching and shooting with your feet moving. Shooters start at the blue line and skate into the high slot. A passer in the corner leads them with a pass, and they shoot in stride without stopping. Shooters and passers switch lines.

**Tags:** `half-ice`, `passing`, `shooting`

[Note](drills/shooting-in-stride.md) · [Drill page](drills/shooting-in-stride/) · [Animation](media/shooting-in-stride/shooting-in-stride-anim.html) · [PNG](media/shooting-in-stride/shooting-in-stride.png) · [Excalidraw](media/shooting-in-stride/shooting-in-stride.excalidraw)

### [Saucer Pass Over a Stick](drills/saucer-pass-over-stick.md)

A partner passing drill for the saucer pass. Partners stand about 20 feet apart with a stick laid flat on the ice between them. They pass back and forth, lifting the puck just over the stick so it lands flat. Forehand first, then backhand.

**Tags:** `passing`

[Note](drills/saucer-pass-over-stick.md) · [Drill page](drills/saucer-pass-over-stick/) · [Animation](media/saucer-pass-over-stick/saucer-pass-over-stick-anim.html) · [PNG](media/saucer-pass-over-stick/saucer-pass-over-stick.png) · [Excalidraw](media/saucer-pass-over-stick/saucer-pass-over-stick.excalidraw)

### [Net-Front Tips and Screens](drills/net-front-tips-screens.md)

A net-front drill. A forward goes to the front of the net and gets a stick on the ice. A D at the point shoots low and on net. The forward tips the shot or screens the goalie, then looks for the rebound. Switch lines each rep.

**Tags:** `half-ice`, `shooting`, `defence`

[Note](drills/net-front-tips-screens.md) · [Drill page](drills/net-front-tips-screens/) · [Animation](media/net-front-tips-screens/net-front-tips-screens-anim.html) · [PNG](media/net-front-tips-screens/net-front-tips-screens.png) · [Excalidraw](media/net-front-tips-screens/net-front-tips-screens.excalidraw)

### [Neutral-Zone Regroup: D to D to Swing](drills/nz-regroup-d-to-d.md)

A simple regroup in the neutral zone. Two D stand near centre ice. One D passes across to the other while a forward swings through the middle with speed. The D hits the swinging forward, who attacks and shoots.

**Tags:** `half-ice`, `passing`, `breakout`, `shooting`

[Note](drills/nz-regroup-d-to-d.md) · [Drill page](drills/nz-regroup-d-to-d/) · [Animation](media/nz-regroup-d-to-d/nz-regroup-d-to-d-anim.html) · [PNG](media/nz-regroup-d-to-d/nz-regroup-d-to-d.png) · [Excalidraw](media/nz-regroup-d-to-d/nz-regroup-d-to-d.excalidraw)

### [3-on-2 Rush](drills/three-on-two-rush.md)

A simple 3-on-2. Three forwards start at centre ice and attack two D who skate backwards from the blue line. The puck goes wide, the middle forward drives the net, and the far wing goes to the back post. The puck carrier shoots for a rebound.

**Tags:** `half-ice`, `passing`, `shooting`, `defence`

[Note](drills/three-on-two-rush.md) · [Drill page](drills/three-on-two-rush/) · [Animation](media/three-on-two-rush/three-on-two-rush-anim.html) · [PNG](media/three-on-two-rush/three-on-two-rush.png) · [Excalidraw](media/three-on-two-rush/three-on-two-rush.excalidraw)

### [Backchecking: 2-on-1 to 2-on-2](drills/backcheck-2on1-to-2on2.md)

A 2-on-1 that turns into a 2-on-2. Two forwards attack one D. A backchecker leaves a little later and hustles back to take away the forward without the puck. The puck carrier has no pass and must shoot.

**Tags:** `half-ice`, `defence`, `shooting`

[Note](drills/backcheck-2on1-to-2on2.md) · [Drill page](drills/backcheck-2on1-to-2on2/) · [Animation](media/backcheck-2on1-to-2on2/backcheck-2on1-to-2on2-anim.html) · [PNG](media/backcheck-2on1-to-2on2/backcheck-2on1-to-2on2.png) · [Excalidraw](media/backcheck-2on1-to-2on2/backcheck-2on1-to-2on2.excalidraw)

### [Goalie Warm-up Shooting Sequence](drills/goalie-warmup-sequence.md)

A structured goalie warm-up. Shooters take one shot at a time from three spots in a set order: the slot, one angle, the other angle, then a shot in tight. Shots are low and on net so the goalie can find the puck and get moving.

**Tags:** `shooting`

[Note](drills/goalie-warmup-sequence.md) · [Drill page](drills/goalie-warmup-sequence/) · [Animation](media/goalie-warmup-sequence/goalie-warmup-sequence-anim.html) · [PNG](media/goalie-warmup-sequence/goalie-warmup-sequence.png) · [Excalidraw](media/goalie-warmup-sequence/goalie-warmup-sequence.excalidraw)

### [Circle-Swing Pass and Drive](drills/circle-swing-double-shot.md)

A skating, passing and shooting drill. A player starts beside the goal-line cone, takes a puck and skates a full loop around the closest faceoff dot, then passes to a receiver on the red line. The receiver loops a cone at centre ice and drives the net to shoot and score. The passer skates to the red line to be the next receiver, and the receiver goes to the back of the line.

**Tags:** `half-ice`, `skating`, `passing`, `shooting`

[Note](drills/circle-swing-double-shot.md) · [Drill page](drills/circle-swing-double-shot/) · [Animation](media/circle-swing-double-shot/circle-swing-double-shot-anim.html) · [PNG](media/circle-swing-double-shot/circle-swing-double-shot.png) · [Excalidraw](media/circle-swing-double-shot/circle-swing-double-shot.excalidraw)

### [Backward Transition Passing](drills/backward-transition-passing.md)

A backward-skating and passing drill run in both end-zone circles at once. Players skate forward to a cone, pivot, and skate backward around the outside of the circle. A coach toward the blue line passes twice, and each time the player one-touches it straight back while still skating backward. No net or shots needed, so it works well as a warm-up for everyone, not just D.

**Tags:** `half-ice`, `skating`, `passing`, `defence`

[Note](drills/backward-transition-passing.md) · [Drill page](drills/backward-transition-passing/) · [Animation](media/backward-transition-passing/backward-transition-passing-anim.html) · [PNG](media/backward-transition-passing/backward-transition-passing.png) · [Excalidraw](media/backward-transition-passing/backward-transition-passing.excalidraw)

### [Full-Ice 5-on-0 Breakout](drills/full-ice-5-on-0-breakout.md)

The classic 5-on-0 breakout, run both ways. The coach dumps the puck in, the D retrieve and go D-to-D, then up the wall to the winger, who bumps it off the boards to the centre. All five rush the length of the ice to a shot on the far net. On the whistle the same three forwards come back the other way with the D pair from that end, and the first pair stays there.

**Tags:** `full-ice`, `breakout`, `passing`, `defence`, `shooting`

[Note](drills/full-ice-5-on-0-breakout.md) · [Drill page](drills/full-ice-5-on-0-breakout/) · [Animation](media/full-ice-5-on-0-breakout/full-ice-5-on-0-breakout-anim.html) · [PNG](media/full-ice-5-on-0-breakout/full-ice-5-on-0-breakout.png) · [Excalidraw](media/full-ice-5-on-0-breakout/full-ice-5-on-0-breakout.excalidraw)

### [Special One II](drills/special-one-ii.md)

A busy full-ice timing drill with two pucks going at once. At the left end, a forward takes a lead pass, swings around the centre circle, passes to the D and gets it back after the D wheels the net. At the right end, a forward carries around the circle, passes to the D, gets it back in the slot and bumps it up to a forward heading the other way. Then one forward attacks the left net 1-on-1 against the D who stays in to defend, while the other two attack 2-on-1 against the D at the right end. Walk it through slowly the first time. Adapted from a drill by Oldrich Jindra (CoachThem).

**Tags:** `full-ice`, `passing`, `shooting`, `defence`

[Note](drills/special-one-ii.md) · [Drill page](drills/special-one-ii/) · [Animation](media/special-one-ii/special-one-ii-anim.html) · [PNG](media/special-one-ii/special-one-ii.png) · [Excalidraw](media/special-one-ii/special-one-ii.excalidraw)

### [Circle Bump Passes](drills/circle-bump-passes.md)

A passing and edges drill that runs in both end-zone circles at once. A passer stands on each faceoff dot with pucks, and 4 pylons sit around each circle. The skater, without a puck, does one lap counter-clockwise: at each pylon they take a pass from the middle and bump it straight back. That's 4 forehand touches. Then they reverse and do a lap clockwise with 4 more touches on the backhand. Two laps, both directions, 8 touches. Then back of the line and the next skater goes.

**Tags:** `skating`, `passing`

[Note](drills/circle-bump-passes.md) · [Drill page](drills/circle-bump-passes/) · [Animation](media/circle-bump-passes/circle-bump-passes-anim.html) · [PNG](media/circle-bump-passes/circle-bump-passes.png) · [Excalidraw](media/circle-bump-passes/circle-bump-passes.excalidraw)

### [Dump and Chase](drills/dump-and-chase.md)

A basic 5-on-5 tactic. F1 leads the rush by a few strides, with F2 and F3 trailing in the middle and far-wall lanes. When the strong-side D and a backchecker swarm the carrier and there is no lane, F1 dumps the puck into the weak-side corner — the one opposite the carrier and the swarm. The weak-side D is in that race and only a step ahead, so F2 and F3 have to battle for the puck rather than pick it up free. F2 wins the battle and fires a hard pass to F1 at the back post, who taps it in. The attacking D stay back near their own blue line. Dump only when you cannot carry it in.

**Tags:** `full-ice`, `zone-entry`, `tactics`

[Note](drills/dump-and-chase.md) · [Drill page](drills/dump-and-chase/) · [Animation](media/dump-and-chase/dump-and-chase-anim.html) · [PNG](media/dump-and-chase/dump-and-chase.png) · [Excalidraw](media/dump-and-chase/dump-and-chase.excalidraw)

### [Zone Exit: Skate the Weak Side](drills/zone-exit-skate-weak-side.md)

A common failing: our D get the puck in our corner and throw it up the strong-side wall. That almost always turns over, because their D is pinching. Instead, go behind the net, use it as a shield, skate out the weak side, and pass to the winger on the weak-side boards. The centre stays low in support, the strong-side winger stays on the wall, and D2 stays in the far corner.

**Tags:** `half-ice`, `tactics`, `breakout`, `passing`, `defence`

[Note](drills/zone-exit-skate-weak-side.md) · [Drill page](drills/zone-exit-skate-weak-side/) · [Animation](media/zone-exit-skate-weak-side/zone-exit-skate-weak-side-anim.html) · [PNG](media/zone-exit-skate-weak-side/zone-exit-skate-weak-side.png) · [Excalidraw](media/zone-exit-skate-weak-side/zone-exit-skate-weak-side.excalidraw)

### [Zone Exit: Reverse to Partner](drills/zone-exit-reverse.md)

Same setup as skating it out the weak side: D1 has the puck in our corner, and rimming it up the strong-side wall will turn over. This time D1 banks the puck off the end boards behind the net to D2, who is waiting in the far corner. D2 then makes a play up the weak-side wall to the winger. D2 talks, calls "over", and stays in that far corner so the reverse has a target.

**Tags:** `half-ice`, `tactics`, `breakout`, `passing`, `defence`

[Note](drills/zone-exit-reverse.md) · [Drill page](drills/zone-exit-reverse/) · [Animation](media/zone-exit-reverse/zone-exit-reverse-anim.html) · [PNG](media/zone-exit-reverse/zone-exit-reverse.png) · [Excalidraw](media/zone-exit-reverse/zone-exit-reverse.excalidraw)

### [Dump, Fetch & Back-Post Finish](drills/dump-fetch-back-post.md)

A two-player building block for dump and chase. F1 carries over the blue line and dumps the puck into the far, weak-side corner. F2 races in to fetch it while F1 drives to the back post. F2 sends a pass from below the goal line across to the back post, and F1 buries it. Then they switch lines.

**Tags:** `half-ice`, `zone-entry`, `passing`, `shooting`

[Note](drills/dump-fetch-back-post.md) · [Drill page](drills/dump-fetch-back-post/) · [Animation](media/dump-fetch-back-post/dump-fetch-back-post-anim.html) · [PNG](media/dump-fetch-back-post/dump-fetch-back-post.png) · [Excalidraw](media/dump-fetch-back-post/dump-fetch-back-post.excalidraw)

### [2-D, 1-F Breakout Pass](drills/2d-1f-breakout-pass.md)

A two-D, one-forward breakout. Two D lines start at the boards on the blue line, and a forward starts in the middle. The coach dumps the puck into the corner. D1 retrieves it, D2 drops to the far side for support, and F curls low and opens up in the middle. D1 takes the puck out of the corner and makes a D-to-D pass behind the net to D2, who hits F in the middle. F carries out over the blue line. Then they rotate.

**Tags:** `half-ice`, `breakout`, `passing`, `defence`

[Note](drills/2d-1f-breakout-pass.md) · [Drill page](drills/2d-1f-breakout-pass/) · [Animation](media/2d-1f-breakout-pass/2d-1f-breakout-pass-anim.html) · [PNG](media/2d-1f-breakout-pass/2d-1f-breakout-pass.png) · [Excalidraw](media/2d-1f-breakout-pass/2d-1f-breakout-pass.excalidraw)

### [3-on-0 Breakout Weave to Entry](drills/three-on-zero-breakout-weave.md)

A full-ice 3-on-0 to teach the exit-to-entry habit: one pass off the wall, two passes through the neutral zone, then a possession entry and a shot. The coach starts the puck from the defensive-zone goal line. F1 (strong-side wing) takes the exit pass, F2 slashes through the middle, and F3 stretches the far wing. F1 bumps to F2, F2 kicks wide to F3 before the offensive blue line, and F3 enters with the puck while F1 drives the net and F2 trails the high slot.

**Tags:** `full-ice`, `breakout`, `passing`, `zone-entry`, `shooting`

[Note](drills/three-on-zero-breakout-weave.md) · [Drill page](drills/three-on-zero-breakout-weave/) · [Animation](media/three-on-zero-breakout-weave/three-on-zero-breakout-weave-anim.html) · [PNG](media/three-on-zero-breakout-weave/three-on-zero-breakout-weave.png) · [Excalidraw](media/three-on-zero-breakout-weave/three-on-zero-breakout-weave.excalidraw)

### [Breakout to Regroup 3-on-2](drills/breakout-regroup-3-on-2.md)

A full-ice, game-like tactic with one puck. Our three forwards and two D break out in the defensive zone. The D-to-D happens up in our end, near the blue line, and then the forwards make a 3-on-2 possession entry against two opponent D who start on the dots just outside their blue, then gap back as the forwards attack. D1 exits to F1 on the wall. F1 skates toward our blue and turns the puck back to the D. The D-to-D stays in our zone, just inside the blue. A D hits F2 through the middle, F2 kicks wide to F3 before the far blue, and the three forwards enter and shoot.

**Tags:** `full-ice`, `tactics`, `breakout`, `passing`, `zone-entry`, `shooting`

[Note](drills/breakout-regroup-3-on-2.md) · [Drill page](drills/breakout-regroup-3-on-2/) · [Animation](media/breakout-regroup-3-on-2/breakout-regroup-3-on-2-anim.html) · [PNG](media/breakout-regroup-3-on-2/breakout-regroup-3-on-2.png) · [Excalidraw](media/breakout-regroup-3-on-2/breakout-regroup-3-on-2.excalidraw)

### [3-on-2 Transition: Two-Pass Rule](drills/three-on-two-two-pass-transition.md)

A full-ice 3-on-2 transition with one puck and a two-pass rule in the neutral zone. Our three forwards and D1 exit under pressure from one opponent forechecker, then attack two opponent D holding the far blue line. D1 makes a crisp exit pass to F1 on the wall. F1 hits F2 in the middle (pass one). F2 moves it wide to F3 before the offensive blue (pass two) while F2 drives the middle and F1 trails. F3 enters with possession, or feeds the middle drive / trailer, for a shot.

**Tags:** `full-ice`, `tactics`, `breakout`, `passing`, `zone-entry`, `shooting`

[Note](drills/three-on-two-two-pass-transition.md) · [Drill page](drills/three-on-two-two-pass-transition/) · [Animation](media/three-on-two-two-pass-transition/three-on-two-two-pass-transition-anim.html) · [PNG](media/three-on-two-two-pass-transition/three-on-two-two-pass-transition.png) · [Excalidraw](media/three-on-two-two-pass-transition/three-on-two-two-pass-transition.excalidraw)

### [5-on-0 Breakout: Wing Switch](drills/five-on-zero-breakout-wing-switch.md)

A full-ice 5-on-0 that puts the mandatory wing switch on the exit-to-entry. D1 retrieves below the goal line and hits F1 on the strong-side wall. F1 bumps to F2 (centre) slashing through the middle. F2 must switch it to F3 on the opposite wing before the offensive blue line. F3 carries in with possession, F1 drives the net, F2 stays in the high slot as the trailer, and F3 shoots. D1 and D2 follow up and hold the far blue line.

**Tags:** `full-ice`, `breakout`, `passing`, `zone-entry`, `defence`, `shooting`

[Note](drills/five-on-zero-breakout-wing-switch.md) · [Drill page](drills/five-on-zero-breakout-wing-switch/) · [Animation](media/five-on-zero-breakout-wing-switch/five-on-zero-breakout-wing-switch-anim.html) · [PNG](media/five-on-zero-breakout-wing-switch/five-on-zero-breakout-wing-switch.png) · [Excalidraw](media/five-on-zero-breakout-wing-switch/five-on-zero-breakout-wing-switch.excalidraw)

### [Keep Away with a Neutral Bumper](drills/keep-away-neutral-bumper.md)

A small-area passing game for U11. Three attackers keep the puck away from two defenders, and one neutral bumper always plays for the team with the puck. Complete five passes in a row to score a point. Short 30-45 second shifts. Teaches support, getting open, and passing with your head up.

**Tags:** `small-area-game`, `passing`

[Note](drills/keep-away-neutral-bumper.md) · [Drill page](drills/keep-away-neutral-bumper/) · [Animation](media/keep-away-neutral-bumper/keep-away-neutral-bumper-anim.html) · [PNG](media/keep-away-neutral-bumper/keep-away-neutral-bumper.png) · [Excalidraw](media/keep-away-neutral-bumper/keep-away-neutral-bumper.excalidraw)

### [2v2 Down Low](drills/two-v-two-down-low.md)

A tight 2-on-2 below the dots with a goalie in net. The coach feeds a puck from the corner (or the point). Kids take quick shots, hunt rebounds, and battle in front. Short 30-45 second shifts. Simple and competitive for U11.

**Tags:** `small-area-game`, `shooting`, `defence`

[Note](drills/two-v-two-down-low.md) · [Drill page](drills/two-v-two-down-low/) · [Animation](media/two-v-two-down-low/two-v-two-down-low-anim.html) · [PNG](media/two-v-two-down-low/two-v-two-down-low.png) · [Excalidraw](media/two-v-two-down-low/two-v-two-down-low.excalidraw)

### [Three-Zone Game](drills/three-zone-game.md)

A half-ice 3-on-3 with two nets and cones splitting the ice into three zones: Exit, Pass only, and Entry. The puck has to go through every zone. In the middle zone players may pass but may not carry. Use it to practise the exit-pass-entry idea: receive for the exit, pass through the middle with possession, then enter and shoot. Short 30-45 second shifts.

**Tags:** `small-area-game`, `half-ice`, `passing`, `breakout`, `zone-entry`

[Note](drills/three-zone-game.md) · [Drill page](drills/three-zone-game/) · [Animation](media/three-zone-game/three-zone-game-anim.html) · [PNG](media/three-zone-game/three-zone-game.png) · [Excalidraw](media/three-zone-game/three-zone-game.excalidraw)

### [Gates Game](drills/gates-game.md)

A small-area skating and puck-control game. Pairs of cones make gates around the zone. In a 2v2 or 3v3, a team scores by skating or passing the puck through any gate. Teaches edges, turning, and heads-up puck control. Short 30-45 second shifts.

**Tags:** `small-area-game`, `skating`, `stickhandling`

[Note](drills/gates-game.md) · [Drill page](drills/gates-game/) · [Animation](media/gates-game/gates-game-anim.html) · [PNG](media/gates-game/gates-game.png) · [Excalidraw](media/gates-game/gates-game.excalidraw)

### [Box +1 Defensive Zone Coverage](drills/box-plus-one.md)

A simple defensive-zone system. Two D stay low and two wingers stay high to form a box that protects the slot. The fifth player, the +1 (usually the centre), pressures whoever has the puck. The box moves with the puck: it tilts toward the corner, stays tight at the points, and collapses on the slot. Five diagrams show the puck in the left corner, the right corner, at the left D, at the right D, and in the slot. Left and right are from our goalie's view, looking up the ice: left is the top of each diagram.

**Tags:** `half-ice`, `tactics`, `defence`

[Note](drills/box-plus-one.md) · [Drill page](drills/box-plus-one/) · [Animation](media/box-plus-one/box-plus-one-anim.html) · [PNG](media/box-plus-one/box-plus-one.png) · [Excalidraw](media/box-plus-one/box-plus-one.excalidraw)

### [Corner Pass to Blue-Line Shot](drills/corner-pass-blue-line-shot.md)

A half-ice give-and-go for U11s. Two lines start in the corners of one end, both with pucks. The near-corner player passes behind the net to the far corner, skates up the boards to the blue line, curls, takes the return pass, and attacks the net for a shot. After the shot they switch lines. The next rep starts from the other corner when the return pass hits the stick, so both lines shoot.

**Tags:** `half-ice`, `passing`, `shooting`, `skating`

[Note](drills/corner-pass-blue-line-shot.md) · [Drill page](drills/corner-pass-blue-line-shot/) · [Animation](media/corner-pass-blue-line-shot/corner-pass-blue-line-shot-anim.html) · [PNG](media/corner-pass-blue-line-shot/corner-pass-blue-line-shot.png) · [Excalidraw](media/corner-pass-blue-line-shot/corner-pass-blue-line-shot.excalidraw)

### [One-Foot Glides](drills/one-foot-glides.md)

A simple balance drill with no pucks and no cones. Skaters line up in three lanes at the red line. Each skater pushes off and glides on the right skate to the blue line, then pushes and glides on the left skate to the far dots, then glides in a wide arc on outside edges. Hold each glide for a few seconds. Most players are weaker on one leg, so watch which side wobbles and give it extra reps. A good 10-minute warm-up for small groups.

**Tags:** `half-ice`, `skating`

[Note](drills/one-foot-glides.md) · [Drill page](drills/one-foot-glides/) · [Animation](media/one-foot-glides/one-foot-glides-anim.html) · [PNG](media/one-foot-glides/one-foot-glides.png) · [Excalidraw](media/one-foot-glides/one-foot-glides.excalidraw)

### [Tight Turn, Then Explode](drills/tight-turn-then-explode.md)

A simple reaction drill for acceleration. Skaters start in three lanes at the red line with the coach near the far dots. They skate out easy with their heads up, watching the coach. On the coach's signal each skater does a tight turn and then explodes back to the red line with short, quick strides. Change the signal each round, so skaters have to read and react instead of following a script. No pucks and no cones.

**Tags:** `half-ice`, `skating`

[Note](drills/tight-turn-then-explode.md) · [Drill page](drills/tight-turn-then-explode/) · [Animation](media/tight-turn-then-explode/tight-turn-then-explode-anim.html) · [PNG](media/tight-turn-then-explode/tight-turn-then-explode.png) · [Excalidraw](media/tight-turn-then-explode/tight-turn-then-explode.excalidraw)

### [Run Ragged Small Area Game](drills/run-ragged-small-area-game.md)

A cross-ice game in one end, for U11. Both faceoff circles run at the same time. Each circle has four cones on the corners. Three forwards and one defender play inside, and a net sits just outside on the side boards. The coach stands between the circles and feeds both groups. On go, pass to a teammate, then skate to the open cone. If the open cone is not beside you, skate across. Five passes, then shoot. One circle is blue forwards with a red defender. The other circle swaps the colours. When they move well, take the cones away, or add a second defender so it is 3 on 2. Source: IceHockeySystems (https://www.icehockeysystems.com/hockey-drills/run-ragged-small-area-game).

**Tags:** `small-area-game`, `passing`

[Note](drills/run-ragged-small-area-game.md) · [Drill page](drills/run-ragged-small-area-game/) · [Animation](media/run-ragged-small-area-game/run-ragged-small-area-game-anim.html) · [PNG](media/run-ragged-small-area-game/run-ragged-small-area-game.png) · [Excalidraw](media/run-ragged-small-area-game/run-ragged-small-area-game.excalidraw)

### [10-and-2 Heel-to-Heel](drills/10-and-2-heel-to-heel.md)

A U13 deception drill, also useful for advanced U11s. Skaters approach a cone, open the hips so the skates glide heel-to-heel on inside edges, sell a cut with the eyes and shoulders, then snap out with two explosive crossovers or a quick cut into open ice. Run it without pucks first, then with pucks, then with a passive defender or a drive to the net.

**Tags:** `half-ice`, `skating`

[Note](drills/10-and-2-heel-to-heel.md) · [Drill page](drills/10-and-2-heel-to-heel/) · [Animation](media/10-and-2-heel-to-heel/10-and-2-heel-to-heel-anim.html) · [PNG](media/10-and-2-heel-to-heel/10-and-2-heel-to-heel.png) · [Excalidraw](media/10-and-2-heel-to-heel/10-and-2-heel-to-heel.excalidraw)


## Add a drill

See [ADDING-A-DRILL.md](ADDING-A-DRILL.md). Media lives in `media/<slug>/`. The registry is [`drills.json`](drills.json). Running `python3 scripts/build_site.py` rewrites the home page, the drill pages, the practice plan, and this README from [`scripts/readme_template.md`](scripts/readme_template.md).
