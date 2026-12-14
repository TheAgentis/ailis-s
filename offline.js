/* Each completed chapter owns its cache so removal never affects other downloads. */
const AilisOffline = (() => {
  const key = 'ailis_downloads_v1';
  const list = () => { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; } };
  const chapterId = (manga, chapter) => manga.id + '|' + chapter.src + ':' + chapter.rawId;
  let busy = false;
  const jobs=[];
  const limit=()=>Math.max(25,Math.min(2000,Number(localStorage.getItem('ailis_download_limit'))||300))*1048576;
  function save(manga,chapter,chapters,urls,progress=()=>{}) {
    const id=chapterId(manga,chapter);
    const existing=jobs.find(job=>job.id===id&&['queued','running'].includes(job.status));
    if(existing)return existing.promise;
    const job={id,manga,chapter,chapters,urls,progress,status:'queued',done:0,error:''};
    job.promise=new Promise((resolve,reject)=>{job.resolve=resolve;job.reject=reject;});
    jobs.push(job);drain();return job.promise;
  }
  async function drain(){
    if(busy)return;busy=true;
    try{for(const job of jobs){
      if(job.status!=='queued')continue;job.status='running';
      try{await download(job.manga,job.chapter,job.chapters,job.urls,(n,total)=>{job.done=n;job.progress(n,total);});job.status='complete';job.resolve();}
      catch(error){job.status='failed';job.error=error.message;job.reject(error);}
    }}finally{busy=false;}
  }
  function retry(id){const job=[...jobs].reverse().find(j=>j.id===id&&j.status==='failed');if(!job)return Promise.reject(new Error('No failed download'));job.status='cancelled';return save(job.manga,job.chapter,job.chapters,job.urls,job.progress);}
  function cancel(id){const job=jobs.find(j=>j.id===id&&j.status==='queued');if(job){job.status='cancelled';job.reject(new Error('Download cancelled'));}}
  function queue(){return jobs.map(({id,manga,chapter,status,done,urls,error})=>({id,title:manga.title,num:chapter.num,status,done,total:urls.length,error}));}
  const signal=()=>{if(typeof AbortSignal.timeout==='function')return AbortSignal.timeout(30000);const c=new AbortController();setTimeout(()=>c.abort(),30000);return c.signal;};
  async function download(manga, chapter, chapters, urls, progress) {
    if (!('caches' in window) || !window.isSecureContext) throw new Error('Downloads require the HTTPS site.');
    const id = chapterId(manga, chapter);
    if (list().some(x => x.id === id)) return;
    if (!urls.length || urls.some(u => u.startsWith('blob:'))) throw new Error('Load the online chapter first.');
    let bytes=0;
    const existingBytes=list().reduce((sum,row)=>sum+(row.bytes||0),0);
    const name = 'ailis-chapter-' + encodeURIComponent(id);
    try {
      const cache = await caches.open(name);
      for (let i = 0; i < urls.length; i++) {
        let response;
        for(let attempt=0;attempt<3;attempt++){
          try{response=await fetch(urls[i],{signal:signal()});if(!response.ok)throw new Error('HTTP '+response.status);break;}
          catch(error){if(attempt===2)throw new Error('Page '+(i+1)+' did not download.');}
        }
        const type=response.headers.get('content-type')||'';
        const blob=await (response.clone?response.clone():response).blob();
        if(!type.startsWith('image/')){
          const head=new Uint8Array(await blob.slice(0,12).arrayBuffer());
          if(!(head[0]===255&&head[1]===216||head[0]===137&&head[1]===80||String.fromCharCode(...head.slice(0,4))==='RIFF'||String.fromCharCode(...head.slice(0,3))==='GIF'))throw new Error('Page '+(i+1)+' is not an image.');
        }
        bytes+=blob.size;
        if(existingBytes+bytes>limit())throw new Error('Download storage limit reached. Remove chapters or raise the limit.');
        await cache.put(urls[i], response);
        progress(i + 1, urls.length);
      }
      const rows = list();
      rows.push({ id, name, manga, chapter, chapters, urls, bytes, saved: Date.now() });
      localStorage.setItem(key, JSON.stringify(rows));
    } catch (error) { await caches.delete(name); throw error; }
  }
  async function remove(id) {
    const row = list().find(x => x.id === id);
    if (!row) return;
    await caches.delete(row.name);
    localStorage.setItem(key, JSON.stringify(list().filter(x => x.id !== id)));
  }
  async function pages(row) {
    const cache = await caches.open(row.name), result = [];
    try {
      for (const url of row.urls) {
        const response = await cache.match(url);
        if (!response) throw new Error('Saved pages were removed by the browser. Download the chapter again.');
        result.push(URL.createObjectURL(await response.blob()));
      }
      return result;
    } catch (error) { result.forEach(URL.revokeObjectURL); throw error; }
  }
  return { list, save, remove, pages, chapterId, queue, retry, cancel, limit };
})();
