// v40 Feed reactions + comments: pure helpers in v3/v40_feed_interactions.js
// Usage: node v3/tests/v40_feed_interactions_tests.js
'use strict';
const F = require('../v40_feed_interactions.js');
let pass = 0, fail = 0;
const t = (name, cond, extra) => { if (cond) pass++; else { fail++; console.log('FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); } };

t('reactions: five keys in display order', JSON.stringify(F.REACTIONS) === JSON.stringify(['like', 'gg', 'trophy', 'fire', 'laugh']));
t('reactionLabel: Like / GG / Trophy / Fire / Laugh', F.reactionLabel('like') === 'Like' && F.reactionLabel('gg') === 'GG' && F.reactionLabel('trophy') === 'Trophy' && F.reactionLabel('fire') === 'Fire' && F.reactionLabel('laugh') === 'Laugh');
t('reactionLabel: unknown is empty', F.reactionLabel('sparkle') === '' && F.reactionLabel('') === '');
t('isReaction: only the five keys', F.isReaction('like') && F.isReaction('gg') && !F.isReaction('LIKE') && !F.isReaction('heart') && !F.isReaction(null));

t('esc: HTML special chars', F.esc('<b>"x"&\'y\'') === '&lt;b&gt;&quot;x&quot;&amp;&#39;y&#39;');
t('esc: null is empty', F.esc(null) === '' && F.esc(undefined) === '');

t('cpLen: code points, emoji counts 1', F.cpLen('ab') === 2 && F.cpLen('a\uD83C\uDFB2') === 2);
t('validateComment: trims and accepts 1..500', F.validateComment('  GG  ').ok === true && F.validateComment('  GG  ').body === 'GG');
t('validateComment: empty / whitespace rejected', F.validateComment('').ok === false && F.validateComment('   ').ok === false && F.validateComment(null).ok === false);
t('validateComment: 500 ok, 501 too long', F.validateComment('x'.repeat(500)).ok === true && F.validateComment('x'.repeat(501)).ok === false && F.validateComment('x'.repeat(501)).error === 'too_long');
t('validateComment: 500 emoji ok (code points)', F.validateComment('\uD83C\uDFB2'.repeat(500)).ok === true && F.validateComment('\uD83C\uDFB2'.repeat(501)).ok === false);
t('clampComment: cuts to 500 code points', F.cpLen(F.clampComment('y'.repeat(600))) === 500 && F.clampComment('hi') === 'hi');
t('countLeft: hidden under 450, then N left', F.countLeft(449) === '' && F.countLeft(450) === '50 left' && F.countLeft(500) === '0 left');

t('rpcResult: ok payload', JSON.stringify(F.rpcResult({ data: { ok: true, active: true }, error: null })) === JSON.stringify({ ok: true, active: true }));
t('rpcResult: PGRST202 = unavailable', F.rpcResult({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.list_feed_interactions' } }).unavailable === true);
t('rpcResult: 42883 = unavailable', F.rpcResult({ data: null, error: { code: '42883', message: 'function does not exist' } }).unavailable === true);
t('rpcResult: could not find the function = unavailable', F.rpcResult({ data: null, error: { code: '', message: 'Could not find the function public.toggle_game_reaction' } }).unavailable === true);
t('rpcResult: network = retry, not unavailable', F.rpcResult({ data: null, error: { code: '', message: 'TypeError: Failed to fetch' } }).retry === true && !F.rpcResult({ data: null, error: { code: '', message: 'TypeError: Failed to fetch' } }).unavailable);
t('rpcResult: not_signed_in = terminal', F.rpcResult({ data: { ok: false, error: 'not_signed_in' }, error: null }).terminal === true);
t('rpcResult: nothing = retry', F.rpcResult(null).retry === true);
t('rpcProbe: ok/terminal = live; unavailable = hide; retry = unknown', F.rpcProbe({ ok: true }) === true && F.rpcProbe({ ok: false, terminal: true }) === true && F.rpcProbe({ ok: false, unavailable: true }) === false && F.rpcProbe({ ok: false, retry: true }) === null);

const base = { counts: { like: 1, gg: 0, trophy: 0, fire: 0, laugh: 0 }, my_reactions: ['like'] };
const on = F.optimisticToggle(base, 'gg');
t('optimisticToggle: adding a reaction increments count and my_reactions', on.counts.gg === 1 && on.my_reactions.indexOf('gg') >= 0 && on.counts.like === 1);
const off = F.optimisticToggle(on, 'like');
t('optimisticToggle: removing a reaction decrements and drops from my_reactions', off.counts.like === 0 && off.my_reactions.indexOf('like') < 0 && off.counts.gg === 1);
t('optimisticToggle: does not mutate the input', base.counts.like === 1 && base.my_reactions.length === 1);
t('optimisticToggle: unknown reaction is a no-op copy', JSON.stringify(F.optimisticToggle(base, 'nope').counts) === JSON.stringify(base.counts));
t('optimisticToggle: count never goes below 0', F.optimisticToggle({ counts: { like: 0 }, my_reactions: ['like'] }, 'like').counts.like === 0);

t('reactorSummary: empty', F.reactorSummary([], false) === '');
t('reactorSummary: You only', F.reactorSummary(['You'], true) === 'You');
t('reactorSummary: You and one other', F.reactorSummary(['You', 'Zach'], true) === 'You and Zach');
t('reactorSummary: You, Zach, and 2 others', F.reactorSummary(['You', 'Zach', 'Audrey', 'Dee'], true) === 'You, Zach, and 2 others');
t('reactorSummary: two names without You', F.reactorSummary(['Audrey', 'Zach'], false) === 'Audrey and Zach');
t('reactorSummary: three names without You', F.reactorSummary(['Audrey', 'Zach', 'Dee'], false) === 'Audrey, Zach, and Dee');
t('reactorSummary: four names without You', F.reactorSummary(['Audrey', 'Zach', 'Dee', 'Kit'], false) === 'Audrey, Zach, and 2 others');

t('commentCountLabel: 0 / 1 / n', F.commentCountLabel(0) === 'Comment' && F.commentCountLabel(1) === '1 comment' && F.commentCountLabel(4) === '4 comments');
t('emptyThread: natural copy', /No comments yet/.test(F.emptyThread()) && /first/.test(F.emptyThread().toLowerCase()));
t('offlineCopy / errorCopy: next step', /offline/i.test(F.offlineCopy()) && /try again/i.test(F.errorCopy()));

t('canSend: empty or busy is false', F.canSend('', false) === false && F.canSend('  ', false) === false && F.canSend('GG', true) === false && F.canSend('GG', false) === true);
t('enterSends: desktop Enter without shift', F.enterSends({ key: 'Enter', shiftKey: false }, false) === true && F.enterSends({ key: 'Enter', shiftKey: true }, false) === false && F.enterSends({ key: 'Enter', shiftKey: false }, true) === false);

t('normItem: missing fields become zeros / empty', (() => {
  const n = F.normItem(null);
  return n.counts.like === 0 && n.my_reactions.length === 0 && n.comment_count === 0 && Array.isArray(n.reactors.like) && n.comment_preview.length === 0;
})());
t('normItem: keeps counts and my_reactions', (() => {
  const n = F.normItem({ counts: { like: 2, gg: 1 }, my_reactions: ['gg'], comment_count: 3, reactors: { like: [{ display_name: 'Zach' }] }, comment_preview: [{ body: 'Hi', display_name: 'Audrey' }] });
  return n.counts.like === 2 && n.counts.gg === 1 && n.my_reactions[0] === 'gg' && n.comment_count === 3 && n.reactors.like[0].display_name === 'Zach';
})());

t('postedLabel is reused from the Feed helper when present', typeof F.postedLabel === 'function');

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
