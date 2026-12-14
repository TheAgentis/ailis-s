const AilisFeeds = (() => {
  const key = 'ailis_feeds_v1';
  const list = () => { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; } };
  function valid(value) {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || !['comicfury.com','thecomicseries.com','webcomic.ws'].some(h => url.hostname === h || url.hostname.endsWith('.' + h))) throw new Error('Use an HTTPS ComicFury feed URL.');
    return url.href;
  }
  async function read(value) {
    const url = valid(value), response = await fetch(proxyURL(url), { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error('Feed HTTP ' + response.status);
    const doc = new DOMParser().parseFromString(await response.text(), 'application/xml');
    if (doc.querySelector('parsererror') || !doc.querySelector('channel')) throw new Error('This address did not return an RSS feed.');
    return { url, title: doc.querySelector('channel > title')?.textContent || 'ComicFury feed', checked: Date.now(), items: [...doc.querySelectorAll('item')].slice(0,50).flatMap(item => {
      try { return [{ title: item.querySelector('title')?.textContent || 'New page', url: valid(item.querySelector('link')?.textContent), date: item.querySelector('pubDate')?.textContent || '' }]; } catch { return []; }
    }) };
  }
  async function refresh() {
    const rows = list();
    const result = await Promise.all(rows.map(async row => { try { return await read(row.url); } catch (error) { return { ...row, error: error.message }; } }));
    const fresh=new Map(result.map(row=>[row.url,row]));
    localStorage.setItem(key, JSON.stringify(list().map(row=>fresh.get(row.url)||row)));
  }
  function render(el) {
    el.replaceChildren();
    const form = document.createElement('form'), input = document.createElement('input'), add = document.createElement('button');
    input.type='url';input.required=true;input.placeholder='https://your-comic.thecomicseries.com/rss';input.className='txt';input.setAttribute('aria-label','ComicFury RSS URL');
    add.className='btn';add.textContent='Follow feed';form.append(input,add);el.appendChild(form);
    form.onsubmit=async event=>{event.preventDefault();add.disabled=true;try{const feed=await read(input.value);localStorage.setItem(key,JSON.stringify([...list().filter(x=>x.url!==feed.url),feed]));if(el.contains(form))render(el);}catch(error){toast(error.message,'err');}finally{add.disabled=false;}};
    const refreshButton=document.createElement('button');refreshButton.className='btn';refreshButton.textContent='Refresh feeds';refreshButton.onclick=async()=>{refreshButton.disabled=true;try{await refresh();if(el.contains(form))render(el);}catch(error){toast(error.message,'err');}finally{refreshButton.disabled=false;}};el.appendChild(refreshButton);
    for(const row of list()){
      const section=document.createElement('section'),heading=document.createElement('h3'),status=document.createElement('p'),remove=document.createElement('button');
      heading.textContent=row.title;status.textContent=row.error?'Refresh failed: '+row.error:'Checked '+new Date(row.checked).toLocaleString();
      remove.className='btn sm';remove.textContent='Unfollow';remove.onclick=()=>{localStorage.setItem(key,JSON.stringify(list().filter(x=>x.url!==row.url)));render(el);};section.append(heading,status,remove);
      for(const item of row.items||[]){const line=document.createElement('p'),link=document.createElement('a');link.textContent=item.title;link.href=valid(item.url);link.target='_blank';link.rel='noopener noreferrer';line.appendChild(link);section.appendChild(line);}
      el.appendChild(section);
    }
  }
  return { render, refresh };
})();
