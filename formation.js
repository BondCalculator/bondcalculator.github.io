mashForms.add(catalog.servants);
const equipmentAliases=new Map(Object.entries(catalog.aliases).map(([id,to])=>[+id,to]));
const permanentEquipment=catalog.equipment;
const equipmentIndex=new Map([...permanentEquipment,...blankCards.cards].map(c=>[c.id,c]));
const borrowable=permanentEquipment.map(c=>({
  id:c.id,key:c.id+'-1',name:c.name+' · 满破',cost:c.cost,rules:c.versions[1].filter(r=>!r.event)
}));
const emptySlot=()=>({id:null,locked:false,normal:null,extra:null,grand:false});
const standardClasses=['saber','archer','lancer','rider','caster','assassin','berserker'];
const extraGroups={
  EX1:['ruler','avenger','moonCancer','shielder'],
  EX2:['alterEgo','foreigner','pretender','beast','beastEresh','unBeastOlgaMarie']
};
function grandGroup(cls){
  return Object.keys(extraGroups).find(key=>extraGroups[key].includes(cls))||cls;
}
function allowedClass(group,cls){return !group || grandGroup(cls)===group}
let library=initialSave.library;
library ||= {active:'mine',teams:{}};
delete library.teams.sample;
if(!Object.keys(library.teams).length)library.teams.mine={name:'队伍 1'};
if(!Object.hasOwn(library.teams,library.active))library.active=Object.keys(library.teams)[0];
const boards={};
for(const [id,t] of Object.entries(library.teams))if(t.board)boards[id]=t.board;
function profile(){return library.teams[$('source').value]}
function selectTeam(id){
  cancelFill();
  $('source').replaceChildren(...Object.entries(library.teams).map(([key,t])=>new Option(t.name,key)));
  $('source').value=id;library.active=id;
  const t=profile();
  $('story').checked=t.story===true;
  t.stages=mashForms.savedStages(t.stages,catalog.servants,t.board);
  t.cls=grandGroup(t.cls)||'';$('teamClass').value=t.cls||'';$('teamName').value=t.name;$('budget').value=t.budget??$('budget').defaultValue;$('slots').value=t.slots==='full'?'full':'auto';
}
function persistTeam(){
  Object.assign(profile(),{board,slots:$('slots').value});
  if($('budget').validity.valid)profile().budget=$('budget').value;
  writeLocal(teamKey,library);
}
let editing,pickPage,available,board,items,borrowCards;

function setCalculating(active){
  $('solve').setAttribute('aria-busy',String(active));
  $('solve').querySelector('span').textContent=active?'停止计算':'推荐填充阵容';
}

