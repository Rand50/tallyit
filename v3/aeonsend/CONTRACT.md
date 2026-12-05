# Aeon's End scoring contract

Game key: `aeonsend`

Global: `window.AeonsEndLogic`

Node: `module.exports` (same object)

Pure logic. No DOM. No `meta.aeonsend.skin` and no art field. One theme, owned by UI.

Turn order is the deck. There is no manual whose-turn mode. `turnMode` is always `'deck'`.

Undo restores the snapshot from before the last action, including a draw. That reverts a misdraw; it does not substitute a different card. `correctTurnCard(state, cardId, opts)` does that. `setCurrentCard` is the same function.

Winner separator is `', '` (same as `computeWinner`).

## Functions

```
createGame(players, opts) -> { ok, state, error }
selectMage(state, seat, mage) -> { ok, state, error }
selectNemesis(state, ref) -> { ok, state, error }
turnOrderCards(playerCount, opts) -> string[]
drawTurnCard(state, opts) -> { ok, state, card, current, reshuffled, needsChoice, options, error }
correctTurnCard(state, cardId, opts) -> { ok, state, card, current, error }
setCurrentCard(state, cardId, opts) -> same as correctTurnCard
chooseTurnPlayer(state, seat) -> { ok, state, current, error }
canUndo(state) -> boolean
undo(state) -> { ok, state, error }
damageMage(state, seat, amount, opts) -> { ok, state, error }
healMage(state, seat, amount) -> { ok, state, error }
damageGravehold(state, amount) -> { ok, state, error }
healGravehold(state, amount) -> { ok, state, error }
damageNemesis(state, amount, opts) -> { ok, state, error }
healNemesis(state, amount) -> { ok, state, error }
gainCharge(state, seat, n) -> { ok, state, error }
activateAbility(state, seat) -> { ok, state, error }
focusBreach(state, seat, slot) -> { ok, state, error }
openBreach(state, seat, slot) -> { ok, state, error }
destroyBreach(state, seat, slot) -> { ok, state, error }
unleash(state, times, opts) -> { ok, state, error }
endTurn(state) -> { ok, state, error }
drawNemesisCard(state, opts) -> { ok, state, error }
setInPlay(state, counts) -> { ok, state, error }
swarm(state) -> { ok, state, error }
placeNest(state, kind) -> { ok, state, error }
damageNest(state, amount) -> { ok, state, error }
focusNemesisBreach(state, slot) -> { ok, state, error }
openNemesisBreach(state, slot) -> { ok, state, error }
rewindNemesisBreach(state, slot) -> { ok, state, error }
setCounter(state, key, value) -> { ok, state, error }
setSupplyEmpty(state) -> { ok, state, error }
emptyClawDeck(state) -> { ok, state, error }
outcome(state) -> { over, result, reason, detail }
finish(state, opts) -> { ok, record, error }
abandon(state) -> { ok, record }
winnersFromRecord(record) -> { result, winner, names }
installDockUndo() -> boolean
attach(state) -> state
on(fn) -> fn
off(fn) -> void
```

`seat` is 1-based. `slot` is `'I'|'II'|'III'|'IV'`. `players` is 1–4 names or `{ name, userId?, isSelf?, mage? }`.

`opts` on `createGame`: `version` (`Normal`|`Beginner`|`Expert`|`Extinction`), `nemesis` (`{ set, name }` or name), `mages`, `turnOrder`, `houseRules`, `supplyLabel`, `order` (exact deck, top at index 0), `rng`, `id`, `startTime`.

Difficulty sets starting life first (Beginner 12/35, Extinction 8/25, otherwise 10/30). `houseRules.startMageLife` or `startGravehold` replaces that only when the number is not the schema default (10 or 30), or when `houseRules.forceLife` is true.

Default decks (current rules): 1 mage `solo4` (4×`P1` + `N1` + `N2`), 2 `2p`, 3 `3p_wild`, 4 `4p_pairs`. Toggles: `solo3`, `3p_old`, `4p_old`. A round is one pass through that deck. The next draw after the deck empties shuffles the discard into the new deck.

`opts.seat` on `drawTurnCard` resolves a 4-player pair choice in the same call. Otherwise `needsChoice` is true and `chooseTurnPlayer` commits it. 3-player wild (`3p_wild`) gives the turn to `wildHolder` and passes the token left. `3p_old` asks who takes the wild turn.

