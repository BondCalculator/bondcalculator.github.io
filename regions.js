// A legacy save was mostly CN but could include JP-only Lord Logres.
const regions={
  label:region=>region==='JP'?'日服':'国服',
  lineup(value,region){
    if(region==='JP'||region==='CN')return region;
    return /(^|_)106500\./.test(value)?'JP':'CN';
  },
  hasLord(library){
    return Object.values(library?.teams||{}).some(t=>t.board?.some(s=>s.id===106500));
  },
  // Called only on a copy of an untagged save. Keep the original storage intact.
  migrate(save,db){
    if(!save || save.region)return save;
    const {inventory,library}=save;
    const allowed=new Set(db.servants.map(s=>s.id));
    allowed.add(900800100);
    const allServants=db.servants.every(s=>s.no>=459 || s.id===900800100 || inventory.servants[s.id]);
    const allCards=db.equipment.every(c=>c.no>2509 || inventory.equipment[c.id]);
    if(allServants)for(const s of db.servants)if(s.no>461)inventory.servants[s.id]='use';
    if(allCards)for(const c of db.equipment)if(c.no>2509)inventory.equipment[c.id]={status:'use'};
    for(const id of Object.keys(inventory.servants))if(!allowed.has(+id))delete inventory.servants[id];
    for(const team of Object.values(library.teams)){
      if(team.board)team.board=team.board.map(slot=>slot.id&&!allowed.has(slot.id)?{id:null,grand:!!slot.grand}:slot);
    }
    return {...save,region:db.region};
  }
};
if(typeof module!=='undefined')module.exports=regions;
