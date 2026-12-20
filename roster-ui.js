(()=>{
  const dialog=$('rosterDialog'),file=$('rosterFile'),message=$('rosterMessage');
  const names=new Map(catalog.servants.map(s=>[s.id,s]));
  let roster,request=0;
  function reset(){
    request++;
    roster=null;
    file.value='';
    message.textContent='';
    $('rosterRows').replaceChildren();
    $('rosterPreview').hidden=true;
    $('rosterMode').value='sync';
  }
  function open(){
    $('archives').close();
    reset();
    $('rosterTitle').textContent=regionLabel+' · 导入抓包';
    dialog.showModal();
  }
  function plan(){
    return rosterImport.plan(roster,catalog,inventory,library,$('rosterMode').value==='merge');
  }
  function preview(){
    const {added,removed,slots}=plan();
    $('rosterChanges').textContent='新增持有 '+added+' 骑，改为未持有 '+removed+' 骑。'+
      (slots?'将清空现有队伍中的 '+slots+' 个队员位置及其装备。':'现有队伍不变。');
    $('rosterChanges').classList.toggle('impact',!!(slots||removed));
  }
  $('rosterOpen').onclick=$('rosterArchive').onclick=open;
  dialog.addEventListener('close',reset);
  $('rosterChoose').onclick=()=>file.click();
  $('rosterMode').onchange=preview;
  file.onchange=async()=>{
    const selected=file.files[0];
    if(!selected)return;
    reset();
    const current=request;
    if(selected.size>32*1024*1024){message.textContent='文件超过 32 MB，请选择精简的名单文件。';return}
    message.textContent='正在本机读取…';
    try{
      const input=await selected.text();
      if(current!==request)return;
      roster=rosterImport.fromCapture(input,catalog);
    }catch(error){
      if(current===request)message.textContent=error instanceof TypeError || error.name==='NotReadableError'?'文件不可用，请选择完整响应或名单。':error.message;
      return;
    }
    const rows=roster.records.sort((a,b)=>b.rank-a.rank || b.points-a.points);
    message.textContent=regionLabel+' · 持有 '+rows.length+' 骑，羁绊 10 及以上 '+rows.filter(r=>r.rank>=10).length+' 骑';
    $('rosterRows').replaceChildren(...rows.map(row=>{
      const item=document.createElement('div'),name=document.createElement('span'),info=document.createElement('span');
      const s=names.get(row.id);
      name.textContent='No.'+s.no+' '+s.name;
      info.textContent=rosterImport.label(row);
      item.append(name,info);
      return item;
    }));
    $('rosterRows').scrollTop=0;
    $('rosterPreview').hidden=false;
    preview();
  };
  function commit(change,errorTarget){
    const nextLibrary=JSON.parse(JSON.stringify(library));
    for(const team of Object.values(nextLibrary.teams)){
      for(const slot of (team.board||[]).slice(0,5)){
        if(slot.id && change.inventory.servants[slot.id]!=='use'){
          Object.assign(slot,emptySlot(),{grand:slot.grand,normalLocked:false,extraLocked:false});
        }
      }
    }
    try{
      const previous=localStorage.getItem(storageKey);
      localStorage.setItem(storageKey,JSON.stringify(change.inventory));
      try{localStorage.setItem(teamKey,JSON.stringify(nextLibrary))}
      catch(error){
        if(previous===null)localStorage.removeItem(storageKey);
        else localStorage.setItem(storageKey,previous);
        throw error;
      }
    }catch{
      errorTarget.textContent='本机保存失败，请检查浏览器存储空间后重试。';
      return;
    }
    cancelFill();
    Object.assign(inventory,change.inventory);
    for(const [id,team] of Object.entries(nextLibrary.teams)){
      if(!team.board)continue;
      library.teams[id].board=boards[id]=team.board;
    }
    board=boards[library.active];
    return true;
  }
  const bondDialog=$('bondDialog');
  const settings=()=>({full:$('filterFull').checked,between:$('filterBetween').checked});
  function previewFilter(){
    const {between,full,eligible,excluded,kept,unknown}=recommendationPlan(settings()).counts;
    $('betweenCount').textContent=between+' 骑';
    $('fullCount').textContent=full+' 骑';
    $('bondSummary').textContent='推荐可用 '+eligible+' 骑 · 排除 '+excluded+' 骑'+(kept?' · 必带保留 '+kept+' 骑':'');
    $('bondHint').textContent=!Object.keys(inventory.bonds||{}).length?'尚无羁绊记录。导入抓包后，筛选会自动生效。':
      unknown?unknown+' 骑缺少上限记录，暂时保留。重新导入抓包可更新。':'';
    $('bondHint').hidden=!$('bondHint').textContent;
  }
  $('bondFilter').onclick=()=>{
    const saved=rosterImport.filterSettings(inventory.bondFilter);
    $('filterFull').checked=saved.full;
    $('filterBetween').checked=saved.between;
    previewFilter();
    bondDialog.showModal();
  };
  bondDialog.onchange=previewFilter;
  $('bondConfirm').onclick=()=>{
    const bondFilter=settings();
    try{localStorage.setItem(storageKey,JSON.stringify({...inventory,bondFilter}))}
    catch{
      $('bondHint').hidden=false;
      $('bondHint').textContent='本机保存失败，请检查可用空间后重试。';
      return;
    }
    inventory.bondFilter=bondFilter;
    cancelFill();
    bondDialog.close();
    renderList();
  };
  $('rosterConfirm').onclick=()=>{
    if(!roster)return;
    const change=plan();
    if(!commit(change,message))return;
    dialog.close();
    $('kind').value='servants';
    modes();
    $('show').value='持有';
    view(true);
    $('quantity').textContent='已导入 '+change.count+' 骑 · '+$('quantity').textContent;
  };
})();
