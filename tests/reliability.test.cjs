const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const coreContext=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(root,'library-core.js'),'utf8')+';this.core=AilisCore;',coreContext);
test('all shipped JavaScript parses', () => {
  new vm.Script(script);
  new vm.Script(html.match(/<script id="startup-guard">([\s\S]*?)<\/script>/)[1]);
  for (const name of ['offline.js','feeds.js','sw.js','library-core.js','backup.js','sync.js','fuse.basic.min.js']) new vm.Script(fs.readFileSync(path.join(root,name),'utf8'));
});
test('chapter merging preserves decimals, volumes, oneshots and release identity', () => {
  const code = script.slice(script.indexOf('function chapterKey('), script.indexOf('async function linkedChapters('));
  const ctx = vm.createContext({curManga:null,AilisCore:coreContext.core});vm.runInContext(code,ctx);
  const c = (num,src,rawId,volume) => ({num,src,rawId,volume});
  const result = ctx.mergeChapters([[c('10','md','a'),c('10.5','md','b'),c(null,'md','c')],[c('10','kt','d'),c(null,'kt','e'),c('10','md','f','2')]]);
  assert.equal(result.length,5);
  assert.equal(result.find(c=>c.num==='10'&&!c.volume).variants.length,2);
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.chapterGaps([c('1'),c('2'),c('2.5'),c('5')]))),[[3,4]]);
});
test('encoded reader routes preserve slash-containing source IDs',()=>{
  const id='pl:/manga/7529/kagurabachi',chapter='/chapters/7529-10142000/kagurabachi-chapter-142';
  const parts=('read/'+encodeURIComponent(id)+'/'+encodeURIComponent(chapter)).split('/');
  assert.equal(decodeURIComponent(parts[1]),id);assert.equal(decodeURIComponent(parts[2]),chapter);
});
test('release fallback skips failures and preserves the successful release identity',async()=>{
  const code=script.slice(script.indexOf('async function resolveRelease('),script.indexOf('let pageLoadSequence='));
  const ctx=vm.createContext({providerFor:id=>({pages:async raw=>{if(raw==='broken')throw Error('Unavailable');return ['page'];}})});
  vm.runInContext(code,ctx);
  const result=await ctx.resolveRelease({src:'md',rawId:'broken',variants:[{src:'pl',rawId:'working'}]});
  assert.equal(result.chapter.rawId,'working');assert.equal(result.pages.length,1);
});
test('concurrent cached requests share a fetch and rejected requests can retry',async()=>{
  const code=script.slice(script.indexOf('const CACHE='),script.indexOf('function bustCache('));
  const ctx=vm.createContext({});vm.runInContext(code,ctx);
  let calls=0;
  const fetch=async()=>{calls++;return ['result'];};
  await Promise.all([ctx.cached('same',1000,fetch),ctx.cached('same',1000,fetch)]);
  assert.equal(calls,1);
  await assert.rejects(ctx.cached('retry',1000,async()=>{throw Error('offline');}));
  assert.equal((await ctx.cached('retry',1000,fetch))[0],'result');
});
test('search ranks exact names and aliases before spin-offs without truncation collisions',()=>{
  const code=script.slice(script.indexOf('function searchText('),script.indexOf('function paintSearch('));
  const ctx=vm.createContext({});vm.runInContext(code,ctx);
  assert.ok(ctx.searchRank({title:'One Piece'},'one piece')<ctx.searchRank({title:'One Piece Party'},'one piece'));
  assert.equal(ctx.searchRank({title:'Other',aliases:['One Piece']},'one piece'),0);
  assert.equal(ctx.searchRank({title:'ONE-PIECE'},'one piece'),0);
  assert.equal(ctx.searchRank({title:'Unrelated'},'one piece'),Infinity);
  assert.notEqual(ctx.searchText('a'.repeat(40)+'x'),ctx.searchText('a'.repeat(40)+'y'));
});
test('image recovery keeps position and never switches after navigating away',async()=>{
  const code=script.slice(script.indexOf('let imageRecoverySequence='),script.indexOf('async function downloadCurrentChapter('));
  let rendered=0,resolve;
  const ch={src:'md',rawId:'a',variants:[{src:'md',rawId:'a'},{src:'pl',rawId:'b'}]};
  const ctx=vm.createContext({window:{_ch:ch},pageLoadSequence:1,pages:['1','2','3','4'],curPg:0,AilisCore:coreContext.core,savePos:()=>{},getPos:()=>3,renderReader:()=>rendered++,toast:()=>{},resolveRelease:async c=>({chapter:c,pages:['1','2']})});
  vm.runInContext(code,ctx);await ctx.recoverImageRelease();
  assert.equal(ctx.window._ch.rawId,'b');assert.equal(ctx.curPg,1);assert.equal(rendered,1);
  ctx.pageLoadSequence=10;ctx.window._ch=ch;ctx.resolveRelease=()=>new Promise(r=>resolve=r);
  const pending=ctx.recoverImageRelease();ctx.pageLoadSequence=11;resolve({chapter:{src:'pl',rawId:'b'},pages:['1']});await pending;
  assert.equal(rendered,1);
});
test('search paints fast sources before slow ones and ignores superseded queries',async()=>{
  const code=script.slice(script.indexOf('async function doSearch('),script.indexOf('function pickSearch('));
  const pending=[],paints=[];
  const providers=['fast','slow'].map(id=>({id,label:id,search:q=>new Promise(resolve=>pending.push({id,q,resolve}))}));
  const si={value:'first'};
  const ctx=vm.createContext({si,matureMode:'off',TTL:{list:100},activeProviders:()=>providers,searchText:x=>x,cached:(k,t,fn)=>fn(),withTimeout:p=>p,paintSearch:(rows,q,n)=>paints.push({q,n,count:rows.length})});
  vm.runInContext('let searchSequence=0;'+code,ctx);
  const first=ctx.doSearch('first');await Promise.resolve();await Promise.resolve();
  pending.find(p=>p.id==='fast').resolve([{title:'first'}]);await new Promise(resolve=>setImmediate(resolve));
  assert.ok(paints.some(p=>p.q==='first'&&p.n===1&&p.count===1));
  si.value='second';const second=ctx.doSearch('second');await Promise.resolve();await Promise.resolve();
  const before=paints.length;pending.find(p=>p.id==='slow'&&p.q==='first').resolve([]);await first;
  assert.equal(paints.length,before);
  pending.filter(p=>p.q==='second').forEach(p=>p.resolve([]));await second;
});
test('offline downloads commit only after every page and support removal',async()=>{
  const store=new Map(),cacheStore=new Map();let fail=false;
  const localStorage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)};
  const caches={open:async name=>{if(!cacheStore.has(name))cacheStore.set(name,new Map());const data=cacheStore.get(name);return{put:async(k,v)=>data.set(k,v),match:async k=>data.get(k)};},delete:async name=>cacheStore.delete(name)};
  const ctx=vm.createContext({window:{caches,isSecureContext:true},localStorage,caches,AbortSignal,AbortController,setTimeout,clearTimeout,URL,fetch:async url=>({ok:!(fail&&url.endsWith('2')),headers:{get:()=> 'image/png'},blob:async()=>new Blob(['image'])})});
  vm.runInContext(fs.readFileSync(path.join(root,'offline.js'),'utf8')+';this.offline=AilisOffline',ctx);
  const manga={id:'pl:test'},chapter={src:'pl',rawId:'chapter1'};
  fail=true;await assert.rejects(ctx.offline.save(manga,chapter,[],['https://test/1','https://test/2'],()=>{}));assert.equal(ctx.offline.list().length,0);assert.equal(cacheStore.size,1);assert.equal(ctx.offline.queue()[0].done,1);
  fail=false;await ctx.offline.save(manga,chapter,[],['https://test/1','https://test/2'],()=>{});assert.equal(ctx.offline.list().length,1);
  await ctx.offline.remove(ctx.offline.list()[0].id);assert.equal(ctx.offline.list().length,0);assert.equal(cacheStore.size,0);
});
