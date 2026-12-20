// Synthetic IDs stay out of the two public catalogs and the player's inventory.
const blankCards=(()=>{
  const cards=[5,9,12].map((cost,i)=>{
    const rarity=i+3,id=990000000+rarity;
    return {id,key:id+'-1',name:rarity+'★ 空白礼装',rarity,cost,rules:[],blank:true};
  });
  const byKey=new Map(cards.map(c=>[c.key,c]));
  const byId=new Map(cards.map(c=>[c.id,c]));
  function choices(query,stars){
    return cards.filter(c=>(!stars||c.rarity===Number(stars)) &&
      (c.name+' '+['三星','四星','五星'][c.rarity-3]+' 非羁绊 占位').includes(query.trim()));
  }
  // A placeholder represents any CE of this rarity. Only explicitly locked
  // copies enter the solver. Each copy needs its own key for slot assignment.
  function prepare(input){
    const owned=[...input.cards],borrowed=[...input.support.candidates];
    function addCopies(keys,pool){
      return keys.map(key=>{
        const blank=byKey.get(key);
        if(!blank)return key;
        const unique=key+'@'+pool.length;
        pool.push({...blank,key:unique,slotKey:key,count:1});
        return unique;
      });
    }
    const cardLocks=input.cardLocks.map(keys=>addCopies(keys,owned));
    const locks=addCopies(input.support.locks,borrowed);
    return {...input,cards:owned,cardLocks,support:{...input.support,candidates:borrowed,locks}};
  }
  return {cards,byKey,byId,choices,prepare};
})();
if(typeof module!=='undefined')module.exports=blankCards;
