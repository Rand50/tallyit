/* TallyIt v62: plain-English nudge when a multiplayer game is started with one player.
   Solo-capable games (minPlayers < 2, including Wingspan) stay quiet.
   The engine shows hintText inline and asks confirmText before Start Scoring. */
(function (global) {
  'use strict';
  var HINT = 'Add at least one more player to track a multiplayer game.';
  var CONFIRM = 'Start scoring with 1 player? Add another player first if this is a game night.';

  function needsSoloNudge(game, count) {
    var min = Number(game && game.minPlayers);
    return min >= 2 && Number(count) === 1;
  }
  function hintText(game, count) {
    return needsSoloNudge(game, count) ? HINT : '';
  }
  function confirmText(game, count) {
    return needsSoloNudge(game, count) ? CONFIRM : '';
  }

  var api = { HINT: HINT, CONFIRM: CONFIRM, needsSoloNudge: needsSoloNudge, hintText: hintText, confirmText: confirmText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  var root = typeof global !== 'undefined' ? global : globalThis;
  root.TallyItV62 = api;
})(typeof window !== 'undefined' ? window : globalThis);
