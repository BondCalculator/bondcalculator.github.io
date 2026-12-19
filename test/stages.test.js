const test=require('node:test');
const assert=require('node:assert/strict');
const {selectStage,tiedTeams}=require('../solver.js');
const {encodeLineup,decodeLineup}=require('../share.js');
const forms=require('../forms.js');
require('../catalog.js');
const unit=no=>catalog.servants.find(s=>s.no===no);
const card=no=>{
  const c=catalog.equipment.find(c=>c.no===no);
  return {...c,key:c.id+'-1',rules:c.versions[1],count:1};
};
const nff=card(1949), good=card(2052), evil=card(2437);
function run(s,cards,support=[],fast=true){
  const filler=[2,3,4,5].map(no=>({...unit(no),traits:[],stages:undefined}));
  const input={servants:[s,...filler],cards,budget:200,locks:[s.id],support:{candidates:support}};
  return tiedTeams(input,fast).next().value;
}
test('月癌特诺奇蒂特兰与 BB 迪拜只有第三阶段可用兽科礼装，伪装者不适用',()=>{
  for(const no of [421,422]){
    const s=unit(no);
    for(const stageId of [0,1,2,3]){
      const x={...s,stageId};
      for(const fast of [true,false]){
        const r=run(x,[nff],[],fast);
        assert.equal(r.score,stageId===1||stageId===2?0:20);
        if(!stageId)assert.equal(r.team[0].s.stage.id,3);
        assert.equal(run(x,[],[nff],fast).score,r.score);
      }
    }
  }
  assert.equal(run(unit(372),[nff]).score,0);
  assert.ok(forms.matches(unit(421),'bb迪拜'));
  assert.ok(forms.matches(nff,'nff'));
});
test('美游的善恶加成不能叠加，自动模式会同时考虑助战和自有礼装',()=>{
  const s=unit(449);
  for(const fast of [true,false]){
    assert.equal(run(s,[good,evil],[],fast).score,20);
    const r=run(s,[good,evil],[evil],fast);
    assert.equal(r.team[0].s.stage.id,3);
    assert.equal(r.score,40);
    assert.equal(run({...s,stageId:1},[good,evil],[evil],fast).score,20);
  }
  assert.equal(selectStage(unit(70),[nff],[]).stage.id,301330);
  assert.equal(run({...unit(70),stageId:1},[nff]).score,0);
});
test('所罗门单独匹配迦勒底之人，洛格雷斯属性和费用正确',()=>{
  const sol=unit(459),lord=unit(461);
  assert.deepEqual([sol.id,sol.cls,sol.rarity,sol.cost],[2801200,'pretender',5,16]);
  assert.deepEqual([lord.id,lord.cls,lord.rarity,lord.cost],[106500,'saber',5,16]);
  assert.equal(run(sol,[card(2509),evil]).score,40);
  assert.equal(run(lord,[good,evil,card(2233)]).score,60);
});
test('玛修切换保留原位礼装与锁定，旧队伍和手动灵基可往返',()=>{
  const s=unit(421),m=unit(1),people=new Map(catalog.servants.map(x=>[x.id,x]));
  const team={board:Array.from({length:6},()=>({})),stages:{}};
  Object.assign(team.board[0],{id:m.id,normal:nff.key,locked:true});
  Object.assign(team.board[1],{id:s.id});
  assert.ok(forms.setStage(team,m,forms.five,()=>true));
  assert.equal(team.board[0].normal,nff.key);
  assert.ok(team.board[0].locked);
  assert.equal(forms.preferred(team,()=>true),forms.five);
  assert.equal(forms.savedStages({},catalog.servants,team.board)[m.id],forms.five);
  people.set(forms.five,{...m,id:forms.five});
  forms.setStage(team,s,2,()=>true);
  const link=encodeLineup(team.board,117,team.stages);
  const decoded=decodeLineup(link,people,new Set([nff.id]));
  assert.equal(decoded.board[0].id,forms.five);
  assert.equal(decoded.stages[s.id],2);
  assert.equal(decodeLineup(link.replace('.0.0.0.2_', '.0.0.0.8_'),people,new Set([nff.id])),undefined);
  assert.equal(forms.savedStages(decoded.stages,catalog.servants)[s.id],2);
});
