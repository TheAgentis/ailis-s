const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
function setup(shared={}){
 const store=shared.store||new Map(),saved=shared.saved||new Map();let large=false,transient=0,calls=0;
 const caches={open:async name=>{if(!saved.has(name))saved.set(name,new Map());const data=saved.get(name);return{put:async(k,v)=>data.set(k,v),match:async k=>data.get(k)};},delete:async name=>saved.delete(name)};
 const localStorage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)};
 const ctx=vm.createContext({window:{caches,isSecureContext:true},localStorage,caches,AbortSignal,AbortController,setTimeout,clearTimeout,URL,fetch:async()=>{calls++;if(transient-->0)throw Error('offline');return{ok:true,headers:{get:()=> 'image/jpeg'},blob:async()=>({size:large?26*1048576:10})};}});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../offline.js'),'utf8')+';this.offline=AilisOffline;',ctx);
 return {offline:ctx.offline,store,saved,setLarge:v=>large=v,setTransient:v=>transient=v,calls:()=>calls,reload:()=>setup({store,saved})};
}
test('download queue completes two chapters and retries transient requests',async()=>{
 const x=setup();x.setTransient(1);const manga={id:'md:a',title:'Title'};
 await Promise.all([x.offline.save(manga,{src:'md',rawId:'a'},[],['https://test/a']),x.offline.save(manga,{src:'md',rawId:'b'},[],['https://test/b'])]);
 assert.equal(x.offline.list().length,2);assert.equal(x.calls(),3);assert.ok(x.offline.queue().every(j=>j.status==='complete'));
});
test('paused downloads survive a reload and resume without refetching cached pages',async()=>{
 const x=setup(),manga={id:'md:a',title:'Title'},chapter={src:'md',rawId:'a'},id=x.offline.chapterId(manga,chapter);
 await assert.rejects(x.offline.save(manga,chapter,[],['https://test/a','https://test/b'],n=>{if(n===1)x.offline.pause(id);}),/paused/);
 assert.equal(x.offline.list().length,0);assert.equal(x.offline.queue()[0].status,'paused');
 const resumed=x.reload();assert.equal(resumed.offline.queue()[0].status,'paused');await resumed.offline.resume(id);
 assert.equal(resumed.calls(),1);assert.equal(resumed.offline.list().length,1);
});
test('storage cap rejects atomically and failed jobs can be retried',async()=>{
 const x=setup();x.store.set('ailis_download_limit','25');x.setLarge(true);
 const manga={id:'md:a',title:'Title'},chapter={src:'md',rawId:'a'};
 await assert.rejects(x.offline.save(manga,chapter,[],['https://test/a']),/storage limit/);assert.equal(x.offline.list().length,0);assert.equal(x.saved.size,0);
 x.setLarge(false);await x.offline.retry(x.offline.chapterId(manga,chapter));assert.equal(x.offline.list().length,1);
});
