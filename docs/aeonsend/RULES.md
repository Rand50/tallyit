# Aeon's End — rules spec for TallyIt (spec only)

Game key: `aeonsend` · 1–4 players, fully cooperative · researched 2026-12-05 (Sat) · no code, no repo changes.
Audience: UI (setup + score screen), Scoring, Backend. Every fact carries a source link; anything not confirmed is marked **UNVERIFIED**.

**v2 (2026-12-05, Manager follow-up):** adds the interim decisions (§0.1), both turn-tracking modes (§3.4), co-op winner rules and the code that breaks on an empty winner (§5.3), the schema verdict (§5.2), and a **Check** column on every mage and nemesis row from scans of the printed mats (IMG source below). Still spec only: no repo changes.

## 0. Sources and how far to trust them

| Key | Source | Used for | Trust |
|---|---|---|---|
| R1 | Base rulebook text (Indie Boards & Cards), 1st printing, read via mirror: https://board-game-rules.com/boardgames/aeons-end/ (same text as the PDF https://weewabbit.com/wp-content/uploads/2024/07/Aeons-End_Rulebook.pdf, which I could not download directly; I saw its text in a search excerpt) | setup, turn, exhaustion, game end, variable difficulty, solo | Primary |
| R2 | UltraBoardGames rules page: https://www.ultraboardgames.com/aeons-end/game-rules.php | cross-check of R1 turn order + nemesis deck chart | Primary (copy of R1) |
| WR | Aeon's End Wiki "Rules" (transcribes the **latest** rulebooks): https://aeonsend.wiki.gg/wiki/Rules | current game end, exhaust, difficulty names, true solo | Secondary, current |
| WT | Wiki "Turn Order Deck": https://aeonsend.wiki.gg/wiki/Turn_Order_Deck | current 3p wild token, 4p 1/2 + 3/4 cards, old vs new rules | Secondary |
| WB | Wiki "Breach": https://aeonsend.wiki.gg/wiki/Breach | breach orientations, open/focus costs | Secondary |
| WE | Wiki "Expedition": https://aeonsend.wiki.gg/wiki/Expedition + End of Expedition rulebook excerpt https://tesera.ru/images/items/2043697/NA_End%20of%20Expedition%20Rulebook.pdf | expedition mode | Secondary (+ excerpt of primary) |
| wiki rows | One wiki page per mage/nemesis (linked in each row). Breach layouts live only in the page's `{{Mage}}` wikitext (images on the rendered page), read via `https://aeonsend.wiki.gg/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&titles=<Page>` | mage + nemesis rows | Secondary, **single source for breach layouts** |
| IMG | Scans of the printed mats on the Aeon's End Fandom wiki, found through `https://aeonsend.fandom.com/api.php?action=query&list=allimages` and downloaded from static.wikia.nocookie.net. Each row links its own `File:` page. I opened every scan and read the breach icons, ability name, charge boxes, starting cards, HP, difficulty and rules text. Local copies: `_research/mats/`, `_research/nem/` | the **Check** column in §2.1 and §2.3 | Primary (photo of the card; scans are low-res, so a few details are marked as unreadable) |
| AER | `aer-data` (MIT), the data package behind the Aeon's End Randomizer: https://github.com/on3iro/aer-data · https://www.npmjs.com/package/aer-data | independent check of nemesis HP/difficulty, mage charges, turn-order and market setups | Secondary, independent of the wiki |

What I did **not** do: handle physical cards or read the expansion rulebook PDFs (only the base rulebook text was read). ~~Fandom was blocked (403). So expansion facts are wiki + AER, cross-checked where noted.~~ *v2:* Fandom's HTML pages still return 403, but its API and image CDN work with curl, so every mage and nemesis row below except Kain is now checked against a scan of the printed mat (IMG).

Cross-checks that passed (v1): Kadir (Core) layout matches the base rulebook's own setup example (I open; II, IV yellow left; III yellow bottom) [R1]. All 13 nemesis HP values match between wiki and AER. Mage charge counts match AER for every row except Mist (War Eternal), Z'hana (Depths), Z'hana (Outcasts), Cairna, Kain, which AER lacks (wiki only). *v2:* the charge boxes on the printed mats now confirm all five.

