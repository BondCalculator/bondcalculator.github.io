// Shared by the editor and optimizer. The support slot is never a recipient.
function squadRules(){
  const key=id=>id===900800100?800100:id;
  const mash=s=>key(s.id)===800100;
  const list=(inv,field)=>Array.isArray(inv[field])?inv[field]:[];
  const marked=(inv,id)=>list(inv,'bond15').includes(key(id));
  const crowned=(inv,id)=>list(inv,'grandIds').includes(key(id));
  function setFlag(inv,id,on,field){
    if(!id)return;
    const ids=new Set(list(inv,field));
    if(on)ids.add(key(id));else ids.delete(key(id));
    inv[field]=[...ids];
  }
  const setMarked=(inv,id,on)=>setFlag(inv,id,on,'bond15');
  const setCrown=(inv,id,on)=>setFlag(inv,id,on,'grandIds');
  function syncSlot(inv,slot){
    slot.grand=!!slot.id && crowned(inv,slot.id);
    if(!slot.grand){slot.extra=null;slot.extraLocked=false}
  }
  function equippedTeams(teams,id){
    return Object.values(teams).filter(t=>(t.board||[]).slice(0,5)
      .some(s=>key(s.id)===key(id)&&s.extra)).length;
  }
  // Merge legacy marks once. Slot flags are derived after migration and
  // must never restore a mark explicitly removed in another team.
  function merge(inv,t){
    for(const id of list(t,'bond15'))setMarked(inv,id,true);
    for(const slot of (t.board||[]).slice(0,5))if(slot.grand)setCrown(inv,slot.id,true);
    delete t.bond15;
  }
  function migrate(inv,teams,people){
    for(const t of Object.values(teams)){
      if(inv.memberFlagsVersion!==1)merge(inv,t);
      delete t.bond15;
    }
    for(const field of ['grandIds','bond15']){
      inv[field]=[...new Set(list(inv,field).filter(id=>people.has(id)).map(key))];
    }
    inv.memberFlagsVersion=1;
    for(const t of Object.values(teams))for(const slot of (t.board||[]).slice(0,5))syncSlot(inv,slot);
  }
  function parts(s,members,story){
    if(s.bond15)return [];
    const result=[];
    const count=members.filter(m=>m.bond15).length;
    if(story && !mash(s) && members.some(mash))result.push({name:'主线 · 玛修',rate:20,points:0});
    if(count)result.push({name:'15 绊队友 × '+count,rate:25*count,points:0});
    return result;
  }
  // For a five-member party with k donors, only 5-k members can gain bond.
  // Mash contributes to everyone eligible except herself.
  function bonus(k,mashPresent,mashMarked){
    const recipients=5-k;
    return 25*k*recipients+(mashPresent?20*(recipients-(mashMarked?0:1)):0);
  }
  return {key,mash,marked,setMarked,crowned,setCrown,syncSlot,equippedTeams,merge,migrate,parts,bonus};
}
const squad=squadRules();
if(typeof module!=='undefined')module.exports=squad;
