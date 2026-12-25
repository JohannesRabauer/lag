# Lag

Steer a distant probe by radio. Every order is a real thing that has to fly there first, so the further out you go, the later your probe obeys.

Play: https://johannesrabauer.github.io/lag/ (German and English, phone and desktop, one or two players)

![Lag: a probe on its radio line in the geyser field, between grumpy rocks and crystals](docs/screenshots/play.webp)

<p align="center">
  <img src="docs/screenshots/menu.webp" height="200" alt="Start screen">
  <img src="docs/screenshots/two-players.webp" height="200" alt="Two players on one device">
  <img src="docs/screenshots/phone.webp" height="200" alt="On a phone, in German">
</p>

## How to play

- Give an order and watch it fly along the radio line. It counts when it reaches the probe. The number next to the probe is the current delay.
- Fly through the white crystals and bring them back to your antenna. Only what you bring home scores and charges the battery. Crystals further out are worth more (10, 25, 60, 120), and each extra crystal in one haul adds a 20 % bonus.
- Rocks swallow orders and cast radio shadows. A probe in the shadow keeps doing the last thing it was told.
- Fly over a hexagonal relay to switch it on for 22 seconds. Orders then go round rocks and leave the relay at double speed.
- Rocks and the edge of the chart destroy the probe. You have three probes and one battery, which drains faster and faster. High scores earn extra probes.
- An order that arrives just in time to avoid a crash is a save and scores: the longer the delay, the more.
- A lost probe leaves its cargo drifting for 22 seconds. The next one can fetch it.
- Arrows at the edge show where rocks will come in.

Every flight gets busier in the same order: a **comet** worth 200 to intercept, an **eavesdropper** that sits in your radio line and obeys any order that touches it (so send it into a rock), a **solar storm** that halves the speed of orders and doubles the crystals, and a **rock shower**. After that they come mixed and faster.

A flight is a journey through five kinds of country. Enough points in one region (500, then 1,400, 2,700, 4,400 ...) and the antenna moves on: full battery, one more probe, and a choice of two **parts**, such as a magnet, a drill that lets orders smash rocks, or an anchor that makes the probe wait.

| Region | Its trick |
|---|---|
| The dunes | None |
| Geyser field | Geysers bubble, then block probes and orders for a moment |
| Dust basin | Orders crawl through dust clouds |
| Caravan trail | The antenna drives up and down; an order home always finds it |
| Badlands | Two of these at once, a new pair each time |

Goals teach these tricks one by one, three at a time. Reaching 3, 6 and 9 of them unlocks other probes: Echo sends every order twice, Express has faster orders but poorer crystals, Hauler earns more from big hauls but turns sluggishly. The **daily run** starts everyone under the same sky, always with the Classic probe.

**Two players** share one device for 90 seconds. Each has an antenna at one end, and a crystal is worth more the further it is from your own antenna. Fly through your rival's radio line and you steal the order: your probe obeys it, theirs never gets it, and you score 15 points. A crash costs all cargo but the best crystal, and anyone may pick that up. Two comets cross the middle, and hauls count double in the last 20 seconds.

## Controls

| | One player | Two players |
|---|---|---|
| Touch | Tap a spot, or swipe a direction | Each in their own half |
| Mouse | Click a spot | |
| Keyboard | Arrow keys or W A S D | Player 1: W A S D, player 2: arrow keys |

P or Esc pauses, R starts over, M turns sound on or off. A rough direction from a key or a swipe snaps to a crystal or your antenna if one lies close to it.

## Run and test

No build step and no dependencies. Node 22 or newer is only needed for the local server and the tests.

```
npm start         # http://localhost:4173/lag/
npm test          # rules, translations, balance
npm run balance   # table of what bots of different skill achieve
```

