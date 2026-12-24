const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../roster.js'),forms=require('../forms.js');
require('../catalog.js');
const db={...catalog,servants:[...catalog.servants]};
forms.add(db.servants);
const {base,five}=forms;
const rows={
  userSvt:[{svtId:String(base),userId:'private'},{svtId:base},{svtId:9407480}],
  userSvtStorage:[{svtId:600700}],
  userSvtCollection:[
    {svtId:String(base),friendshipRank:'0',friendship:'0'},
    {svtId:600700,friendshipRank:'8',friendship:'901234',getNum:0},
    {svtId:204300,friendshipRank:'9',friendship:'1234567',status:2}
  ]
};
const json=data=>JSON.stringify({cache:{replaced:data},unrelated:'private'});
const roster={format:R.format,region:'CN',records:[{id:base,rank:0,points:0},{id:600700,rank:8,points:901234}]};
test('去重主库存与保管室，仅保留持有者的等级、点数和编号',()=>{
  const text=json(rows);
  for(const input of [text,Buffer.from(text).toString('base64'),encodeURIComponent(Buffer.from(text).toString('base64')),JSON.stringify(roster)]){
    assert.deepEqual(R.fromCapture(input,db),roster);
  }
});
test('拒绝不完整响应、跨服、重复、异常数值和未知从者',()=>{
  for(const partial of [{userSvtStorage:undefined},{userSvtCollection:[]},{userSvt:[{svtId:106500}]}])
    assert.throws(()=>R.fromCapture(json({...rows,...partial}),db));
  for(const field of [{rank:16},{rank:null},{points:-1},{points:' '},{id:five},{id:106500},{id:600700}]){
    const modified=structuredClone(roster);
    Object.assign(modified.records[0],field);
    assert.throws(()=>R.validate(modified,db));
  }
  assert.throws(()=>R.validate({...roster,region:'JP'},db),/服务器/);
  assert.throws(()=>R.fromCapture('invalid',db));
});
test('导入预览不修改原存档，同步和补充均保留礼装、禁用和玛修独立状态',()=>{
  const inventory={servants:{[base]:'use',600700:'skip',204300:'use'},equipment:{9407480:{status:'skip'}}};
  const library={teams:{a:{board:[{id:204300}]}}};
  const update=R.plan(roster,db,inventory,library,true);
  assert.equal(update.slots,0);
  assert.equal(update.inventory.servants[204300],'use');
  const sync=R.plan(roster,db,inventory,library);
  assert.equal(sync.removed,1);
  assert.equal(sync.slots,1);
  assert.equal(sync.inventory.servants[204300],undefined);
  assert.equal(sync.inventory.servants[five],undefined);
  assert.equal(sync.inventory.servants[600700],'skip');
  assert.deepEqual(sync.inventory.equipment,inventory.equipment);
  assert.equal(inventory.bonds,undefined);
  assert.equal(inventory.servants[204300],'use');
  assert.equal(R.label(sync.inventory.bonds[600700]),'羁绊 8  ·  901,234 点');
  assert.deepEqual(R.cleanBonds(sync.inventory.bonds,db.servants),sync.inventory.bonds);
});