function cancelFill(){
  $('alternatives').hidden=true;
  $('moreTeams').onclick=null;
  worker?.terminate();
  worker=null;
  setCalculating(false);
  $('addStock').hidden=true;
  $('notice').textContent='';
}
function setupBoard(){
  const source=$('source').value;
  boards[source] ||= Array.from({length:6},emptySlot);
  board=boards[source];
  available=inputTeam();
  available.servants=available.servants.filter(s=>allowedClass(profile().cls,s.cls))
    .map(s=>({...s,bond15:squad.marked(inventory,s.id),stageId:profile().stages[s.id]||0}));
  items=new Map(available.cards.map(c=>[c.key,c]));
  borrowCards=new Map(borrowable.map(card=>[card.key,card]));
  for(const card of blankCards.cards){
    items.set(card.key,card);
    borrowCards.set(card.key,card);
  }
  // Keep only the first form if a manually edited local save contains both.
  let hasMash=false;
  // Reconcile assignments after changes in the inventory.
  const remaining=new Map(available.cards.map(c=>[c.key,c.count]));
  for(const slot of board.slice(0,5)){
    const mash=mashForms.key(slot.id)===mashForms.base;
    if((mash && hasMash) || !available.servants.some(s=>s.id===slot.id)){
      Object.assign(slot,emptySlot());continue;
    }
    squad.syncSlot(inventory,slot);
    if(mash)hasMash=true;
    for(const field of ['normal','extra']){
      const key=slot[field],count=remaining.get(key)||0;
      if(blankCards.byKey.has(key))continue;
      if(count)remaining.set(key,count-1);else slot[field]=null;
    }
  }
}
function resolvedTeam(){
  return board.map((slot,i)=>{
    const pool=i===5?borrowCards:items;
    return {...slot,s:(i===5?catalog.servants:available.servants).find(s=>s.id===slot.id),
      normal:pool.get(slot.normal),extra:slot.grand?pool.get(slot.extra):null};
  });
}
function stageInput(s,stages,equipment){
  const affinity=form=>equipment.filter(c=>c.rules.some(r=>r.rate>0 && r.groups.length && matches(r,form))).length;
  const result={id:s.id,cost:s.cost,traits:s.traits,variantOf:s.variantOf||0,affinities:affinity(s)};
  if(s.stages){
    result.stageId=stages?.[s.id]||0;
    result.stages=s.stages.map(f=>({...f,affinities:affinity(f)}));
  }
  return result;
}
function currentStats(team,story=profile().story){
  const members=team.slice(0,5).map(slot=>slot.s).filter(Boolean);
  const equipment=slot=>[slot.normal,slot.extra].filter(Boolean);
  const own=team.slice(0,5).filter(slot=>slot.s).flatMap(equipment);
  const support=team[5]?equipment(team[5]):[];
  let total=0,cost=0;
  const rows=team.map((slot,index)=>{
    const parts=[];
    const selected=slot.s && selectStage(slot.s,own,support);
    if(index<5 && slot.s){
      cost+=slot.s.cost+Math.max(slot.normal?.cost||0,slot.extra?.cost||0);
      if(!slot.s.bond15)team.forEach((owner,j)=>{
        if(j!==5 && !owner.s)return;
        for(const c of [owner.normal,owner.extra].filter(Boolean)){
          for(const r of c.rules){
            if(!matches(r,selected)||(r.personal && j!==index))continue;
            const rate=j===5?(r.supportRate??r.rate):r.rate;
            if(rate||r.points)parts.push({name:c.name+(j===5?'（助战）':''),rate,points:r.points});
          }
        }
      });
    }
    if(index<5 && slot.s)parts.push(...squad.parts(slot.s,members,story));
    const rate=parts.reduce((sum,r)=>sum+r.rate,0);
    total+=rate;
    return {rate,parts,stage:selected?.stage};
  });
  return {rows,total,cost};
}
const activeServant=id=>inventory.servants[id]==='use';
function preferredMash(){return mashForms.preferred(profile(),activeServant)}
function stagePicker(s,stage,onBoard=false){
  if(s && !onBoard && mashForms.key(s.id)===mashForms.base)s={...s,id:preferredMash()};
  const options=mashForms.options(s,profile().stages,stage,activeServant);
  if(!options.length)return '';
  return '<label class="stage-select"><span>'+(onBoard?'灵基':'当前队伍灵基')+'</span><select data-stage="'+s.id+'" aria-label="'+esc(s.name)+'灵基">'+
    options.map(f=>'<option value="'+f.id+'"'+(f.chosen?' selected':'')+(f.disabled?' disabled':'')+'>'+esc(f.label)+(f.disabled?'（已禁用）':'')+'</option>').join('')+'</select></label>';
}
function changeStage(e){
  const key=e.target.dataset.stage;
  if(!key)return false;
  const s=catalog.servants.find(x=>x.id===Number(key));
  if(s && mashForms.setStage(profile(),s,Number(e.target.value),activeServant)){
    cancelFill();
    renderBoard();
  }
  return true;
}
function renderBoard(){
  setupBoard();
  for(const slot of board)for(const field of ['normal','extra'])if(!slot[field])slot[field+'Locked']=false;
  persistTeam();stockCount();
  const team=resolvedTeam(),stats=currentStats(team),budget=Number($('budget').value);
  const valid=$('budget').validity.valid,over=valid && stats.cost>budget;
  $('shareTeam').disabled=!team.some(slot=>slot.s);
  $('total').textContent='+'+stats.total+'%';
  $('cost').classList.toggle('over',over);
  $('costText').textContent=(over?'超出 '+(stats.cost-budget)+' · ':'')+stats.cost+' / '+(valid?budget:'—');
  $('meterFill').style.width=(stats.cost?Math.min(100,stats.cost/(budget||1)*100):0)+'%';
  $('memberCount').textContent=team.slice(0,5).filter(slot=>slot.s).length+' / 5';
  const active=document.activeElement;
  const focusSlot=active.closest('[data-slot]')?.dataset.slot;
  const focusIndex=focusSlot===undefined?-1:[...active.closest('article').querySelectorAll('button,input,summary')].indexOf(active);
  const open=[...$('result').querySelectorAll('details[open]')].map(el=>el.closest('article').dataset.slot);
  $('result').innerHTML='<div class="team">'+team.map((slot,i)=>{
    const support=i===5;
    const role=support?'助战':'队员 '+(i+1);
    function equip(field){
      const card=slot[field],label=field==='extra'?'冠位礼装':'选择礼装';
      const title=card?equipmentIndex.get(card.id).name:label;
      const lock=card?'<label class="lock" title="锁定礼装"><input type="checkbox" aria-label="'+role+'锁定'+(field==='extra'?'冠位':'普通')+'礼装" data-card-lock="'+field+'" '+(slot[field+'Locked']?'checked':'')+'>'+icon(slot[field+'Locked']?'lock':'unlock')+'</label>':'';
      return '<div class="equip-row"><button class="cardlink" data-field="'+field+'" title="'+esc(title)+'" '+(!support&&!slot.s?'disabled':'')+'>'+
        (card?.blank?'<b class="blank-symbol stars-'+card.rarity+'">'+card.rarity+'★</b>':card?faceImage(equipmentIndex.get(card.id)):icon('card'))+
        '<span>'+(card?.blank?'空白礼装':esc(title))+'</span></button>'+lock+'</div>';
    }
    const crown='<label class="crown"><input type="checkbox" '+(support?'id="supportGrand"':'data-grand aria-label="冠位从者" title="冠位从者"')+(slot.grand?' checked':'')+'>冠位'+(support?'助战':'')+'</label>';
    const lock='<label><input data-lock type="checkbox" '+(slot.locked?'checked ':'')+(slot.s?'':'disabled')+'>必带</label>';
    const heading='<div class="member-heading"><b>'+role+'</b>'+(support?'<small>0 COST</small>':lock)+'</div>';
    if(support)return '<article class="member support" data-slot="5">'+heading+
      '<button class="portrait" data-support><div class="support-art">'+icon('party')+'</div>好友助战</button>'+equip('normal')+(slot.grand?equip('extra'):'')+
      '<div class="options">'+crown+'</div><div class="free">不占用 COST</div></article>';
    const s=slot.s,{parts,rate,stage}=stats.rows[i];
    const selector=stagePicker(s,stage,true);
    const portrait=s?faceImage(s)+'<b>'+esc(s.name)+'</b><small>'+esc(classLabel(s.cls))+'<br>'+s.rarity+'★ · '+s.cost+' COST</small>'+bondMarkup(s.id):
      '<div class="add">'+icon('plus')+'</div>选择从者';
    const ban=s?'<button type="button" data-ban aria-label="快速禁用 '+esc(s.name)+'" title="快速禁用">'+icon('ban')+'</button>':'';
    const formNote=stage?'<div class="stage-note">按'+esc(stage.label)+'计算，请在游戏中使用对应战斗形象。</div>':'';
    const maxControl=s?'<label class="max-bond"><input type="checkbox" data-max-bond '+(s.bond15?'checked':'')+'>15 绊</label>':'';
    const detail=s?.bond15?'自身不计羁绊，其他可获羁绊的队员各 +25%。':parts.map(r=>'<div>'+esc(r.name)+' +'+r.rate+'%'+(r.points?' +'+r.points+' 点':'')+'</div>').join('')||'无加成';
    return '<article class="member" data-slot="'+i+'">'+heading+
      '<button class="portrait" data-field="id">'+portrait+'</button>'+selector+equip('normal')+(slot.grand?equip('extra'):'')+
      '<div class="options">'+(s?crown:'')+maxControl+ban+'</div><details '+(open.includes(String(i))?'open':'')+'><summary>羁绊 <b>+'+rate+'%</b>'+icon('down')+'</summary>'+formNote+detail+'</details></article>';
  }).join('')+'</div>';
  if(focusIndex>=0){
    const row=$('result').querySelector('[data-slot="'+focusSlot+'"]');
    row.querySelectorAll('button,input,summary')[focusIndex]?.focus({preventScroll:true});
  }
}
function renderChoices(){
  const {index,field}=editing,person=field==='id',support=index===5;
  const candidates=person?catalog.servants.filter(s=>inventory.servants[s.id]&&allowedClass(profile().cls,s.cls)):borrowable;
  const status=c=>person?inventory.servants[c.id]:inventory.equipment[c.id]?.status;
  const active=c=>status(c)==='use';
  const q=$('findItem').value.trim().toLowerCase(),cls=$('pickClass').value,stars=$('pickStars').value;
  const used=new Map();
  for(const [i,slot] of board.slice(0,5).entries()){
    for(const f of ['normal','extra'])if(i!==index||f!==field)used.set(slot[f],1+(used.get(slot[f])||0));
  }
  let result=candidates.filter(c=>{
    const meta=person?c:equipmentIndex.get(c.id);
    if(!mashForms.matches(meta,q) && !c.name.toLowerCase().includes(q))return false;
    if(stars && meta.rarity!==Number(stars))return false;
    if(person)return (!cls||classKey(meta.cls)===cls) && (support||!board.slice(0,5).some((s,i)=>i!==index&&mashForms.key(s.id)===mashForms.key(c.id)));
    return support?c.key!==board[5][field==='normal'?'extra':'normal']:!used.has(c.key);
  });
  if(person)result=mashForms.combine(result,activeServant(mashForms.base)?mashForms.base:preferredMash());
  if(!support)result.sort((a,b)=>(person?mashForms.priorityRank(a.id)-mashForms.priorityRank(b.id):0) || Number(active(b))-Number(active(a)));
  const blanks=person?[]:blankCards.choices(q,stars);
  $('blankPanel').hidden=!blanks.length;
  $('blankChoices').innerHTML=blanks.map(c=>
    '<button class="stars-'+c.rarity+'" data-key="'+c.key+'" aria-label="'+c.name+'，'+(support?0:c.cost)+' COST">'+
      '<b>'+c.rarity+'★</b><span>'+(support?0:c.cost)+' COST</span></button>').join('');
  const mashBlocked=person && !result.length && mashForms.blocked(board,index,q);
  $('pickCount').textContent=(result.length+blanks.length)+' 项'+(support?' · 助战不消耗库存':person?' · 仅持有，选择后参与计算':'');
  $('choices').innerHTML=dialogPage('pickPages',result,pickPage,turnPicker).map(c=>{
    const meta=person?c:equipmentIndex.get(c.id);
    const notes=person?((classLabel(c.cls)||'')+' · '+c.rarity+'★'):(c.rules.map(r=>r.detail).filter(Boolean)[0]||'');
    return '<button class="choice" data-key="'+esc(person?c.id:c.key)+'">'+faceImage(meta)+'<span><b>'+esc(c.name)+'</b><small>'+(support?0:meta.cost)+' COST · '+esc(notes)+'</small>'+(person?bondMarkup(c.id)+(squad.crowned(inventory,c.id)?'<small class="donor-note">冠位 · 双礼装</small>':'')+(squad.marked(inventory,c.id)?'<small class="donor-note">15 绊 · 队友 +25%</small>':''):'')+(support||active(c)?'':'<span class="action">'+(status(c)==='skip'?'取消禁用':'＋ 加入图鉴')+'</span>')+'</span></button>';
  }).join('')||(blanks.length?'':mashBlocked?'<p>玛修已在队中。请点击她的头像，在原位置切换星级。</p>':'<p>没有可选条目。可调整筛选或前往「我的图鉴」设置库存。</p>');
}
function turnPicker(page){
  pickPage=page;
  renderChoices();
  $('pickScroll').scrollTop=0;
}
function openPicker(index,field){
  cancelFill();
  editing={index,field};pickPage=0;
  $('findItem').value='';$('pickStars').value='';$('pickClass').value='';
  $('pickTitle').textContent=(index===5?'助战':'队员 '+(index+1))+' · '+({id:'选择从者',normal:'普通礼装',extra:'冠位礼装'}[field]);
  $('removeItem').hidden=!board[index][field];
  $('pickClassLabel').hidden=field==='normal'||field==='extra';
  renderChoices();$('picker').showModal();$('pickScroll').scrollTop=0;
}
function setServantCrown(id,on){
  const count=squad.equippedTeams(library.teams,id);
  if(!on && count && !confirm('取消冠位将卸下本服 '+count+' 支队伍中该从者的第二张礼装，是否继续？'))return;
  squad.setCrown(inventory,id,on);
  saveInventoryChanges();
}
function applyCrown(index,on){
  if(index!==5)return setServantCrown(board[index].id,on);
  if(!on && board[index].extra && !confirm('取消冠位将卸下助战的第二张礼装，是否继续？'))return;
  board[index].grand=on;
  if(!on)board[index].extra=null;
}
function locksForSlot(slot){
  return [slot.normalLocked && slot.normal,slot.grand && slot.extraLocked && slot.extra];
}
function recommendationPlan(settings=inventory.bondFilter){
  const pool=catalog.servants.filter(s=>activeServant(s.id)&&allowedClass(profile().cls,s.cls))
    .map(s=>({...s,bond15:squad.marked(inventory,s.id),grand:squad.crowned(inventory,s.id)}));
  const {servants,slots,locks}=mashForms.forRecommendation(pool,board);
  return {...rosterImport.filterPlan(servants,inventory.bonds,slots,settings),locks};
}
function recommend(){
  cancelFill();
  if(!$('budget').reportValidity())return;
  const {servants:candidates,locks}=recommendationPlan();
  if(candidates.length<5){
    $('notice').textContent='当前条件下还需要 '+(5-candidates.length)+' 名可用从者。请检查图鉴、职阶和羁绊筛选。';
    $('addStock').hidden=false;return;
  }
  const support=resolvedTeam()[5];
  setCalculating(true);$('notice').textContent='正在计算推荐阵容…';
  const job=new Worker(workerURL);worker=job;
  const found=[];
  function applyTeam(data){
    data.team.slice(0,5).forEach((r,i)=>{
      board[i]={...board[i],id:r.s.id,locked:!!board[i].locked,grand:r.grand,normal:r.cards[0]?.key||null,extra:r.cards[1]?.key||null};
    });
    const mash=board.find(slot=>mashForms.key(slot.id)===mashForms.base);
    if(mash)profile().stages[mashForms.base]=mash.id;
    const borrowed=data.team[5].cards;
    board[5].normal=borrowed[0]?.key||null;
    board[5].extra=borrowed[1]?.key||null;
    [...$('variants').children].forEach((el,i)=>el.setAttribute('aria-pressed',found[i]===data));
    renderBoard();$('notice').textContent='已填入推荐阵容，可继续手动调整。';
  };
  function next(){
    $('moreTeams').disabled=true;
    $('moreTeams').textContent='正在查找…';
    setCalculating(true);
    job.postMessage(null);
  }
  $('variants').replaceChildren();
  $('moreTeams').onclick=next;
  $('moreTeams').hidden=false;
  job.onmessage=({data:{value,done}})=>{
    if(job!==worker)return;
    setCalculating(false);
    if(done){
      $('moreTeams').hidden=true;job.terminate();worker=null;
      $('notice').textContent=found.length===1?'当前条件下只有这一组队员达到最高加成。':'同加成阵容已全部列出。';
      $('moreTeams').onclick=null;
      return;
    }
    if(value.error){cancelFill();$('notice').textContent=value.error;return}
    found.push(value);
    const button=document.createElement('button');
    const members=value.team.slice(0,5).map(row=>row.s.name).join('、');
    button.textContent=members+'　·　属性匹配合计 '+value.affinities+'　·　'+value.cost+' COST';
    button.onclick=()=>applyTeam(value);
    $('variants').append(button);
    if(found.length===1)applyTeam(value);
    $('alternatives').hidden=false;
    $('moreTeams').disabled=false;
    $('moreTeams').textContent=found.length===1?'查找同加成阵容':'继续查找同加成阵容';
  };
  job.onerror=()=>{if(job===worker){cancelFill();$('notice').textContent='推荐计算失败，请重试。'}};
  const servants=candidates.map(s=>({...s,...stageInput(s,profile().stages,borrowable)}));
  job.postMessage(blankCards.prepare({...available,servants,story:profile().story===true,budget:Number($('budget').value),full:$('slots').value==='full',
    cardLocks:board.slice(0,5).map(locksForSlot),locks,support:{candidates:borrowable,grand:support.grand,locks:locksForSlot(board[5])}}));
}
function saveInventoryChanges(){
  // Keep other saved teams consistent even if they are exported before being opened.
  for(const slots of Object.values(boards)){
    for(const slot of slots.slice(0,5)){
      if(slot.id && inventory.servants[slot.id]!=='use'){
        Object.assign(slot,emptySlot(),{normalLocked:false,extraLocked:false});
      }
      squad.syncSlot(inventory,slot);
      for(const field of ['normal','extra']){
        if(slot[field] && !blankCards.byKey.has(slot[field]) && statusOf('equipment',Number(String(slot[field]).split('-')[0]))!=='use'){
          slot[field]=null;
          slot[field+'Locked']=false;
        }
      }
    }
  }
  save();
  writeLocal(teamKey,library);
}
function renderBanned({manual,filtered,inactive,missing}){
  $('banCount').textContent=inactive+missing;
  $('banned').hidden=!inactive&&!missing;
  $('showInactive').textContent='不参与计算 '+inactive+' 骑 ›';
  $('missingCount').textContent='未持有 '+missing+' 骑';
  $('banDetail').hidden=!filtered;
  $('banDetail').textContent='手动禁用 '+manual+' 骑 · 羁绊排除 '+filtered+' 骑';
}
function openBanDialog(id){
  const servant=catalog.servants.find(s=>s.id===id);
  $('banItem').textContent='禁用「'+servant.name+'」后，将从所有已保存的队伍中移除该从者和所装备的礼装。';
  $('banForm').reset();
  $('banForm').onsubmit=e=>{
    e.preventDefault();
    cancelFill();
    setStatus('servants',id,$('banForm').elements.reason.value);
    saveInventoryChanges();
    $('banDialog').close();
    renderBoard();
  };
  $('banDialog').showModal();
}
function enableFormationDrag(){
  const root=$('result');
  let gesture=null,hover=null,suppressClick=false,pending=null;
  const hint=$('moveHint');
  function clearMove(){
    pending?.source.classList.remove('drop-target');
    pending=null;
    hint.hidden=true;
  }
  hint.querySelector('button').onclick=clearMove;
  document.addEventListener('keydown',event=>{if(event.key==='Escape')clearMove()});
  document.addEventListener('pointerdown',event=>{
    if(!root.contains(event.target))clearMove();
  },true);
  root.addEventListener('contextmenu',event=>{
    if(event.target.closest('[data-field]'))event.preventDefault();
  });
  function targetAt(event){
    const target=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-field]');
    if(!target || !root.contains(target) || target.disabled || target===gesture.source)return null;
    return (target.dataset.field==='id')===(gesture.field==='id')?target:null;
  }
  function highlight(target){
    hover?.classList.remove('drop-target');
    hover=target;
    hover?.classList.add('drop-target');
  }
  root.addEventListener('pointerdown',event=>{
    suppressClick=false;
    if(pending?.source.isConnected)return;
    clearMove();
    const source=event.target.closest('[data-field]');
    if(!source || source.disabled || !event.isPrimary || event.button!==0)return;
    const index=Number(source.closest('[data-slot]').dataset.slot),field=source.dataset.field;
    if(!board[index][field])return;
    gesture={source,index,field,x:event.clientX,y:event.clientY,pointer:event.pointerId,active:false};
    if(event.pointerType!=='mouse')gesture.timer=setTimeout(()=>{
      cancelFill();
      pending={source,index,field};
      source.classList.add('drop-target');
      hint.querySelector('span').textContent=field==='id'?'点选另一名队员交换位置':'点选另一处礼装位交换装备';
      hint.hidden=false;
    },450);
  });
  window.addEventListener('pointermove',event=>{
    if(!gesture || event.pointerId!==gesture.pointer)return;
    if(pending)return;
    if(!gesture.active){
      if(Math.hypot(event.clientX-gesture.x,event.clientY-gesture.y)<7)return;
      cancelFill();
      clearTimeout(gesture.timer);
      gesture.active=true;
      gesture.source.setPointerCapture(event.pointerId);
      gesture.source.classList.add('drag-source');
    }
    highlight(targetAt(event));
  });
  function finish(event){
    if(!gesture || event.pointerId!==gesture.pointer)return;
    clearTimeout(gesture.timer);
    if(event.type==='pointercancel')clearMove();
    const {source,index,field,active}=gesture;
    const target=active && event.type==='pointerup' && targetAt(event);
    gesture=null;highlight(null);source.classList.remove('drag-source');
    if(!active && !pending)return;
    suppressClick=true;
    // A touch click may arrive well after pointerup. The next press resets the guard.
    if(!pending)setTimeout(()=>{suppressClick=false},0);
    if(target)swap(index,field,target);
  }
  function swap(index,field,target){
    const dest=Number(target.closest('[data-slot]').dataset.slot),other=target.dataset.field;
    const next=board.map(slot=>({...slot}));
    if(field==='id'){
      [next[index],next[dest]]=[next[dest],next[index]];
    }else{
      for(const suffix of ['','Locked']){
        const from=field+suffix,to=other+suffix;
        [next[index][from],next[dest][to]]=[next[dest][to],next[index][from]];
      }
    }
    if(next[5].normal && !blankCards.byKey.has(next[5].normal) && next[5].normal===next[5].extra){
      $('notice').textContent='助战不能重复装备同一张礼装。';return;
    }
    const used=new Map();
    for(const [i,slot] of next.entries()){
      for(const key of [slot.normal,slot.extra].filter(Boolean)){
        if(blankCards.byKey.has(key) || (i===5 && borrowCards.has(key)))continue;
        used.set(key,1+(used.get(key)||0));
        if(i===5 || used.get(key)>(items.get(key)?.count||0)){
          $('notice').textContent='当前礼装库存或助战配置不支持这次换位。';return;
        }
      }
    }
    board.splice(0,board.length,...next);
    renderBoard();
  }
  window.addEventListener('pointerup',finish);
  window.addEventListener('pointercancel',finish);
  root.addEventListener('click',event=>{
    if(suppressClick && event.detail){suppressClick=false;event.preventDefault();event.stopImmediatePropagation();return}
    if(!pending)return;
    const {source,index,field}=pending,target=event.target.closest('[data-field]');
    clearMove();
    if(!source.isConnected || !target)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(target===source)return;
    if((target.dataset.field==='id')!==(field==='id')){
      $('notice').textContent='请选择相同类型的位置。';return;
    }
    swap(index,field,target);
  },true);
  root.addEventListener('dragstart',event=>event.preventDefault());
}
function initializeEditor(){
  // Promote bans saved by earlier versions; screenshot-only IDs stay in the sample.
  for(const team of Object.values(library.teams)){
    // Apply the new default once so later explicit edits to 17 still persist.
    if(!library.budgetVersion && (Number(team.budget)===17 || team.budget==='116'))team.budget=$('budget').defaultValue;
    team.banned=(team.banned||[]).filter(id=>{
      if(!catalog.servants.some(s=>String(s.id)===String(id)))return true;
      if(inventory.servants[id])inventory.servants[id]='skip';
      return false;
    });
  }
  mashForms.migrate(inventory,catalog.servants);
  squad.migrate(inventory,library.teams,new Set(catalog.servants.map(s=>s.id)));
  library.budgetVersion=1;
  saveInventoryChanges();
  enableFormationDrag();
  for(const cls of [...standardClasses,...Object.keys(extraGroups)])$('teamClass').add(new Option(classLabel(cls),cls));
  $('teamClass').onchange=()=>{
    const cls=$('teamClass').value;
    const removed=resolvedTeam().slice(0,5).filter(slot=>slot.s&&!allowedClass(cls,slot.s.cls));
    if(removed.length && !confirm('切换职阶会从当前阵容移除 '+removed.length+' 名不符合条件的从者和身上的礼装。图鉴将保留，继续切换？')){
      $('teamClass').value=profile().cls;return;
    }
    cancelFill();profile().cls=cls;renderBoard();
  };
  $('deleteTeam').onclick=()=>{
    const id=library.active;
    if(!confirm('删除队伍「'+profile().name+'」及其保存的阵容？'))return;
    $('teamDialog').close();
    delete library.teams[id];delete boards[id];
    if(!Object.keys(library.teams).length)library.teams.mine={name:'队伍 1'};
    selectTeam(Object.keys(library.teams)[0]);renderBoard();
  };
  selectTeam(library.active);
  function openTeamDialog(create,copy=false){
    let n=1;
    const names=new Set(Object.values(library.teams).map(t=>t.name));
    while(names.has('队伍 '+n))n++;
    $('teamTitle').textContent=copy?'复制队伍':create?'新建队伍':'管理队伍';
    $('teamName').value=create?'队伍 '+n:profile().name;
    $('teamName').setCustomValidity('');
    $('deleteTeam').hidden=create;
    $('copyTeam').hidden=create;
    $('saveTeam').textContent=create?'创建队伍':'保存';
    $('teamForm').onsubmit=e=>{
      e.preventDefault();
      const name=$('teamName').value.trim();
      if(!name || ((create||name!==profile().name)&&names.has(name))){
        $('teamName').setCustomValidity(name?'队伍名称已存在':'请填写队伍名称');
        $('teamName').reportValidity();return;
      }
      $('teamDialog').close();
      if(create){
        const id=crypto.randomUUID();
        library.teams[id]=copy?{...structuredClone(profile()),name}:{name};
        if(copy)boards[id]=library.teams[id].board;
        selectTeam(id);renderBoard();
      }else{
        profile().name=name;
        $('source').selectedOptions[0].textContent=name;persistTeam();
      }
    };
    $('teamDialog').showModal();$('teamName').select();
  }
  $('teamName').oninput=()=>$('teamName').setCustomValidity('');
  $('newTeam').onclick=()=>openTeamDialog(true);
  $('editTeam').onclick=()=>openTeamDialog(false);
  $('copyTeam').onclick=()=>openTeamDialog(true,true);
  for(const cls of classKeys)$('pickClass').add(new Option(classLabel(cls),cls));
  $('pickClass').prepend(new Option('全部职阶',''));$('pickStars').add(new Option('全部星级',''));
  for(let i=0;i<=5;i++)$('pickStars').add(new Option(i+' 星',String(i)));
  $('result').onchange=changeStage;
  $('story').onchange=()=>{
    cancelFill();profile().story=$('story').checked;renderBoard();
  };
  $('result').onclick=e=>{
    if(e.target.matches('[data-max-bond]')){
      const slot=board[Number(e.target.closest('[data-slot]').dataset.slot)];
      squad.setMarked(inventory,slot.id,e.target.checked);save();
      cancelFill();renderBoard();return;
    }
    if(e.target.matches('[data-card-lock]')){
      cancelFill();
      board[Number(e.target.closest('[data-slot]').dataset.slot)][e.target.dataset.cardLock+'Locked']=e.target.checked;
      renderBoard();return;
    }
    if(e.target.matches('[data-lock]')){
      cancelFill();
      board[Number(e.target.closest('[data-slot]').dataset.slot)].locked=e.target.checked;
      renderBoard();return;
    }
    const ban=e.target.closest('[data-ban]');
    if(ban){
      const id=board[Number(ban.closest('[data-slot]').dataset.slot)].id;
      if(id!=null)openBanDialog(id);
      return;
    }
    if(e.target.matches('#supportGrand,[data-grand]')){cancelFill();applyCrown(Number(e.target.closest('[data-slot]').dataset.slot),e.target.checked);renderBoard();return}
    if(e.target.closest('[data-support]')){openPicker(5,'normal');return}
    const b=e.target.closest('[data-field]');if(b)openPicker(Number(b.closest('[data-slot]').dataset.slot),b.dataset.field);
  };
  $('blankChoices').onclick=$('choices').onclick=e=>{
    const b=e.target.closest('[data-key]');if(!b||b.disabled)return;
    const {index,field}=editing;
    if(field==='id'){
      if(inventory.servants[b.dataset.key]!=='use'){setStatus('servants',b.dataset.key,'use');save()}
      board[index].id=catalog.servants.find(s=>String(s.id)===b.dataset.key).id;
      if(mashForms.key(board[index].id)===mashForms.base)profile().stages[mashForms.base]=board[index].id;

    }else{
      const card=borrowCards.get(b.dataset.key);
      if(index!==5 && !items.has(card.key)){inventory.equipment[card.id]={status:'use'};save()}
      if(card.blank)board[index][field+'Locked']=true;
      else if(blankCards.byKey.has(board[index][field]))board[index][field+'Locked']=false;
      board[index][field]=card.key;
    }
    $('picker').close();renderBoard();
  };
  $('removeItem').onclick=()=>{
    const {index,field}=editing;
    if(field==='id')board[index]=emptySlot();else board[index][field]=null;
    $('picker').close();renderBoard();
  };
  for(const id of ['findItem','pickStars','pickClass'])$(id).oninput=()=>turnPicker(0);
  $('source').onchange=()=>{selectTeam($('source').value);renderBoard()};
  for(const id of ['budget','slots'])$(id).oninput=()=>{cancelFill();renderBoard()};
  $('budget').onblur=()=>{
    if(!$('budget').value){
      $('budget').value=profile().budget??$('budget').defaultValue;
      renderBoard();
    }
  };
  $('solve').onclick=()=>{
    if(worker && $('solve').getAttribute('aria-busy')==='true')cancelFill();
    else recommend();
  };
}