| Path | What |
|---|---|
| `public/` | The published game. `js/sim.js` holds the rules: no DOM, seeded, fixed 120 Hz step |
| `public/js/strings.js` | All texts in both languages |
| `public/js/goals.js` | Goals and unlocks |
| `public/js/render.js`, `terrain.js`, `parts.js` | Everything drawn: figures, ground, part icons |
| `public/series.css`, `public/js/series.js` | Shared by all ten paper games. Never edit them here; see `STYLE.md` |
| `PLAYTEST.md` | What playing showed, and what changed because of it |
| `tests/` | Tests, bots, balance table and the local server |

A push to `main` runs the tests and then publishes `public/` to GitHub Pages.

## Deutsch

Du steuerst eine ferne Sonde per Funk. Jeder Befehl muss erst hinfliegen, und je weiter draußen du bist, desto später gehorcht die Sonde.

- Gib einen Befehl und sieh ihm auf der Funklinie zu. Er zählt, wenn er ankommt. Die Zahl neben der Sonde ist die aktuelle Verzögerung.
- Flieg durch die weißen Kristalle und bring sie zurück zu deiner Antenne. Nur was zu Hause ankommt, gibt Punkte und lädt den Akku. Weiter draußen gibt es mehr, und jeder weitere Kristall pro Flug bringt 20 % Bonus.
- Brocken schlucken Befehle und werfen Funkschatten. Im Schatten macht die Sonde einfach weiter wie zuletzt befohlen.
- Flieg über ein sechseckiges Relais, um es für 22 Sekunden einzuschalten. Befehle umgehen dann Brocken und sind schneller da.
- Brocken und Kartenrand zerstören die Sonde. Du hast drei Sonden und einen Akku, der immer schneller leer wird. Viele Punkte bringen Extrasonden.
- Kommt ein Befehl gerade noch rechtzeitig vor einem Unfall an, ist das eine Rettung und gibt Punkte.
- Die Ladung einer verlorenen Sonde treibt 22 Sekunden weiter. Die nächste kann sie holen.
- Pfeile am Rand zeigen, wo gleich Brocken hereinkommen.

Unterwegs kommen nacheinander ein **Komet**, ein **Lauscher**, der jeden Befehl befolgt, der ihn berührt (schick ihn in einen Brocken), ein **Sonnensturm** mit halb so schnellen Befehlen und doppelt so wertvollen Kristallen und ein **Brockenschauer**. Danach geht es gemischt und immer schneller weiter.

Ein Flug ist eine Reise: Mit genug Punkten zieht die Antenne in die nächste Gegend. Du bekommst einen vollen Akku, eine Sonde dazu und suchst dir eins von zwei Teilen aus. Im **Geysirfeld** versperren Geysire kurz den Weg, im **Staubbecken** kommen Befehle in Staubwolken kaum voran, auf dem **Karawanenweg** ist die Antenne unterwegs, und im **Ödland** trifft dich beides auf einmal.

Ziele zeigen dir die Tricks und schalten neue Sonden frei. Bei der **Tagesrunde** starten alle unter demselben Himmel.

**Zu zweit** spielt ihr 90 Sekunden an einem Gerät. Kreuzt du die Funklinie der anderen Seite, klaust du den Befehl: Deine Sonde führt ihn aus, die andere bekommt ihn nie, und du kriegst 15 Punkte. In den letzten 20 Sekunden zählen Ladungen doppelt.

**Steuerung:** Tippen oder Klicken auf ein Ziel, Wischen in eine Richtung, Pfeiltasten oder W A S D. Zu zweit wischt jeder in der eigenen Hälfte, auf der Tastatur nimmt Spieler 1 W A S D und Spieler 2 die Pfeiltasten. P macht Pause, R startet neu, M schaltet den Ton um.

**Starten und testen:** `npm start` öffnet den lokalen Server auf http://localhost:4173/lag/, `npm test` prüft Regeln, Texte und Balance.

## Licence / Lizenz

[MIT](LICENSE) © 2026 Johannes Rabauer
