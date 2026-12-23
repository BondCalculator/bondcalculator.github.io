const test=require('node:test');
const assert=require('node:assert/strict');
const forms=require('../forms.js');
const {optimize,tiedTeams}=require('../solver.js');
const {encodeLineup,decodeLineup}=require('../share.js');
require('../catalog.js');
const people=[...catalog.servants];
forms.add(people);
const four=people.find(s=>s.id===forms.base),five=people.find(s=>s.id===forms.five);
const others=people.slice(0,4);
const cost=others.reduce((sum,s)=>sum+s.cost,0);
const input={servants:[four,five,...others],cards:[],budget:cost+16,support:{candidates:[]}};

test('圣骑士单独编号，沿用羁绊属性，可按昵称和编号搜索',()=>{
  forms.add(people);
  assert.equal(people.length,catalog.servants.length+1);
  assert.deepEqual([four.rarity,four.cost,five.rarity,five.cost],[4,0,5,16]);
  assert.deepEqual(five.traits,four.traits);
  assert.notEqual(five.face,four.face);
  for(const q of ['1','玛修','五星玛修','圣骑士','paladin'])assert.ok(forms.matches(five,q));
  assert.ok(!forms.matches(four,'圣骑士'));
});
test('旧图鉴仅继承一次，未持有的五星不会被再次开启',()=>{
  for(const state of ['skip','use',undefined]){
    const inv={servants:state?{[four.id]:state}:{}};
    forms.migrate(inv);
    assert.equal(inv.servants[five.id],state);
    delete inv.servants[five.id];
    forms.migrate(inv);
    assert.equal(inv.servants[five.id],undefined);
    assert.equal(inv.servants[four.id],state);
  }
});
test('推荐与同分备选均互斥，默认四星，五星锁定和禁用四星分别生效',()=>{
  for(const fast of [false,true]){
    const results=[...tiedTeams(input,fast)];
    assert.deepEqual(results.map(r=>r.cost),[cost,cost+16]);
    for(const result of results)assert.equal(result.team.slice(0,5).filter(r=>r.s.no===1).length,1);
    const locked=[...tiedTeams({...input,locks:[null,five.id]},fast)];
    assert.equal(locked.length,1);
    assert.equal(locked[0].team[1].s.id,five.id);
    assert.equal(locked[0].cost,cost+16);
  }
  assert.equal(optimize({...input,servants:[five,...others]}).cost,cost+16);
  assert.equal(optimize({...input,servants:[four,...others]}).cost,cost);
  assert.match(optimize({...input,servants:input.servants.slice(0,5)}).error,/还需要 1/);
  assert.match(optimize({...input,locks:[four.id,five.id]}).error,/不能同时/);
  assert.match(optimize({...input,locks:[five.id],budget:cost+15}).error,/最低需要/);
});
test('分享按星级还原，拒绝同一队伍的两种玛修',()=>{
  const ids=new Set([four.id,five.id]);
  const board=Array.from({length:6},()=>({}));
  for(const {id} of [four,five]){
    board[0].id=id;
    assert.equal(decodeLineup(encodeLineup(board,117),ids,new Set()).board[0].id,id);
  }
  board[1].id=four.id;
  assert.equal(decodeLineup(encodeLineup(board,117),ids,new Set()),undefined);
});

test('自动推荐按可用四星重映射必带位置，不改动原队伍或礼装',()=>{
  const board=[{}, {id:five.id,locked:true,normal:'ce',normalLocked:true,grand:true},{},{},{},{}];
  const original=structuredClone(board);
  for(const available of [[four,five],[four],[five]]){
    const {servants,slots,locks}=forms.forRecommendation([...available,...others],board);
    const selected=available[0];
    assert.equal(servants.length,5);
    assert.deepEqual(slots[1],{...board[1],id:selected.id});
    assert.equal(locks[1],selected.id);
    const results=[...tiedTeams({...input,servants,locks,story:true},true)];
    assert.equal(results.length,1);
    assert.equal(results[0].team[1].s.id,selected.id);
    assert.equal(results[0].score,80);
    assert.equal(results[0].cost,cost+selected.cost);
    assert.deepEqual(board,original);
  }
});
