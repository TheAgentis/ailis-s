const assert = require('node:assert/strict');
const proxy = 'https://inkflow-proxy.vercel.app';
const proxied = url => proxy + '/api/proxy?url=' + encodeURIComponent(url);
async function request(url, type = 'json') {
  const response = await fetch(url, {signal: AbortSignal.timeout(25000)});
  assert.ok(response.ok, `HTTP ${response.status}`);
  if (type === 'image') {
    const bytes = Buffer.from(await response.arrayBuffer());
    const header = bytes.subarray(0,16);
    const image = header.subarray(0,3).equals(Buffer.from([255,216,255])) ||
      header.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ||
      /^GIF8/.test(header.toString('ascii')) ||
      (header.toString('ascii',0,4)==='RIFF'&&header.toString('ascii',8,12)==='WEBP') ||
      header.toString('ascii',4,12)==='ftypavif';
    assert.ok(image && bytes.length > 100, 'Response is not a recognized image');
    return;
  }
  return type === 'text' ? response.text() : response.json();
}
const manga = (action, params) => request(proxy + '/api/manga?' + new URLSearchParams({source:'katana',action,...params}));
const checks = {
  async MangaKatana() {
    const search = await manga('search', {q:'Kagurabachi'});
    assert.ok(search.items?.length, 'Search returned no titles');
    const detail = await manga('detail', {id:search.items[0].id});
    assert.ok(detail.chapters?.length, 'No chapters');
    const pages = await manga('pages', {chid:detail.chapters[0].id});
    assert.ok(pages.pages?.length, 'No pages');
    await request(proxied(pages.pages[0]), 'image');
  },
  async MangaPill() {
    const search = await request(proxied('https://mangapill.com/search?q=Kagurabachi'), 'text');
    const title = search.match(/href="(\/manga\/\d+\/kagurabachi)"/i)?.[1];
    assert.ok(title, 'Search title missing');
    const detail = await request(proxied('https://mangapill.com' + title), 'text');
    const chapter = detail.match(/href="(\/chapters\/[^"<]+)"/i)?.[1];
    assert.ok(chapter, 'Chapter link missing');
    const reader = await request(proxied('https://mangapill.com' + chapter), 'text');
    const page = [...reader.matchAll(/<img\b[^>]*>/gi)].find(m=>/js-page/.test(m[0]))?.[0].match(/data-src="([^"]+)"/)?.[1];
    assert.ok(page, 'Reader image missing');
    await request(proxied(page), 'image');
  },
  async MangaDex() {
    const search = await request(proxied('https://api.mangadex.org/manga?title=Kagurabachi&limit=1&hasAvailableChapters=true'));
    assert.ok(search.data?.length, 'Search returned no titles');
    const chapters = await request(proxied(`https://api.mangadex.org/manga/${search.data[0].id}/feed?translatedLanguage[]=en&limit=20`));
    const chapter = chapters.data?.find(c=>c.attributes.pages>0&&!c.attributes.externalUrl);
    assert.ok(chapter, 'No readable chapters');
    const pages = await request(proxied('https://api.mangadex.org/at-home/server/' + chapter.id));
    assert.ok(pages.chapter?.dataSaver?.length, 'No pages');
    await request(proxied(`${pages.baseUrl}/data-saver/${pages.chapter.hash}/${pages.chapter.dataSaver[0]}`), 'image');
  }
};
(async()=>{
  let failed = false;
  for (const [name, check] of Object.entries(checks)) {
    try { await check(); console.log(`${name}: search, chapters and first image OK`); }
    catch (error) { failed = true; console.error(`${name}: ${error.message}`); }
  }
  if (failed) process.exitCode = 1;
})();
