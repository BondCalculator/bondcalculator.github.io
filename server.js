const startupURL=new URL(location.href);
const sharedLineup=new URLSearchParams(startupURL.hash.slice(1)).get('lineup')??startupURL.searchParams.get('lineup');
const requestedRegion=startupURL.searchParams.get('server');
function readLocal(key){
  try{return JSON.parse(localStorage.getItem(key))}catch{return null}
}
const region=sharedLineup!==null?regions.lineup(sharedLineup,requestedRegion):
  (requestedRegion||readLocal('fgo-bond.region'))==='JP'?'JP':'CN';
const regionLabel=regions.label(region);
if(region==='JP')globalThis.catalog=jpCatalog;
const storageKey='fgo-bond.inventory.v2.'+region;
const teamKey='fgo-bond.teams.v2.'+region;
const initialSave=(()=>{
  const inventory=readLocal(storageKey),library=readLocal(teamKey);
  if(inventory||library)return {inventory,library};
  const oldLibrary=readLocal('fgo-bond.teams.v1');
  const oldInventory=readLocal('fgo-bond.inventory.v1');
  if(!oldInventory && !oldLibrary || (region==='JP'&&!regions.hasLord(oldLibrary)))return {};
  if(!oldInventory)return {library:oldLibrary};
  return regions.migrate({inventory:oldInventory,library:oldLibrary||{teams:{}}},catalog);
})();
try{localStorage.setItem('fgo-bond.region',JSON.stringify(region))}catch{}
for(const button of document.querySelectorAll('[data-region]')){
  const selected=button.dataset.region===region;
  button.setAttribute('aria-pressed',String(selected));
  button.onclick=()=>{
    if(selected)return;
    const url=new URL(location.href);
    url.searchParams.set('server',button.dataset.region);
    url.hash=document.getElementById('inventory').hidden?'':'stock';
    location.replace(url.href);
  };
}
document.title=regionLabel+' · '+document.title;
document.getElementById('fileTitle').textContent=regionLabel+'存档管理';
