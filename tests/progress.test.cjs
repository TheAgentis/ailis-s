const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function setup(){let history=[],completion={};const ctx=vm.createContext({curManga:{id:'pl:test'},curChapters:[{src:'pl',rawId:'a',num:'1'}],LS:{get:key=>key==='ailis_completion'?completion:history,set:(key,value)=>{if(key==='ailis_completion')completion=value;else history=value;}},AilisCore:{chapterIdentity:c=>c.num}});vm.runInContext(script.slice(script.indexOf('function history_('),script.indexOf('function lastRead(')),ctx);return{ctx,history:()=>history};}
test('opening a chapter does not mark it finished, and reopening preserves completion',()=>{
 const x=setup();x.ctx.recordRead('pl:test','Test','','1','a');assert.equal(x.ctx.isRead('pl:test','a'),false);
 x.history()[0].completed=true;x.ctx.recordRead('pl:test','Test','','1','a');assert.equal(x.ctx.isRead('pl:test','a'),true);
});
test('completion survives history eviction and explicit unread overrides legacy completion',()=>{
 const x=setup();x.ctx.LS.set('ailis_completion',{'pl:test|1':{completed:true,at:1}});assert.equal(x.ctx.isRead('pl:test','a'),true);
 x.ctx.recordRead('pl:test','Test','','1','a');x.history()[0].completed=true;x.ctx.LS.set('ailis_completion',{'pl:test|1':{completed:false,at:2}});assert.equal(x.ctx.isRead('pl:test','a'),false);
});
test('missing original-language metadata remains unknown',()=>{
 const ctx=vm.createContext({});vm.runInContext(script.slice(script.indexOf('function kindOf('),script.indexOf('function kindBadge(')),ctx);assert.equal(ctx.kindOf('')[0],'Unknown origin');assert.equal(ctx.kindOf('ja')[0],'manga');
});
test('unlinking a source keeps remaining links symmetrical and leaves other groups alone',()=>{
 const code=script.slice(script.indexOf('function unlinkSource('),script.indexOf('function manageSources('));let result;
 const links={'md:a':['pl:b','kt:c'],'pl:b':['md:a','kt:c'],'kt:c':['md:a','pl:b'],'md:other':['pl:other']};
 const ctx=vm.createContext({sourceLinks:()=>links,LS:{set:(key,value)=>result=value},bustCache:()=>{}});vm.runInContext(code,ctx);ctx.unlinkSource('md:a','kt:c');
 assert.equal(result['kt:c'],undefined);assert.deepEqual(Array.from(result['md:a']),['pl:b']);assert.deepEqual(Array.from(result['pl:b']),['md:a']);assert.deepEqual(result['md:other'],['pl:other']);
});