`opts.destroySlot` on `damageMage` picks the breach destroyed when that hit exhausts the mage. Omitted: the highest live breach is destroyed.

Catalogs on the export: `GAME_KEY`, `MAGES`, `NEMESES`, `TURN_SETUPS`, `REASONS`, `DIFFICULTIES`.

Dock: `TallyDockUndo.register('aeonsend', { canUndo, undo })`. `register` notifies. `undo` notifies again. `installDockUndo()` registers against `attach`. The engine registers the open game the same way.

## State

`state.type` is `'aeonsend'`. `state.players[].score` is that mage's life. `state.rounds` stays `[]`. `state.undoStack` is prior snapshots (cap 60), not part of the saved record.

`state.aeonsend`:

```
{
  v: 1,
  over: false,
  result: null,
  reason: null,
  detail: null,
  difficulty: 'Normal',
  supplyLabel: '',
  trueSolo: true,
  turnMode: 'deck',
  turnOrder: '2p',
  turnRound: 1,
  deck: [],
  discard: [],
  current: null,
  pending: null,
  wildHolder: null,
  pairs: { '12': { firstWent: null }, '34': { firstWent: null } },
  turns: { total: 0, nemesis: 0, perSeat: [] },
  gravehold: { life, start, max },
  nemesis: { set, name, hp, hpStart, hpMax, dl },
  counters: {},
  inPlay: { minions: 0, powers: 0 },
  nemesisDeck: { remaining, start },
  nemesisBreaches: [],
  nest: [],
  trackCounters: true,
  houseRules: { startMageLife, startGravehold, trackNemesisCounters, soloMages },
  expedition: null,
  mages: [{
    seat, player, set, name, ability, charges, chargesMax, abilityUses,
    life, lifeStart, lifeMax, exhausted,
    breaches: [{ slot, status, orient, special, focusedThisTurn, orientUnverified }]
  }],
  log: []
}
```

`current` is `{ kind: 'mage', seat, card }` or `{ kind: 'nemesis', card }` or `{ kind: 'pending', card, options }` or `null`.

Breach `status`: `none` | `closed` | `open` | `destroyed`. `orient` on closed breaches: `R` | `D` | `L` | `U`. Focus rotates `R → D → L → U`, then opens. Yan Magda (Legacy of Gravehold) III/IV and Kain III keep `orientUnverified: true`.

## Events

`on(fn)` receives `{ type, detail }`. The same entry is appended to `state.aeonsend.log`.

`start`, `draw`, `reshuffle`, `correct-turn`, `choose-turn`, `mage-damage`, `mage-heal`, `exhaust`, `gravehold-damage`, `gravehold-heal`, `nemesis-damage`, `nemesis-heal`, `charge`, `ability`, `breach-focus`, `breach-open`, `breach-destroy`, `unleash`, `end-turn`, `nemesis-draw`, `counter`, `swarm`, `nest`, `game-over`, `undo`, `finish`.

## Record

`finish` / `abandon` return the co-op record. `meta.mode` is `'coop'`. `meta.result` is `'players'` or `'nemesis'`. `abandon` sets `meta.reason` to `'abandoned'` and does not set `meta.result`. `winner` is every mage name joined with `', '` on a win, and `''` on a loss. Every `isWinner` is true on a win and false on a loss. `score` is final life. `rounds` is `[]`.

`meta.reason`: `nemesis_hp_zero`, `nemesis_deck_cleared`, `nemesis_special_win`, `gravehold_zero`, `all_exhausted`, `nemesis_special_loss`, `abandoned`.

`meta.aeonsend` (no skin, no deck):

```
{
  v: 1,
  nemesis: { set, name, hpStart, hpEnd },
  gravehold: { start, end },
  counters: {},
  turnMode: 'deck',
  turnOrder: '2p',
  turns: { total, nemesis, perSeat },
  houseRules: { startMageLife, startGravehold, trackNemesisCounters, soloMages },
  expedition: null,
  mages: [{
    seat, player, set, name,
    lifeStart, lifeEnd, exhausted, charges, chargesMax, abilityUses,
    breaches: [{ slot, status, orient, focused }]
  }]
}
```

A loss is `winner: ''`, every `isWinner: false`, `meta.result: 'nemesis'`. History, leaderboards, and edit checks must accept that and must not crown the highest life.
