/* Completed metadata is committed only after every image is cached. */
const AilisOffline = (() => {
  const key='ailis_downloads_v1',queueKey='ailis_download_queue_v2';
  const read=(name,fallback)=>{try{return JSON.parse(localStorage.getItem(name)||JSON.stringify(fallback));}catch{return fallback;}};
  const list=()=>{const rows=read(key,[]);return Array.isArray(rows)?rows:[];};
  const chapterId=(manga,chapter)=>manga.id+'|'+chapter.src+':'+chapter.rawId;
  const cacheName=id=>'ailis-chapter-'+encodeURIComponent(id);
  const limit=()=>Math.max(25,Math.min(2000,Number(localStorage.getItem('ailis_download_limit'))||300))*1048576;
  let busy=false;
  const storedQueue=read(queueKey,[]);
  const jobs=(Array.isArray(storedQueue)?storedQueue:[]).filter(j=>j?.manga?.id&&j?.chapter?.rawId&&j.id===chapterId(j.manga,j.chapter)&&Array.isArray(j.urls)&&j.urls.length&&j.urls.every(u=>typeof u==='string'&&u.startsWith('https://'))).map(j=>({...j,bytes:Number.isFinite(j.bytes)&&j.bytes>0?j.bytes:0,status:j.status==='failed'?'failed':'paused',progress:()=>{},promise:null}));
  function persist(){
    localStorage.setItem(queueKey,JSON.stringify(jobs.filter(j=>!['complete','cancelled'].includes(j.status)).map(({id,manga,chapter,chapters,urls,status,done,error,bytes})=>({id,manga,chapter,chapters,urls,status,done,error,bytes}))));
  }
  function paused(message){const error=new Error(message||'Download paused');error.code='PAUSED';return error;}
  function promiseFor(job){job.promise=new Promise((resolve,reject)=>{job.resolve=resolve;job.reject=reject;});return job.promise;}
  function save(manga,chapter,chapters,urls,progress=()=>{}){
    const id=chapterId(manga,chapter),existing=jobs.find(j=>j.id===id&&!['complete','cancelled'].includes(j.status));
    if(existing){if(['running','queued'].includes(existing.status))return existing.promise;existing.progress=progress;return resume(id);}
    if(!urls.length||urls.some(u=>typeof u!=='string'||!u.startsWith('https://')))return Promise.reject(new Error('Load the online chapter first.'));
    const job={id,manga,chapter,chapters,urls,progress,status:'queued',done:0,error:''};jobs.push(job);
    try{persist();}catch{jobs.pop();return Promise.reject(new Error('Browser storage is full. The download queue could not be saved.'));}
    const promise=promiseFor(job);drain();return promise;
  }
  async function drain(){
    if(busy)return;busy=true;
    try{for(const job of jobs){
      if(job.status!=='queued')continue;job.status='running';
      try{persist();await download(job);job.status='complete';job.error='';persist();job.resolve();}
      catch(error){
        job.status=job.cancelRequested?'cancelled':job.pauseRequested?'paused':'failed';job.error=error.message;
        try{persist();}catch{}job.reject(error);
      }
    }}finally{busy=false;}
  }
  function resume(id){
    const job=jobs.find(j=>j.id===id&&['paused','failed'].includes(j.status));
    if(!job)return Promise.reject(new Error('No resumable download.'));
    const previous=job.status;job.status='queued';job.pauseRequested=false;job.cancelRequested=false;job.error='';
    try{persist();}catch{job.status=previous;return Promise.reject(new Error('Browser storage is full.'));}
    const promise=promiseFor(job);drain();return promise;
  }
  const retry=resume;
  function pause(id){
    const job=jobs.find(j=>j.id===id&&['running','queued'].includes(j.status));if(!job)return;
    job.pauseRequested=true;job.controller?.abort();
    if(job.status==='queued'){job.status='paused';job.reject(paused());}persist();
  }
  async function cancel(id){
    const job=jobs.find(j=>j.id===id&&!['complete','cancelled'].includes(j.status));if(!job)return;
    job.cancelRequested=true;job.pauseRequested=true;job.controller?.abort();
    if(job.status!=='running'){job.status='cancelled';job.reject?.(paused('Download cancelled'));}persist();await caches.delete(cacheName(job.id));
  }
  function queue(){return jobs.map(({id,manga,chapter,status,done,urls,error})=>({id,title:manga.title,num:chapter.num,status,done,total:urls.length,error}));}
  async function request(url,job){
    for(let attempt=0;attempt<3;attempt++){
      if(job.pauseRequested)throw paused(job.cancelRequested?'Download cancelled':'Download paused');
      const controller=new AbortController();job.controller=controller;const timeout=setTimeout(()=>controller.abort(),30000);
      try{const response=await fetch(url,{signal:controller.signal});if(!response.ok)throw new Error('HTTP '+response.status);return response;}
      catch(error){if(job.pauseRequested)throw paused(job.cancelRequested?'Download cancelled':'Download paused');if(attempt===2)throw error;}
      finally{clearTimeout(timeout);job.controller=null;}
    }
  }
  async function imageSize(response,index){
    const type=response.headers.get('content-type')||'',blob=await(response.clone?response.clone():response).blob();
    if(!type.startsWith('image/')){
      const head=new Uint8Array(await blob.slice(0,12).arrayBuffer());
      if(!(head[0]===255&&head[1]===216||head[0]===137&&head[1]===80||String.fromCharCode(...head.slice(0,4))==='RIFF'||String.fromCharCode(...head.slice(0,3))==='GIF'))throw new Error('Page '+(index+1)+' is not an image.');
    }return blob.size;
  }
  async function download(job){
    if(!('caches' in window)||!window.isSecureContext)throw new Error('Downloads require the HTTPS site.');
    if(list().some(row=>row.id===job.id))return;
    const name=cacheName(job.id),cache=await caches.open(name);let bytes=0;
    const used=list().reduce((sum,row)=>sum+(row.bytes||0),0)+jobs.filter(other=>other!==job&&!['complete','cancelled'].includes(other.status)).reduce((sum,other)=>sum+(other.bytes||0),0);
    job.done=0;
    try{
      for(let i=0;i<job.urls.length;i++){
        if(job.pauseRequested)throw paused(job.cancelRequested?'Download cancelled':'Download paused');
        let response=await cache.match(job.urls[i]),cached=Boolean(response);
        if(!response)response=await request(job.urls[i],job);
        bytes+=await imageSize(response,i);
        if(used+Math.max(bytes,job.bytes||0)>limit())throw new Error('Download storage limit reached. Remove chapters or raise the limit.');
        if(job.pauseRequested)throw paused();
        if(!cached)await cache.put(job.urls[i],response);
        job.done=i+1;job.bytes=Math.max(bytes,job.bytes||0);persist();job.progress(i+1,job.urls.length);
      }
      if(job.pauseRequested)throw paused();
      const rows=list();rows.push({id:job.id,name,manga:job.manga,chapter:job.chapter,chapters:job.chapters,urls:job.urls,bytes,saved:Date.now()});
      localStorage.setItem(key,JSON.stringify(rows));
    }catch(error){if(job.cancelRequested||job.done===0){await caches.delete(name);job.bytes=0;}throw error;}
  }
  async function remove(id){
    const row=list().find(x=>x.id===id);if(!row)return;
    await caches.delete(row.name);localStorage.setItem(key,JSON.stringify(list().filter(x=>x.id!==id)));
  }
  async function pages(row){
    const cache=await caches.open(row.name),result=[];
    try{for(const url of row.urls){const response=await cache.match(url);if(!response)throw new Error('Saved pages were removed by the browser. Download the chapter again.');result.push(URL.createObjectURL(await response.blob()));}return result;}
    catch(error){result.forEach(URL.revokeObjectURL);throw error;}
  }
  return {list,save,remove,pages,chapterId,queue,retry,resume,pause,cancel,limit};
})();
