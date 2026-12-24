const test=require('node:test');
const assert=require('node:assert/strict');
const squad=require('../team-rules');
const {optimize,tiedTeams}=require('../solver');
const unit=(id,grand=false)=>({id,grand,traits:[id%2],cost:1});
const card=(id,rate=10)=>({key:String(id),cost:2,count:1,rules:[{groups:[],rate,points:0}]});
test('合并旧队伍标记一次，空格和助战不迁移，取消后旧队伍不能复活标记',()=>{
  const inv={},people=new Set([1,2,3,800100,900800100]);
  const teams={a:{board:[{id:1,grand:true},{grand:true},{},{},{},{grand:true}],bond15:[2,900800100]},
    b:{board:[{id:1},{id:3,grand:true}],bond15:[1]}};
  squad.migrate(inv,teams,people);
  assert.deepEqual(inv.grandIds,[1,3]);
  assert(squad.marked(inv,800100) && squad.marked(inv,1) && squad.marked(inv,2));
  assert.equal(teams.a.board[1].grand,false);
  assert.equal(teams.a.board[5].grand,true);
  assert.equal(teams.b.board[0].grand,true);
  Object.assign(teams.b.board[0],{extra:'pin',extraLocked:true});
  squad.setCrown(inv,1,false);
  squad.setMarked(inv,1,false);
  squad.migrate(inv,teams,people);
  assert(!teams.b.board[0].extra && !teams.b.board[0].extraLocked);
  assert(!squad.marked(inv,1) && !squad.crowned(inv,1));
});
test('第六张礼装只随冠位从者入队，禁用或预算不够时不会转给普通从者',()=>{
  const servants=[1,2,3,4,5].map(id=>unit(id)).concat({...unit(6,true),cost:4});
  const cards=Array.from({length:6},(_,i)=>card(i));
  const data={servants,cards,budget:18,full:true,support:{candidates:[]},locks:[1,null,null,null,null]};
  const results=[...tiedTeams(data,true)];
  assert.equal(results.length,4);
  for(const r of results){
    assert.equal(r.score,300);
    assert.equal(r.cost,18);
    assert.equal(r.team[0].s.id,1);
    for(const row of r.team.slice(0,5))assert.equal(row.cards.length,row.s.grand?2:1);
  }
  assert.equal(tiedTeams({...data,budget:17},true).next().value.score,250);
  assert.equal(tiedTeams({...data,servants:servants.slice(0,5)},true).next().value.score,250);
  const pin=tiedTeams({...data,cardLocks:[[],['3','4']]},true).next().value;
  assert.equal(pin.team[1].s.id,6);
  assert.deepEqual(pin.team[1].cards.map(c=>c.key),['3','4']);
});
test('逐队穷举对照冠位数量、主线、15 绊、必带和礼装费用',()=>{
  for(let i=1;i<=64;i++){
    const servants=[800100,1,2,3,4,5,6].map((id,j)=>({...unit(id,!!((i*13)&(1<<j))),cost:1+(i*j)%4,bond15:!!((i*19)&(1<<j))}));
    const cards=Array.from({length:7},(_,j)=>({...card(j),cost:1+(j*7+i)%5,rules:[{groups:j%3?[[j%2]]:[],rate:j+1,points:0}]}));
    const data={servants,cards,story:i%3!==1,budget:13+i%17,locks:i%2?[800100]:[],full:i%4===0};
    let best=-1;
    for(let a=0;a<7;a++)for(let b=a+1;b<7;b++){
      const team=servants.filter((_,j)=>j!==a&&j!==b);
      if(a===0&&data.locks.length)continue;
      const limit=team.filter(s=>s.grand).length;
      for(let mask=0;mask<128;mask++){
        const deck=cards.filter((_,j)=>mask&(1<<j)).sort((a,b)=>b.cost-a.cost);
        if(deck.length>5+limit || data.full&&deck.length!==5+limit)continue;
        const cost=team.reduce((n,s)=>n+s.cost,0)+deck.reduce((n,c,j)=>n+(j<limit*2&&j%2?0:c.cost),0);
        if(cost>data.budget)continue;
        let score=0;
        for(const s of team)if(!s.bond15){
          for(const other of team)if(other!==s)score+=(data.story&&other.id===800100?20:0)+(other.bond15?25:0);
          for(const c of deck)if(!c.rules[0].groups.length||c.rules[0].groups[0][0]===s.traits[0])score+=c.rules[0].rate;
        }
        best=Math.max(score,best);
      }
    }
    const result=optimize(data,{});
    assert.equal(result.score??-1,best,'case '+i);
    if(result.error)continue;
    assert.equal(result.team.reduce((n,r)=>n+r.rate,0),best);
    for(const row of result.team){
      assert.equal(row.grand,row.s.grand);
      assert(row.cards.length<=(row.s.grand?2:1));
    }
  }
});

test('没有可用冠位时，锁定的第二张礼装不会转给普通从者',()=>{
  const result=optimize({servants:[1,2,3,4,5].map(id=>unit(id)),cards:[card(1)],budget:117,cardLocks:[[null,'1']]});
  assert.match(result.error,/冠位/);
});