**v2 image check result:** 41 of 42 mage rows matched the mat scan with no differences: breaches, ability name and charges. 13 of 13 nemesis rows matched for HP, difficulty and the tracker rules. The scans also turned up two loss conditions v1 had missed (Carapace Queen at 13+ husks when she Swarms; the top row of Maggoth's Nest Mat) and the missing data (Maggoth's row effects, Fenrix with 4 players, Knight of Shackles' focus costs). Kain stays **UNVERIFIED** because no scan of his mat exists on Fandom.

**Corrections to the brief's assumptions (found while researching):**
- Starting cards: **5-card hand + 5-card deck = 10 cards total**, not a 10-card deck [R1].
- Umbra Titan has **no "cairn/grind"** mechanic; it uses **nemesis tokens** (start 8, lose at 0). I found nothing called cairn/grind [wiki Umbra Titan](https://aeonsend.wiki.gg/wiki/Umbra_Titan). UNVERIFIED that any such thing exists.
- Rounds: the rulebook has no formal "round" counter (turn order is random). See §5.

### 0.1 Interim decisions (**INTERIM**: open until Rand reviews the mockups)

| # | Decision | Where specified |
|---|---|---|
| D1 | **Per-breach tracker is in v1 as P0**: each mage's own breaches I–IV, shown as closed with orientation, focused, or open (plus none/destroyed) | §2.2, §3.3 |
| D2 | **v1 tracks whose turn it is.** The turn order deck is an **optional draw/reveal mode**, and UI mocks both | §3.4 |
| D3 | **Co-op result.** On a win every mage is a winner and `winner` = the joined names. On a loss `winner` = `''` and `meta.result` = `'nemesis'` | §5, §5.3 |
| D4 | **No new schema.** Everything specific to Aeon's End goes in game-level `meta` (inside `payload` jsonb) | §5.2 |

---

## 1. Setup order as played

Rulebook order [R1]: player setup → turn order deck → nemesis → supply. Recommended **UI order** (mage first, as Rand wants): player count → each player picks a mage (this fixes breaches/ability/charges/starting cards) → difficulty → nemesis → turn order deck is automatic → optional supply label.

### 1.1 Players and mages [R1 "Player Setup"; WR]
1. 1–4 players. Each takes a player mat (= a mage) and a **player number token** (1–4; the number drives the turn order cards).
2. Starting cards: **starting hand (5 cards) + starting deck (5 cards) = 10**, built exactly as printed on the mat (leftmost = top of deck). All 42 mages in §2.1 have 5 + 5. Hand/deck mix per mage is in the table (C = Crystal, S = Spark, others = the mage's unique starter cards).
3. Breaches: one of each breach shown on the mat (I–IV). **Some mages have fewer than 4 breaches** (e.g. Phaedraxa has no I) [WR]. Each breach starts **open** or **closed in one of 4 orientations** (see §2.2).
4. Life: each mage **10**, Gravehold **30** (dial). Neither can ever exceed its starting value [R1].
5. Ability: unique per mage; usable only when **every charge space is filled** (4, 5 or 6 spaces) [R1]. Gaining a charge costs 2 aether, only for yourself [R1]. Using the ability removes all charges [R1].

### 1.2 Turn order deck [R1 "Turn Order Deck Setup"; WT for current rules]
Always 2 nemesis cards plus player cards:

| Players | Player cards in deck | Total | Notes |
|---|---|---|---|
| 1 (one mage) | 4 current [WT "Old Turn Order Rules"] — **3 in the 1st-printing rulebook** [R1 "Solo Play"]; AER offers both (default 3) [AER turnOrderSetups] | 6 (or 5) | **UNVERIFIED which is current for newest printings**; make it a setup toggle. Any player card = the lone player's turn [WT]. |
| 2 | 2× P1, 2× P2 | 6 | [R1] |
| 3 | P1, P2, P3 + **Wild** | 6 | Current: give the **wild token** to any player; when Wild is drawn that player takes the turn and passes the token **left** [WT]. Old/first printing: players decide who takes the Wild turn [R1]. |
| 4 | Current: 2× "1/2" + 2× "3/4" | 6 | 1/2 token sits between P1 and P2: first 1/2 draw → players choose who goes (that player takes the token); next 1/2 draw → the other player goes and the token returns. Same for 3/4 [WT]. Old: one card per player (4+2) — "slightly harder" [WT "Old Turn Order Rules"]. |

Draw one card at game start and after every turn; revealed card goes to the turn order discard pile. When the deck is empty and a card is needed, shuffle the whole discard pile into a new deck (do not shuffle earlier) [R1; WT]. A card goes to the discard pile when drawn, before the turn is taken [WT].

### 1.3 Nemesis [R1 "Nemesis Setup"]
1. Choose a nemesis (or random). Set the nemesis life dial to the mat's HP (§2.3). It can never exceed its starting life.
2. Nemesis deck = the nemesis's 9 unique cards (3 per tier) + basic cards by player count, tiers stacked T1 on T2 on T3, **not shuffled together**:

| Basic cards added | 1p | 2p | 3p | 4p |
|---|---|---|---|---|
| Tier 1 | 1 | 3 | 5 | 8 |
| Tier 2 | 3 | 5 | 6 | 7 |
| Tier 3 | 7 | 7 | 7 | 7 |
| **Deck size** (9 + basics) | 20 | 24 | 27 | 31 |

   (Deck sizes are my sum of R1's chart; R1 says "between 20 and 31".) Tier-0 cards (e.g. Rageborne's Strike deck) are set aside per the mat.
3. Do the "Setup" text on the back of the nemesis mat (this is where counters start, §2.3).
4. **Difficulty** [R1 "Variable Difficulty"; WR]: *Normal* = as printed. *Beginner*: mages 12 life, Gravehold 35, nemesis −10 HP. *Expert*: use the "Increased Difficulty" text on the nemesis mat (changes setup/unleash/rules per nemesis). *Extinction*: Expert rules + mages 8 life, Gravehold 25, nemesis +10 HP. The changed starting life is also the new maximum [WR]. Extinction text exists only in Core and War Eternal rulebooks [WR].

### 1.4 Market supply [R1 "Supply Setup"]
Nine piles: **3 gems (7 cards each), 2 relics (5 each), 4 spells (5 each)**. Chosen freely or by randomizer cards. Empty piles are not replaced. R1 suggests "Deck Destruction" (Jade, Searing Ruby, Burning Opal / Flexing Dagger, Bottled Vortex / Amplify Vision, Essence Theft, Planar Insight, Consuming Void) and "Free Charges!". Newer boxes add randomizer "market setups": AER lists Market Setup 1–6 + fully random as "official" [AER marketSetups] — **UNVERIFIED against the physical cards**. **App recommendation: do not track the market** (too heavy); at most store a free-text supply label. Exception: Prince of Gluttons loses if supply is exhausted (§2.3) — the app would have to trust the table.

---

## 2. Data

### 2.1 Mages (42 rows; 80+ exist)

Legend: **O** open · **R / D / L / U** closed, yellow quadrant at right / down / left / up (see §2.2) · **—** no such breach · special breach type shown by name. *v2:* each special breach's start state is now read from the mat icon (e.g. "Defender (closed, D)" = closed icon with the coloured special quadrant at the bottom). Treating that coloured quadrant as the orientation is **my reading** of the icon; the mats print no orientation text. **\*** = start state still **UNVERIFIED**. **Check** = Verified against the printed mat scan (IMG; the link is the Fandom `File:` page), covering breaches I–IV, ability name, charge boxes and the starting hand/deck printed on the mat. "Start hand / deck": C = Crystal, S = Spark, other = unique starter card(s); each side is 5 cards. Charges = spaces to fill before the ability can be used. Ability names and charges per the row's wiki page; charges cross-checked with AER (see §0).

| Mage | Set | I | II | III | IV | Ability | Charges | Start hand / deck | Src | Check |
|---|---|---|---|---|---|---|---|---|---|---|
| Adelheim | Core | O | L | R | D | Aethereal Ward | 5 | 2C 2S +Amethyst Shard / 5C 0S | [wiki](https://aeonsend.wiki.gg/wiki/Adelheim) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Adelheim1.jpg) |
| Brama | Core | O | D | R | L | Brink Siphon | 5 | 4C 0S +Buried Light / 3C 2S | [wiki](https://aeonsend.wiki.gg/wiki/Brama) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Brama1.jpg) |
| Jian | Core | O | O | R | D | Black Mirror | 4 | 2C 2S +Moonstone Shard / 3C 2S | [wiki](https://aeonsend.wiki.gg/wiki/Jian) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Jian1.jpg) |
| Kadir | Core | O | L | D | L | Otherworldly Gate | 5 | 3C 1S +Emerald Shard / 3C 2S | [wiki](https://aeonsend.wiki.gg/wiki/Kadir) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Kadir1.jpg) |
| Lash | Core | O | L | R | L | Quicken Thought | 5 | 3C 1S +Quartz Shard / 3C 2S | [wiki](https://aeonsend.wiki.gg/wiki/Lash) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Lash1.jpg) |
| Mist | Core | O | L | D | D | Divine Augury | 5 | 3C 1S +Garnet Shard / 3C 2S | [wiki](https://aeonsend.wiki.gg/wiki/Mist) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Mist1.jpg) |
| Phaedraxa | Core | — | O | D | L | Auspex Rune | 5 | 3C 1S +Tourmaline Shard / 4C 1S | [wiki](https://aeonsend.wiki.gg/wiki/Phaedraxa) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Phaedraxa1.jpg) |
| Xaxos | Core | O | R | R | D | Metaphysical Link | 5 | 4C 0S +Flare / 4C 1S | [wiki](https://aeonsend.wiki.gg/wiki/Xaxos) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Xaxos1.jpg) |
| Reeve | Depths | O | L | D | L | Quelling Blade | 4 | 2C 2S +Obsidian Shard / 3C 2S | [wiki](https://aeonsend.wiki.gg/wiki/Reeve) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Reeve.jpg) |
| Nym | Depths | O | R | D | D | Terminus Barrier | 5 | 4C 0S +Cinder / 3C 2S | [wiki](https://aeonsend.wiki.gg/wiki/Nym) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Nym.jpg) |
| Z'hana | Depths | — | R | D | U | Sanctum Glyph | 5 | 4C 0S +Eternal Ember / 4C 1S | [wiki](https://aeonsend.wiki.gg/wiki/Z'hana) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Z%27hana.jpg) |
| Dezmodia | War Eternal | O | D | R | D | Tempest Sigil | 6 | 2C 2S +Oblivion Shard / 4C 1S | [wiki](https://aeonsend.wiki.gg/wiki/Dezmodia) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Dezmodia1.jpg) |
| Garu | War Eternal | O | R | D | D | Colossal Force | 5 | 3C 1S +Torch / 3C 2S | [wiki](https://aeonsend.wiki.gg/wiki/Garu) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Garu1.jpg) |
| Gex | War Eternal | — | O | D | D | Vimcraft Oath | 5 | 3C 1S +Shattered Geode / 4C 1S | [wiki](https://aeonsend.wiki.gg/wiki/Gex) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Gex1.jpg) |
| Mazahaedron | War Eternal | O | L | D | D | Underearth Mantra | 4 | 2C 2S +Worldheart Shard / 4C 1S | [wiki](https://aeonsend.wiki.gg/wiki/Mazahaedron) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Mazahaedron1.jpg) |
| Mist (War Eternal) | War Eternal | O | L | D | D | Exalted Brand | 6 | 3C 1S +Amethyst Paragon / 3C 2S | [wiki](https://aeonsend.wiki.gg/wiki/Mist_(War_Eternal)) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Mist_Voidwalker1.jpg) |
| Quilius | War Eternal | O | O | R | D | Quietus Vow | 5 | 3C 1S +Extinguish / 3C 1S +Extinguish | [wiki](https://aeonsend.wiki.gg/wiki/Quilius) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Quilius1.jpg) |
| Ulgimor | War Eternal | O | D | R | D | Eidolon Shroud | 6 | 2C 2S +Coal Shard / 3C 2S | [wiki](https://aeonsend.wiki.gg/wiki/Ulgimor) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Ulgimor1.jpg) |
| Yan Magda | War Eternal | O | R | R | R | Imperium Ritual | 5 | 4C 0S +Illuminate / 4C 1S | [wiki](https://aeonsend.wiki.gg/wiki/Yan_Magda) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Yan_Magda1.jpg) |
| Claudia | New Age | — | R | D | U | Aeplosion | 5 | 4C 0S +Aetherscope / 4C 1S | [wiki](https://aeonsend.wiki.gg/wiki/Claudia) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Claudia1.jpg) |
| Gygar | New Age | Ancient (open-style blue icon) | O | D | D | High Tide | 5 | 3C 1S +Tidal Surge / 3C 1S +Tidal Surge | [wiki](https://aeonsend.wiki.gg/wiki/Gygar) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Gygar1.jpg) |
| Lost | New Age | O | L | R | R | Meek's Might | 5 | 2C 2S +Heart Forge / 3C 2S | [wiki](https://aeonsend.wiki.gg/wiki/Lost) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Lost1.jpg) |
| Rhia | New Age | — | L | D | D | Sublimate | 4 | 3C 1S +Planar Pocket / 5C 0S | [wiki](https://aeonsend.wiki.gg/wiki/Rhia) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Rhia1.jpg) |
| Sahala | New Age | O | L | R | Celestial (closed, R) | Star Bind | 4 | 3C 1S +Sparkling Meteorite / 3C 2S | [wiki](https://aeonsend.wiki.gg/wiki/Sahala) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Sahala1.jpg) |
| Soskel | New Age | O | D | R | R | Energized Sigil | 4 | 3C 1S +Lucky Coin / 4C 1S | [wiki](https://aeonsend.wiki.gg/wiki/Soskel) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Soskel1.jpg) |
| Talix | New Age | O | L | D | D | Soaring Ash | 5 | 0C 4S +Furnacium / 0C 4S +Furnacium | [wiki](https://aeonsend.wiki.gg/wiki/Talix) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Talix1.jpg) |
| Taqren | New Age | O | D | R | Defender (closed, D) | Breach Siphon | 4 | 4C 0S +Gift of Spirit / 4C 1S | [wiki](https://aeonsend.wiki.gg/wiki/Taqren) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Taqren1.jpg) |
| Arachnos (Outcasts) | Outcasts | O | O | D | D | Expunge | 6 | 3C 1S +Convergence / 4C 1S | [wiki](https://aeonsend.wiki.gg/wiki/Arachnos_(Outcasts)) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Arachnos_(Outcasts)1.jpg) |
| Dezmodia (Outcasts) | Outcasts | — | — | — | Void (closed, D) | Void Vortex | 4 | 4C 0S +Swirling Darkness / 4C 1S | [wiki](https://aeonsend.wiki.gg/wiki/Dezmodia_(Outcasts)) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Dezmodia_(Outcasts)1.jpg) |
| Qu (Outcasts) | Outcasts | O | O | R | R | Combust Aether | 4 | 4C 0S +Call of the Void / 4C 1S | [wiki](https://aeonsend.wiki.gg/wiki/Qu_(Outcasts)) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Qu_(Outcasts)1.jpg) |
| Taqren (Outcasts) | Outcasts | O | L | D | D | Sustain | 5 | 3C 1S +Esoteric Amplifier / 3C 2S | [wiki](https://aeonsend.wiki.gg/wiki/Taqren_(Outcasts)) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Taqren_(Outcasts)1.jpg) |
| Z'hana (Outcasts) | Outcasts | — | R | D | U | Inscribe | 5 | 4C 0S +Glyph Carver / 3C 1S +Glyph Carver | [wiki](https://aeonsend.wiki.gg/wiki/Z'hana_(Outcasts)) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Z%27hana_(Outcasts)1.jpg) |
| Arachnos (Legacy of Gravehold) | Legacy of Gravehold | O | L | D | D | Weaver's Web | 5 | 3C 1S +Gossamer Web / 4C 1S | [wiki](https://aeonsend.wiki.gg/wiki/Arachnos_(Legacy_of_Gravehold)) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Arachnos_(Legacy_of_Gravehold)1.jpg) (front shows no starting cards; start hand/deck is wiki-only) |
| Claudia (Legacy of Gravehold) | Legacy of Gravehold | O | L | D | R | Aetherial Echo | 4 | 3C 1S +Jubilant Halo / 2C 2S +Mirror Shard | [wiki](https://aeonsend.wiki.gg/wiki/Claudia_(Legacy_of_Gravehold)) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Claudia_(Legacy_of_Gravehold)1.jpg) (front shows no starting cards; start hand/deck is wiki-only) |
| Dezmodia (Legacy of Gravehold) | Legacy of Gravehold | — | D | R | — | Void Tear | 5 | 4C 0S +Devouring Voidspark / 4C 0S +Invigorating Voidspark | [wiki](https://aeonsend.wiki.gg/wiki/Dezmodia_(Legacy_of_Gravehold)) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Dezmodia_(Legacy_of_Gravehold)1.jpg) (front shows no starting cards; start hand/deck is wiki-only) |
| Kadir (Legacy of Gravehold) | Legacy of Gravehold | O | D | D | D | Refine Prototype | 5 | 3C 1S +Ancient Emerald / 4C 1S | [wiki](https://aeonsend.wiki.gg/wiki/Kadir_(Legacy_of_Gravehold)) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Kadir_(Legacy_of_Gravehold)1.jpg) (front shows no starting cards; start hand/deck is wiki-only) |
| Xaxos (Legacy of Gravehold) | Legacy of Gravehold | O | L | R | R | Expand Potential | 6 | 3C 1S +Essence Leech / 4C 1S | [wiki](https://aeonsend.wiki.gg/wiki/Xaxos_(Legacy_of_Gravehold)) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Xaxos_(Legacy_of_Gravehold)1.jpg) (front shows no starting cards; start hand/deck is wiki-only) |
| Yan Magda (Legacy of Gravehold) | Legacy of Gravehold | O | L | Incanted (closed; quadrant not readable in scan)* | Incanted (closed; quadrant not readable in scan)* | Devour Magic | 5 | 3C 1S +Eldritch Eye / 4C 1S | [wiki](https://aeonsend.wiki.gg/wiki/Yan_Magda_(Legacy_of_Gravehold)) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Yan_Magda_(Legacy_of_Gravehold)1.jpg) (front shows no starting cards; start hand/deck is wiki-only) |
| Cairna | Return to Gravehold | O | U | L | D | Energize | 6 | 4C 0S +Invigorate / 3C 2S | [wiki](https://aeonsend.wiki.gg/wiki/Cairna) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Cairna1.jpg) (6 boxes: 3 plain + 3 red) |
| Kain | Tales of Old Gravehold | O | O | Spirit* | D | Void Waltz | 4 | 3C 1S +Spilt Light / 3C 1S +Spilt Light | [wiki](https://aeonsend.wiki.gg/wiki/Kain) | **UNVERIFIED**: no mat scan found on Fandom (wiki only) |
| Malastar | The Nameless | — | R | U | D | Gift of Aether | 6 | 4C 0S +Immolate / 5C 0S | [wiki](https://aeonsend.wiki.gg/wiki/Malastar) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Malastar.jpg) |
| Sparrow | The Void | — | D | D | R | Eldritch Tether | 5 | 4C 0S +Smolder / 5C 0S | [wiki](https://aeonsend.wiki.gg/wiki/Sparrow) | Verified [mat](https://aeonsend.fandom.com/wiki/File:Sparrow1.jpg) |

Notes:
- *v2:* special breach start states are now read from the mat icons (see Legend): Gygar I open-style (blue Ancient icon); Sahala IV closed with the special quadrant at R; Taqren (New Age) IV and Dezmodia (Outcasts) IV closed with it at D; Yan Magda (LoG) III/IV closed, but the scan is too low-res to see where the quadrant sits (**UNVERIFIED**); Kain III Spirit is **UNVERIFIED** (no scan). Source: each row's Check link.
- (v1 note) Special breach types appear in text only as names: Gygar I **Ancient Breach** (starts as a normal opened breach; takes Surge tokens up to 10) [Gygar](https://aeonsend.wiki.gg/wiki/Gygar); Taqren (New Age) IV **Defender**; Sahala IV **Celestial**; Yan Magda (LoG) III/IV **Incanted**; Kain III **Spirit**; Dezmodia (Outcasts) IV **Void**. Mage-specific extras (Gygar Surge tokens, Dezmodia Sigil breaches, Dezmodia (Beyond the Breach) stash deck) are out of scope for v1 — UNVERIFIED what each needs.
- Legacy-of-Gravehold rows are the mage's **starting** layout; campaign play upgrades them (UNVERIFIED how the wiki treats upgraded layouts). The Legacy campaign "Legacy Mage" is player-customised and has **no fixed layout** (not listed).
- Duplicate mage names across sets (Dezmodia ×4, Xaxos ×4, …) are different mages: key on `set + name`.

### 2.2 Breach model

- A breach is **open** (permanent once opened) or **closed**. Closed breaches have an orientation; **focusing** a closed breach pays its fixed focus cost and rotates it 90° clockwise; **opening** pays the open cost currently at the top and flips it [R1; WB].
- A closed breach stays closed when focused. A spell may be prepped to a closed breach **only on the turn it was focused**, and a spell prepped in a closed breach **must be cast** next casting phase [R1].
- Orientation order, furthest → nearest to open: **R → D → L → U**. Evidence: rotation is clockwise [R1]; Yan Magda's R,R,R is "the furthest possible closed orientation" [Yan Magda](https://aeonsend.wiki.gg/wiki/Yan_Magda); "the last quadrant before the breach is opened is at the top" [WB]. A mage can open any breach in any order [R1].
- Costs (usual): focus **II 2, III 3, IV 4** in any orientation; open cost **II 5-4-3-2, III 9-7-5-3, IV 13-10-7-4** [WB "Usually…", "fixed focus cost"]. Mapping those open costs to R,D,L,U in that order is **my inference** (consistent with the rulebook example: Kadir II at L: focus 2, open 3 [R1]). Special breaches differ (UNVERIFIED).
- When a mage is exhausted, one breach is **destroyed** (gone for the game) [R1].
- App state per breach: `{slot: I|II|III|IV, status: none|closed|open|destroyed, orient: R|D|L|U (closed only), special?: string}` plus a per-turn flag `focusedThisTurn`. "Focused" = closed with orient advanced this turn.

### 2.3 Nemeses (13 rows; 70+ exist)

HP = life dial at Normal (Beginner −10, Extinction +10) [R1]. DL = difficulty level 1–10 printed on the mat [R1]. Exp = expedition battle(s) the nemesis appears in [Nemesis list](https://aeonsend.wiki.gg/wiki/Nemesis). HP + DL cross-checked with AER [AER]. "Tracker" = what the app should count. Expert = the mat's "Increased Difficulty" text.

| Nemesis | Set | HP | DL | Exp | Tracker(s) and key rule | Loss / win override | Src | Check |
|---|---|---|---|---|---|---|---|---|
| Rageborne | Core | 70 | 2 | 1 | **Fury tokens**: start 1; Unleash +1; at end of nemesis turn, if Fury ≥ 4 it **Strikes** (draw from strike deck, shuffle back, lose 3 Fury; Expert: lose 1) | — | [wiki](https://aeonsend.wiki.gg/wiki/Rageborne) | Verified [front](https://aeonsend.fandom.com/wiki/File:Rageborne1.png) · [back](https://aeonsend.fandom.com/wiki/File:RageborneBack.jpg) |
| Carapace Queen | Core | 60 | 3 | 1;5 | **Husks** (1-life minions) on a Husk Track: start 2; Unleash +2 (Expert +3); at 15 husks, extra husk = 1 damage to Gravehold. *v2:* the **Husk Track** has 15 spaces and a **Swarm** table that counts husks in play: 0–3 → place 4 husks; 4–6 → any player discards a prepped spell, place 2 husks; 7–10 → Gravehold suffers 5; 11–12 → lowest-life player suffers 3, discard a husk; **13+ → players lose**. Setup: 2 husks on the first two spaces | **13+ husks when she Swarms = players lose** (v1 said none; corrected from the Husk Track scan) | [wiki](https://aeonsend.wiki.gg/wiki/Carapace_Queen) | Verified [front](https://aeonsend.fandom.com/wiki/File:CarapaceQueenFront.jpg) · [back](https://aeonsend.fandom.com/wiki/File:CarapaceQueenBack.jpg) · [Husk Track](https://aeonsend.fandom.com/wiki/File:CarapaceQueenHuskTrack.jpg) |
| Crooked Mask | Core | 70 | 5 | 2 | **Corruption deck** (cards players hold/resolve): Unleash gives a player a corruption on top of deck + shuffles their discard in; empty corruption deck → Gravehold 2 dmg. **11 corruption cards**: the wiki lists 11 by name (Blind Abandon, Contagion, Delirium Veil, Dire Wisdom, Endless Hunger, Fever of War, Grim Sight, Insatiable Avarice, Lust for Power, Nothingness, Reckless Might) [wiki](https://aeonsend.wiki.gg/wiki/Crooked_Mask); card numbers AE244–AE254 run consecutively [Blind Abandon](https://aeonsend.wiki.gg/wiki/Blind_Abandon), [Reckless Might](https://aeonsend.wiki.gg/wiki/Reckless_Might); Fandom says "one of eleven corruption cards" [Contagion](https://aeonsend.fandom.com/wiki/Contagion). The mat says only "all of the corruption cards" (back scan), so the count rests on these text sources, not on a card image | — | [wiki](https://aeonsend.wiki.gg/wiki/Crooked_Mask) | Verified [front](https://aeonsend.fandom.com/wiki/File:CrookedMaskFront.jpg) · [back](https://aeonsend.fandom.com/wiki/File:CrookedMaskBack.png); corruption count from text sources (see row) |
| Prince of Gluttons | Core | 70 | 5 | 2 | **Devoured pile** (size): setup 1 gem from each gem pile; Unleash devours 3 cards (1–2p) / 2 (3–4p) from cheapest pile; Expert +9 cards at setup | Lose if all supply piles are empty except the devoured pile | [wiki](https://aeonsend.wiki.gg/wiki/Prince_of_Gluttons) | Verified [front](https://aeonsend.fandom.com/wiki/File:PrinceOfGluttonsFront.jpg) · [back](https://aeonsend.fandom.com/wiki/File:PrinceOfGluttonsBack.jpg) |
| Umbra Titan | War Eternal | 70 | 3 | 1 | **Nemesis tokens**: start 8 (Expert 5); Unleash depends on how many nemesis cards are in the turn-order discard (1 → a player takes 2; 2 → Gravehold takes 2) OR lose 1 token | **0 tokens = players lose** | [wiki](https://aeonsend.wiki.gg/wiki/Umbra_Titan) | Verified [front](https://aeonsend.fandom.com/wiki/File:Umbra_Titan_Front.jpg) · [back](https://aeonsend.fandom.com/wiki/File:Umbra_Titan_Back.jpg) |
| Gate Witch | War Eternal | 70 | 7 | 4;5 | **Nemesis tokens**: start 1; Unleash +1; at end of nemesis turn if ≥5 tokens AND exactly 1 nemesis card in turn-order discard → "accelerates time": shuffle a nemesis turn card into the turn deck, lose 4 tokens (Expert 3). **Touches the turn order deck** | — | [wiki](https://aeonsend.wiki.gg/wiki/Gate_Witch) | Verified [front](https://aeonsend.fandom.com/wiki/File:Gate_Witch_Front.jpg) · [back](https://aeonsend.fandom.com/wiki/File:Gate_Witch_Back.jpg) |
| Magus of Cloaks | War Eternal | 35 | 7 | 3 | **Nemesis tokens**: start 4, range 2–8 (Expert 3–9); each damage is reduced by #tokens, then lose 1; Unleash +2 tokens OR Gravehold 2 dmg | — | [wiki](https://aeonsend.wiki.gg/wiki/Magus_of_Cloaks) | Verified [front](https://aeonsend.fandom.com/wiki/File:Magus_of_Cloaks_Front.jpg) · [back](https://aeonsend.fandom.com/wiki/File:Magus_of_Cloaks_Back.jpg) |
| Hollow Crown | War Eternal | 1* | 5 | 3 | **Acolytes in play** (acolyte deck/discard). *Dial is 1 but "cannot be dealt damage". On exhaustion, Gravehold takes 4 instead of Unleash ×2 | **Win when no acolytes in play at end of any turn** (HP 0 never happens) | [wiki](https://aeonsend.wiki.gg/wiki/Hollow_Crown) | Verified [front](https://aeonsend.fandom.com/wiki/File:Hollow_Crown_Front.jpg) · [back](https://aeonsend.fandom.com/wiki/File:Hollow_Crown_Back.jpg) |
| Ageless Walker | New Age | 80 | 5 | 3 | **Exiled pile** (size; gainable at cost +1); each player starts with a Curse of Aging in discard | — | [wiki](https://aeonsend.wiki.gg/wiki/Ageless_Walker) | Verified [front](https://aeonsend.fandom.com/wiki/File:Ageless_Walker_Front.jpg) · [back](https://aeonsend.fandom.com/wiki/File:Ageless_Walker_Back.jpg) |
| Maggoth | New Age | 45 | 3 | 1 | **Nest Mat**: maggots (1 life) / flies (2 life) by row; filling a row triggers that row's effect. *v2, from the Nest Mat scan*, rows from the bottom up (spaces · effect when filled): **1** (5) Gravehold suffers 2, hatch 1 fly · **2** (4) Gravehold 2, hatch 2 flies · **3** (4) Gravehold 2, hatch 3 flies · **4** (4) Gravehold suffers 5 · **5** (2) **players lose**. Unleash: place 2 maggots (Expert: 1 fly + 1 maggot). New minions fill the lowest row with space; damage must go to the topmost row. Setup: 2 maggots on the bottom row | **Top Nest row filled = players lose** (new in v2) | [wiki](https://aeonsend.wiki.gg/wiki/Maggoth) | Verified [front](https://aeonsend.fandom.com/wiki/File:Maggoth_Front.jpg) · [back](https://aeonsend.fandom.com/wiki/File:Maggoth_Back.jpg) · [Nest Mat](https://aeonsend.fandom.com/wiki/File:Maggoth_Nest_Mat.jpg) |
| Fenrix | New Age | 60 | 7 | 4 | **Nemesis tokens** (setup 2/2/1 for 1/2/3 players; the mat lists no 4-player value, so **4p starts with 0**, as printed on the back scan; Expert: one claw in play at setup) → at ≥4 at end of nemesis turn place a **claw**, lose 2 tokens; per-player **Position tokens**; claw deck | **Claw deck empty = players lose** | [wiki](https://aeonsend.wiki.gg/wiki/Fenrix) | Verified [front](https://aeonsend.fandom.com/wiki/File:Fenrix_Front.jpg) · [back](https://aeonsend.fandom.com/wiki/File:Fenrix_Back.jpg) |
| Knight of Shackles | Void | 70 | 4 | 1;5 | **4 nemesis breaches** (closed→open), focus costs **I 3, II 4, III 5, IV 6** (Expert +1); the breach-mat scan shows all four at start with yellow at **R** (furthest). Unleash focuses the cheapest; players may pay to turn one back. Opening I: two players take 2; II: revive last minion; III: Gravehold 7 | **Breach IV opened = players lose** | [wiki](https://aeonsend.wiki.gg/wiki/Knight_of_Shackles) | Verified [front](https://aeonsend.fandom.com/wiki/File:Knight_of_Shackles_Front.jpg) · [back](https://aeonsend.fandom.com/wiki/File:Knight_of_Shackles_Back.jpg) · [breach mat](https://aeonsend.fandom.com/wiki/File:Knight_of_Shackles_Breach_Mat.jpg) |
| Bladius | Legacy | 40 | 1 | 1 | No counter. Unleash: player with fewest opened breaches takes 2. Expert: 90 HP | **Bladius cannot draw a card = players lose** | [wiki](https://aeonsend.wiki.gg/wiki/Bladius) | Verified [front](https://aeonsend.fandom.com/wiki/File:Bladius_Front.jpg) · [back](https://aeonsend.fandom.com/wiki/File:Bladius_Back.jpg) |

Generic nemesis mechanics the app needs a button for: **Unleash** (effect printed on each mat); an exhausted mage triggers Unleash ×2; drawing from an empty nemesis deck triggers Unleash ×3 [R1].

---

## 3. Turn structure and what the app tracks

### 3.1 Player turn [R1 "Player Turn Overview"]
1. **Casting phase**: may cast prepped spells in open breaches; **must** cast spells prepped in closed (focused) breaches. Cast spells go to the discard.
2. **Main phase**, any order, any number of times: play gem/relic · gain a card (aether) · gain a charge (2 aether) · focus a breach · open a breach · prep a spell (one spell per breach) · resolve "While prepped" / "TO DISCARD" effects. Unspent aether is lost.
3. **Draw phase**: discard played gems/relics, draw to **5** cards. Player decks are **never shuffled**: if there are not enough cards to draw, draw what you can, then flip the discard pile over to form the new deck [R1].

### 3.2 Nemesis turn [R1 "Nemesis Turn Overview"]
1. **Main phase**: resolve each minion and power in play, oldest → newest; remove 1 power token from each power; a power at 0 resolves then is discarded.
2. **Draw phase**: draw a nemesis card — attack: resolve and discard; minion: place with life; power: place with X power tokens. "IMMEDIATELY:" text resolves now; persistent/power text only from the next nemesis main phase. Empty deck → Unleash ×3.

### 3.3 Live state (priority: P0 = must, P1 = should, P2 = later)

| P | State | Detail |
|---|---|---|
| P0 | Nemesis HP | number, cap = starting HP; Hollow Crown shows acolyte count instead |
| P0 | Gravehold life | number, start 30 (25/35 by difficulty), cap = start |
| P0 | Each mage life + **Exhausted** | life 0 = exhausted; flag. Exhaustion side effects: Unleash ×2, destroy one breach, discard all charges; exhausted mages cannot gain life; damage to an exhausted mage is doubled onto Gravehold [R1] |
| P0 | Turn order | *v2 (D2, INTERIM):* **whose turn** is P0 in both modes. Mode A (default): manual pick. Mode B (optional): draw/reveal from the turn order deck. Full state for each in §3.4. (v1 text: deck remaining, discard pile, current turn; one tap = "draw next card") |
| P0 | Charges | per mage `0..N` (N from table) with "Activate" resetting to 0 |
| P0 | Nemesis-specific counter(s) | per §2.3 (Fury, husks, tokens, devoured/exiled count, acolytes, nemesis breaches) |
| **P0** (v2, D1 INTERIM; was P1) | Breaches | per mage × 4: none/closed(orient)/open/destroyed + focused-this-turn flag (§2.2). Start layout comes from §2.1 (image-verified). Tap a closed breach = focus (rotate R→D→L→U, then open); long-press = open now; on exhaustion pick one breach to destroy |
| P1 | Turn count | number of nemesis turns and total turns (see §5) |
| P2 | Nemesis deck remaining | start size from §1.3; −1 per nemesis draw; 0 triggers Unleash ×3 and the "deck empty" win check |
| P2 | Ability activations per mage | simple counter, optional stat |
| — | Not tracked | hands, decks, prepped spells, aether, supply, individual nemesis cards/minions (too heavy, no scoring value) |

### 3.4 Turn tracking: two modes (D2, INTERIM; UI mocks both)

Both modes share: `turns = {total, nemesis, perSeat[]}`, `current = {kind: 'mage', seat} | {kind: 'nemesis'}`, and an undo stack of the last N turn changes. Nemesis counters, life and breaches are the same in both. The setting is saved as `meta.aeonsend.turnMode`.

**Mode A: "Whose turn" (default, `turnMode: 'manual'`).** The table uses its physical turn order deck; the app only records the result.
- State: `current`, `turns`. Nothing else.
- Actions: tap a mage chip or **Nemesis** = start that turn (closes the previous turn: `total`+1, plus `perSeat[seat]`+1 or `nemesis`+1). The app does not stop the same seat going twice (wild token, 1/2 cards and Lash/Talix shuffles all allow it).
- Rules engine: none. Nemesis effects that read the turn deck (Umbra Titan Unleash, Gate Witch) are resolved by the players.

**Mode B: "Turn order deck" (optional, `turnMode: 'deck'`).** The app shuffles and reveals turn cards.
- Setup (`turnOrder`): `solo3` | `solo4` (toggle, see §1.2, **UNVERIFIED** which is current) · `2p` · `3p_wild` (current) | `3p_old` · `4p_pairs` (current) | `4p_old`. Card ids: `P1..P4`, `N1`, `N2`, `W` (wild), `12a`, `12b`, `34a`, `34b`; solo uses 3 or 4 × `P1`.
- State: `deck: string[]` (remaining, hidden order) · `discard: string[]` (in draw order since the last shuffle) · `current` · `turns`. 3p current: `wildHolder: seat` (passes left after a Wild turn). 4p current: `pairs: {'12': {firstWent: seat|null}, '34': {firstWent: seat|null}}` (first draw of a pair = players choose; second = the other player; then reset) [WT].
- Derived: `nemesisInDiscard` = count of `N*` in `discard`, which Umbra Titan's Unleash and Gate Witch's end-of-turn check need (§2.3, mats verified).
- Actions: **Draw** (move the top of `deck` to `discard`, set `current`; if `deck` is empty, shuffle all of `discard` into a new `deck` first [R1; WT]) · **Shuffle a card back** (a chosen card from `discard` goes into `deck`, which is then shuffled. Lash's Quicken Thought, Talix's Soaring Ash, the Nothingness corruption, Gate Witch "accelerates time" with a nemesis card; card text per §2.1/§2.3 scans and [Nothingness](https://aeonsend.wiki.gg/wiki/Nothingness)) · **Reveal and reorder the deck** (Xaxos, Metaphysical Link: "Reveal the turn order deck and return the revealed cards in any order", Xaxos mat scan) · **Manual override** (set `current` by hand, as in Mode A).
- Phaedraxa's Auspex Rune triggers "immediately after a turn order card is drawn" (mat scan). The app could show a reminder after each Draw if Phaedraxa is in play (P2).

---

## 4. Win / loss [R1 "Game End"; WR]

Game ends immediately when met; no further effects resolve [R1].

**Players win** if either:
- Nemesis has **0 life**; or
- Nemesis has **no cards in its deck and no minions or powers in play** (WR adds: "at the end of any turn").
- Nemesis-specific: Hollow Crown (no acolytes in play at end of any turn).

**Players lose** if any:
- **Gravehold has 0 life**; or
- **All mages are exhausted**; or
- A nemesis-specific condition (§2.3: Umbra Titan 0 tokens, Fenrix claw deck empty, Knight of Shackles breach IV, Prince of Gluttons supply gone, Bladius cannot draw; *v2 from the scans:* Carapace Queen at 13+ husks when she Swarms, Maggoth's top Nest row filled); or
- Legacy of Gravehold only: 10 fire tokens on your location [WR] (campaign, out of scope).

**True solo exception** [WR "True Solo"]: one mage alone **does not lose when exhausted**; the loss is Gravehold 0 (and nemesis-specific losses). With 2+ mages the normal "all exhausted" loss applies. Rulebook recommends ≤2 mages when one person plays several [WR "Solo"].

**Expedition / campaign** (optional, not v1): Expedition mode (New Age onward) chains 4 battles (5 with Beyond the Breach) with a Barracks and treasures; score per battle 6 / 4 / 2 / 0 points for winning on the 1st / 2nd / 3rd / later try [WE]. Everything resets between battles (destroyed breaches, charges, starting hands) [WE "Clarifications"]; Gravehold's starting life per battle is presumably 30 (**UNVERIFIED**, only a search snippet). Legacy / Legacy of Gravehold are sticker campaigns whose state cannot be tracked [WR "Legacy Campaign"]. The record shape below leaves room for `expedition` info without requiring it.

### 4.1 What a finished game saves

Co-op: one result for the whole table. Save: win/loss, **reason**, nemesis, difficulty, each player's mage, turns, and final values (nemesis HP, Gravehold, each mage's life/exhausted/charges/breaches, nemesis counters).

---

## 5. Proposed game key and record shape (spec only)

Catalog entry (fits `GAMES[]` in `v3/engine.js` as it stands in the read-only scratch clone, main 2c6698e — **not re-checked against current main**):
`{ id: 'aeonsend', name: "Aeon's End", minPlayers: 1, maxPlayers: 4, defaultPlayers: 2, versions: ['Normal', 'Beginner', 'Expert', 'Extinction'], target: () => null, detailedLabel: 'Turn' }`
Difficulty maps to `versions` (like Catan/Nertz variants), so it needs no knob.

**Existing record pattern** (from the scratch clone, `engine.js` + `nertz_logic.js`): a finished game is `{id, type, version, target, startTime, endTime, winner: <string>, players:[{name, score, userId?, isSelf?, isWinner?}], rounds:[], meta?}`; `winner` is a comma-joined name string (ties = several names), and `computeWinner` returns `''` → History shows "No winner". Nertz Teams precedent: team rows with `members[]`, `meta.mode:'teams'`, shared-game payload uses `participants[{user_id, display_name, score, is_winner, meta}]` and `winner_names`. Co-op has no individual winner, so:
- ~~v1 draft (per-player `meta`, `meta.result: 'win'|'loss'`)~~: superseded by v2 below because per-player `meta` does not survive sharing (§5.2). The v1 text and JSON are kept unchanged in Appendix A.

**v2 record rules (INTERIM, D3 + D4):**
- **Players win**: every player row has `isWinner: true`; `winner` = all player names joined with `", "` (the same shape as a tie); `meta.result: 'players'`.
- **Nemesis wins (loss)**: every row has `isWinner: false`; `winner: ''`; `meta.result: 'nemesis'`.
- `score` = **the mage's final life** (0 if exhausted). It is a stat, not a rank (see §5.3 on leaderboards).
- Data specific to Aeon's End goes **only in game-level `meta`** (`meta.aeonsend`). Each mage there is keyed by `seat` and player `name`. Per-player `meta` is not used.
- `meta.result` values: `'players'` | `'nemesis'`. The `'players'` label is my choice; the brief fixed only `'nemesis'`. `meta.reason` uses the enum below.

```json
{
  "id": "aeonsend_1764950000000_ab12",
  "type": "aeonsend",
  "version": "Normal",
  "target": null,
  "startTime": "2026-12-05T20:00:00.000Z",
  "endTime": "2026-12-05T21:10:00.000Z",
  "winner": "Rand, Sam",
  "players": [
    { "name": "Rand", "score": 6, "isWinner": true },
    { "name": "Sam",  "score": 0, "isWinner": true }
  ],
  "rounds": [],
  "meta": {
    "mode": "coop",
    "result": "players",
    "reason": "nemesis_hp_zero",
    "aeonsend": {
      "v": 1,
      "nemesis": { "set": "Core", "name": "Rageborne", "hpStart": 70, "hpEnd": 0 },
      "gravehold": { "start": 30, "end": 11 },
      "counters": { "fury": 2 },
      "turnMode": "manual",
      "turnOrder": "2p",
      "turns": { "total": 31, "nemesis": 10, "perSeat": [11, 10] },
      "houseRules": { "startMageLife": 10, "startGravehold": 30, "trackNemesisCounters": true, "soloMages": 1 },
      "expedition": null,
      "mages": [
        { "seat": 1, "player": "Rand", "set": "Core", "name": "Brama",
          "lifeStart": 10, "lifeEnd": 6, "exhausted": false, "charges": 3, "chargesMax": 5, "abilityUses": 2,
          "breaches": [ {"slot":"I","status":"open"}, {"slot":"II","status":"open"},
                        {"slot":"III","status":"closed","orient":"D","focused":false}, {"slot":"IV","status":"closed","orient":"R","focused":false} ] },
        { "seat": 2, "player": "Sam", "set": "Core", "name": "Jian",
          "lifeStart": 10, "lifeEnd": 0, "exhausted": true, "charges": 0, "chargesMax": 4, "abilityUses": 1,
          "breaches": [ {"slot":"I","status":"open"}, {"slot":"II","status":"open"},
                        {"slot":"III","status":"destroyed"}, {"slot":"IV","status":"closed","orient":"D","focused":false} ] }
      ]
    }
  }
}
```

Loss variant (same game, the nemesis wins): `"winner": ""`, both rows `"isWinner": false`, `"meta.result": "nemesis"`, `"meta.reason": "gravehold_zero"`.

`reason` enum: `nemesis_hp_zero`, `nemesis_deck_cleared`, `nemesis_special_win` (e.g. Hollow Crown), `gravehold_zero`, `all_exhausted`, `nemesis_special_loss` (Umbra tokens, Fenrix claws, Knight breach IV, Prince supply, Bladius draw; v2: Carapace 13+ husks when she Swarms, Maggoth top Nest row), `abandoned` (user ends early; not a result).

**"Rounds"**: not a rulebook concept; I propose **`meta.aeonsend.turns.nemesis`** (v2 path; v1 said `meta.turns.nemesis`) (number of nemesis turns = nemesis cards drawn) as the headline "rounds", plus `total` (turn-order cards drawn). Leave `rounds: []` for v1 (UI may log per-turn snapshots later). **UNVERIFIED** that this matches what players call a round.

### 5.2 Schema verdict: **no new schema needed** (D4, INTERIM)

Checked read-only against `github.com/Rand50/score-tracker` main @ `2c6698ee14f3f4be7d286cde91a753ca196bb831` (public API + raw files; the four JS files I compared are byte-identical to the local read-only scratch copy at `/workspace/aeons-end-mockups/scratch-main`, which I used for line numbers).

| Need | Where it lands | Evidence (file:line) |
|---|---|---|
| Game row, winner string, timestamps | `games` columns `game_type`, `version`, `target`, `winner text` (nullable), `started_at`, `ended_at`, `payload jsonb` | `supabase_social_migration.sql:171-184` (winner :179, payload :182). No CHECK on `game_type` or winner in any `*.sql` (searched) |
| Per-seat name, final life, winner flag | `game_participants.display_name`, `score numeric`, `is_winner bool`, `seat_order` | `supabase_social_migration.sql:194-202`. **There is no meta column here** |
| Everything Aeon's End-specific | `payload.meta` (jsonb object) | written by `social-auth.js:1032-1038` (`payload: {rounds, players, meta, version, target}`), read back by `social-auth.js:974` (`meta: payload.meta`) |
| Edit path limits | `update_game_record` accepts any object `meta` | `supabase_v29_account_deletion.sql:766-768` (edit ≤ 600,000 bytes), `:783-786` (payload must be an object), `:848-850` (meta must be object or null), `:944-951` (1–100 players, names 1–80 chars, abs(score) < 1e9) |

**Why game-level meta, not per-player meta:** per-player `meta` is lost on a shared game.
- On **read**, non-team games rebuild `players` from participant rows (`{name, score, user_id, is_winner}` only): `social-auth.js:945-957`.
- On **share**, each player's `meta` is overwritten from `buildSharedGamePayload` (`v3/engine.js:3642`), which builds only `is_guest`, `is_self` and a few game-specific fields: `v3/social_scoring.js:440-443`, `:483-489`.
- Game-level `fin.meta` is preserved (`v3/engine.js:3641`).

Size: a 4-mage record with every breach is about 3 KB, far under the limit.

### 5.3 Co-op winners: what must accept them, and what breaks (INTERIM D3)

**Must accept** a win where all seats are winners (`winner` = every name, all `is_winner` true), and a loss with `winner: ''`, no winners and `meta.result: 'nemesis'`:
- **History list/detail**: show "Players won" or "Nemesis won" from `meta.result`, not "No winner". It must not re-rank by score.
- **Leaderboards**: a win credits every mage. A loss credits **nobody**. Life (score) should not feed bestScore/avgScore for `aeonsend`, or should be labelled "life left".
- **Record edit checks** (client recompute + server RPC): keep the stored all-winner or no-winner flags when names or life change.

**Server: already OK.** `update_game_record` (`supabase_v29_account_deletion.sql:1053-1093`) requires that a non-empty winner has at least one `is_winner` row and that the comma-split winner tokens equal the set of winner rows. An empty or NULL winner requires zero `is_winner` rows (`:1091-1092`). Both co-op shapes pass. Caveat (generic): winner tokens are split on commas (`:867`; client `social-auth.js:990-995`), so a **player name containing a comma** breaks the match.

**Client code that breaks** (each computes winners from the highest score):

| # | File:line | What it does today | Effect on `aeonsend` |
|---|---|---|---|
| B1 | `v3/engine.js:692-698` `computeWinner` | winner = the best-score player(s); only `spoons` is special-cased (:694) | A loss gets a non-empty winner (the mage with the most life). A win with unequal life names one mage |
| B2 | `v3/engine.js:3640` `shareFinishedGame` | overwrites `winner` from `payload.winner_names` except for nertz/rummikub/7wonders | The shared winner is replaced by B3's score winner, even if the local record was right |
| B3 | `v3/social_scoring.js:359-393` `computeWinnersForGame` → used at `:430`, `:487` (`is_winner`), `:512` (`winner_names`) | always returns ≥1 max-score winner unless there are no players (:361) | Participants' `is_winner` is wrong on both loss and unequal-life win; then `engine.js:3642` copies it onto players |
| B4 | `v3/social_scoring.js:640-653` `normalizeLegacyGameRecord` | recomputes winners from score for non-7 Wonders games | On read, a loss shows a winner |
| B5 | `v3/social_scoring.js:884-893` `computeGroupLeaderboard` | with no explicit winner (`hasExplicitWinners` false) it falls back to score winners (:887) | **Every loss credits the top-life mage with a win.** Score stats at about :895-925 also take life as a score |
| B6 | `v3/v26_record_tools.js:482` `computePlacements` (used by `describeRecord` :617-640) | `isWinner = place === 1` by score | History detail/list (via `v27_history_list.js:84-86`) shows the wrong winners |
| B7 | `v3/v26_record_tools.js:878`, `:902-904` `recomputeRecord` | on any edit, rewrites `isWinner` and `rec.winner` from placements | Editing an AE record turns a loss into a "win" for one mage, or drops co-winners; `buildSharedEdit` then sends that winner (:1049) |
| B8 | `v3/v27_history_list.js:76-82` `fallbackModel` | place-1-by-score winner when `describeRecord` is missing | Same as B6 (fallback only) |

Display only, already fine with `''`: `v3/engine.js:382` ("No winner"), `:2951` ("Winner: —"), `v3/v26_history_detail.js:482-485` ("No winner recorded"). They need copy that says the nemesis won.

**Fix pattern for Scoring/Backend (not done; spec only):** add an `aeonsend` (co-op) branch that takes winners from `meta.result` (`'players'` → all seats, `'nemesis'` → none) in B1, B3, B4, B6/B7 and B8, and add `aeonsend` to the B2 exclusion list. B5 then works as-is, because a win has explicit flags; for a loss, skip the fallback when `meta.result === 'nemesis'`. No SQL change is needed.

### 5.1 House-rule knobs (4 max; same style as `house_rules.js` schemas)
1. `startMageLife` — number, default 10 (Beginner 12, Extinction 8). Cap = start.
2. `startGravehold` — number, default 30 (Beginner 35, Extinction 25).
3. `trackNemesisCounters` — boolean, default true (off hides §2.3 counters for tables that track on cards).
4. `soloMages` — 1 or 2, default 1 (true solo vs one player running two mages; with 2 mages use the 2-player turn deck and the normal "all exhausted" loss) [WR "Solo"].

(Not knobs but setup toggles: solo turn-order 3 vs 4 player cards; 3p Wild token vs old rule; 4p 1/2+3/4 vs old rule — pick "current" as the default, see §1.2.)

---

## 6. Open questions

**UI**
1. ~~Is the breach tracker v1?~~ **Interim D1: yes, P0.** Layouts are now checked against the mat scans (41/42; Kain still UNVERIFIED). Final call after Rand reviews the mockups.
2. ~~Turn order: simulate or manual?~~ **Interim D2:** manual "whose turn" by default, with the deck as an optional mode (§3.4). Still open: which mode is the default after review, and whether solo uses 3 or 4 player cards.
3. Mage and nemesis pickers: ship 42 + 13 as curated lists (+ free-text "Other"), or all? Mages must show set (name collisions).

**Manager / Backend**
4. ~~Co-op record?~~ **Interim D3** (§5.3). Open: whether life should count as `score` in leaderboard bestScore/avg, and what to call a win in `meta.result` (`'players'` is my proposal). B1–B8 need code before launch.
5. ~~Does the table accept nested meta?~~ **Yes, as game-level `payload.meta`; no new schema** (§5.2). Per-player meta is dropped, so v2 does not use it.
6. ~~Spot-check against cards?~~ Done from mat scans (§2.1/§2.3 Check column). Crooked Mask = 11 corruptions (text sources) and Maggoth's rows are filled in. Still open: Kain (no scan), Yan Magda (LoG) Incanted quadrant, LoG starting cards (not printed on the mat front), solo deck 3 vs 4, market setups, Gravehold 30 per expedition battle, and mapping orientation to cost (§2.2).
7. Licensing: names/ability titles are Indie Boards & Cards content; fine for a score tracker label? (Mockup notes already flagged box art permission.)

---

## Appendix A. Superseded v1 record draft (kept unchanged for history; see §5 for v2)

- **Win**: every mage's player row `isWinner: true`; `winner` = comma-joined player names (the existing tie shape); `meta.result: 'win'`.
- **Loss**: all `isWinner: false`; `winner` = `''` (History already shows "No winner"); `meta.result: 'loss'`.
- `score` is required numeric by existing code: use **the mage's final life** (0 if exhausted). It is a stat, not a ranking.
- Everything Aeon's End-specific goes in `meta` / per-player `meta`. **UNVERIFIED** that the Supabase table accepts arbitrary `meta` JSON (adaptShared reads `g.meta` and `participants[].meta`, so it looks jsonb) — Backend to confirm.

```json
{
  "id": "aeonsend_1764950000000_ab12",
  "type": "aeonsend",
  "version": "Normal",
  "target": null,
  "startTime": "2026-12-05T20:00:00.000Z",
  "endTime": "2026-12-05T21:10:00.000Z",
  "winner": "Rand, Sam",
  "players": [
    { "name": "Rand", "score": 6, "isWinner": true,
      "meta": { "seat": 1, "mage": { "set": "Core", "name": "Brama" },
                "lifeStart": 10, "lifeEnd": 6, "exhausted": false, "charges": 3,
                "breaches": [ {"slot":"I","status":"open"}, {"slot":"II","status":"open"},
                              {"slot":"III","status":"closed","orient":"D"}, {"slot":"IV","status":"closed","orient":"R"} ],
                "abilityUses": 2 } },
    { "name": "Sam", "score": 0, "isWinner": true,
      "meta": { "seat": 2, "mage": { "set": "Core", "name": "Jian" },
                "lifeStart": 10, "lifeEnd": 0, "exhausted": true, "charges": 0,
                "breaches": [ {"slot":"I","status":"open"}, {"slot":"II","status":"open"},
                              {"slot":"III","status":"destroyed"}, {"slot":"IV","status":"closed","orient":"D"} ],
                "abilityUses": 1 } }
  ],
  "rounds": [],
  "meta": {
    "mode": "coop",
    "result": "win",
    "reason": "nemesis_hp_zero",
    "nemesis": { "set": "Core", "name": "Rageborne", "hpStart": 70, "hpEnd": 0 },
    "gravehold": { "start": 30, "end": 11 },
    "counters": { "fury": 2 },
    "turns": { "total": 31, "nemesis": 10 },
    "turnOrder": "2p",
    "houseRules": { "startMageLife": 10, "startGravehold": 30, "trackNemesisCounters": true, "soloMages": 1 },
    "expedition": null
  }
}
```
