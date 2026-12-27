'use strict';
$('version').textContent='v'+VERSION; // which player this is, beside the title
/* The Songs page: what's new, the order, and playlists.
   What belongs to the whole collection, and not to one song, is kept in one place, the shelf: {thing: [when it was changed, value]}. The things are small, so
   two devices can change different ones and both changes survive:
     came:<song>       when the song first arrived on any device (the earliest wins; for everything else, the newest)
     open:<song>       true once it's been opened: until then it's New
     rank:<song>       its place in My order. Smaller is higher; without one, it's where it landed: newest at the top
     name:<list>       a playlist's name          gone:<list>   true once it's been deleted
     in:<list>:<song>  whether that song is in that playlist
   Songs that aren't on this device keep their things, so one that comes back goes back to its place. The Mini passes the shelf between devices, as with changes in songs (mini.js).
   Which playlist and which order you're looking at stay on each device. */
let looking=kept('looking')||'all', order=kept('order')||'new', editing=false, orderBefore=null, drawing=0, shelfTimer=0, shelfBad='', dragging=null;
const shelfNow=()=>kept('shelf')||{}; // read afresh each time: the player may be open in two tabs
const firstWins=k=>k.startsWith('came:'), beats=(k,a,b)=>firstWins(k)?a<b:a>b;
/* A change made here is always newer than what it replaces, even if this device's clock is behind. */
function shelve(things){const T=shelfNow();for(const k in things)T[k]=[Math.max(Date.now(),(T[k]?.[0]||0)+1),things[k]];kept('shelf',T);carryShelfSoon();return T}
/* Fills in what's missing: when each song came, and which ones you've been into before there were New marks (or on a device that has lost its shelf). */
function settle(songs,sung){
  const T=shelfNow(); let any=false; const add=(k,when,v)=>{if(!T[k]){T[k]=[when,v];any=true}};
  for(const s of songs){const m=s.my||{}; add('came:'+s.id,s.added||Date.now(),s.added||Date.now());
    if(m.pos!==undefined||m.loops?.length||Object.keys(m.when||{}).length||sung.has(s.id))add('open:'+s.id,1,true)}
  if(any){kept('shelf',T);carryShelfSoon()} return T;
}
function opened(s){if(s!==EXAMPLE&&!s.own&&!shelfNow()['open:'+s.id])shelve({['open:'+s.id]:true})}
const isNew=(T,s)=>s!==EXAMPLE&&!s.own&&!T['open:'+s.id]?.[1];
const placeOf=(T,id)=>T['rank:'+id]?.[1]??-(T['came:'+id]?.[1]??0);
const playlists=T=>Object.keys(T).filter(k=>k.startsWith('name:')&&T[k][1]).map(k=>({id:k.slice(5),name:T[k][1]})).filter(l=>!T['gone:'+l.id]?.[1]).sort((a,b)=>a.id-b.id);
const within=(T,list,id)=>!!T[`in:${list}:${id}`]?.[1];
const everyId=T=>[...new Set(Object.keys(T).filter(k=>/^(came|rank):/.test(k)).map(k=>k.slice(5)))].sort((a,b)=>placeOf(T,a)-placeOf(T,b)||(a<b?-1:1));
const byName=(a,b)=>a.title.localeCompare(b.title);
const sorted=(T,l)=>[...l].sort((a,b)=>(order==='az'?0:order==='new'?(T['came:'+b.id]?.[1]??0)-(T['came:'+a.id]?.[1]??0):placeOf(T,a.id)-placeOf(T,b.id))||byName(a,b));
const shelfWords=()=>{const T=shelfNow();return `Songs page: ${order}, ${playlists(T).length} playlists, ${Object.keys(T).length} things${shelfBad?', '+shelfBad:''}`};

