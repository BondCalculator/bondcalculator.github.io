const solverRules=typeof module!=='undefined'?require('./team-rules.js'):squad;
function rankTeams(a,b){
  return b.score-a.score || a.affinities-b.affinities || b.cost-a.cost;
}
// A group is a conjunction. Alternative groups form a disjunction.
function matches(rule, servant) {
  return !rule.groups.length || rule.groups.some(g => g.every(t => servant.traits.includes(t)));
}
// Conditions are checked against one battle form at a time. Only the upper
// bound may use different forms for different cards.
function formsFor(s){
  if(!s.stages)return [s];
  const fixed=s.stages.find(f=>f.id===s.stageId);
  return fixed?[fixed]:s.stages;
}
function formRate(form,cards,support){
  let score=0;
  for(const card of cards)for(const r of card.rules){
    if(!r.personal && matches(r,form))score+=support?(r.supportRate??r.rate):r.rate;
  }
  return score;
}
function selectStage(s,own,support){
  if(!s.stages)return s;
  let best,score=-Infinity;
  for(const form of formsFor(s)){
    const rate=formRate(form,own,false)+formRate(form,support,true);
    if(rate>score){best=form;score=rate}
  }
  return {...s,traits:best.traits,stage:best,affinities:best.affinities??s.affinities};
}
function optimize(input,search=null) {
  let {servants,cards,budget,full,support,story=false,locks=[],cardLocks=[],grandSlot=-1,grandSlots=grandSlot<0?[]:[grandSlot]}=input;
  // A roster may have many Grand servants. Partition by the number fielded,
  // never by subsets of the roster. Only pinned positions are distinguishable.
  const byMember=servants.some(s=>s.grand);
  if(byMember && !input.assignedCrowns){
    const marked=new Set(servants.filter(s=>s.grand).map(s=>s.id));
    const fixed=new Set(locks.filter(Boolean));
    for(const s of servants)if(s.required)fixed.add(s.id);
    const fixedGrand=[...fixed].filter(id=>marked.has(id)).length;
    const min=Math.max(fixedGrand,5-(servants.length-marked.size));
    const max=Math.min(marked.size,5-fixed.size+fixedGrand);
    const seen=new Set(),tiers=new Map();
    let best,error;
    for(let mask=31;mask>=0;mask--){
      const slots=[0,1,2,3,4].filter(i=>mask&(1<<i));
      const count=slots.length;
      if(count<min || count>max)continue;
      if(locks.some((id,i)=>id && slots.includes(i)!==marked.has(id)))continue;
      if(cardLocks.some((row,i)=>row?.[1] && !slots.includes(i)))continue;
      const signature=count+':'+slots.filter(i=>cardLocks[i]?.[0]).join(',');
      if(seen.has(signature))continue;
      seen.add(signature);
      const need=count-fixedGrand,rest=5-fixed.size-need;
      const pool=servants.filter(s=>fixed.has(s.id)||(s.grand?need:rest)>0)
        .map(s=>!fixed.has(s.id) && (s.grand?count===marked.size:5-count===servants.length-marked.size)?{...s,required:true}:s);
      const out=optimize({...input,servants:pool,assignedCrowns:true,grandSlots:slots},search);
      for(const tier of out.tiers||[])if(!tiers.has(tier.cost)||tier.score>tiers.get(tier.cost).score)tiers.set(tier.cost,tier);
      if(out.error){error=out.error;continue}
      if(!best||rankTeams(out,best)<0)best=out;
    }
    const all=[];
    for(const t of [...tiers.values()].sort((a,b)=>a.cost-b.cost))if(!all.length||all[all.length-1].score<t.score)all.push(t);
    if(best)return {...best,tiers:all};
    if(all.length)return {error:'当前配置最低需要 '+all[0].cost+' COST',tiers:all};
    return {error:error||'冠位从者与锁定条件不匹配，请检查冠位礼装和必带设置'};
  }
  const fixed=[];
  for(const c of support?.cards || []) fixed.push({...c,borrowed:true});
  if(cardLocks.some((row,i)=>row?.[1] && !grandSlots.includes(i)))
    return {error:'锁定第二张礼装的位置需要可用的冠位从者'};
  const crowns=grandSlots.length;
  const capacity=5+crowns;
  const lockedIds=new Set(locks.filter(id=>id!=null));
  if(lockedIds.size)servants=servants.map(s=>({...s,required:s.required||lockedIds.has(s.id)}));
  // Equivalent forms have identical bonuses. Prefer the cheaper form unless the
  // other is required. Re-evaluate for every tied-team branch and keep rates aligned.
  const variant=servants.find(s=>s.variantOf);
  const base=variant && servants.find(s=>s.id===variant.variantOf);
  if(base){
    if(base.required && variant.required)return {error:'四星和五星玛修不能同时出战'};
    const omit=servants.indexOf(variant.required?base:variant);
    servants=servants.filter((_,i)=>i!==omit);
  }
  const storyMash=story && servants.find(solverRules.mash);
  const mashMarked=!!storyMash?.bond15;
  // Fixed members go first. Among the optional slots, process donors and
  // finally Mash last, so only the donor count needs an extra DP dimension.
  const locked=servants.filter(s=>s.required);
  const required=locked.length,open=5-required;
  if(required>5) return {error:'必带从者超过五名'};
  const lockedDonors=locked.filter(s=>s.bond15).length;
  const lockedMash=!!storyMash?.required;
  const optionalMash=storyMash&&!lockedMash?storyMash:null;
  const optional=servants.filter(s=>!s.required && s!==optionalMash);
  const donors=optional.filter(s=>s.bond15);
  const earners=optional.filter(s=>!s.bond15);
  servants=locked.concat(open?earners:[],open?donors:[],open&&optionalMash?[optionalMash]:[]);
  const lockedCrowns=locked.filter(s=>s.grand).length;
  const needGrand=byMember?crowns-lockedCrowns:0;
  const normalOpen=open-needGrand;
  const lockedCost=locked.reduce((n,s)=>n+s.cost,0);
  const cheapestSlots=(grand,n)=>servants.slice(required).filter(s=>!!s.grand===grand)
    .map(s=>s.cost).sort((a,b)=>a-b).slice(0,n).reduce((a,b)=>a+b,0);
  const minCost=lockedCost+cheapestSlots(false,normalOpen)+cheapestSlots(true,needGrand);
  if(servants.length<5) return {error:'还需要 '+(5-servants.length)+' 名可用从者'};
  if(full && cards.reduce((n,c)=>n+c.count,0)<capacity) return {error:'带满模式需要 '+capacity+' 张队伍礼装'};
  const pinned=new Set(cardLocks.flat().filter(Boolean));
  const mandatory=cards.filter(c=>c.required || pinned.has(c.key));
  function fits(group,pos){
    const [normal,extra]=cardLocks[pos]||[];
    const keys=(group?.pair||(group?[group]:[])).map(c=>c.key);
    return (!group?.pair || grandSlots.includes(pos)) && (!normal || keys.includes(normal)) && (!extra || keys.includes(extra));
  }
  if(mandatory.length>capacity)return {error:'必带礼装超过当前可用礼装位'};
  // Pool equivalent copies while retaining their inventory identity for reconstruction.
  const pools = new Map();
  for(const card of cards) {
    const key=JSON.stringify([card.cost,card.rules.map(r=>[r.groups,r.personal||false,r.rate,r.points])]);
    if(!pools.has(key)) pools.set(key,[]);
    const pool=pools.get(key);
    for(let i=0;i<card.count-(mandatory.includes(card)?1:0) && pool.length<capacity;i++) pool.push(card);
  }
  const options=[...pools.values()], frontier=new Map();
  // Recommendation only needs the best affordable team. Standalone optimize()
  // still builds the full cost frontier. Keep ties for affinity and COST ranking.
  const canBound=search && cards.every(c=>c.rules.every(r=>!r.personal));
  const rates=new Map();
  const supportBound=canBound?servants.map(s=>Math.max(...formsFor(s).map(f=>formRate(f,fixed,true)))):[];
  if(canBound){
    for(const card of cards){
      rates.set(card,servants.map(s=>Math.max(...formsFor(s).map(f=>formRate(f,[card],false)))));
    }
  }
  // With the larger JP pool, skip whole branches when even allowing each
  // servant to choose its own best remaining cards cannot reach the best score.
  const suffix=[];
  if(canBound && options.length>12){
    const empty=()=>Array.from({length:capacity+1},()=>new Float64Array(servants.length));
    suffix[options.length]=empty();
    for(let p=options.length-1;p>=0;p--){
      const pool=options[p],bonus=rates.get(pool[0]),next=suffix[p+1],best=empty();
      for(let k=1;k<=capacity;k++){
        best[k].set(next[k]);
        for(let n=1;n<=Math.min(k,pool.length);n++){
          for(let i=0;i<servants.length;i++){
            best[k][i]=Math.max(best[k][i],next[k-n][i]+n*bonus[i]);
          }
        }
      }
      suffix[p]=best;
    }
  }
  // Enumerate feasible types of remaining seats once, not per loadout.
  // Only unmarked recipients can earn card bonuses.
  const plans=[];
  const grandDonors=donors.filter(s=>s.grand).length;
  const grandEarners=earners.filter(s=>s.grand).length;
  for(let take=0;take<=(optionalMash && open?1:0);take++){
    for(let k=0;k<=Math.min(donors.length,open-take);k++){
      const count=open-take-k;
      if(count>earners.length)continue;
      const total=lockedDonors+k+(take && mashMarked?1:0);
      for(let g=0;g<=Math.min(k,grandDonors);g++){
        const crowned=needGrand-g-(take && optionalMash.grand?1:0);
        if(k-g>donors.length-grandDonors || crowned<0 || crowned>count ||
           crowned>grandEarners || count-crowned>earners.length-grandEarners)continue;
        plans.push({normal:count-crowned,crowned,mash:take&&!mashMarked,
          bonus:solverRules.bonus(total,lockedMash||take,mashMarked)});
      }
    }
  }
  const fixedRates=values=>locked.reduce((n,s,i)=>n+(s.bond15?0:values[i]),0);
  const lockedSupport=canBound?fixedRates(supportBound):0;
  const lockedRates=new Map();
  if(canBound)for(const [c,values] of rates)lockedRates.set(c,fixedRates(values));
  function competitive(chosen,remaining){
    if(!canBound || search.score===undefined)return true;
    let lockedBound=lockedSupport;
    if(required){
      for(const c of chosen)lockedBound+=lockedRates.get(c);
      if(remaining)lockedBound+=fixedRates(remaining);
    }
    if(!open)return lockedBound+plans[0].bonus>=search.score;
    // Optimistic: a recipient may use a different form for each card.
    const bonus=chosen.map(c=>rates.get(c));
    if(remaining)bonus.push(remaining);
    const regular=[0,0,0,0,0],grand=[0,0,0,0,0];
    for(let i=required;i<required+earners.length;i++){
      let score=supportBound[i];
      for(const values of bonus)score+=values[i];
      const top=servants[i].grand?grand:regular;
      let j=(servants[i].grand?needGrand:normalOpen)-1;
      if(j<0||score<=top[j])continue;
      while(j>0 && top[j-1]<score){top[j]=top[j-1];j--}
      top[j]=score;
    }
    let mashRate=0;
    if(optionalMash&&!mashMarked){
      const i=servants.length-1;
      mashRate=supportBound[i];
      for(const values of bonus)mashRate+=values[i];
    }
    for(const plan of plans){
      let upper=lockedBound+plan.bonus+(plan.mash?mashRate:0);
      for(let j=0;j<plan.normal;j++)upper+=regular[j];
      for(let j=0;j<plan.crowned;j++)upper+=grand[j];
      if(upper>=search.score)return true;
    }
    return false;
  }
  // Before finding an affordable team retain the cheapest feasible loadout
  // so the error can still report an exact minimum COST.
  let cheapest=Infinity;
  function evaluate(loadout,assignment=null,layout=null) {
    const baseCost=loadout.reduce((n,c)=>n+c.cost,0);
    if(search && baseCost+minCost>budget && (search.score!==undefined || baseCost+minCost>=cheapest))return;
    if(!assignment && !layout && (pinned.size || (byMember || lockedIds.size) && loadout.some(c=>c.rules.some(r=>r.personal)))){
      const independent=!loadout.some(c=>c.rules.some(r=>r.personal));
      let found=false;
      function place(slots,used){
        if(independent && found)return;
        if(slots.length===5){
          if(used.size===loadout.length){found=true;evaluate(loadout,independent?null:slots,slots)}
          return;
        }
        if(fits(null,slots.length) && 5-slots.length>loadout.length-used.size)place([...slots,-1],used);
        loadout.forEach((c,i)=>{if(!used.has(i) && fits(c,slots.length))place([...slots,i],new Set([...used,i]))});
      }
      place([],new Set());return;
    }
    const dp=Array.from({length:6},()=>new Map());
    dp[0].set(0,{crowned:0,donors:0,score:0,affinities:0,team:[],mask:0,cost:0});
    // With party-wide cards the locked prefix has exactly one state.
    // Personal effects still need the full positional assignment search.
    const seed=canBound?required:0;
    const prefix=dp[0].get(0);
    for(const candidate of servants) {
      if(search && search.score!==undefined && !candidate.required && baseCost+lockedCost+candidate.cost>budget)continue;
      const s=selectStage(candidate,loadout,fixed);
      const personal=[], contributions=s.bond15?[]:loadout.map((c,index)=>{
        const common={name:c.name,rate:0,points:0},self={name:c.name,rate:0,points:0};
        for(const r of c.rules) if(matches(r,s)) {
          const target=r.personal?self:common;
          target.rate+=r.rate; target.points+=r.points;
        }
        if(self.rate || self.points) personal.push({index,...self});
        return common;
      });
      if(!s.bond15)for(const c of fixed) {
        const contribution={name:c.name+(c.borrowed?'（助战）':'（冠位）'),rate:0,points:0};
        for(const r of c.rules) if(matches(r,s) && !r.personal) {
          contribution.rate+=c.borrowed?(r.supportRate??r.rate):r.rate;
          contribution.points+=r.points;
        }
        contributions.push(contribution);
      }
      const commonScore=contributions.reduce((n,r)=>n+r.rate,0);
      if(seed && candidate.required){
        prefix.team.push({s,extra:null,contributions});
        prefix.score+=commonScore;
        prefix.affinities+=s.affinities||0;
        if(prefix.team.length===seed){
          prefix.cost=lockedCost;
          prefix.donors=lockedDonors;
          prefix.crowned=lockedCrowns;
          if(seed===5)prefix.score+=plans[0].bonus;
          dp[0].clear();
          dp[seed].set(0,prefix);
        }
        continue;
      }
      for(let n=5;n>=seed;n--) {
        const states=dp[n];
        if(n<5) for(const prev of states.values()) {
          const crowned=prev.crowned+(s.grand?1:0);
          if(byMember && (crowned>crowns || n+1-crowned>5-crowns))continue;
          for(const extra of (assignment?assignment.map((index,pos)=>({index,pos,rate:personal.find(p=>p.index===index)?.rate||0})).filter(p=>locks[p.pos]==null?!lockedIds.has(s.id):locks[p.pos]===s.id):[null,...personal])) {
            if(assignment && byMember && !!s.grand!==grandSlots.includes(extra.pos))continue;
            if(assignment && prev.mask & (1<<extra.pos))continue;
            const bit=assignment?1<<extra.pos:extra?1<<extra.index:0;
            if(bit & prev.mask) continue;
            const mask=prev.mask|bit,cost=prev.cost+s.cost;
            const donors=prev.donors+(s.bond15?1:0);
            // Optional Mash comes last. A locked Mash is already in every state.
            const key=((cost*32+mask)*6+(n===4?0:donors))*6+crowned;
            const teamBonus=n===4?solverRules.bonus(donors,lockedMash||candidate===storyMash,mashMarked):0;
            const score=prev.score+commonScore+(extra?.rate||0)+teamBonus;
            const old=dp[n+1].get(key);
            const affinities=prev.affinities+(s.affinities||0);
            if(old && (old.score>score || old.score===score && old.affinities<=affinities))continue;
            dp[n+1].set(key,{crowned,donors,score,affinities,cost,mask,team:[...prev.team,{s,extra,contributions}]});
          }
        }
        if(s.required) states.clear();
      }
    }
    for(const entry of dp[5].values()) {
      const cost=baseCost+entry.cost;
      if(cost<cheapest)cheapest=cost;
      if(search && cost<=budget && (search.score===undefined || entry.score>search.score))search.score=entry.score;
      if(!frontier.has(cost)||rankTeams({...entry,cost},frontier.get(cost))<0)
        frontier.set(cost,{...entry,cost,loadout,assignment,layout});
    }
  }
  function visit(start,chosen) {
    if(chosen.length<capacity && suffix.length && !competitive(chosen,suffix[start][capacity-chosen.length]))return;
    if((!full || chosen.length===capacity) && competitive(chosen)){
      const sorted=[...chosen].sort((a,b)=>b.cost-a.cost);
      const personal=sorted.some(c=>c.rules.some(r=>r.personal));
      const evaluated=new Set();
      function pack(remaining,pairs,groups){
        if(!pairs){
          const loadout=[...groups,...remaining];
          const cost=loadout.reduce((n,c)=>n+c.cost,0);
          if(pinned.size || personal || !evaluated.has(cost))evaluate(loadout);
          evaluated.add(cost);
          return;
        }
        const [first,...rest]=remaining;
        if(rest.length>=2*pairs)pack(rest,pairs,[...groups,first]);
        const costs=new Set();
        for(let i=0;i<rest.length;i++){
          const second=rest[i];
          if(!pinned.size && !personal && costs.has(second.cost))continue;
          costs.add(second.cost);
          const pair=[first,second];
          pack(rest.filter((_,j)=>i!==j),pairs-1,[...groups,{
            pair,cost:first.cost,rules:pair.flatMap(c=>c.rules)
          }]);
        }
      }
      for(let pairs=Math.max(0,sorted.length-5);pairs<=Math.min(crowns,Math.floor(sorted.length/2));pairs++)
        pack(sorted,pairs,[]);

    }
    if(chosen.length===capacity)return;
    for(let i=start;i<options.length;i++) {
      for(let n=1;n<=options[i].length && chosen.length+n<=capacity;n++)
        visit(i+1,[...chosen,...options[i].slice(0,n)]);
    }
  }
  visit(0,mandatory);
  const tiers=[];
  let best;
  for(const cost of [...frontier.keys()].sort((a,b)=>a-b)) {
    const item=frontier.get(cost);
    if(cost<=budget && (!best || rankTeams(item,best)<0))best=item;
    if(tiers.length && tiers.at(-1).score>=item.score) continue;
    tiers.push({cost,score:item.score});

  }
  if(!tiers.length)return {error:'礼装锁定条件无法同时满足'};
  if(!best) return {error:'当前配置最低需要 '+tiers[0].cost+' COST',tiers};
  const free=best.loadout.map((_,i)=>i).filter(i=>!(best.mask & (1<<i)));
  const members=best.team.map(row=>row.s);
  const team=best.team.map(({s,extra,contributions})=>{
    const index=extra?.index??free.shift();
    const parts=contributions.map((r,i)=>{
      const value={...r};
      if(i===index) for(const rule of best.loadout[i].rules)
        if(rule.personal && matches(rule,s)){value.rate+=rule.rate;value.points+=rule.points;}
      return value;
    }).filter(r=>r.rate||r.points);
    parts.push(...solverRules.parts(s,members,story));
    const card=best.loadout[index];
    return {s,cards:card?.pair||(card?[card]:[]),grand:!!card?.pair,parts,rate:parts.reduce((n,r)=>n+r.rate,0)};
  });
  if(best.assignment){
    const positioned=[];
    best.team.forEach(({extra},i)=>{positioned[extra.pos]=team[i]});
    team.splice(0,5,...positioned);
    team.forEach((r,i)=>r.grand=grandSlots.includes(i));
  }else{
  const ordered=[];
  for(const pos of grandSlots){
    const paired=team.findIndex(row=>row.grand);
    ordered[pos]=team.splice(paired>=0?paired:0,1)[0];
    ordered[pos].grand=true;
  }
  for(let i=0;i<5;i++)if(!ordered[i])ordered[i]=team.shift();
  team.push(...ordered);
  // Pair the selected servants with compatible equipment groups before
  // restoring locks. Locks can then only swap two servants of the same kind.
  if(byMember){
    for(const pos of grandSlots){
      if(team[pos].s.grand)continue;
      const other=team.findIndex(row=>!row.grand && row.s.grand);
      for(const key of ['s','parts','rate'])[team[pos][key],team[other][key]]=[team[other][key],team[pos][key]];
    }
  }
  // For party-wide effects, moving servants between equipped slots preserves their scores.
  for(const [pos,id] of locks.entries()){
    if(id==null)continue;
    const other=team.findIndex(row=>row.s.id===id);
    for(const key of ['s','parts','rate'])[team[pos][key],team[other][key]]=[team[other][key],team[pos][key]];
  }
  }
  if(best.layout)best.layout.forEach((idx,pos)=>{
    const group=best.loadout[idx];
    const equipped=[...(group?.pair||(group?[group]:[]))];
    const [normal,extra]=cardLocks[pos]||[];
    if((normal && equipped[0]?.key!==normal)||(extra && equipped[0]?.key===extra))equipped.reverse();
    if(extra && equipped.length===1)equipped.unshift(null);
    team[pos].cards=equipped;
    team[pos].grand=grandSlots.includes(pos);
  });
  if(support) team.push({s:support.s,cards:support.cards,support:true,grand:support.grand,parts:[],rate:0});
  return {score:best.score,affinities:best.affinities,cost:best.cost,team,tiers};
}
function recommendSupport(input,fast){
  const {candidates,grand}=input.support;
  // A support can dominate another only if it does so for every possible form.
  const forms=input.servants.flatMap(formsFor);
  const scored=candidates.map(card=>({card,rates:forms.map(f=>formRate(f,[card],true))}));
  const choices=[];
  for(let i=0;i<scored.length;i++){
    const first=scored[i];
    if(grand && scored.length>1){
      for(const second of scored.slice(i+1))choices.push({
        cards:[first.card,second.card],rates:first.rates.map((rate,j)=>rate+second.rates[j])});
    }else choices.push({cards:[first.card],rates:first.rates});
  }
  if(!choices.length)choices.push({cards:[],rates:[]});
  // A combination dominated for every eligible servant cannot improve the result.
  const frontier=[];
  const dominates=(a,b)=>a.rates.every((v,i)=>v>=b.rates[i]);
  for(const choice of choices){
    const locks=input.support.locks||[];
    if(locks.some(key=>key && !choice.cards.some(c=>c.key===key)))continue;
    if((locks[0] && choice.cards[0]?.key!==locks[0])||(locks[1] && choice.cards[0]?.key===locks[1]))choice.cards.reverse();
    if(frontier.some(existing=>dominates(existing,choice)))continue;
    for(let i=frontier.length-1;i>=0;i--)if(dominates(choice,frontier[i]))frontier.splice(i,1);
    frontier.push(choice);
  }
  let best;
  for(const choice of frontier){
    const result=optimize({...input,support:{s:{},cards:choice.cards,grand}},
      fast?{score:best?.score}:null);
    // A prior feasible solution may have pruned every loadout for this support.
    if(result.error && best)continue;
    if(result.error)return result;
    if(!best || rankTeams(result,best)<0)best=result;
  }
  // Restore reusable placeholder keys without changing the next search branch.
  if(best)for(const row of best.team){
    row.cards=row.cards.map(card=>card?.slotKey?{...card,key:card.slotKey}:card);
  }
  return best||{error:'助战锁定礼装无法同时装备'};
}
if(typeof module!=='undefined') module.exports={optimize,tiedTeams,selectStage};

// Partition by the first optional member omitted from the previous solution.
// Each subtree contains disjoint five-member sets, including multi-member swaps.
function* tiedTeams(input,fast=false){
  const queue=[];
  const required=new Set(input.servants.filter(s=>s.required).map(s=>s.id));
  for(const id of input.locks||[])if(id!=null)required.add(id);
  const first=recommendSupport(input,fast);
  yield first;
  if(first.error)return;
  let node={result:first,required,excluded:new Set()};
  while(node){
    const prefix=new Set(node.required);
    for(const row of node.result.team.slice(0,5)){
      const id=row.s.id;
      if(prefix.has(id))continue;
      const excluded=new Set([...node.excluded,id]);
      const servants=input.servants.filter(s=>!excluded.has(s.id)).map(s=>({...s,required:prefix.has(s.id)}));
      if(servants.length>=5){
        const result=recommendSupport({...input,servants},fast);
        if(result.score===first.score)queue.push({result,required:new Set(prefix),excluded});
      }
      prefix.add(id);
    }
    queue.sort((a,b)=>rankTeams(b.result,a.result));
    node=queue.pop();
    if(node)yield node.result;
  }
}
