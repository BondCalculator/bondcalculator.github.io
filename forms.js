// The two Mash forms share traits and a party slot, but never inventory state.
const mashForms = {
  base:800100,
  five:900800100, // Local ID, outside the imported servant ID range.
  add(servants){
    const index=servants.findIndex(s=>s.id===this.base);
    if(index<0 || servants.some(s=>s.id===this.five))return;
    const mash=servants[index];
    servants.splice(index+1,0,{...mash,id:this.five,variantOf:this.base,
      name:mash.name+'〔五星〕',rarity:5,cost:16,
      face:'https://static.atlasacademy.io/CN/Faces/f_8001900.png',
      aliases:'五星玛修 圣骑士玛修 玛修圣骑士 paladin'});
  },
  key(id){return id===this.five?this.base:id},
  // Keep independent inventory IDs and old share links, but present one servant.
  combine(rows,preferred=this.base){
    const other=preferred===this.five?this.base:this.five;
    return rows.some(s=>s.id===preferred)?rows.filter(s=>s.id!==other):rows;
  },
  // Normalize only the search input. Manual edits and shared boards retain
  // their actual cost, including when a search fails or is cancelled.
  forRecommendation(pool,board){
    const servants=this.combine(pool);
    const mash=servants.find(s=>this.key(s.id)===this.base);
    const slots=board.slice(0,5).map(slot=>mash && this.key(slot.id)===this.base?
      {...slot,id:mash.id}:slot);
    return {servants,slots,locks:slots.map(slot=>slot.locked?slot.id:null)};
  },
  preferred(team,active){
    const slot=team.board?.find(s=>this.key(s.id)===this.base);
    const id=slot?.id || team.stages?.[this.base] || this.base;
    return active(id)?id:active(this.base)?this.base:active(this.five)?this.five:this.base;
  },
  savedStages(saved,servants,board=[]){
    const stages={};
    if(this.key(saved?.[this.base])===this.base)stages[this.base]=saved[this.base];
    const mash=board.find(s=>this.key(s.id)===this.base);
    if(mash)stages[this.base]=mash.id;
    for(const s of servants){
      if(s.stages?.some(f=>f.id===saved?.[s.id]))stages[s.id]=saved[s.id];
    }
    return stages;
  },
  options(s,stages,selected,active){
    if(!s)return [];
    if(this.key(s.id)===this.base){
      return [{id:this.base,label:'4★ 常规'},{id:this.five,label:'5★ 圣骑士'}]
        .map(f=>({...f,disabled:!active(f.id),chosen:f.id===s.id}));
    }
    if(!s.stages)return [];
    const fixed=s.stages.some(f=>f.id===stages?.[s.id]);
    return [{id:0,label:'自动 · '+(selected?.label||'择优'),chosen:!fixed},
      ...s.stages.map(f=>({id:f.id,label:f.label,chosen:fixed && f.id===stages[s.id]}))];
  },
  setStage(team,s,id,active){
    if(this.key(s.id)===this.base){
      if(this.key(id)!==this.base || !active(id))return false;
      team.stages[this.base]=id;
      for(const slot of team.board)if(this.key(slot.id)===this.base)slot.id=id;
    }else if(id===0)delete team.stages[s.id];
    else if(s.stages?.some(f=>f.id===id))team.stages[s.id]=id;
    else return false;
    return true;
  },
  priority:[504500,604200,500800,501900,2800100],
  priorityRank(id){
    const i=this.priority.indexOf(id);
    return i<0?this.priority.length:i;
  },
  matches(item,query){
    query=query.normalize('NFKC').toLowerCase();
    const nickname=['c呆','杀狐','梅林','孔明','奥博龙'][this.priorityRank(item.id)];
    return !query || nickname===query || item.name.normalize('NFKC').toLowerCase().includes(query) || String(item.no)===query ||
      !!(item.aliases && item.aliases.includes(query)) ||
      (item.id===this.base && '四星玛修'.includes(query));
  },
  blocked(board,index,query){
    return (query==='1' || query && /玛修|圣骑士|paladin/.test(query)) &&
      board.some((s,i)=>i!==index && this.key(s.id)===this.base);
  },
  conflict(board){
    return board.some(s=>s.id===this.base) && board.some(s=>s.id===this.five);
  },
  migrate(inventory,servants=[]){
    // An absent ID means "not owned". Only inherit it once, including across backups.
    if(!inventory.roster459){
      // Continue an all-owned inventory without claiming additions for custom lists.
      if(servants.length && servants.every(s=>s.no===459 || s.no===461 || s.id===this.five || inventory.servants[s.id])){
        for(const s of servants)if((s.no===459||s.no===461)&&!inventory.servants[s.id])inventory.servants[s.id]='use';
      }
      inventory.roster459=true;
    }
    if(inventory.mashFormsVersion===1)return;
    const states=inventory.servants;
    if(states[this.base] && !states[this.five])states[this.five]=states[this.base];
    inventory.mashFormsVersion=1;
  }
};
if(typeof module!=='undefined')module.exports=mashForms;
