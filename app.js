const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const classNames={saber:'剑',archer:'弓',lancer:'枪',rider:'骑',caster:'术',assassin:'杀',berserker:'狂',ruler:'裁',avenger:'仇',alterEgo:'他',moonCancer:'月',foreigner:'降',pretender:'伪',shielder:'盾',beast:'兽'};
const classKey=cls=>['beastEresh','unBeastOlgaMarie'].includes(cls)?'beast':cls;
function classLabel(cls){
  const key=classKey(cls);
  return classNames[key]?classNames[key]+'：'+key[0].toUpperCase()+key.slice(1).toLowerCase():cls;
}
const classKeys=[...new Set(catalog.servants.map(s=>classKey(s.cls)))];
const statusLabels={'':'未持有',use:'持有 · 参与计算',skip:'持有 · 手动禁用'};
const symbols={
 share:'M15 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0M3 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0M15 19a3 3 0 1 0 6 0 3 3 0 1 0-6 0M9 11l6-5M9 13l6 5',
 party:'M15 20v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4a3.5 3.5 0 0 1 0 7m1 2a5 5 0 0 1 5 5v2',
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14',
 archive:'M3 4h18v5H3zM5 9v11h14V9m-9 4h4',
 right:'m9 6 6 6-6 6', down:'m6 9 6 6 6-6',
 edit:'m4 16 12-12q1-1 2 0l2 2q1 1 0 2L8 20l-5 1zM14 6l4 4M13 20h8',
 plus:'M5 12h14M12 5v14',close:'m5 5 14 14M5 19 19 5',
 ban:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M6 6l12 12',
 magic:'m10 3 2.4 7 6.6 2-6.6 2.4L10 21l-2.3-6.6L1 12l6.7-2ZM19 2v6m-3-3h6m-3 12v4m-2-2h4',
 gem:'M2 9 7 3h10l5 6-10 12zM2 9h20M12 3 8 9l4 12 4-12Z',
 check:'m4 12 5 5L20 6',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.4',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 upload:'M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5',
 card:'M5 2h14v20H5zM12 7l3 5-3 5-3-5Z',
 crown:'m4 16-2-10 6 5 4-8 4 8 6-5-2 10ZM5 20h14',
 unlock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0m-4 8v2',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 5v2',
};
function icon(name){
  return '<svg aria-hidden="true" class="icon" viewBox="0 0 24 24"><path d="'+symbols[name]+'"/></svg>';
}
for(const node of document.querySelectorAll('[data-icon]'))node.outerHTML=icon(node.dataset.icon);
for(const button of document.querySelectorAll('[data-close]'))button.onclick=()=>button.closest('dialog').close();
$('files').onclick=()=>$('archives').showModal();
$('openStock').onclick=$('addStock').onclick=()=>view(true);
function faceImage(item){
  const src=item.id===mashForms.five?'portraits/mash-paladin.png':item.cls?'portraits/'+item.no+'.jpg':'cards/'+region+'/'+item.id+'.png';
  const fallback=item.face?' data-fallback="'+esc(item.face)+'"':'';
  const image='<img class="face" loading="lazy" alt="" src="'+esc(src)+'"'+fallback+'>';
  return item.id===mashForms.five?'<span class="five-mash" aria-hidden="true">'+image+'</span>':image;
}
document.addEventListener('error',e=>{
  const img=e.target;
  if(!img.matches?.('img.face'))return;
  if(img.dataset.fallback){
    const url=img.dataset.fallback;
    delete img.dataset.fallback;
    img.src=url;
  }else img.classList.add('missing');
},true);
function stockCount(){
  const {counts:{eligible,excluded},excludedIds}=recommendationPlan();
  const summary=rosterImport.participation(catalog.servants,inventory.servants,excludedIds);
  const count='可用从者 '+summary.available+' 骑　·　礼装 '+inputTeam().cards.length+' 张';
  $('stockCount').textContent=!summary.available&&!excluded?'前往图鉴添加从者和礼装':
    excluded||profile().cls?'推荐可用 '+eligible+' 骑 · 羁绊排除 '+excluded+' 骑':count;
  $('owned').textContent=count;
  renderBanned(summary);
  return {summary,excludedIds};
}
const inventory={servants:{},equipment:{},...initialSave.inventory};
function bondLabel(id){
  return rosterImport.label(inventory.bonds?.[mashForms.key(id)]);
}
function bondMarkup(id){
  const value=bondLabel(id);
  return value?'<span class="bond-value">'+esc(value)+'</span>':'';
}
// Older versions wrote a blank inventory on first visit. Seed it only once.
if(!inventory.initialized && !Object.keys(inventory.servants).length && !Object.keys(inventory.equipment).length){
  for(const s of catalog.servants)inventory.servants[s.id]='use';
  for(const c of permanentEquipment)inventory.equipment[c.id]={status:'use'};
}
inventory.initialized=true;
function writeLocal(key,value){
  try {localStorage.setItem(key,JSON.stringify(value))}
  catch {
    $('saveStatus').textContent='本机保存失败，请导出存档';
    $('saveStatus').classList.add('danger');
  }
}
function save(){writeLocal(storageKey,inventory)}
function statusOf(kind,id){
  return (kind==='servants'?inventory.servants[id]:inventory.equipment[id]?.status)||'';
}
function setStatus(kind,id,value){
  if(!value)delete inventory[kind][id];
  else inventory[kind][id]=kind==='equipment'?{status:value}:value;
}
// The old catalog-level requirement is now a team-only lock.
for(const [id,status] of Object.entries(inventory.servants)){
  if(status==='must')inventory.servants[id]='use';
  if(status==='skip' && inventory.beforeExclude?.[id]===null)delete inventory.servants[id];
}
delete inventory.beforeExclude;
const normalized={};