test('羁绊先按等级再按点数排序，未知始终靠后，玛修共用记录',()=>{
  const rows=[{id:1},{id:2},{id:3},{id:five,variantOf:base},{id:4}];
  const bonds={2:{rank:9,points:101},3:{rank:9,points:105},[base]:{rank:10,points:99},4:{rank:0,points:0}};
  const ids=order=>R.sortByBond([...rows],bonds,order).map(s=>s.id);
  assert.deepEqual(ids(1),[five,3,2,4,1]);
  assert.deepEqual(ids(2),[4,2,3,five,1]);
  assert.deepEqual(ids(0),[1,2,3,five,4]);
});
require('../catalog-jp.js');
test('逐骑核对两服的每级门槛，排除正好 9 级和已开放下一等级的从者',()=>{
  for(const c of [catalog,jpCatalog])for(const s of c.servants){
    const table=s.bondGrowth;
    assert.equal(table.length,c.region==='CN'?15:16);
    const check=(rank,points,cap)=>R.disableReason(s,{rank,points,cap});
    assert.equal(check(9,table[8],10),'');
    assert.equal(check(9,table[8]+1,10),'between');
    assert.equal(check(9,table[9]-1,10),'between');
    assert.equal(check(9,table[9],10),'');
    assert.equal(check(8,table[8]-1,10),'');
    for(let rank=10;rank<=table.length;rank++){
      const points=table[rank-1];
      assert.equal(check(rank,points,rank),'full');
      assert.equal(check(rank,points-1,rank),'');
      assert.equal(check(rank,points+1,rank),'');
      if(rank<table.length){
        assert.equal(check(rank,points,rank+1),'');
        assert.equal(check(rank,points+1,rank+1),'');
        assert.equal(check(rank,points,undefined),'unknown');
      }else assert.equal(check(rank,points,undefined),'full');
    }
  }
});
test('保留梦火开放信息，玛修按基础上限 5 计算，旧记录跳过不能确认的满级',()=>{
  const mash=db.servants.find(s=>s.id===base),other=db.servants.find(s=>s.id===600700);
  const data=structuredClone(rows);
  Object.assign(data.userSvtCollection[0],{friendshipRank:'12',friendship:mash.bondGrowth[11],friendshipExceedCount:'8'});
  Object.assign(data.userSvtCollection[1],{friendshipRank:'11',friendship:other.bondGrowth[10],friendshipExceedCount:'1'});
  const parsed=R.fromCapture(json(data),db);
  const inventory=R.plan(parsed,db,{servants:{}},{teams:{}}).inventory;
  assert.equal(inventory.bonds[base].cap,13);
  assert.equal(inventory.bonds[600700].cap,11);
  assert.deepEqual(R.cleanBonds(inventory.bonds,db.servants),inventory.bonds);
  const pool=()=>forms.combine(db.servants.filter(s=>inventory.servants[s.id]==='use'),five);
  const check=()=>R.filterPlan(pool(),inventory.bonds,[]);
  assert.deepEqual(check().servants.map(s=>s.id),[five]);
  delete inventory.bonds[600700].cap;
  assert.equal(check().counts.unknown,1);
  assert.equal(check().counts.excluded,0);
  inventory.bonds[base].cap=12;
  const original=structuredClone(inventory);
  assert.equal(check().counts.excluded,1);
  assert.deepEqual(check().servants.map(s=>s.id),[600700]);
  assert.equal(R.filterPlan(pool(),inventory.bonds,[{id:five,locked:true}]).counts.kept,1);
  assert.deepEqual(inventory,original);
  inventory.servants[base]='skip';
  delete inventory.servants[five];
  assert.equal(check().counts.excluded,0);
  assert.deepEqual(R.filterPlan(pool(),inventory.bonds,[{id:five,locked:true}]).servants.map(s=>s.id),[600700]);
});
test('羁绊筛选互相独立，缺失记录保留，必带优先，已有队伍与记录不变',()=>{
  const pool=db.servants.filter(s=>!s.variantOf).slice(0,4);
  const [a,b,c,d]=pool;
  const bonds={
    [a.id]:{rank:10,cap:10,points:a.bondGrowth[9]},
    [b.id]:{rank:9,cap:10,points:b.bondGrowth[8]+1},
    [c.id]:{rank:9,cap:10,points:c.bondGrowth[8]}
  };
  const board=[{id:a.id,locked:false,normal:'1-1'},{id:b.id},{},{},{},{id:a.id,locked:true}];
  const original=structuredClone({board,bonds});
  const check=rules=>R.filterPlan(pool,bonds,board,rules).servants;
  assert.deepEqual(check(),[b,c,d]);
  assert.deepEqual(check({full:false,between:false}),pool);
  assert.deepEqual(check({full:false,between:true}),[a,c,d]);
  assert.deepEqual(check({full:true,between:true}),[c,d]);
  assert.deepEqual({board,bonds},original);
  board[0].locked=true;
  assert.deepEqual(check({full:true,between:true}),[a,c,d]);
  assert.deepEqual(R.filterPlan(pool,undefined,board).servants,pool);
  assert.deepEqual(R.filterPlan([],bonds,board).servants,[]);
  board[0].locked=false;
  bonds[a.id].cap=11;
  assert.deepEqual(check(),pool);
});
test('日服接受 16 级，国服拒绝跨服等级，拒绝低于当前等级的上限',()=>{
  const jp=jpCatalog.servants.find(s=>s.id===base);
  const raw={format:R.format,region:'JP',records:[{id:base,rank:16,cap:16,points:jp.bondGrowth[15]}]};
  assert.deepEqual(R.validate(raw,jpCatalog),raw);
  assert.throws(()=>R.validate({...raw,region:'CN'},db));
  raw.records[0].cap=15;
  assert.throws(()=>R.validate(raw,jpCatalog));
});

test('不参与计算合并手动禁用和羁绊排除，不重复计入未持有、必带或 15 绊',()=>{
  const rows=db.servants.filter(s=>!s.variantOf).slice(0,6);
  const [a,b,c,d,e,f]=rows;
  const states={[a.id]:'use',[b.id]:'skip',[c.id]:'use',[d.id]:'use',[e.id]:'use'};
  const bonds=Object.fromEntries(rows.map(s=>[s.id,{rank:10,cap:10,points:s.bondGrowth[9]}]));
  bonds[c.id]={rank:9,points:c.bondGrowth[8]+1};
  const original=structuredClone(states);
  const pool=rows.filter(s=>states[s.id]==='use').map(s=>({...s,bond15:s===e}));
  const check=settings=>{
    const {excludedIds,counts}=R.filterPlan(pool,bonds,[{id:d.id,locked:true}],settings);
    const summary=R.participation(rows,states,excludedIds);
    assert.equal(summary.available,counts.eligible);
    assert.equal(summary.filtered,counts.excluded);
    assert.equal(summary.missing,1);
    assert.equal(summary.status.get(f.id),'');
    assert.equal(summary.manual,1);
    assert.equal(summary.status.get(d.id),'use');
    assert.equal(summary.status.get(e.id),'use');
    return summary;
  };
  assert.equal(check({full:true,between:true}).inactive,3);
  assert.equal(check({full:true,between:false}).inactive,2);
  assert.equal(check({full:false,between:false}).inactive,1);
  assert.deepEqual(states,original);
});
test('主页和图鉴合并玛修形态，任一形态可用时不重复计为手动禁用',()=>{
  const rows=db.servants.filter(s=>forms.key(s.id)===base);
  for(const [a,b,excluded,actual] of [
    ['skip','use',false,[1,0,0,0]],['use','skip',true,[0,0,1,0]],
    ['skip','skip',false,[0,1,0,0]],['','skip',false,[0,1,0,0]],
    ['','',false,[0,0,0,1]],['use','use',true,[0,0,1,0]]
  ]){
    const {available,manual,filtered,missing}=R.participation(rows,{[base]:a,[five]:b},new Set(excluded?[base]:[]));
    assert.deepEqual([available,manual,filtered,missing],actual);
  }
});
