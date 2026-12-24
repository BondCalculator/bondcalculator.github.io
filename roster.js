// Only public servant IDs and validated bond numbers cross the import boundary.
const rosterImport=(()=>{
  const format='fgo-bond-roster-1';
  function integer(value,max=Number.MAX_SAFE_INTEGER){
    if(typeof value==='string' && /^\d+$/.test(value))value=Number(value);
    if(!Number.isSafeInteger(value)||value<0||value>max)throw Error('从者或羁绊数据无效。');
    return value;
  }
  function bond(rank,points,cap,maxRank){
    const record={rank:integer(rank,maxRank),points:integer(points)};
    if(cap!==undefined){
      record.cap=integer(cap,maxRank);
      if(record.cap<record.rank)throw Error('羁绊上限低于当前等级，请检查名单与服务器。');
    }
    return record;
  }
  function fromCapture(text,db){
    let raw;
    try{
      const content=text.trim();
      if(content.startsWith('{'))raw=JSON.parse(content);
      else{
        const binary=atob(decodeURIComponent(content));
        const bytes=new Uint8Array(binary.length);
        for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);
        raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
      }
    }catch{throw Error('无法读取，请检查文件是否完整。')}
    if(raw?.format===format)return validate(raw,db);
    const cache=raw?.cache?.replaced;
    if(!cache || !['userSvt','userSvtStorage','userSvtCollection'].every(k=>Array.isArray(cache[k]))){
      throw Error('需要含主库存、保管室和羁绊记录的完整响应，或已导出的从者名单。');
    }
    const held=new Set();
    for(const rows of [cache.userSvt,cache.userSvtStorage]){
      for(const card of rows){
        const id=integer(card?.svtId);
        // Equipment, EXP and enhancement cards use a separate ID range.
        if(id>0 && id<9000000)held.add(id);
      }
    }
    const records=[];
    for(const entry of cache.userSvtCollection){
      const id=integer(entry?.svtId);
      if(!held.has(id))continue;
      const row={id,rank:entry.friendshipRank,points:entry.friendship};
      // mstSvt.maxFriendshipRank is 5 for Mash, 10 for standard servants.
      if(entry.friendshipExceedCount!=null && Number(row.rank)>=10){
        row.cap=(id===800100?5:10)+integer(entry.friendshipExceedCount);
      }
      records.push(row);
    }
    if(records.length!==held.size)throw Error('库存与羁绊记录不完整，已停止导入。');
    return validate({format,region:db.region,records},db);
  }
  function validate(raw,db){
    if(raw?.format!==format||!Array.isArray(raw.records)||!raw.records.length)throw Error('没有找到可用的从者名单。');
    if(raw.region!==db.region)throw Error('名单与当前服务器不一致，请先切换服务器。');
    const allowed=new Map(db.servants.filter(s=>!s.variantOf).map(s=>[s.id,s.bondGrowth.length])),seen=new Set();
    const records=raw.records.map(row=>{
      const id=integer(row?.id);
      if(!allowed.has(id))throw Error('存在当前图鉴未收录的从者，请检查服务器或更新图鉴。');
      if(seen.has(id))throw Error('从者羁绊记录重复，已停止导入。');
      seen.add(id);
      return {id,...bond(row.rank,row.points,row.cap,allowed.get(id))};
    });
    return {format,region:db.region,records};
  }
  function cleanBonds(saved,servants){
    const result={};
    for(const s of servants){
      const b=saved?.[s.id];
      if(b && !s.variantOf)result[s.id]=bond(b.rank,b.points,b.cap,s.bondGrowth.length);
    }
    return result;
  }
  function plan(roster,db,inventory,library,merge=false){
    const incoming=validate(roster,db).records;
    const bonds=merge?cleanBonds(inventory.bonds,db.servants):{};
    const servants=merge?{...inventory.servants}:{};
    const ids=new Set(incoming.map(r=>r.id));
    for(const {id,...record} of incoming)bonds[id]=record;
    const siblings=new Map(db.servants.filter(s=>s.variantOf).map(s=>[s.variantOf,s.id]));
    let removed=0,added=0;
    for(const s of db.servants){
      const base=s.variantOf||s.id,old=inventory.servants[s.id];
      if(ids.has(base)){
        // Mash shares one bond record. Keep independent opt-outs for the two COST choices.
        const other=s.variantOf||siblings.get(s.id);
        if(!old && other && inventory.servants[other])continue;
        servants[s.id]=old==='skip'?'skip':'use';
      }
      if(!s.variantOf){
        const owned=!!old || !!inventory.servants[siblings.get(s.id)];
        if(ids.has(base)&&!owned)added++;
        if(!merge&&!ids.has(base)&&owned)removed++;
      }
    }
    let slots=0;
    for(const t of Object.values(library.teams)){
      for(const s of (t.board||[]).slice(0,5))if(s.id && servants[s.id]!=='use')slots++;
    }
    return {inventory:{...inventory,bonds,servants},added,removed,slots,count:incoming.length};
  }
  function label(record){
    return record?'羁绊 '+record.rank+'  ·  '+String(record.points).replace(/\B(?=(\d{3})+(?!\d))/g,',')+' 点':'';
  }
  // The UI has three states: original order, high first, low first.
  const sortLabels=['按羁绊排序','羁绊 ↓ 高到低','羁绊 ↑ 低到高'];
  function sortByBond(rows,bonds,order){
    if(!order)return rows;
    const direction=order===1?-1:1;
    return rows.sort((a,b)=>{
      const x=bonds?.[a.variantOf||a.id],y=bonds?.[b.variantOf||b.id];
      if(!x||!y)return Number(!!y)-Number(!!x);
      return direction*(x.rank-y.rank || x.points-y.points) || a.no-b.no;
    });
  }
  function disableReason(s,record){
    if(!record || !s.bondGrowth)return '';
    const {rank,points,cap}=record,table=s.bondGrowth;
    if(!Number.isSafeInteger(points)||!Number.isInteger(rank)||rank<9||rank>table.length)return '';
    if(rank===9)return points>table[8] && points<table[9]?'between':'';
    // At a cap, points stop at this rank's threshold. Unlocking the next
    // rank leaves the same total until the next quest. Check both values.
    if(points!==table[rank-1])return '';
    if(cap===undefined && rank<table.length)return 'unknown';
    return (cap??table.length)===rank?'full':'';
  }
  function filterSettings(value){
    return {full:value?.full!==false,between:value?.between===true};
  }
  // Rows have already passed ownership, manual bans, class and form selection.
  // Recompute on each recommendation so new imports and team locks take effect.
  function filterPlan(rows,bonds,board,settings){
    const rules=filterSettings(settings);
    const required=new Set(board.slice(0,5).filter(slot=>slot.locked).map(slot=>slot.id));
    const counts={full:0,between:0,unknown:0,kept:0};
    const excludedIds=new Set();
    const servants=rows.filter(s=>{
      const reason=disableReason(s,bonds?.[s.variantOf||s.id]);
      if(!reason||s.bond15)return true;
      counts[reason]++;
      if(!rules[reason])return true;
      if(!required.has(s.id)){
        excludedIds.add(s.variantOf||s.id);
        return false;
      }
      counts.kept++;
      return true;
    });
    return {servants,excludedIds,counts:{...counts,eligible:servants.length,excluded:excludedIds.size}};
  }
  // Derive display states without turning a temporary filter into a saved ban.
  // A single usable form takes precedence over skipped or missing forms.
  function participation(rows,states,excludedIds){
    const status=new Map();
    for(const s of rows){
      const key=s.variantOf||s.id,old=status.get(key);
      if(old!=='use')status.set(key,states[s.id]||old||'');
    }
    let missing=0,manual=0,filtered=0;
    for(const [key,value] of status){
      if(!value)missing++;
      else if(value==='skip')manual++;
      else if(excludedIds.has(key)){
        status.set(key,'skip');
        filtered++;
      }
    }
    const inactive=manual+filtered;
    return {status,manual,filtered,inactive,missing,available:status.size-inactive-missing};
  }
  return {participation,format,fromCapture,validate,plan,cleanBonds,label,sortLabels,sortByBond,disableReason,filterSettings,filterPlan};
})();
if(typeof module!=='undefined')module.exports=rosterImport;
