// node scripts/build-catalogs.cjs <exports directory> <YYYY-MM-DD> [mini program directory]
// Fetch {CN,JP}-{nice_servant,nice_equip}.json from https://api.atlasacademy.io/export/{CN,JP}/
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const [source,date,mini]=process.argv.slice(2);
assert(source && /^\d{4}-\d{2}-\d{2}$/.test(date));
const read=(region,type)=>JSON.parse(fs.readFileSync(path.join(source,region+'-nice_'+type+'.json')));
const cnServants=read('CN','servant'),cnCards=read('CN','equip');
const names=new Map(cnServants.map(s=>[s.id,s.name]));
const translated={
  459:'伪典所罗门',461:'领主洛格雷斯',462:'花咲翁',463:'蛇女房',464:'芙萝拉',465:'得墨忒耳',
  466:'雅克·德·莫莱',467:'普勒拉蒂',468:'希波吕忒',469:'无地王约翰',470:'乌尔德',
  471:'阿斯卡拉福斯',472:'格蕾·Lily',473:'格蕾·Lily',474:'哈桑·萨巴赫',475:'红阎魔',
  476:'Kingprotea',477:'比肖内',478:'莉莉丝',479:'Kingprotea·Alter',480:'小野小町',
  481:'哈贝特洛特',482:'代达罗斯',483:'玉藻艾莉亚',484:'卑弥呼＆壹与',485:'杂贺孙一',
  486:'松永久秀',487:'炸药利休',488:'贞德·Alter·Santa',489:'天草四郎〔圣诞〕'
};
const aliases={81:'杰基尔 海德',238:'帝王花',311:'芭万希 妖精骑士崔斯坦 妖崔',392:'泳装芭万希 泳装芭万·希 水妖崔',
  421:'bb迪拜 bb宇宙 黄金bb',422:'泳装特诺奇蒂特兰 水雨神',459:'所罗门 solomon',461:'lord logres ロード・ログレス',470:'终末的archer',476:'帝王花',479:'帝王花'};
