const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
test('random title uses responding catalog providers rather than MangaDex only',async()=>{
 const code=script.slice(script.indexOf('async function randomTitle('),script.indexOf('function sourceLinks('));let opened;
 const ctx=vm.createContext({toast:()=>{},dedup:x=>x,gather:async()=>[{id:'pl:/manga/1/test',title:'Test'}],showDetail:id=>opened=id,location:{hash:'#/home'}});vm.runInContext(code,ctx);await ctx.randomTitle();assert.equal(opened,'pl:/manga/1/test');
});
test('manual chapter refresh invalidates caches for all linked releases',async()=>{
 const code=script.slice(script.indexOf('async function refreshLinkedChapters('),script.indexOf('async function renderDetail('));const busted=[];
 const ctx=vm.createContext({curManga:{id:'md:a'},curChapters:[],sourceLinks:()=>({'md:a':['pl:b']}),rawOf:id=>id.slice(3),bustCache:p=>busted.push(p),linkedChapters:async()=>[{rawId:'c'}],renderChapters:()=>{},renderSpine:()=>{},renderDetailButtons:()=>{},document:{getElementById:()=>({})},toast:()=>{}});
 vm.runInContext(code,ctx);await ctx.refreshLinkedChapters(true);assert.ok(busted.includes('linked:md:a'));assert.ok(busted.includes('linked:pl:b'));assert.ok(busted.includes('chs:a'));
});
test('continue button finds a read chapter by its alternate release and next unread skips read chapters',()=>{
 const code=script.slice(script.indexOf('function renderDetailButtons('),script.indexOf('function renderSpine('));let output;
 const ctx=vm.createContext({curManga:{id:'md:a'},curChapters:[{rawId:'a',num:'1',variants:[{rawId:'old'}]},{rawId:'b',num:'2'},{rawId:'c',num:'3'}],lastRead:()=>({chId:'old'}),isRead:(id,ch)=>ch==='b',isSaved:()=>false,esc:x=>x,document:{getElementById:()=>({set innerHTML(v){output=v;}})}});
 vm.runInContext(code,ctx);ctx.renderDetailButtons();assert.match(output,/Continue Ch\. 1/);assert.match(output,/openCh\(2\).*Next unread/);
});
test('featured start opens a chapter directly and ignores navigation during loading',async()=>{
 const code=script.slice(script.indexOf('let titleStartSequence='),script.indexOf('function sourceLinks('));let opened,resolve;
 const ctx=vm.createContext({location:{hash:'#/home'},providerFor:()=>({detail:async()=>({id:'pl:test'})}),rawOf:id=>id,linkedChapters:async()=>[{rawId:'a'}],lastRead:()=>null,openCh:i=>opened=i,toast:()=>{},curManga:null,curChapters:[]});vm.runInContext(code,ctx);
 await ctx.startTitle('pl:test');assert.equal(opened,0);
 opened=null;ctx.linkedChapters=()=>new Promise(r=>resolve=r);const pending=ctx.startTitle('pl:test');ctx.location.hash='#/library';resolve([{rawId:'a'}]);await pending;assert.equal(opened,null);
});
test('changing Browse while loading renders only the newest request',async()=>{
 const code=script.slice(script.indexOf('let browseSequence='),script.indexOf('function resetFilters('));const pending=[];let content='';
 const grid={get innerHTML(){return content;},set innerHTML(v){content=v;},insertAdjacentHTML:(where,v)=>content+=v},sentinel={};
 const ctx=vm.createContext({bOff:0,bLoading:false,bDone:false,bGenreId:'',PROXY_BASE:'test',document:{getElementById:id=>id==='bg'?grid:sentinel},skGrid:()=> 'loading',browseOpts:()=>({offset:ctx.bOff}),gather:()=>new Promise(resolve=>pending.push(resolve)),dedup:x=>x,card:m=>m.title,observeCards:()=>{},sweepImages:()=>{}});
 vm.runInContext(code,ctx);const first=ctx.loadBrowse(),second=ctx.loadBrowse();pending[1]([{title:'new'}]);await second;pending[0]([{title:'old'}]);await first;assert.equal(content,'new');assert.equal(ctx.bOff,96);
});
test('refresh invalidates an in-flight cached result without replacing fresh data',async()=>{
 const code=script.slice(script.indexOf('const CACHE='),script.indexOf('const TABS='));const ctx=vm.createContext({});vm.runInContext(code,ctx);let resolve;
 const old=ctx.cached('linked:a',1000,()=>new Promise(r=>resolve=r));ctx.bustCache('linked:a');
 assert.equal(await ctx.cached('linked:a',1000,async()=> 'fresh'),'fresh');resolve('old');await old;
 assert.equal(await ctx.cached('linked:a',1000,async()=> 'unexpected'),'fresh');
});
test('search dropdown does not intercept native select keyboard controls',()=>{
 const code=script.slice(script.indexOf("document.getElementById('sd').addEventListener('keydown'"),script.indexOf('async function doSearch('));let handler,prevented=false;
 const ctx=vm.createContext({document:{getElementById:()=>({addEventListener:(event,fn)=>handler=fn}),querySelectorAll:()=>{throw Error('Select keys must remain native');}}});vm.runInContext(code,ctx);
 handler({key:'ArrowDown',target:{tagName:'SELECT'},preventDefault:()=>prevented=true});assert.equal(prevented,false);
});
test('downloaded chapter disables online quality switching',async()=>{
 const code=script.slice(script.indexOf('async function openDownloaded('),script.indexOf('function renderDownloads('));const elements={};
 const row={id:'download',manga:{id:'pl:test',title:'Test'},chapter:{rawId:'chapter',num:'1'},chapters:[{rawId:'chapter'}]};
 const ctx=vm.createContext({AilisOffline:{list:()=>[row],pages:async()=>['blob:test']},pageLoadSequence:0,offlinePageURLs:[],URL:{revokeObjectURL:()=>{}},window:{},getPos:()=>0,showReader:()=>{},applyRS:()=>{},navButtons:()=>{},renderReader:()=>{},toast:()=>{},document:{getElementById:id=>elements[id]||(elements[id]={style:{}})}});vm.runInContext(code,ctx);await ctx.openDownloaded('download');assert.equal(elements['quality-select'].disabled,true);
});
test('late detail loads do not change state after navigating away',async()=>{
 const code=script.slice(script.indexOf('let detailSequence='),script.indexOf('const REL_LABEL='));let resolve;
 const ctx=vm.createContext({location:{hash:'#/title/md:a'},curManga:null,hideAll:()=>{},window:{scrollTo:()=>{}},rawOf:x=>x,skRows:()=>'',providerFor:()=>({detail:()=>new Promise(r=>resolve=r)}),document:{body:{classList:{remove:()=>{}}},getElementById:()=>({style:{}})}});vm.runInContext(code,ctx);const pending=ctx.renderDetail('md:a');ctx.location.hash='#/library';resolve({id:'md:a'});await pending;assert.equal(ctx.curManga,null);
});
test('feed refresh does not resurrect unfollowed feeds or discard new follows',async()=>{
 const key='ailis_feeds_v1',old={url:'https://old.thecomicseries.com/rss'},fresh={url:'https://new.thecomicseries.com/rss'};const store=new Map([[key,JSON.stringify([old])]]);let resolve;
 const doc={querySelector:selector=>selector==='parsererror'?null:{textContent:'Old title'},querySelectorAll:()=>[]};
 const ctx=vm.createContext({URL,AbortSignal,DOMParser:class{parseFromString(){return doc;}},proxyURL:x=>x,fetch:()=>new Promise(r=>resolve=r),localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)}});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../feeds.js'),'utf8')+';this.feeds=AilisFeeds;',ctx);const pending=ctx.feeds.refresh();store.set(key,JSON.stringify([fresh]));resolve({ok:true,text:async()=>'<rss/>'});await pending;assert.deepEqual(JSON.parse(store.get(key)),[fresh]);
});
