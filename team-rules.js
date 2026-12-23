// Shared by the editor and optimizer. The support slot is never a recipient.
function squadRules(){
  const key=id=>id===900800100?800100:id;
  const mash=s=>key(s.id)===800100;
  const marked=(t,id)=>Array.isArray(t.bond15)&&t.bond15.includes(key(id));
  function setMarked(t,id,on){
    if(!id)return;
    const ids=new Set(Array.isArray(t.bond15)?t.bond15:[]);
    if(on)ids.add(key(id));else ids.delete(key(id));
    t.bond15=[...ids];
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
  return {key,mash,marked,setMarked,parts,bonus};
}
const squad=squadRules();
if(typeof module!=='undefined')module.exports=squad;
