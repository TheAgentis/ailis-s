const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
function setup(){const store=new Map(),ctx=vm.createContext({localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}});vm.runInContext(fs.readFileSync(path.join(__dirname,'../backup.js'),'utf8')+';this.backup=AilisBackup;',ctx);return {backup:ctx.backup,store};}
test('backup rejects unsafe IDs, URLs, prototype keys and malformed positions',()=>{
 const {backup}=setup();for(const value of [{version:1,saved:[{id:"pl:bad'code",title:'Bad'}]},{version:1,saved:[{id:'pl:test',title:'Bad',cover:'javascript:bad'}]},{version:1,positions:{chapter:-1}}])assert.throws(()=>backup.validate(value));
 assert.throws(()=>backup.parse('{"version":1,"positions":{"__proto__":{}}}'));
});
test('undo preserves edits and titles added after importing',()=>{
 const {backup,store}=setup();backup.apply({version:1,saved:[{id:'pl:imported',title:'Imported'}]});
 store.set('inkflow_saved',JSON.stringify([{id:'pl:imported',title:'Edited later'},{id:'pl:later',title:'Later'}]));backup.undo();
 assert.deepEqual(JSON.parse(store.get('inkflow_saved')).map(row=>row.title),['Edited later','Later']);
});
test('backup merge preserves local entries and undo restores the prior library',()=>{
 const {backup,store}=setup();const original=[{id:'pl:old',title:'Old'}];store.set('inkflow_saved',JSON.stringify(original));
 const data=backup.validate({version:1,saved:[{id:'pl:old',title:'Incoming'},{id:'pl:new',title:'New'}]});
 backup.apply(data);const rows=JSON.parse(store.get('inkflow_saved'));assert.equal(rows.length,2);assert.equal(rows[0].title,'Old');assert.equal(backup.canUndo(),true);
 backup.undo();assert.deepEqual(JSON.parse(store.get('inkflow_saved')),original);assert.equal(backup.canUndo(),false);
});
