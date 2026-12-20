$('backup').onclick=()=>{
  const data={format:'fgo-bond-1',region,inventory,library};
  const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=url;link.download='羁绊工坊-'+regionLabel+'存档.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('restore').onclick=()=>$('saveFile').click();
$('saveFile').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  e.target.value='';
  try{
    if(file.size>1024*1024)throw Error();
    const data=JSON.parse(await file.text());
    if(data.format!=='fgo-bond-1'||!data.inventory?.servants||!data.inventory.equipment||
        !Object.hasOwn(data.library?.teams||{},data.library?.active))throw Error();
    for(const [id,team] of Object.entries(data.library.teams)){
      if(!/^[a-zA-Z0-9_-]+$/.test(id)||id in Object.prototype)throw Error();
      if(Array.isArray(team.board) && team.board.every(Boolean) && mashForms.conflict(team.board)){
        alert('无法导入，同一队伍中不能同时编入四星和五星玛修。');return;
      }
      if(typeof team.name!=='string'||(team.board && (!Array.isArray(team.board)||team.board.length!==6||
          team.board.some(slot=>!slot||typeof slot!=='object'))))throw Error();
    }
    if(data.region && data.region!==region){
      alert('存档与当前服务器不一致，请先切换到对应服务器再导入。');return;
    }
    if(!data.region && region==='CN' && regions.hasLord(data.library)){
      alert('此旧存档包含领主洛格雷斯，请先切换到日服导入，以保留完整阵容。');return;
    }
    regions.migrate(data,catalog);
    if(data.inventory.bonds)data.inventory.bonds=rosterImport.cleanBonds(data.inventory.bonds,catalog.servants);
    // The mini program exports numeric COST, including deliberate values of 17.
    const teams=Object.values(data.library.teams);
    if(teams.every(t=>typeof t.budget==='number'))data.library.budgetVersion=1;
    if(!confirm('将导入 '+teams.length+' 支队伍，替换'+regionLabel+'图鉴和全部队伍。确认恢复？'))return;
    localStorage.setItem(storageKey,JSON.stringify(data.inventory));
    localStorage.setItem(teamKey,JSON.stringify(data.library));
    location.reload();
  }catch{alert('导入失败，请选择羁绊工坊导出的 JSON 存档。')}
};
