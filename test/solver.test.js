const test = require('node:test');
const assert = require('node:assert/strict');
const {tiedTeams} = require('../solver.js');
require('../catalog.js');

function recommendations(input, fast, limit) {
  const results = [];
  for (const result of tiedTeams(input, fast)) {
    // The UI only consumes the selected teams, not the entire cost frontier.
    const {tiers, ...team} = result;
    results.push(team);
    if (results.length === limit) break;
  }
  return results;
}

test('推荐模式与完整搜索的队员、礼装、加成和排序一致', () => {
  const cards = catalog.equipment.filter(c =>
    c.versions[1].some(r => !r.event && (r.rate || r.points))
  ).map(c => ({
    key: c.id+'-1', count: 1, cost: c.cost, name: c.name,
    rules: c.versions[1].filter(r => !r.event)
  }));

  let seed = 1207;
  function random(n) {
    seed = seed * 16807 % 2147483647;
    return Math.floor(seed / 2147483647 * n);
  }
  function pick(pool, count) {
    const list = [...pool];
    return Array.from({length: count}, () => list.splice(random(list.length), 1)[0]);
  }
  for (let i = 0; i < 160; i++) {
    const servants = pick(catalog.servants, 5 + random(12)).map(s => ({
      ...s, required: !random(10), affinities: random(10)
    }));
    const deck = pick(cards, 1 + random(8)).map(c => ({...c, required: !random(7)}));
    const input = {
      servants, cards: deck, budget: 30 + random(110),
      support: {candidates: pick(cards, 2 + random(6)), grand: !random(3)},
      grandSlots: random(3) ? [] : [1],
      locks: random(2) ? [] : [servants[0].id],
      cardLocks: random(3) ? [] : [[deck[0].key]],
      full: !random(4)
    };
    const limit = i < 30 ? 3 : 1;
    assert.deepEqual(recommendations(input, true, limit), recommendations(input, false, limit), 'case '+i);
  }
});
