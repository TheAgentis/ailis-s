const AilisCore = (() => {
  function chapterIdentity(c) {
    const number=String(c.num??'').trim();
    if(!/^\d+(\.\d+)?$/.test(number))return c.src+':'+c.rawId;
    const special=String(c.title||'').match(/\b(extra|bonus|special|omake|side story)\b/i)?.[1]?.toLowerCase()||'';
    return JSON.stringify([String(c.volume||''),String(Number(number)),String(c.language||'en').toLowerCase(),special]);
  }
  function compareChapters(a,b) {
    const av=Number(a.volume),bv=Number(b.volume);
    if(a.volume&&b.volume&&Number.isFinite(av)&&Number.isFinite(bv)&&av!==bv)return av-bv;
    return Number(a.num||0)-Number(b.num||0)||String(a.title||'').localeCompare(String(b.title||''));
  }
  function mapPosition(page,oldCount,newCount) {
    if(newCount<=1||oldCount<=1)return 0;
    return Math.max(0,Math.min(newCount-1,Math.round(Math.max(0,page)/(oldCount-1)*(newCount-1))));
  }
  function newChapterCount(chapters,previous) {
    const known=new Set(previous||[]);
    return new Set(chapters.map(chapterIdentity).filter(key=>!known.has(key))).size;
  }
  function mergeState(a,b) {
    const entries=Object.create(null);
    for(const state of [a,b])for(const [key,record] of Object.entries(state?.entries||{})) {
      if(['__proto__','constructor','prototype'].includes(key)||!record||!Number.isFinite(record.at)||record.at<0)continue;
      const old=entries[key];
      if(!old||record.at>old.at||(record.at===old.at&&(record.deleted&&!old.deleted||Boolean(record.deleted)===Boolean(old.deleted)&&JSON.stringify(record.value||null)>JSON.stringify(old.value||null))))entries[key]=record;
    }
    return {version:1,entries};
  }
  return {chapterIdentity,compareChapters,mapPosition,newChapterCount,mergeState};
})();
