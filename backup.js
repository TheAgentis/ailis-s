const AilisBackup=(()=>{
  const keys={saved:'inkflow_saved',history:'inkflow_history',positions:'inkflow_pos',links:'inkflow_links',statuses:'ailis_reading_status',preferences:'ailis_release_preferences',collections:'ailis_collections',completion:'ailis_completion'};
  const denied=new Set(['__proto__','prototype','constructor']),undoKey='ailis_import_undo';
  const id=value=>typeof value==='string'&&/^(md|kt|pl):[a-zA-Z0-9:/._-]+$/.test(value)&&value.length<1500;
  function object(value){if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Invalid backup object.');return value;}
  function entries(value){const rows=Object.entries(object(value));if(rows.length>20000||rows.some(([key])=>denied.has(key)||key.length>2000))throw new Error('Invalid backup keys.');return rows;}
  function text(value){if(typeof value!=='string'||value.length>1000)throw new Error('Invalid title text.');return value;}
  function cover(value){if(!value)return '';if(typeof value!=='string'||value.length>4000||!/^https:\/\//.test(value))throw new Error('Invalid cover URL.');return value;}
  function time(value){if(value==null)return 0;if(!Number.isFinite(value)||value<0)throw new Error('Invalid timestamp.');return value;}
  function validate(data){
    object(data);if(data.version!==1)throw new Error('Unsupported backup version.');
    const out={version:1};
    for(const field of ['saved','history']){
      const rows=data[field]===undefined?[]:data[field];if(!Array.isArray(rows)||rows.length>10000)throw new Error('Invalid '+field+' list.');
      out[field]=rows.map(row=>{
        object(row);entries(row);
        if(field==='saved'){if(!id(row.id))throw new Error('Invalid title ID.');return{id:row.id,title:text(row.title),cover:cover(row.cover),lang:['ja','ko','zh','zh-hk'].includes(row.lang)?row.lang:'',at:time(row.at)};}
        if(!id(row.mangaId)||typeof row.chId!=='string'||!/^[a-zA-Z0-9:/._-]+$/.test(row.chId)||row.chId.length>1500)throw new Error('Invalid chapter ID.');
        if(row.completed!=null&&typeof row.completed!=='boolean')throw new Error('Invalid completion state.');
        return{mangaId:row.mangaId,mangaTitle:text(row.mangaTitle||''),mangaCover:cover(row.mangaCover),chId:row.chId,chNum:row.chNum==null?null:String(row.chNum).slice(0,80),chapterKey:typeof row.chapterKey==='string'?row.chapterKey.slice(0,2000):null,completed:row.completed===true,time:time(row.time)};
      });
    }
    for(const field of ['positions','links','statuses','preferences','collections','completion']){
      const map=Object.create(null);
      for(const [key,value] of entries(data[field]===undefined?{}:data[field])){
        if(field==='positions'){if(!Number.isInteger(value)||value<0||value>100000)throw new Error('Invalid reading position.');map[key]=value;continue;}
        if(field==='completion'){object(value);if(!id(key.split('|')[0])||!key.includes('|')||typeof value.completed!=='boolean')throw new Error('Invalid completion record.');map[key]={completed:value.completed,at:time(value.at)};continue;}
        if(!id(key))throw new Error('Invalid library ID.');
        if(field==='links'){if(!Array.isArray(value)||value.length>20||value.some(v=>!id(v)))throw new Error('Invalid source links.');map[key]=[...new Set(value)];}
        if(field==='statuses'){if(!['planned','reading','completed'].includes(value))throw new Error('Invalid reading status.');map[key]=value;}
        if(field==='collections'){if(!Array.isArray(value)||value.length>10||value.some(v=>typeof v!=='string'||v.length>40))throw new Error('Invalid collections.');map[key]=[...new Set(value)];}
        if(field==='preferences'){const row=typeof value==='string'?{src:value}:object(value);if(!['md','kt','pl'].includes(row.src))throw new Error('Invalid release preference.');map[key]={src:row.src,group:String(row.group||'').slice(0,500)};}
      }out[field]=map;
    }return out;
  }
  function parse(value){if(typeof value!=='string'||value.length>2*1048576)throw new Error('Backup must be smaller than 2 MB.');return validate(JSON.parse(value,(key,value)=>{if(denied.has(key))throw new Error('Unsafe backup key.');return value;}));}
  function read(key,fallback){try{return JSON.parse(localStorage.getItem(key)||JSON.stringify(fallback));}catch{return fallback;}}
  function merged(data){
    const result={};
    for(const [field,key] of Object.entries(keys)){
      const array=field==='saved'||field==='history',current=read(key,array?[]:{});
      if(array){const identity=row=>field==='saved'?row.id:row.mangaId+'|'+row.chId,rows=new Map(current.map(row=>[identity(row),row]));for(const row of data[field])if(!rows.has(identity(row)))rows.set(identity(row),row);result[key]=[...rows.values()];if(field==='history')result[key]=result[key].sort((a,b)=>(b.time||0)-(a.time||0)).slice(0,300);}
      else result[key]=Object.assign(Object.create(null),data[field],current);
    }return result;
  }
  function notify(values){try{if(typeof AilisSync!=='undefined')for(const [key,value] of Object.entries(values))AilisSync.capture(key,value);}catch{if(typeof toast==='function')toast('Library saved; sync tracking storage is full.','err');}}
  function apply(input){
    const data=validate(input),values=merged(data),before={};for(const key of Object.values(keys))before[key]=localStorage.getItem(key);
    localStorage.setItem(undoKey,JSON.stringify({before,after:values}));
    try{for(const [key,value] of Object.entries(values))localStorage.setItem(key,JSON.stringify(value));}
    catch(error){for(const [key,value] of Object.entries(before))value===null?localStorage.removeItem(key):localStorage.setItem(key,value);throw error;}
    notify(values);
  }
  function undo(){
    const snapshot=read(undoKey,null);if(!snapshot?.before||!snapshot?.after)throw new Error('No compatible import to undo.');
    const values={};
    for(const key of Object.values(keys)){
      const array=key===keys.saved||key===keys.history,fallback=array?[]:{};
      const before=snapshot.before[key]===null?fallback:JSON.parse(snapshot.before[key]),after=snapshot.after[key]||fallback,current=read(key,fallback);
      const identity=row=>key===keys.saved?row.id:row.mangaId+'|'+row.chId;
      const map=value=>array?new Map(value.map(row=>[identity(row),row])):new Map(Object.entries(value));
      const old=map(before),imported=map(after),next=map(current);
      for(const id of new Set([...old.keys(),...imported.keys()]))if(JSON.stringify(old.get(id))!==JSON.stringify(imported.get(id))&&JSON.stringify(next.get(id))===JSON.stringify(imported.get(id))){if(old.has(id))next.set(id,old.get(id));else next.delete(id);}
      values[key]=array?[...next.values()]:Object.fromEntries(next);
    }
    const current={};for(const key of Object.values(keys))current[key]=localStorage.getItem(key);
    try{for(const [key,value] of Object.entries(values))localStorage.setItem(key,JSON.stringify(value));}
    catch(error){for(const [key,value] of Object.entries(current))value===null?localStorage.removeItem(key):localStorage.setItem(key,value);throw error;}
    localStorage.removeItem(undoKey);notify(values);
  }
  function preview(data){
    const modal=document.createElement('div');modal.className='modal open';const box=document.createElement('div');box.className='modal-box';modal.append(box);
    const title=document.createElement('h2');title.textContent='Import preview';box.append(title);
    const savedIds=new Set(read(keys.saved,[]).map(row=>row.id));
    const summary=document.createElement('p');summary.textContent=data.saved.filter(row=>!savedIds.has(row.id)).length+' new saved titles · '+data.history.length+' history entries. Existing entries stay.';box.append(summary);
    for(const [label,action] of [['Merge backup',()=>{apply(data);modal.remove();renderLibrary();toast('Backup merged. Undo is available.');}],['Cancel',()=>modal.remove()]]){const button=document.createElement('button');button.className='btn';button.textContent=label;button.onclick=()=>{try{action();}catch(error){toast(error.message,'err');}};box.append(button);}
    document.body.append(modal);
  }
  return{validate,parse,apply,undo,preview,canUndo:()=>Boolean(localStorage.getItem(undoKey))};
})();
