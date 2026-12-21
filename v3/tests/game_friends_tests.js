// Co-player friend requests: status helper + request/accept flow.
// Run: node v3/tests/game_friends_tests.js
const assert = require('assert');
const F = require('../game_friends.js');

let pass = 0, fail = 0;
const pending = [];
function t(name, fn) { pending.push([name, fn]); }

const ME = 'user-me';
const friends = {
  accepted: [{ userId: 'user-friend', displayName: 'Fay', friendshipId: 'fr-fay' }],
  outgoing: [{ userId: 'user-out', displayName: 'Otis', friendshipId: 'fr-out' }],
  incoming: [{ userId: 'user-in', displayName: 'Ina', friendshipId: 'fr-in' }]
};

t('status: signed-in stranger in the game is add', () => {
  assert.strictEqual(F.coPlayerFriendStatus({ meId: ME, player: { name: 'Ned', userId: 'user-ned' }, friends }), 'add');
});
t('status: outgoing pending is requested', () => {
  assert.strictEqual(F.coPlayerFriendStatus({ meId: ME, player: { name: 'Otis', userId: 'user-out' }, friends }), 'requested');
});
t('status: incoming pending is accept', () => {
  assert.strictEqual(F.coPlayerFriendStatus({ meId: ME, player: { name: 'Ina', user_id: 'user-in' }, friends }), 'accept');
});
t('status: accepted friendship is friends', () => {
  assert.strictEqual(F.coPlayerFriendStatus({ meId: ME, player: { name: 'Fay', userId: 'user-friend' }, friends }), 'friends');
});
t('status: guest / unlinked seat is guest', () => {
  assert.strictEqual(F.coPlayerFriendStatus({ meId: ME, player: { name: 'Guest' }, friends }), 'guest');
  assert.strictEqual(F.coPlayerFriendStatus({ meId: ME, player: { name: 'Guest', userId: null }, friends }), 'guest');
});
t('status: yourself is self', () => {
  assert.strictEqual(F.coPlayerFriendStatus({ meId: ME, player: { name: 'Me', userId: ME }, friends }), 'self');
  assert.strictEqual(F.coPlayerFriendStatus({ meId: ME, player: { name: 'Me', userId: 'USER-ME' }, friends }), 'self');
});
t('status: signed-out viewer never offers add', () => {
  assert.strictEqual(F.coPlayerFriendStatus({ meId: null, player: { name: 'Ned', userId: 'user-ned' }, friends }), 'guest');
});
t('flatten: team members are listed as separate signed-in seats', () => {
  const seats = F.flattenGamePlayers({
    players: [
      { name: 'Me', userId: ME },
      { name: 'A & B', members: [{ name: 'Ann', userId: 'user-ann' }, { name: 'Bo' }] }
    ]
  });
  assert.deepStrictEqual(seats.map((s) => [s.name, s.userId || null]), [['Me', ME], ['Ann', 'user-ann'], ['Bo', null]]);
});
t('action html: add / requested / accept / friends; guest and self render nothing', () => {
  assert.ok(/Add Friend/.test(F.actionHtml('add', { name: 'Ned', userId: 'user-ned' })));
  assert.ok(/Requested/.test(F.actionHtml('requested', { name: 'Otis', userId: 'user-out' })));
  assert.ok(/disabled/.test(F.actionHtml('requested', { name: 'Otis', userId: 'user-out' })));
  assert.ok(/Accept/.test(F.actionHtml('accept', { name: 'Ina', userId: 'user-in' })));
  assert.ok(/Friends/.test(F.actionHtml('friends', { name: 'Fay', userId: 'user-friend' })));
  assert.strictEqual(F.actionHtml('guest', { name: 'Guest' }), '');
  assert.strictEqual(F.actionHtml('self', { name: 'Me', userId: ME }), '');
});

t('request flow: add looks up friend_code, sends, refreshes, returns sent', async () => {
  const calls = [];
  const r = await F.sendCoPlayerFriendRequest({
    meId: ME,
    player: { name: 'Ned', userId: 'user-ned' },
    friends,
    lookupFriendCode: async (id) => { calls.push(['lookup', id]); return 'NEDX-1001'; },
    sendFriendRequest: async (code) => { calls.push(['send', code]); return { ok: true, status: 'pending', target: { display_name: 'Ned' } }; },
    refreshFriends: async () => { calls.push(['refresh']); }
  });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.status, 'pending');
  assert.strictEqual(r.toast, 'Friend request sent to Ned');
  assert.deepStrictEqual(calls, [['lookup', 'user-ned'], ['send', 'NEDX-1001'], ['refresh']]);
});
t('request flow: already requested does not send again', async () => {
  let sent = 0;
  const r = await F.sendCoPlayerFriendRequest({
    meId: ME,
    player: { name: 'Otis', userId: 'user-out' },
    friends,
    lookupFriendCode: async () => { throw new Error('should not lookup'); },
    sendFriendRequest: async () => { sent++; return { ok: true }; },
    refreshFriends: async () => {}
  });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.status, 'already_pending');
  assert.strictEqual(sent, 0);
});
t('request flow: lookup or send failure stays graceful', async () => {
  const miss = await F.sendCoPlayerFriendRequest({
    meId: ME, player: { name: 'Ned', userId: 'user-ned' }, friends,
    lookupFriendCode: async () => '',
    sendFriendRequest: async () => ({ ok: true }),
    refreshFriends: async () => {}
  });
  assert.strictEqual(miss.ok, false);
  const net = await F.sendCoPlayerFriendRequest({
    meId: ME, player: { name: 'Ned', userId: 'user-ned' }, friends,
    lookupFriendCode: async () => 'NEDX-1001',
    sendFriendRequest: async () => ({ ok: false, error: 'Failed to fetch' }),
    refreshFriends: async () => { throw new Error('should not refresh'); }
  });
  assert.strictEqual(net.ok, false);
  assert.ok(/fetch|offline|Could not/i.test(net.error));
});
t('accept flow: incoming request is accepted by friendship id', async () => {
  const calls = [];
  const r = await F.acceptCoPlayerFriendRequest({
    meId: ME,
    player: { name: 'Ina', userId: 'user-in' },
    friends,
    respondFriendRequest: async (id, action) => { calls.push([id, action]); return { ok: true, status: 'accepted' }; },
    refreshFriends: async () => { calls.push(['refresh']); }
  });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.toast, 'You are now friends with Ina');
  assert.deepStrictEqual(calls, [['fr-in', 'accept'], ['refresh']]);
});
t('accept flow: missing incoming request fails without throwing', async () => {
  const r = await F.acceptCoPlayerFriendRequest({
    meId: ME,
    player: { name: 'Ned', userId: 'user-ned' },
    friends,
    respondFriendRequest: async () => { throw new Error('no'); },
    refreshFriends: async () => {}
  });
  assert.strictEqual(r.ok, false);
});

(async () => {
  for (const [name, fn] of pending) {
    try { await fn(); pass++; console.log('PASS', name); }
    catch (e) { fail++; console.log('FAIL', name, '-', e.message); }
  }
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
