const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'../library-core.js'),'utf8')+';this.core=AilisCore;',ctx);const core=ctx.core;
test('identity separates volumes, languages, specials and oneshots',()=>{
 const a={src:'md',rawId:'a',num:'01',language:'en'};
 assert.equal(core.chapterIdentity(a),core.chapterIdentity({...a,src:'pl',rawId:'b',num:'1'}));
 for(const patch of [{volume:'2'},{language:'fr'},{title:'Chapter 1 Extra'},{num:null}])assert.notEqual(core.chapterIdentity(a),core.chapterIdentity({...a,...patch}));
});
test('progress mapping is clamped and proportional across releases',()=>{
 assert.equal(core.mapPosition(9,10,20),19);assert.equal(core.mapPosition(5,10,20),11);assert.equal(core.mapPosition(999,10,3),2);assert.equal(core.mapPosition(0,1,5),0);
});
test('new chapter counts ignore alternate releases of an existing chapter',()=>{
 const chapters=[{num:'1',src:'md',rawId:'a'},{num:'2',src:'pl',rawId:'b'}];
 assert.equal(core.newChapterCount(chapters,[core.chapterIdentity(chapters[0])]),1);
 assert.equal(core.newChapterCount([{...chapters[0],src:'pl',rawId:'new'}],[core.chapterIdentity(chapters[0])]),0);
});
test('sync merges last-write-wins records including deletions without prototype pollution',()=>{
 const a={entries:{'saved:x':{at:1,value:{id:'x'}}}},b={entries:{'saved:x':{at:2,deleted:true},'saved:y':{at:3,value:{id:'y'}}}};
 const merged=core.mergeState(a,b);assert.equal(merged.entries['saved:x'].deleted,true);assert.equal(merged.entries['saved:y'].value.id,'y');
 assert.equal(Object.hasOwn(core.mergeState({},JSON.parse('{"entries":{"__proto__":{"at":4,"value":{}}}}')).entries,'__proto__'),false);
});
test('simultaneous sync edits converge regardless of merge direction',()=>{
 const a={entries:{'status:x':{at:5,value:'reading'}}},b={entries:{'status:x':{at:5,value:'completed'}}};
 assert.equal(JSON.stringify(core.mergeState(a,b)),JSON.stringify(core.mergeState(b,a)));
});
test('vendored fuzzy matcher finds a typo without merging title identities',()=>{
 const fuseCtx=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'../fuse.basic.min.js'),'utf8'),fuseCtx);
 const rows=[{id:'pl:one',title:'Kagurabachi'},{id:'kt:two',title:'Kagurabachi'},{id:'pl:three',title:'Bleach'}];
 const found=new fuseCtx.Fuse(rows,{keys:['title'],threshold:0.3,ignoreLocation:true}).search('Kagurbachi');assert.equal(found.length,2);assert.notEqual(found[0].item.id,found[1].item.id);
});
