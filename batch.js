// One draft spans both disable modes, independent of the visible search results.
(()=>{
  const dialog=$('batchDialog');
  const changes=new Map();
  let kind,mode,entries,visible,fromBoard,current;

  $('batchClass').innerHTML=$('cls').innerHTML;
  $('batchRarity').innerHTML=$('rarity').innerHTML;

  function openBatch(action,planner=false){
    fromBoard=planner;
    kind=planner?'servants':$('kind').value;
    const servants=kind==='servants';
    $('batchStatus').innerHTML=(servants?['全部状态','持有','未持有','未手动禁用','手动禁用']:['全部状态','持有','未持有']).map(s=>'<option>'+s+'</option>').join('');
    changes.clear();
    entries=(servants?catalog.servants:permanentEquipment).map(item=>({
      id:String(item.id),item,state:statusOf(kind,item.id)
    }));
    $('batchTitle').textContent=(action==='own'?'批量持有':'批量禁用')+' · '+(servants?'从者':'概念礼装');
    $('batchClass').hidden=!servants;
    $('banModes').hidden=action==='own';
    $('batchQuery').value=$('batchClass').value=$('batchRarity').value='';
    changeMode(action);
    dialog.showModal();
    $('batchList').scrollTop=0;
  }
  function changeMode(next){
    $('batchStatus').selectedIndex=0;
    current=0;
    mode=next;
    $('skipMode').setAttribute('aria-pressed',String(mode==='skip'));
    $('missingMode').setAttribute('aria-pressed',String(mode===''));
    $('batchHint').textContent=mode==='own'
      ?kind==='equipment'?'勾选表示持有，取消勾选表示未持有。':'勾选表示持有。已持有的条目保留原有的计算设置。'
      :mode==='skip'?'这里只修改手动禁用。羁绊自动排除请在图鉴的「羁绊筛选」中调整。'
      :'勾选后设为未持有。取消勾选后持有并参与计算。';
    $('changesOnly').checked=false;
    renderBatch();
    $('batchList').scrollTop=0;
  }
  const draft=entry=>changes.get(entry.id)??entry.state;
  const checked=entry=>mode==='own'?!!draft(entry):draft(entry)===mode;
  function edit({state,id},on){
    let next;
    if(mode==='own')next=on?(state||'use'):'';
    else next=on?mode:state===mode?'use':state;
    if(next===state)changes.delete(id);
    else changes.set(id,next);
  }
  function updateCounts(){
    const n=visible.filter(checked).length;
    $('batchAll').disabled=!visible.length;
    $('batchAll').checked=!!n && n===visible.length;
    $('batchAll').indeterminate=n>0 && n<visible.length;
    $('batchMatches').textContent='全选当前结果 ('+visible.length+')';
    $('batchCount').textContent='已选 '+entries.filter(checked).length+' · 改动 '+changes.size;
    $('batchSave').disabled=!changes.size;
  }
  function statusText(entry){
    const names={'':'未持有',use:kind==='equipment'?'持有':'未手动禁用',skip:'手动禁用'};
    return names[entry.state]+(changes.has(entry.id)?' → '+names[draft(entry)]:'');
  }
  function renderBatch(){
    const query=$('batchQuery').value.trim().toLowerCase();
    const cls=$('batchClass').value,stars=$('batchRarity').value;
    const filter=['全部状态','持有','未持有','参与计算','不参与计算'][$('batchStatus').selectedIndex];
    visible=entries.filter(({item,id,state})=>
      mashForms.matches(item,query) &&
      (!cls||classKey(item.cls)===cls) && (!stars||item.rarity===Number(stars)) &&
      matchesStatus(state,filter) &&
      (mode!=='skip'||state||changes.has(id)) &&
      (!$('changesOnly').checked||changes.has(id)));
    current=Math.min(current,Math.max(0,Math.ceil(visible.length/pageSize)-1));
    const rows=dialogPage('batchPages',visible,current,turn);
    $('batchList').innerHTML=rows.map(entry=>{
      const {id,item}=entry;
      const info=[classLabel(item.cls),item.rarity+'★',item.cls?item.cost+' COST':'','No.'+item.no].filter(Boolean).join(' · ');
      return '<label class="choice" data-changed="'+changes.has(id)+'">'+
        '<input type="checkbox" value="'+id+'" '+(checked(entry)?'checked':'')+'>'+
        faceImage(item)+
        '<span><b>'+esc(item.name)+'</b><small>'+esc(info)+' · <span class="batch-status">'+statusText(entry)+'</span></small></span></label>';
    }).join('')||'<p class="sub">没有匹配的条目</p>';
    updateCounts();
  }
  $('batchList').onchange=e=>{
    const entry=visible.find(row=>row.id===e.target.value);
    edit(entry,e.target.checked);
    if($('changesOnly').checked)renderBatch();
    else{
      const label=e.target.closest('label');
      label.dataset.changed=String(changes.has(entry.id));
      label.querySelector('.batch-status').textContent=statusText(entry);
      updateCounts();
    }
  };
  $('batchAll').onchange=e=>{
    for(const entry of visible)edit(entry,e.target.checked);
    renderBatch();
  };
  function turn(page){
    current=page;
    renderBatch();
    $('batchList').scrollTop=0;
  }
  for(const id of ['batchClass','batchQuery','batchRarity','batchStatus']){
    $(id).oninput=()=>{
      if(mode==='skip' && $('batchStatus').value==='未持有'){
        changeMode('');
        $('batchStatus').value='未持有';
      }
      turn(0);
    };
  }
  function clearFilters(){
    $('batchQuery').value=$('batchClass').value=$('batchRarity').value='';
    $('batchStatus').selectedIndex=0;
    turn(0);
  }
  $('changesOnly').onchange=clearFilters;
  $('batchReset').onclick=()=>{$('changesOnly').checked=false;clearFilters()};

  $('batchSave').onclick=()=>{
    if(!changes.size)return;
    const summary=[];
    for(const status of ['','skip']){
      const n=[...changes.values()].filter(v=>v===status).length;
      if(n)summary.push(n+' 项设为「'+statusLabels[status]+'」');
    }
    if(summary.length&&!confirm(summary.join('，')+'。这些条目会从所有已保存的队伍中移除，确认修改？'))return;
    cancelFill();
    for(const [id,value] of changes)setStatus(kind,id,value);
    saveInventoryChanges();
    dialog.close();
    if(fromBoard)renderBoard();
    else{
      renderList();
      $('quantity').textContent+=' · 已修改 '+changes.size+' 项';
    }
  };
  dialog.onclose=()=>{if(!dialog.open)$('batchList').replaceChildren()};
  $('skipMode').onclick=()=>changeMode('skip');
  $('missingMode').onclick=()=>changeMode('');
  $('batch').onclick=()=>openBatch('own');
  $('batchExclude').onclick=()=>openBatch('skip');
  $('editBans').onclick=()=>openBatch('skip',true);
})();