const extraCards={2583:['记忆的大图书馆','中立'],2607:['流转的剑圣','剑阶'],2701:['军火经销商','杀阶'],2722:['无慈悲而无余地','狂阶']};
function common(a,name,face,extra=''){
  const row={id:a.id,no:a.collectionNo,name,cost:a.cost,rarity:a.rarity,face};
  const search=[a.name===name?'':a.name,extra].join(' ').trim();
  if(search)row.aliases=search.normalize('NFKC').toLowerCase();
  return row;
}
function rules(card,limit){
  const skills=new Map();
  for(const s of [...card.skills].sort((a,b)=>a.condLimitCount-b.condLimitCount)){
    if(s.condLimitCount<=limit)skills.set(s.num,s);
  }
  const result=[];
  for(const s of skills.values())for(const f of s.functions){
    if(f.funcType!=='servantFriendshipUp')continue;
    const v=f.svals[0];
    if(v.EventId || !(v.RateCount || v.AddCount))continue;
    const groups=f.script.overwriteTvals||f.functvals.map(t=>[t]);
    result.push({rate:(v.RateCount||0)/10,points:v.AddCount||0,supportRate:((f.followerVals?.[0]||v).RateCount||0)/10,
      groups:groups.map(g=>g.map(t=>t.id)),personal:f.funcTargetType==='self',event:0,detail:s.detail});
  }
  return result;
}
function build(region,people,cards){
  const equipment=[],remap={},families=new Map();
  for(const c of cards){
    if(!c.collectionNo)continue;
    const versions=[rules(c,0),rules(c,4)];
    if(!versions[1].length)continue;
    const local=cnCards.find(v=>v.id===c.id);
    const extra=extraCards[c.collectionNo];
    const name=local?.name||extra?.[0]||c.name;
    if(['英灵极点','英灵肖像','英灵逢魔'].includes(name.split('：')[0])){
      const family=name.split('：')[0];
      if(!families.has(family))families.set(family,c.id);
      remap[c.id]=families.get(family);
      if(remap[c.id]!==c.id)continue;
    }
    for(const [i,list] of versions.entries()){
      const translation=local && rules(local,i*4);
      for(const [j,rule] of list.entries()){
        if(extra)rule.detail='关卡通关时〔'+extra[1]+'〕从者获得的羁绊点数增加'+rule.rate+'%';
        else if(translation?.[j] && JSON.stringify({...rule,detail:''})===JSON.stringify({...translation[j],detail:''}))rule.detail=translation[j].detail;
      }
    }
    equipment.push({...common(c,name,Object.values(c.extraAssets.faces.equip)[0]),versions});
  }
  const conditions=equipment.flatMap(c=>c.versions[1]).filter(r=>r.groups.length);
  const key=traits=>conditions.map(r=>+r.groups.some(g=>g.every(t=>traits.includes(t)))).join('');
  const servants=[];
  for(const a of people){
    if(!a.collectionNo || !['normal','heroine'].includes(a.type))continue;
    const no=a.collectionNo,ind=a.ascensionAdd.individuality;
    const item={...common(a,translated[no]||names.get(a.id)||a.name,a.extraAssets.faces.ascension[1],aliases[no]),cls:a.className};
    const ids=v=>[...new Set([...(v?.length?v:a.traits).map(t=>t.id),a.id])];
    const stages=[0,1,3].map((k,i)=>({id:i+1,label:'第 '+(i+1)+' 阶段',traits:ids(ind.ascension[k])}));
    assert.equal(key(stages[1].traits),key(ids(ind.ascension[2])),a.name);
    assert.equal(key(stages[2].traits),key(ids(ind.ascension[4])),a.name);
    // Only add beast eligibility when it is unique to a costume. A costume
    // duplicating a regular stage must not overwrite the other stages (e.g. 448).
    const outfits=Object.entries(ind.costume).filter(([,v])=>v.length);
    if(stages.every(f=>!f.traits.includes(2821)) && outfits.some(([,v])=>ids(v).includes(2821))){
      for(const f of stages)f.traits.push(2821);
      item.legacyStages=[1,2,3,...outfits.map(([id])=>Number(id))];
    }
    item.traits=stages[0].traits;
    if(new Set(stages.map(f=>key(f.traits))).size>1)item.stages=stages;
    // bondGrowth[n-1] is the cumulative total needed to reach rank n.
    assert(a.bondGrowth.length>=15 && a.bondGrowth.every((p,i,table)=>
      Number.isSafeInteger(p) && p>(table[i-1]||0)),a.name);
    item.bondGrowth=a.bondGrowth;
    servants.push(item);
  }
  for(const rows of [servants,equipment])assert(rows.length && new Set(rows.map(v=>v.id)).size===rows.length);
  const db={region,date,source:'https://api.atlasacademy.io/export/'+region+'/',servants,equipment,aliases:remap};
  const file=region==='CN'?'catalog.js':'catalog-jp.js';
  const variable=region==='CN'?'catalog':'jpCatalog';
  fs.writeFileSync(path.join(__dirname,'..',file),'globalThis.'+variable+'='+JSON.stringify(db)+';\n');
  if(mini){
    const mobile={...db,equipment:equipment.map(({versions,...c})=>({...c,key:c.id+'-1',rules:versions[1]})),
      servants:servants.map(s=>fs.existsSync(path.join(mini,'assets',s.no+'.jpg'))?{...s,face:'/assets/'+s.no+'.jpg'}:s)};
    fs.writeFileSync(path.join(mini,'utils',file),'module.exports='+JSON.stringify(mobile)+';\n');
  }
  console.log(region,servants.length,equipment.length,'stages',servants.filter(s=>s.stages).map(s=>s.no),'costumes',servants.filter(s=>s.legacyStages).map(s=>s.no));
}
build('CN',cnServants,cnCards);
build('JP',read('JP','servant'),read('JP','equip'));
