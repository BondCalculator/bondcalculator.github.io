// Same six rows and COST as the mini program. Never serialize inventory, names or locks.
function encodeLineup(board,budget,stages={},team={}){
  const rows=board.map(slot=>[slot.id||0,+!!slot.grand,
    ...['normal','extra'].map(f=>slot[f]?Number(slot[f].split('-')[0]):0),
    ...(slot.id && slot.id!==800100 && stages[slot.id]?[stages[slot.id]]:[])].join('.'));
  const rules=typeof module!=='undefined'?require('./team-rules.js'):squad;
  // Encode only explicit switches for the five visible slots, never imported records.
  let flags=team.story?32:0;
  board.slice(0,5).forEach((slot,i)=>{if(slot.id && rules.marked(team,slot.id))flags|=1<<i});
  return [...rows,budget].join('_')+(flags?'~'+flags:'');
}
function decodeLineup(value,people,cards){
  if(typeof value!=='string'||value.length>320)return;
  const suffix=value.match(/~([1-9]\d?)$/);
  const flags=suffix?Number(suffix[1]):0;
  if(flags>63)return;
  if(suffix)value=value.slice(0,suffix.index);
  if(!value || !/^(?:\d+\.[01]\.\d+\.\d+(?:\.\d+)?_){6}\d+$/.test(value))return;
  const rows=value.split('_'),budget=Number(rows.pop());
  if(!Number.isSafeInteger(budget))return;
  const blanks=typeof module!=='undefined'?require('./blank-cards.js'):blankCards;
  const seen=new Set(),used=new Set(),board=[],stages={};
  for(const [i,row] of rows.entries()){
    const [id,grand,normal,extra,stage]=row.split('.').map(Number);
    if(id && (i===5 || seen.has(id) || !people.has(id)))return;
    if(!grand && extra || !id && i!==5 && normal)return;
    if(stage!==undefined){
      const person=people.get?.(id);
      if(!id || !person)return;
      if(person.stages?.some(f=>f.id===stage))stages[id]=stage;
      // Old links can specify a costume or a regular stage for a now automatic servant.
      else if(!person.legacyStages?.includes(stage))return;
    }
    if(id)seen.add(id);
    if(i===5)used.clear();
    const slot={id:id||null,locked:false,normalLocked:false,extraLocked:false,grand:!!grand,normal:null,extra:null};
    for(const [field,card] of [['normal',normal],['extra',extra]]){
      if(!card)continue;
      if(blanks.byId.has(card)){
        slot[field]=blanks.byId.get(card).key;
        slot[field+'Locked']=true;
        continue;
      }
      if(!cards.has(card) || used.has(card))return;
      used.add(card);
      slot[field]=card+'-1';
    }
    board.push(slot);
  }
  const forms=typeof module!=='undefined'?require('./forms.js'):mashForms;
  if(!seen.size||forms.conflict(board))return;
  const team={board,budget,stages};
  if(flags&32)team.story=true;
  for(let i=0;i<5;i++)if(flags&(1<<i)){
    if(!board[i].id)return;
    if(!team.bond15)team.bond15=[];
    team.bond15.push(forms.key(board[i].id));
  }
  return team;
}
function enableSharing(){
  $('shareTeam').onclick=()=>{
    if(!$('budget').reportValidity())return;
    const url=new URL(location.href);
    url.search='?server='+region;
    url.hash='lineup='+encodeLineup(board,Number($('budget').value),profile().stages,{story:profile().story,bond15:inventory.bond15});
    $('shareUrl').value=url.href;
    $('shareStatus').textContent='';
    $('shareDialog').showModal();
  };
  $('shareUrl').onclick=()=>$('shareUrl').select();
  $('copyUrl').onclick=async()=>{
    const input=$('shareUrl');
    try{
      await navigator.clipboard.writeText(input.value);
      $('shareStatus').textContent='链接已复制';
    }catch{
      input.focus();input.select();
      $('shareStatus').textContent='请手动复制已选链接';
    }
  };
  function receive(){
    const url=new URL(location.href),hash=new URLSearchParams(url.hash.slice(1));
    const value=hash.get('lineup')??url.searchParams.get('lineup');
    if(value===null)return;
    const target=regions.lineup(value,url.searchParams.get('server'));
    if(target!==region){
      url.searchParams.set('server',target);
      location.replace(url.href);return;
    }
    if(hash.has('lineup'))url.hash='';
    url.searchParams.delete('lineup');
    history.replaceState(null,'',url);
    const people=new Map(catalog.servants.map(s=>[s.id,s]));
    const team=decodeLineup(value,people,equipmentIndex);
    if(!team){$('notice').textContent='阵容链接无效或包含未知条目。';return}
    const own=team.board.slice(0,5);
    const names=own.filter(s=>s.id).map(s=>people.get(s.id).name).join('、');
    if(!confirm('保存到'+regionLabel+'并新建队伍？\n'+names+'\nCOST 上限 '+team.budget+'。将把所用从者和自有礼装设为持有且参与计算，并将分享中的冠位和 15 绊标记合并到本服图鉴。'))return;
    for(const s of own){
      if(s.id)setStatus('servants',s.id,'use');
      for(const f of ['normal','extra'])if(s[f]&&!blankCards.byKey.has(s[f]))setStatus('equipment',Number(s[f].split('-')[0]),'use');
    }
    squad.merge(inventory,team);
    saveInventoryChanges();
    const id=crypto.randomUUID(),namesTaken=new Set(Object.values(library.teams).map(t=>t.name));
    let n=1;
    while(namesTaken.has('分享阵容 '+n))n++;
    library.teams[id]={...team,name:'分享阵容 '+n};
    boards[id]=team.board;
    selectTeam(id);view(false);
    $('notice').textContent='已另存为「'+profile().name+'」。';
  }
  window.addEventListener('hashchange',receive);
  receive();
}
if(typeof module!=='undefined')module.exports={encodeLineup,decodeLineup};
else enableSharing();