/* ---- the page ---- */
/* How new the words on this device are. worded: when the Mini last changed them, written in the song file since 27 Dec 2026. A copy of your own carries when you last changed it, and says so once the Mini has listened again (sung). */
const clockOn=t=>{const d=new Date(t);return d.toLocaleDateString('en-GB',{day:'numeric',month:'short'})+' '+d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})}; // apart, because Safari puts “at” between them
function wordsSince(s){
  const m=s.my||{}, at=m.when?.lyrics||0, own=m.lyrics?.length&&at>1e12, timed=own&&m.lyrics.some(l=>l.sung);
  if(own&&(timed||at>=(s.worded||0))) return `Your words ${clockOn(at)}${timed?', timed by the Mini':''}`; return s.worded&&s.lyrics?.length?'Words '+clockOn(s.worded):'';
}
async function drawSongs(){
  const n=++drawing, takesNow=(await allTakes().catch(()=>[])), all=await allSongs().catch(e=>{log('store: '+e.message);return []}); if(n!==drawing||dragging) return;
  const sung=takesNow.filter(t=>!t.binned), T=settle(all,new Set(takesNow.map(t=>t.song))), lists=playlists(T), q=$('find').value.trim().toLowerCase();
  if(looking!=='all'&&looking!=='new'&&!lists.some(l=>l.id===looking)) looking='all'; const list=lists.find(l=>l.id===looking);
  const rows=[...sorted(T,all),EXAMPLE].filter(s=>(looking==='all'||(list?within(T,list.id,s.id):isNew(T,s)))&&(!q||(s.title+' '+(s.artist||'')).toLowerCase().includes(q)));
  const away=q||looking==='new'?[]:far.filter(s=>!list||within(T,list.id,s.id)), moves=editing&&order==='my';
  $('list').replaceChildren(...rows.map(s=>{
    const m=s.my||{}, n=m.loops?.length, k=sung.filter(t=>t.song===s.id).length, tk=k?k+(k>1?' takes':' take'):'', fresh=isNew(T,s), open=el('button',{onclick:()=>openSong(s)},el('span',{className:'named'},el('b',{textContent:s.title}),...(fresh?[el('i',{className:'fresh',textContent:'New'})]:[])),
      el('span',{className:'soft',textContent:(s.own?['Your recording',mmss(s.seconds||0),tk]:[s.artist,keyName(m.key??s.key,s.minor),Math.round(m.bpm??s.bpm)+' bpm',n?n+(n>1?' loops':' loop'):'',tk]).filter(Boolean).join(' · ')}),...(wordsSince(s)?[el('span',{className:'soft since',textContent:wordsSince(s)})]:[]));
    const row=el('div',{className:'row'},open); if(!editing||s===EXAMPLE) return row; row.dataset.id=s.id;
    row.append(list?el('button',{className:'out',textContent:'Take out',ariaLabel:`Take ${s.title} out of ${list.name}`,onclick:()=>{shelve({[`in:${list.id}:${s.id}`]:false});note(`“${s.title}” is out of ${list.name}. It’s still in All.`);drawSongs()}}):
      el('button',{className:'out',textContent:'Remove',ariaLabel:'Remove '+s.title,onclick:()=>removeOne(s,k,tk,sung)}));
    if(moves) row.append(handle(s)); return row}),...away.map(farRow));
  if(!$('list').childElementCount) $('list').append(el('p',{className:'soft empty',textContent:q?`No song of that name${list?' in '+list.name:looking==='new'?' in New':''}.`:list?'No songs here yet. Tap the playlist’s name again to add some.':'Nothing new. A song is new until you first open it.'}));
  $('edit').hidden=!all.length; $('edit').textContent=editing?'Done':'Edit'; $('removeall').hidden=!editing||looking!=='all'||!all.some(s=>!s.own)||!!q;
  document.querySelectorAll('[data-sort]').forEach(b=>press(b,b.dataset.sort===order)); drawChips(lists,all.filter(s=>isNew(T,s)).length);
}
function drawChips(lists,fresh){
  const box=$('chips'), at=box.scrollLeft, chip=(id,name,go)=>{const b=el('button',{className:'listchip',onclick:go||(()=>look(id))},el('span',{textContent:name}));b.dataset.chip=id;press(b,id===looking);return b};
  box.replaceChildren(chip('all','All'),chip('new',fresh?'New, '+fresh:'New'),...lists.map(l=>{const on=l.id===looking,b=chip(l.id,l.name,()=>on?changeList(l.id):look(l.id)); if(on){b.setAttribute('aria-label',l.name+'. Tap again to change it');b.insertAdjacentHTML('beforeend','<svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 16l.8-3.500L13.500 3.800l2.700 2.700L7.500 15.200z"/></svg>')} return b}),
    el('button',{id:'newlist',className:'listchip add',textContent:'+ Playlist',onclick:()=>changeList(null)})); box.scrollLeft=at;
}
const showChip=()=>document.querySelector('.listchip[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
async function look(id){looking=id;kept('looking',id==='new'?null:id);$('list').scrollTop=0;note('');await drawSongs();showChip()}
$('find').oninput=drawSongs;
document.querySelectorAll('[data-sort]').forEach(b=>b.onclick=()=>{order=b.dataset.sort;kept('order',order);orderBefore=null;$('list').scrollTop=0;drawSongs()});
/* Edit shows My order, because that's the one you can change. If you don't move anything, Done puts back the order you had. */
function stopEditing(){if(orderBefore){order=orderBefore;orderBefore=null}editing=false}
$('edit').onclick=()=>{if(editing)stopEditing();else{editing=true;if(order!=='my'){orderBefore=order;order='my'}}drawSongs()};
async function removeOne(s,k,tk,sung){
  if(!confirm(s.own?`Delete “${s.title}”${k?` and its ${tk}`:''}? ${mini&&copyOn&&k&&sung.every(t=>t.song!==s.id||takeSent[t.id])?'The Mini keeps its copy for 30 days.':'There’s no other copy, so this can’t be undone.'}`:`Remove “${s.title}” from this phone? Its loops go too. The Mini keeps the song.${k?` Your ${tk} stay on this phone, and are there again if you get the song back.`:''}`)) return;
  await removeSong(s.id); if(s.own)for(const t of (await allTakes()).filter(t=>t.song===s.id)){forgotten(t.id);await deleteTake(t.id)} drawSongs(); copySoon(500);
}

/* ---- My order ----
   Drag the three lines. One order for everything: in a playlist, a song you move goes next to the one you dropped it beside. */
function moveSong(ids,from,to){ // ids: the songs you can see, in order
  if(to<0||to>=ids.length||to===from) return; const T=shelfNow(), id=ids[from], beside=ids[to], full=everyId(T).filter(x=>x!==id), at=full.indexOf(beside)+(to>from?1:0), now={}; if(!full.includes(beside)) return;
  for(const x of full) if(!T['rank:'+x]) T['rank:'+x]=[1,placeOf(T,x)]; // the others stay exactly where they are now; the 1 means anything you do by hand, anywhere, beats it
  kept('shelf',T); const lo=at?placeOf(T,full[at-1]):null, hi=at<full.length?placeOf(T,full[at]):null, r=lo===null?Math.min(hi-1000,-Date.now()):hi===null?lo+1000:(lo+hi)/2;
  if((lo===null||r>lo)&&(hi===null||r<hi)) now['rank:'+id]=r;
  else{const all=[...full.slice(0,at),id,...full.slice(at)], top=placeOf(T,all[0]===id?all[1]:all[0]); all.forEach((x,i)=>now['rank:'+x]=top+i*1000)} // no room left between those two: space them all out again
  shelve(now); orderBefore=null; kept('order',order);
}
const seenIds=()=>[...document.querySelectorAll('#list .row[data-id]')].map(r=>r.dataset.id);
function handle(s){
  const nudgeIt=async d=>{const ids=seenIds(),i=ids.indexOf(s.id);moveSong(ids,i,i+d);await drawSongs();const b=document.querySelector(`#list .row[data-id="${s.id}"] .handle`);b?.focus();b?.scrollIntoView({block:'nearest'})};
  const b=el('button',{className:'handle',ariaLabel:`Move ${s.title}. Drag it, or press up and down`,onclick:e=>{if(!e.detail)nudgeIt(-1)},onkeydown:e=>{const d={ArrowUp:-1,ArrowDown:1}[e.key];if(d){e.preventDefault();nudgeIt(d)}}}); // a press from VoiceOver moves it up one
  b.innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14"/></svg>'; return b;
}
(()=>{
  const box=$('list');
  const shuffle=()=>{const d=dragging, by=d.y-d.y0+box.scrollTop-d.scroll, mid=d.mids[d.from]+by; d.to=d.mids.reduce((n,m,i)=>n+(i!==d.from&&m<mid+(i<d.from?-d.tall:d.tall)/2?1:0),0);
    d.rows.forEach((r,i)=>r.style.transform=i===d.from?`translateY(${by}px)`:i>d.from&&i<=d.to?`translateY(${-d.tall}px)`:i<d.from&&i>=d.to?`translateY(${d.tall}px)`:'')};
  const frame=()=>{const d=dragging;if(!d)return;const r=box.getBoundingClientRect(),up=r.top+48-d.y,down=d.y-r.bottom+48,by=up>0?-up:down>0?down:0;if(by&&d.moved){box.scrollTop+=Math.max(-12,Math.min(12,by/4));shuffle()}requestAnimationFrame(frame)};
  box.addEventListener('pointerdown',e=>{
    const h=e.target.closest('.handle'); if(!h||dragging||e.pointerType==='mouse'&&e.button) return; e.preventDefault(); const rows=[...box.querySelectorAll('.row[data-id]')], row=h.closest('.row'), tall=row.offsetHeight;
    dragging={id:e.pointerId,rows,from:rows.indexOf(row),to:rows.indexOf(row),mids:rows.map(r=>r.offsetTop+r.offsetHeight/2),tall,y:e.clientY,y0:e.clientY,scroll:box.scrollTop}; box.setPointerCapture(e.pointerId); box.classList.add('sorting'); row.classList.add('held'); requestAnimationFrame(frame)});
  box.addEventListener('pointermove',e=>{const d=dragging;if(d?.id!==e.pointerId)return;d.y=e.clientY;if(Math.abs(d.y-d.y0)>3)d.moved=true;if(d.moved)shuffle()});
  const end=ok=>e=>{const d=dragging;if(d?.id!==e.pointerId)return;dragging=null;box.classList.remove('sorting');if(ok&&d.moved)moveSong(d.rows.map(r=>r.dataset.id),d.from,d.to);drawSongs()};
  box.addEventListener('pointerup',end(true)); box.addEventListener('pointercancel',end(false));
})();

/* ---- a playlist's own sheet ---- */
let listOf=null, ticks=null, ticked0=null; // listOf: the playlist being changed, null for a new one
async function changeList(id){
  const T=shelfNow(), all=sorted(T,await allSongs().catch(()=>[])); listOf=id; ticks=new Set(id?all.filter(s=>within(T,id,s.id)).map(s=>s.id):[]); ticked0=new Set(ticks);
  $('listtitle').textContent=id?'Playlist':'New playlist'; $('listname').value=id?T['name:'+id][1]:''; $('listdel').hidden=!id;
  $('listpicks').replaceChildren(...(all.length?all.map(s=>{const b=el('button',{className:'line tick',onclick:()=>{ticks.has(s.id)?ticks.delete(s.id):ticks.add(s.id);press(b,ticks.has(s.id))}},el('span',{textContent:s.title}),el('i',{ariaHidden:'true'}));press(b,ticks.has(s.id));return b}):[el('p',{className:'soft',textContent:'No songs here yet. Add some first.'})]));
  const here=new Set(all.map(s=>s.id)), more=id?Object.keys(T).filter(k=>k.startsWith(`in:${id}:`)&&T[k][1]&&!here.has(k.slice(id.length+4))).length:0;
  $('listaway').hidden=!more; $('listaway').textContent=`${more} more ${more>1?'aren’t':'isn’t'} on this device just now. ${more>1?'They keep their places':'It keeps its place'}.`;
  $('listsheet').hidden=false; $('listsheet').querySelector('.card').scrollTop=0; if(!id&&mouse.matches)$('listname').focus();
}
/* Closing it any way keeps what you did. Only what you changed is written, so a change made elsewhere meanwhile isn't undone. */
async function closeList(){
  if($('listsheet').hidden) return; $('listname').blur(); $('listsheet').hidden=true; const T=shelfNow(), name=$('listname').value.trim().slice(0,40), now={}; let id=listOf;
  if(!id){if(!name&&!ticks.size)return; id=String(Date.now()); const used=new Set(playlists(T).map(l=>l.name)); let i=1; while(used.has('Playlist '+i))i++; now['name:'+id]=name||'Playlist '+i}
  else if(name&&name!==T['name:'+id]?.[1]) now['name:'+id]=name;
  for(const s of new Set([...ticks,...ticked0])) if(ticks.has(s)!==ticked0.has(s)) now[`in:${id}:${s}`]=ticks.has(s);
  if(Object.keys(now).length){if(listOf)now['gone:'+id]=false; shelve(now)} // it may have been deleted on another device before this: the later one counts
  await look(id);
}
$('listdone').onclick=$('listshade').onclick=closeList;
$('listname').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('listname').blur()}};
addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.isComposing)closeList()});
$('listdel').onclick=()=>{const name=shelfNow()['name:'+listOf]?.[1]; if(!confirm(`Delete the playlist “${name}”? The songs themselves stay.`)) return; $('listsheet').hidden=true; shelve({['gone:'+listOf]:true}); look('all'); note(`The playlist “${name}” is gone. Its songs are all still here.`)};

