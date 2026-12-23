const test=require('node:test');
const assert=require('node:assert/strict');
const {optimize,tiedTeams}=require('../solver.js');
const {encodeLineup,decodeLineup}=require('../share.js');
const squad=require('../team-rules.js'),forms=require('../forms.js');
const servant=(id,bond15=false,cost=1)=>({id,bond15,cost,traits:[id%3]});
const card=(key,rate,cost=0,groups=[])=>({key,count:1,cost,rules:[{rate,points:0,groups}]});
const party=[forms.base,1,2,3,4].map(id=>servant(id));
const team=servants=>({servants,cards:[],budget:117,story:true});
test('主线玛修仅加成队友，15 绊不计个人收益，双形态与多名队友叠加',()=>{
  for(const id of [forms.base,forms.five]){
    const rows=[servant(id),...party.slice(1).map(s=>({...s}))];
    assert.equal(optimize({...team(rows),story:false}).score,0);
    assert.equal(optimize(team(rows)).score,80);
    rows[1].bond15=true;
    assert.equal(optimize(team(rows)).score,160);
    rows[0].bond15=true;
    const result=optimize({...team(rows),locks:rows.map(s=>s.id),cards:[card('own',10)],support:{cards:[card('support',5)]}});
    assert.equal(result.score,255);
    assert.deepEqual(result.team.map(r=>r.rate),[0,0,85,85,85,0]);
    assert.deepEqual(result.team[1].parts,[]);
  }
});
test('优化器会主动选入提供主线加成和15绊加成的从者，预算与必带仍生效',()=>{
  const rows=[...party.slice(1),servant(5),servant(6,true,2),servant(forms.base,false,2)];
  const data=team(rows);
  const res=optimize(data);
  assert.equal(res.score,160);
  assert.equal(res.team.filter(r=>r.s.id===forms.base||r.s.bond15).length,2);
  assert.equal(optimize({...data,budget:6}).score,100);
  assert.equal(optimize({...data,budget:5}).score,0);
  assert.equal(optimize({...data,locks:[1,2,3,4,5]}).score,0);
  const boosted=optimize({...data,cards:[card('high',120)]});
  assert(!boosted.team.some(r=>r.s.bond15));
  assert.equal(boosted.score,680);
});
test('按队伍保存选项，分享仅携带上阵者的勾选项，旧链接仍可用',()=>{
  const board=party.map(({id})=>({id})).concat({id:null});
  const t={story:true,bond15:[1,forms.base,77]};
  const plain=encodeLineup(board,117),full=encodeLineup(board,117,{},t);
  const decode=value=>decodeLineup(value,new Set(party.map(s=>s.id)),new Set());
  assert(!decode(plain).story);
  assert.equal(decode(full).story,true);
  assert.deepEqual(decode(full).bond15,[forms.base,1]);
  assert(!decode(plain+'~64'));
  assert(squad.marked(t,forms.five));
  squad.setMarked(t,forms.five,false);
  assert(!squad.marked(t,forms.base));
});
test('小规模独立穷举校验不同标记、礼装、预算下的推荐及剪枝',()=>{
  for(let seed=0;seed<144;seed++){
    const servants=[forms.base,1,2,3,4,5,6,7].map((id,i)=>servant(id,!!((seed*13) & (1<<i)),(i*5+seed)%4+1));
    const cards=[card('a',9,2),card('b',23,4,[[1]]),card('c',31,3,[[0]]),card('d',50,6,[[2]])];
    const story=seed%3!==0,budget=11+seed%15,locks=[forms.base,2,5,1,4].slice(0,Math.floor(seed/4)%6);
    let best=-1;
    for(let b=1;b<256;b++){
      const group=servants.filter((_,i)=>b&(1<<i));
      if(group.length!==5||locks.some(id=>!group.some(s=>s.id===id)))continue;
      for(let m=0;m<16;m++){
        const ce=cards.filter((_,i)=>m&(1<<i));
        if(group.concat(ce).reduce((n,x)=>n+x.cost,0)>budget)continue;
        let total=0;
        for(const s of group){
          if(s.bond15)continue;
          for(const other of group)if(other!==s){
            if(story&&other.id===forms.base)total+=20;
            if(other.bond15)total+=25;
          }
          for(const c of ce){
            const r=c.rules[0];
            if(!r.groups.length||s.traits[0]===r.groups[0][0])total+=r.rate;
          }
        }
        best=Math.max(best,total);
      }
    }
    const input={servants,cards,story,budget,locks,support:{candidates:[]}};
    for(const fast of [true,false]){
      const out=tiedTeams(input,fast).next().value;
      assert.equal(out.score??-1,best,'seed '+seed);
      if(!out.error)assert.equal(out.team.reduce((n,r)=>n+r.rate,0),best);
    }
  }
});
