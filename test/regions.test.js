const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const regions=require('../regions.js');
const forms=require('../forms.js');
const {tiedTeams}=require('../solver.js');
require('../catalog.js');
require('../catalog-jp.js');

function bonus(db,no,cardNumbers,stageId=0){
  const s=db.servants.find(s=>s.no===no);
  const cards=cardNumbers.map(n=>{
    const c=db.equipment.find(c=>c.no===n);
    return {...c,key:c.id+'-1',rules:c.versions[1],count:1};
  });
  const others=[2,3,4,5].map(n=>({id:n,cost:1,traits:[]}));
  return tiedTeams({servants:[{...s,stageId},...others],cards,budget:117,support:{candidates:[]}},true).next().value.score;
}
test('数据库分服，头像齐全且共享图鉴编号对应同一从者',()=>{
  for(const [db,region,count,cards] of [[catalog,'CN',448,21],[jpCatalog,'JP',477,25]]){
    assert.deepEqual([db.region,db.servants.length,db.equipment.length],[region,count,cards]);
    for(const s of db.servants){
      assert.ok(fs.existsSync(path.join(__dirname,'..','portraits',s.no+'.jpg')));
      assert.ok(s.face.includes('/'+region+'/'));
    }
    for(const c of db.equipment){
      assert.ok(c.versions[1].every(r=>!r.event));
      assert.ok(fs.existsSync(path.join(__dirname,'..','cards',region,c.id+'.png')));
    }
  }
  for(const s of catalog.servants)assert.equal(jpCatalog.servants.find(j=>j.no===s.no)?.id,s.id);
  assert.deepEqual(jpCatalog.equipment.filter(c=>!catalog.equipment.some(a=>a.id===c.id)).map(c=>c.no),[2583,2607,2701,2722]);
});
test('两服各自判断兽科、灵衣和灵基加成，普通灵基不会被灵衣覆盖',()=>{
  for(const no of [81,311]){
    for(const db of [catalog,jpCatalog]){
      assert.equal(bonus(db,no,[1949,2209]),db.region==='CN'?0:40);
      assert.equal(db.servants.find(s=>s.no===no).stages,undefined);
    }
  }
  assert.equal(bonus(jpCatalog,461,[2607]),20);
  assert.equal(bonus(jpCatalog,81,[2701]),20);
  assert.equal(bonus(jpCatalog,174,[2722]),20);
  assert.equal(bonus(jpCatalog,351,[2583],2),20);
  assert.equal(bonus(jpCatalog,351,[2583],1),0);
  assert.equal(bonus(jpCatalog,448,[1949],2),0);
  assert.equal(bonus(jpCatalog,462,[1949],3),20);
  assert.equal(bonus(jpCatalog,485,[1949],2),0);
  assert.ok(forms.matches(jpCatalog.servants.find(s=>s.no===311),'芭万希'));
});
test('旧存档和旧分享中的洛格雷斯留在日服，国服保留其他队员',()=>{
  const old={inventory:{servants:{106500:'use',600700:'skip'},equipment:{}},
    library:{teams:{a:{board:[{id:106500,grand:true},{id:600700}]}}}};
  assert.equal(regions.hasLord(old.library),true);
  const cn=regions.migrate(structuredClone(old),catalog);
  const jp=regions.migrate(structuredClone(old),jpCatalog);
  assert.deepEqual(cn.library.teams.a.board,[{id:null,grand:true},{id:600700}]);
  assert.equal(cn.inventory.servants[106500],undefined);
  assert.equal(cn.inventory.servants[600700],'skip');
  assert.deepEqual(jp.library,old.library);
  assert.equal(regions.lineup('0.0.0.0_106500.0.0.0_'),'JP');
  assert.equal(regions.lineup('600700.0.0.0_'),'CN');
  assert.equal(regions.lineup('600700.0.0.0_','JP'),'JP');
});
test('日服大礼装池的快速搜索与完整搜索一致，包含冠位和锁定条件',()=>{
  const servants=[81,311,421,448,444,449,461,485].map(no=>jpCatalog.servants.find(s=>s.no===no));
  const cards=jpCatalog.equipment.filter(c=>c.versions[1][0].groups.length)
    .map(c=>({...c,key:c.id+'-1',rules:c.versions[1],count:1}));
  assert.ok(cards.length>12);
  for(const grandSlots of [[],[1]]){
    const input={servants,cards,budget:117,full:true,grandSlots,locks:[servants[0].id],
      cardLocks:[[cards[0].key],[cards[1].key]],support:{candidates:cards.slice(1,3),grand:true}};
    const solve=fast=>{const {tiers,...result}=tiedTeams(input,fast).next().value;assert.ok(result.score>0);return result};
    assert.deepEqual(solve(true),solve(false));
  }
});
