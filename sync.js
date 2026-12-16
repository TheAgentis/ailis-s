const AilisSync=(()=>{
  const fields={inkflow_saved:'saved',inkflow_history:'history',inkflow_pos:'position',inkflow_links:'links',ailis_reading_status:'status',ailis_release_preferences:'release',ailis_collections:'collections',ailis_completion:'completion'};
  const stateKey='ailis_sync_records',configKey='ailis_sync_config';
  let client=null,user=null,busy=false,timer=null,automatic=false,epoch=0;
  const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key)||JSON.stringify(fallback));}catch{return fallback;}};
  const write=(key,value)=>localStorage.setItem(key,JSON.stringify(value));
  function capture(key,value,seed=false){
    const prefix=fields[key];if(!prefix)return;
    const before=read(stateKey,{}),state=AilisCore.mergeState({},before),next=new Map();
    if(Array.isArray(value))for(const row of value){const id=prefix==='saved'?row.id:row.mangaId+'|'+row.chId;if(id)next.set(prefix+':'+id,row);}
    else for(const [id,row] of Object.entries(value||{}))next.set(prefix+':'+id,row);
    for(const [id,row] of next){const old=state.entries[id];if(old?.deleted||!old||JSON.stringify(old.value)!==JSON.stringify(row))state.entries[id]={at:seed?Number(row?.time||row?.at||0):Math.max(Date.now(),(old?.at||0)+1),value:row};}
    for(const [id,old] of Object.entries(state.entries))if(id.startsWith(prefix+':')&&!next.has(id)&&!old.deleted)state.entries[id]={at:Math.max(Date.now(),old.at+1),deleted:true};
    write(stateKey,state);
    if(automatic&&user&&JSON.stringify(before)!==JSON.stringify(state)){clearTimeout(timer);timer=setTimeout(()=>sync().catch(showError),1500);}
  }
  function seed(){for(const key of Object.keys(fields))capture(key,read(key,key==='inkflow_saved'||key==='inkflow_history'?[]:{}),true);}
  const validId=id=>typeof id==='string'&&/^(md|kt|pl):[a-zA-Z0-9:/._-]+$/.test(id)&&id.length<1000;
  function safeValue(type,value){
    if(type==='saved'||type==='history'){
      if(!value||!validId(type==='saved'?value.id:value.mangaId))return null;
      if(type==='history'&&(typeof value.chId!=='string'||!/^[a-zA-Z0-9:/._-]+$/.test(value.chId)))return null;
      const copy={...value};for(const key of ['title','mangaTitle'])if(copy[key]!=null)copy[key]=String(copy[key]).slice(0,500);
      for(const key of ['cover','mangaCover'])if(copy[key]&&!/^https:\/\//.test(copy[key]))copy[key]='';
      return copy;
    }
    if(type==='position')return Number.isFinite(value)&&value>=0?Math.floor(value):null;
    if(type==='completion')return value&&typeof value.completed==='boolean'&&Number.isFinite(value.at)?{completed:value.completed,at:value.at}:null;
    if(type==='status')return ['planned','reading','completed'].includes(value)?value:null;
    if(type==='links')return Array.isArray(value)?value.filter(validId):null;
    if(type==='collections')return Array.isArray(value)?value.filter(v=>typeof v==='string').map(v=>v.slice(0,40)).slice(0,10):null;
    if(type==='release')return value&&['md','kt','pl'].includes(value.src)?{src:value.src,group:String(value.group||'').slice(0,500)}:null;
    return null;
  }
  function apply(state){
    const data={};for(const [key,prefix] of Object.entries(fields))data[prefix]=key==='inkflow_saved'||key==='inkflow_history'?[]:Object.create(null);
    for(const [key,record] of Object.entries(state.entries)){
      if(record.deleted)continue;const split=key.indexOf(':'),type=key.slice(0,split),id=key.slice(split+1);if(!Object.hasOwn(data,type)||['__proto__','constructor','prototype'].includes(id))continue;
      const value=safeValue(type,record.value);if(value===null)continue;
      if(Array.isArray(data[type]))data[type].push(value);else data[type][id]=value;
    }
    data.saved.sort((a,b)=>(b.at||0)-(a.at||0));data.history.sort((a,b)=>(b.time||0)-(a.time||0));data.history=data.history.slice(0,300);
    for(const [key,prefix] of Object.entries(fields))write(key,data[prefix]);write(stateKey,state);
  }
  function status(text){const el=document.getElementById('sync-status');if(el)el.textContent=text;}
  function showError(error){status(error?.message||'Sync unavailable');}
  async function connect(url,key){
    let parsed;try{parsed=new URL(url);}catch{throw new Error('Enter a valid HTTPS Supabase project URL.');}
    if(parsed.protocol!=='https:'||!/^([a-z0-9-]+)\.supabase\.co$/.test(parsed.hostname)||parsed.port||parsed.username||parsed.password||parsed.pathname!=='/'||parsed.search||parsed.hash)throw new Error('Use your HTTPS Supabase project URL.');
    if(!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))throw new Error('Use a publishable key, not a secret or service-role key.');
    const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm');
    if(client)await client.auth.signOut({scope:'local'});
    ++epoch;user=null;automatic=false;clearTimeout(timer);
    client=createClient(parsed.origin,key,{auth:{persistSession:false,detectSessionInUrl:false,autoRefreshToken:true}});
    const configuredEpoch=epoch;
    client.auth.onAuthStateChange((_event,session)=>{if(epoch!==configuredEpoch)return;user=session?.user||null;if(!user){automatic=false;clearTimeout(timer);}});
    write(configKey,{url:parsed.origin,key});status('Configured · signed out');
  }
  async function sync(){
    if(busy)return;if(!client||!user)throw new Error('Sign in first.');
    busy=true;const current=epoch,account=user.id;
    try{
      status('Syncing…');seed();
      for(let attempt=0;attempt<4;attempt++){
        const {data:remote,error}=await client.from('library_state').select('revision,payload').eq('user_id',account).maybeSingle();if(error)throw error;
        if(current!==epoch||!user)throw new Error('Signed out');
        const merged=AilisCore.mergeState(read(stateKey,{}),remote?.payload);
        if(JSON.stringify(merged).length>900000)throw new Error('Library exceeds the sync size limit. Export a backup.');
        const revision=(remote?.revision||0)+1;
        const payload={user_id:account,revision,payload:merged,updated_at:new Date().toISOString()};
        const result=remote?await client.from('library_state').update(payload).eq('user_id',account).eq('revision',remote.revision).select('revision'):await client.from('library_state').insert(payload).select('revision');
        if(result.error){if(result.error.code==='23505')continue;throw result.error;}
        if(!result.data?.length)continue;
        if(current!==epoch||!user)throw new Error('Signed out');
        const combined=AilisCore.mergeState(merged,read(stateKey,{}));
        if(JSON.stringify(combined)!==JSON.stringify(merged)){write(stateKey,combined);continue;}
        apply(combined);status('Synced '+new Date().toLocaleTimeString());
        if(typeof renderLibrary==='function'&&document.getElementById('lp')?.style.display!=='none')renderLibrary();return;
      }
      throw new Error('Another device is updating. Try sync again.');
    }finally{busy=false;}
  }
  function open(){
    let modal=document.getElementById('m-sync');if(!modal){modal=document.createElement('div');modal.id='m-sync';modal.className='modal';document.body.append(modal);}
    modal.replaceChildren();modal.classList.add('open');const box=document.createElement('div');box.className='modal-box';modal.append(box);
    const title=document.createElement('h2');title.textContent='Private library sync';box.append(title);
    const config=read(configKey,{}),inputs={};
    for(const [id,label,type,value] of [['url','Project URL','url',config.url||''],['key','Publishable key','text',config.key||''],['email','Email','email',''],['code','Email code','text','']]){
      const field=document.createElement('label');field.style.cssText='display:block;margin:10px 0';field.textContent=label;const input=document.createElement('input');input.type=type;input.className='sel';input.style.width='100%';input.setAttribute('aria-label',label);input.value=value;if(id==='code')input.autocomplete='one-time-code';field.append(input);box.append(field);inputs[id]=input;
    }
    const message=document.createElement('p');message.id='sync-status';message.setAttribute('role','status');message.textContent=user?'Signed in':client?'Configured · signed out':'Not configured';box.append(message);
    const command=(label,fn)=>{const button=document.createElement('button');button.className='btn sm';button.textContent=label;button.style.margin='4px';button.onclick=async()=>{button.disabled=true;try{await fn();}catch(error){showError(error);}finally{button.disabled=false;}};box.append(button);};
    command('Configure',()=>connect(inputs.url.value.trim(),inputs.key.value.trim()));
    command('Send code',async()=>{if(!client)throw new Error('Configure the project first.');const {error}=await client.auth.signInWithOtp({email:inputs.email.value.trim(),options:{shouldCreateUser:false}});if(error)throw error;status('Code requested');});
    command('Sign in',async()=>{if(!client)throw new Error('Configure the project first.');const {data,error}=await client.auth.verifyOtp({email:inputs.email.value.trim(),token:inputs.code.value.trim(),type:'email'});if(error)throw error;user=data.user;inputs.code.value='';status('Signed in');});
    command('Sync now',sync);
    const autoLabel=document.createElement('label'),auto=document.createElement('input');auto.type='checkbox';auto.checked=automatic;auto.onchange=()=>{automatic=auto.checked;if(automatic)sync().catch(showError);else clearTimeout(timer);};autoLabel.append(auto,document.createTextNode(' Automatic sync'));box.append(autoLabel);
    command('Sign out',async()=>{++epoch;automatic=false;auto.checked=false;clearTimeout(timer);user=null;if(client)await client.auth.signOut({scope:'local'});status('Signed out');});
    command('Delete cloud copy',async()=>{if(!user)throw new Error('Sign in first.');if(!confirm('Delete your cloud library copy? Local reading data stays on this device.'))return;automatic=false;auto.checked=false;clearTimeout(timer);const {error}=await client.from('library_state').delete().eq('user_id',user.id);if(error)throw error;status('Cloud copy deleted');});
    command('Close',()=>modal.classList.remove('open'));
  }
  setInterval(()=>{if(automatic&&user&&!document.hidden)sync().catch(showError);},60000);
  return {capture,open,sync};
})();
