# Playtests

## Second round: one series, a longer journey

| Finding | Change |
|---|---|
| After two to three minutes nothing new came | Five regions with their own trick, and a part to choose between them |
| Even good players had short flights | Each region gives a full battery and one more probe |
| Desert flat and empty | Printed ground with dunes, cacti, bones, geysers, tents; colours change with the region |
| Probe, orders and rocks were mere symbols | The probe and the antenna have faces, orders are winged letters, rocks gape at them and chew |
| Eleven buttons, none more important than the others | Shared menu order, eight buttons for newcomers; other probes only show once one is unlocked |
| Distance labels stood beside their rings | They now sit on them |
| "Scheiben", "Karte", "Petrol" and "Flug des Tages" sounded odd | Kristalle, Rand, Spieler 1 and 2, Tagesrunde; most sentences rewritten in both languages |

200 bot flights each (80 for ace), median, before and after: beginner 37 and 38 s, casual 56 and 63 s, ace 118 and 145 s. The longest tenth of ace flights went from over 183 s to over 287 s. The final version gave the ace 183 s over 40 flights. Duels are still even between equals (12:12), and skill decides them (21:3 for expert against casual).

The Hauler had fallen behind and got a bigger bonus and quicker steering (expert bot, 40 flights: 2,429 points against 2,036 for Classic).

Found by the bots and fixed: an order given right before moving on kept the next region from starting.

Still weak: Sound, real phones and people are still untested. Parts were balanced only as a whole, not one by one.

## First round, 24 December 2026

Played by Claude in a real browser with real clicks and key presses. The clock was held between moves (`lag.go(ms)` on the local server), so this tests decisions and clarity, not reflexes. Bots supplied the numbers. No person has played it yet.

### What was wrong

| Finding | Change |
|---|---|
| A rock came in from the edge right onto the probe, unannounced, with 1.5 s of delay: impossible to dodge | Every rock is announced by an arrow at the rim about three seconds ahead |
| After 25 s and two long flights: 0 points, and nothing new had happened | Saves and goals pay within seconds; something new comes along every 15 to 20 seconds or so |
| Losing a full hold was simply final | The cargo drifts on for 22 s and can be fetched |
| A crash did not say how close it was | "Your order was 0.6 s too late", and the end screen shows cargo aboard and points missing to the record |
| After banking, the probe flew on through the dish and hit the rim 0.4 s later | It lands and waits; the battery keeps draining |
| A dangerous course looked like a safe one | A dashed ring and a ticking sound about a second before impact |
| A turn at the very last moment earned nothing | It is a save: points and a little battery, more for a longer delay |
| An order given just before the next probe was ready got lost | It is kept and carried out at launch |
| The G in the title read as a C | Redrawn, and the coloured echoes no longer show through it |
| Hints covered the far zone on upright phones | Flatter; on tall phones they sit outside the field |

### New, all built on orders being real objects

- **Last-second saves**: the thrill of the delay, now rewarded.
- **Eavesdropper**: takes any order that touches it and obeys. Send a decoy at a rock, then the real order right behind it.
- **Solar storm**: orders at half speed, discs worth double, for 12 seconds.
- **Drifting cargo**, and a **comet** you have to meet, not chase.
- **18 goals and three more probes** (Echo, Express, Hauler) that change how you fly, and a **flight of the day**. No streaks, no waiting.
- **Duel**: two comets, double hauls in the last 20 seconds, a tally of matches won. A first version let crashes go unpunished and made results random (expert beat casual only 26:14), so a crash now costs all but the best disc.

### Numbers (bots, 20 flights each, median)

| Bot | Before | Now |
|---|---|---|
| Beginner | 36 s, 60 points | 37 s, 237 points |
| Casual | 59 s, 387 | 68 s, 818 |
| Expert | 68 s, 872 | 69 s, 1,612 |
| Ace (reads radio shadows) | – | 101 s, 2,115; best 168 s, 4,643 |
| Never leaves the dish | 73 s, 110 | 96 s, 170 |

The expert bot flies blindly into radio shadows, which is what ends most of its flights. Reading them is the skill that buys long flights.

Duels, 24 matches each: casual v casual 12:12, expert v casual 18:6, casual v beginner 20:4, expert v beginner 23:1.

### Checked

- Copying the result: right text in the clipboard, in German.
- Blocked storage: starts, plays, keeps best score and goals for the session, no errors.
- Reduced motion: runs without errors with the setting forced in the script; it turns off shake, gusts and pulsing. The menu animation is switched off by a CSS rule that was only read, not seen.
- Saved best score from the previous version still loads.
- Menus at 360x640, 390x844, 844x390 (now two columns) and 1280x800; results at 390x844, 844x390 and 1280x800.

### Still weak

- Nobody has listened to the sounds, and nobody has played it on a real phone or in pairs.
- Best scores from the first version are easy to beat now, because points come faster.
- Flights end after about one to three minutes even for the best bot. Someone very good may want more variety after that.
- The probes were balanced with bots only; Hauler and Echo have not been flown to the end by hand.
- In the flight of the day the start is the same for everyone. Later rocks and discs depend on how you fly.