/* ---- the same on every device, through the Mini ----
   Looks at what the Mini has, takes in whatever is newer there, and sends whatever is newer here. So a lost copy on either side mends itself. */
let shelfBusy=false, shelfMore=false; // more: something changed while it was busy
const carryShelfSoon=(ms=1500)=>{clearTimeout(shelfTimer);shelfTimer=setTimeout(carryShelf,ms)};
async function carryShelf(){
  if(shelfBusy){shelfMore=true;return} if(!mini||live) return; shelfBusy=true; let took=false;
  try{
    /* sent: what this device had when it asked. Only something that hasn't changed here since can give way to the same moment there. */
    const takeInShelf=(there,sent)=>{const T=shelfNow();let any=false;for(const [k,[when,v]] of Object.entries(there)){const me=T[k];if(me&&(me[0]===when&&me[1]===v||!beats(k,when,me[0])&&sent[k]?.[0]!==me[0]))continue;T[k]=[when,v];any=true}if(any){kept('shelf',T);took=true}};
    const there=(await(await ask('/shelf',8000)).json()).things, T=shelfNow(); takeInShelf(there,Object.fromEntries(Object.entries(T).filter(([k,v])=>there[k]?.[0]===v[0])));
    const due=Object.fromEntries(Object.entries(shelfNow()).filter(([k,v])=>!there[k]||beats(k,v[0],there[k][0])));
    if(Object.keys(due).length) takeInShelf((await(await tellShelf(due)).json()).things,due); shelfBad='';
  }catch(e){if(shelfBad!==e.message)log('carrying the Songs page: '+e.message);shelfBad=e.message}
  finally{shelfBusy=false;if(shelfMore){shelfMore=false;carryShelfSoon(300)}} if(took&&!$('songs').hidden) drawSongs();
}
const tellShelf=due=>fetch(mini+'/shelf',{method:'POST',body:JSON.stringify(due),headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(8000),cache:'no-store',credentials:'omit'}).then(r=>{if(!r.ok)throw new Error('the Mini said '+r.status);return r});
