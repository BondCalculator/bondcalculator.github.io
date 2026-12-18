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
  matches(item,query){
    return !query || item.name.toLowerCase().includes(query) || String(item.no)===query ||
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
  migrate(inventory){
    // An absent ID means "not owned". Only inherit it once, including across backups.
    if(inventory.mashFormsVersion===1)return;
    const states=inventory.servants;
    if(states[this.base] && !states[this.five])states[this.five]=states[this.base];
    inventory.mashFormsVersion=1;
  }
};
if(typeof module!=='undefined')module.exports=mashForms;
