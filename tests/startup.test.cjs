const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8');
async function run({mode='navigate',fresh={ok:true,clone(){return this;}},cacheThrows=false,timeout=false}={}){
 const handlers={},cached={cached:true};let promise;
 const ctx=vm.createContext({URL,AbortController,setTimeout:timeout?fn=>{queueMicrotask(fn);return 1;}:setTimeout,clearTimeout:timeout?()=>{}:clearTimeout,self:{location:new URL('https://example.test/app/sw.js'),addEventListener:(event,fn)=>handlers[event]=fn},fetch:timeout?(request,options)=>new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>reject(Error('timeout')))):async()=>fresh,caches:{match:async()=>cached,open:async()=>({put:async()=>{if(cacheThrows)throw Error('quota');}})}});
 vm.runInContext(code,ctx);handlers.fetch({request:{method:'GET',mode,url:mode==='navigate'?'https://example.test/app/':'https://example.test/app/backup.js'},respondWith:p=>promise=p});return {result:await promise,cached,fresh};
}
test('working network startup survives a cache storage write failure',async()=>{const x=await run({cacheThrows:true});assert.equal(x.result,x.fresh);});
test('cached scripts recover from HTTP errors and navigation timeout',async()=>{for(const options of [{mode:'cors',fresh:{ok:false}},{timeout:true}]){const x=await run(options);assert.equal(x.result,x.cached);}});
