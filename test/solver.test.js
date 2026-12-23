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

test('固定队员和15绊组合在多灵基、锁礼装、冠位及低预算下与完整搜索一致',()=>{
  const mash=catalog.servants.find(s=>s.id===800100);
  const pool=[mash,...catalog.servants.filter(s=>s.stages).slice(0,2),...catalog.servants.filter(s=>s.id!==mash.id&&!s.stages).slice(0,5)];
  const cards=catalog.equipment.slice(-7).map(c=>({key:String(c.id),count:1,cost:c.cost,rules:c.versions[1].filter(r=>!r.event)}));
  for(let i=0;i<72;i++){
    const servants=pool.map((s,j)=>({...s,bond15:!!((i*79)&(1<<j))}));
    const locks=[0,3,1,5,2].slice(0,i%6).map(j=>servants[j].id);
    const data={servants,cards,story:i%4!==0,locks,budget:[38,102,117,134][Math.floor(i/6)%4],
      grandSlots:i%3?[0]:[],cardLocks:i%2?[[cards[0].key]]:[],full:i%5===0,
      support:{candidates:cards.slice(-2)}};
    assert.deepEqual(recommendations(data,true,1),recommendations(data,false,1),'case '+i);
  }
});
