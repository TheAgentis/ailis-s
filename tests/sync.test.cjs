const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
function setup(){const store=new Map(),ctx=vm.createContext({localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)},setInterval:()=>{},setTimeout:()=>{},clearTimeout:()=>{}});for(const file of ['library-core.js','sync.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),ctx);vm.runInContext('this.sync=AilisSync;',ctx);return{store,sync:ctx.sync};}
test('sync tracks saved-title deletions as tombstones and leaves proxy settings out',()=>{
 const {store,sync}=setup();sync.capture('inkflow_saved',[{id:'pl:/manga/1/test',at:100}],true);
 let state=JSON.parse(store.get('ailis_sync_records'));assert.equal(state.entries['saved:pl:/manga/1/test'].at,100);
 sync.capture('inkflow_saved',[]);state=JSON.parse(store.get('ailis_sync_records'));assert.equal(state.entries['saved:pl:/manga/1/test'].deleted,true);
 const snapshot=store.get('ailis_sync_records');sync.capture('inkflow_proxy','https://private.invalid');assert.equal(store.get('ailis_sync_records'),snapshot);
});
test('seeding unchanged library values does not advance timestamps',()=>{
 const {store,sync}=setup();sync.capture('inkflow_pos',{chapter:12},true);const snapshot=store.get('ailis_sync_records');sync.capture('inkflow_pos',{chapter:12},true);assert.equal(store.get('ailis_sync_records'),snapshot);
 sync.capture('inkflow_pos',{chapter:15});assert.ok(JSON.parse(store.get('ailis_sync_records')).entries['position:chapter'].at>0);
});
