const test=require('node:test');
const assert=require('node:assert/strict');
const blanks=require('../blank-cards.js');
const {tiedTeams}=require('../solver.js');
const {encodeLineup,decodeLineup}=require('../share.js');
const [three,four,five]=blanks.cards;
function input(){
  return {
    servants:Array.from({length:6},(_,i)=>({id:i+1,cost:1,traits:[],affinities:0})),
    cards:[],budget:100,full:false,grandSlots:[0],
    cardLocks:[[null,null],[],[],[],[]],
    support:{grand:false,candidates:[],locks:[]}
  };
}
test('空白礼装只在明确选用时参与计算，按星级扣费且不产生羁绊',()=>{
  assert.deepEqual(blanks.choices('空白',4),[four]);
  assert.deepEqual(blanks.choices('五星',''),[five]);
  assert.equal(blanks.prepare(input()).cards.length,0);
  for(const [i,card] of blanks.cards.entries()){
    const data=input();
    data.cardLocks[0][1]=card.key;
    const result=tiedTeams(blanks.prepare(data),true).next().value;
    assert.equal(result.cost,5+[5,9,12][i]);
    assert.equal(result.score,0);
    assert.equal(result.team[0].cards[0],null);
    assert.equal(result.team[0].cards[1].key,card.key);
    assert.deepEqual(data.cards,[]);
    data.budget=result.cost-1;
    assert.match(tiedTeams(blanks.prepare(data),true).next().value.error,/COST/);
  }
});
test('带满模式保留重复占位，冠位取高费，助战免费，同加成备选也遵守锁定',()=>{
  const data=input();
  data.full=true;
  data.cardLocks=[[three.key,five.key],[four.key],[five.key],[five.key],[three.key]];
  data.support={grand:true,candidates:[],locks:[five.key,five.key]};
  const prepared=blanks.prepare(data);
  assert.equal(new Set(prepared.cards.map(c=>c.key)).size,6);
  const variants=[...tiedTeams(prepared,true)];
  assert.equal(variants.length,6);
  for(const result of variants){
    assert.equal(result.cost,5+12+9+12+12+5);
    assert.equal(result.score,0);
    assert.deepEqual(result.team.map(row=>row.cards.map(c=>c.key)),[...data.cardLocks,data.support.locks]);
  }
});
test('分享保留同星级空白礼装，不能借此允许重复普通礼装',()=>{
  const b=five.id,people=new Set([1,2]),cards=new Set([11]);
  const value='1.1.'+b+'.'+b+'_2.0.'+b+'.0_0.0.0.0_0.0.0.0_0.0.0.0_0.1.'+b+'.'+b+'_117';
  const {board,budget}=decodeLineup(value,people,cards);
  assert.equal(encodeLineup(board,budget),value);
  assert(board[0].normalLocked && board[0].extraLocked && board[1].normalLocked && board[5].extraLocked);
  assert.equal(decodeLineup(value.replaceAll(String(b),'11'),people,cards),undefined);
});