for(const [id,value] of Object.entries(inventory.equipment)){
  const canonical=equipmentAliases.get(Number(id))??Number(id);
  if(!equipmentIndex.has(canonical)||blankCards.byId.has(canonical))continue;
  const old=Array.isArray(value)?(value.some(n=>n>0)?'use':null):value?.status;
  if(['must','skip','use'].includes(old))normalized[canonical]={status:'use'};
}
inventory.equipment=normalized;
let page=0, filtered=[],worker;
const workerURL=URL.createObjectURL(new Blob([squadRules.toString(),'const solverRules=squadRules();',rankTeams.toString(),matches.toString(),formsFor.toString(),formRate.toString(),selectStage.toString(),optimize.toString(),recommendSupport.toString(),tiedTeams.toString(),'let suggestions;onmessage=e=>{if(e.data)suggestions=tiedTeams(e.data,true);postMessage(suggestions.next())}'],{type:'text/javascript'}));
function inputTeam(){
  const servants=catalog.servants.filter(s=>inventory.servants[s.id]==='use');
  const cards=borrowable.filter(c=>inventory.equipment[c.id]?.status==='use').map(c=>({...c,count:1}));
  return {servants,cards};
}
function view(stock){
  $('planner').hidden=stock;$('inventory').hidden=!stock;
  for(const [id,on] of [['stock',stock],['home',!stock]]){if(on)$(id).setAttribute('aria-current','page');else $(id).removeAttribute('aria-current')}
  cancelFill();
  window.scrollTo(0,0);
  if(stock)renderList();else renderBoard()
}
function matchesStatus(status,filter){
  if(filter==='持有')return !!status;
  if(filter==='未持有')return !status;
  if(filter==='参与计算')return status==='use';
  if(filter==='不参与计算')return status==='skip';
  return true;
}
const pageSize=24;
function dialogPage(id,rows,current,turn){
  const pager=$(id);
  if(!pager.children.length)pager.append($('paging').content.cloneNode(true));
  const [prev,count,next]=pager.children;
  const total=Math.max(1,Math.ceil(rows.length/pageSize));
  pager.hidden=total===1;
  count.textContent=(current+1)+' / '+total;
  prev.disabled=current===0;
  next.disabled=current+1>=total;
  prev.onclick=()=>turn(current-1);
  next.onclick=()=>turn(current+1);
  return rows.slice(current*pageSize,(current+1)*pageSize);
}
let bondOrder=0;
$('bondSort').onclick=()=>{
  bondOrder=(bondOrder+1)%rosterImport.sortLabels.length;
  page=0;
  renderList();
};
function modes(){
 const ce=$('kind').value==='equipment';
 $('batchExclude').hidden=ce;
 $('show').innerHTML=(ce?['全部','持有','未持有']:['全部','持有','未持有','参与计算','不参与计算']).map(x=>'<option>'+x+'</option>').join('');
 $('query').value=$('rarity').value=$('cls').value='';
 $('rosterOpen').hidden=ce;
 $('bondActions').hidden=ce;
 $('clsLabel').hidden=ce;page=0;renderList();
}
function renderList(){
 const kind=$('kind').value,ce=kind==='equipment',q=$('query').value.trim().toLowerCase(),mode=$('show').value;
 const {summary,excludedIds}=stockCount();
 filtered=(ce?permanentEquipment:catalog.servants).filter(x=>{
   if(!mashForms.matches(x,q))return false;
   if($('rarity').value && x.rarity!==Number($('rarity').value))return false;
   if(!ce && $('cls').value && classKey(x.cls)!==$('cls').value)return false;
   const state=ce?statusOf(kind,x.id):summary.status.get(mashForms.key(x.id));
   return matchesStatus(state,mode);
 });
 if(!ce){
   const hasBonds=!!Object.keys(inventory.bonds||{}).length;
   $('bondSort').disabled=!hasBonds;
   $('bondSort').textContent=rosterImport.sortLabels[bondOrder];
   $('bondSort').setAttribute('aria-pressed',String(!!bondOrder));
   const rules=rosterImport.filterSettings(inventory.bondFilter);
   $('bondFilter').classList.toggle('filtered',hasBonds && (rules.full||rules.between));
   filtered=rosterImport.sortByBond(mashForms.combine(filtered,preferredMash()),inventory.bonds,bondOrder);
 }
 const size=pageSize,total=Math.max(1,Math.ceil(filtered.length/size));page=Math.min(page,total-1);
 $('quantity').textContent='筛选结果 '+filtered.length+' 项';$('pages').textContent=(page+1)+' / '+total;
 $('previous').disabled=!page;$('next').disabled=page+1>=total;
 $('list').innerHTML=filtered.slice(page*size,(page+1)*size).map(x=>{
 const status=statusOf(kind,x.id);
 const auto=!ce&&excludedIds.has(mashForms.key(x.id));
 const labels=ce?{'':'未持有',use:'持有'}:auto?{...statusLabels,use:'持有 · 羁绊排除'}:statusLabels;
 const statePicker=(id,label)=>'<select data-state-id="'+id+'" aria-label="'+esc(label)+'状态">'+Object.entries(labels).map(([v,n])=>'<option value="'+v+'" '+(statusOf(kind,id)===v?'selected':'')+'>'+n+'</option>').join('')+'</select>';
 const mash=!ce && mashForms.key(x.id)===mashForms.base;
 const edit=mash?'<label>4★'+statePicker(mashForms.base,'四星玛修')+'</label><label>5★'+statePicker(mashForms.five,'五星玛修')+'</label>':statePicker(x.id,x.name);
 const maxControl=!ce&&status?'<div class="member-flags"><label><input type="checkbox" data-grand-id="'+x.id+'" '+(squad.crowned(inventory,x.id)?'checked':'')+'>冠位</label><label class="max-bond"><input type="checkbox" data-max-id="'+x.id+'" '+(squad.marked(inventory,x.id)?'checked':'')+'>15 绊</label></div>':'';
 const stage=!ce && (!mash || activeServant(x.id))?stagePicker(x):'';
 return '<article class="entry" data-state="'+(auto?'filtered':esc(status||''))+'" data-id="'+x.id+'">'+faceImage(x)+'<div><strong>'+esc(x.name)+'</strong><div class="sub">No.'+x.no+' · '+(classLabel(x.cls)||'礼装')+' · '+x.rarity+'★ · '+x.cost+' COST</div>'+(ce?'':bondMarkup(x.id))+'</div><div class="edit">'+stage+edit+maxControl+'</div>'+(ce&&x.versions.some(v=>v.length)?'<details style="grid-column:1/-1"><summary>羁绊效果</summary>'+[x.versions[1]].map(v=>'<p>满破 · '+v.map(r=>esc(r.detail)+(r.event?'（常规配队按 0 计算）':'')).join('、')+'</p>').join('')+'</details>':'')+'</article>';
 }).join('')||'<p>没有匹配条目，请调整筛选条件。</p>';
}
$('list').onchange=e=>{
 if(e.target.dataset.grandId){
   cancelFill();setServantCrown(Number(e.target.dataset.grandId),e.target.checked);renderList();return;
 }
 if(e.target.dataset.maxId){
   squad.setMarked(inventory,Number(e.target.dataset.maxId),e.target.checked);save();
   cancelFill();persistTeam();renderList();return;
 }
 if(changeStage(e)){renderList();return}
 const kind=$('kind').value,id=e.target.dataset.stateId;
 setStatus(kind,id,e.target.value);
 saveInventoryChanges();renderList();
 $('list').querySelector('[data-state-id="'+id+'"]')?.focus({preventScroll:true});
};
function turnPage(delta){
 page+=delta;
 renderList();
 const first=$('list').firstElementChild;
 first.scrollIntoView({block:'start'});
 first.querySelector('select')?.focus({preventScroll:true});
}
$('showInactive').onclick=()=>{
  $('kind').value='servants';
  modes();
  $('show').value='不参与计算';
  view(true);
};
$('previous').onclick=()=>turnPage(-1);
$('next').onclick=()=>turnPage(1);
$('stock').onclick=()=>view(true);$('home').onclick=()=>view(false);
$('use').onclick=()=>view(false);
$('kind').onchange=modes;
for(const id of ['query','rarity','cls','show'])$(id).oninput=()=>{page=0;renderList()};
for(const cls of classKeys)$('cls').add(new Option(classLabel(cls),cls));
for(let i=0;i<=5;i++)$('rarity').add(new Option(i+' 星',String(i)));
$('meta').textContent=regionLabel+'图鉴 · '+mashForms.combine(catalog.servants).length+' 骑从者 / '+permanentEquipment.length+' 张常驻羁绊礼装 · Atlas Academy '+catalog.region+' · '+catalog.date+' · 头像 Mooncell、Atlas Academy';
$('clear').onclick=()=>{for(const id of ['cls','rarity','query'])$(id).value='';$('show').value='全部';page=0;renderList()};
initializeEditor();
renderBoard();
modes();
if(location.hash==='#stock'){
  view(true);
  history.replaceState(null,'',location.pathname+location.search);
}
