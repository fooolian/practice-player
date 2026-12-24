'use strict';
/* A second copy of every take, on the Mini. The phone keeps its own and plays that, so nothing ever waits for the Mini. Copied soon after each take,
   or the next time Groovefool is open and the Mini can be reached. The Mini never deletes a take because the phone did: one you bin stays there for 30 days.
   takeSent (kept on this phone): which version of each take's details the Mini has. takeGone: takes to be marked as binned there. */
let copyOn=kept('copies')!==false, takeSent=kept('take-sent')||{}, takeGone=kept('take-gone')||[], away=null, waitingTakes=0, copying=false, stopNow=null, copyLater=0, copyBad=''; const refused=new Set(); // away: what the Mini has, once asked
const tag=s=>{let h=0;for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return h+'-'+s.length};
const forgotten=id=>{takeGone=[...new Set([...takeGone,id])];kept('take-gone',takeGone)};
/* What goes with the sound. For a recording from nothing, all there is to know about it, as the Mini has no other copy. */
function aboutTake(t,songs){
  const s=songs.get(t.song), {pos,when,dirty,got,...m}=s?.my||{}, {raw,used,...rest}=t;
  return JSON.stringify({take:{...rest,used:!!used},song:s?.own?{...s,my:m}:{id:t.song,title:t.song==='example'?EXAMPLE.title:s?.title||''}});
}
async function takesHere(){const l=(await allTakes()).filter(t=>t.state!=='recording'), ids=new Set(l.map(t=>t.id)); return [...l,...takes.filter(t=>t.raw&&!ids.has(t.id))]} // raw: the phone couldn't save it, so a copy matters most
async function tellMini(path,body,ms){
  const c=stopNow=new AbortController(), t=setTimeout(()=>c.abort(),ms);
  try{const r=await fetch(mini+path,{method:'POST',body,headers:{'Content-Type':typeof body==='string'?'application/json':'application/octet-stream'},signal:c.signal,cache:'no-store',credentials:'omit'}); if(!r.ok&&r.status!==404)throw Object.assign(new Error('the Mini said '+r.status),{status:r.status}); return r}
  finally{clearTimeout(t);if(stopNow===c)stopNow=null}
}
function stopCopy(){stopNow?.abort()} // the microphone is about to open: this can wait
async function copyTakes(look){
  if(!mini||copying||live) return; copying=true; let sent=0;
  try{
    const songs=new Map((await allSongs()).map(s=>[s.id,s])), here=await takesHere(), due=t=>takeSent[t.id]!==tag(aboutTake(t,songs));
    waitingTakes=here.filter(t=>!t.binned&&!takeSent[t.id]).length;
    if(!look&&!(copyOn&&(takeGone.length||here.some(t=>due(t)&&(!t.binned||takeSent[t.id]))))) return;
    away=await(await ask('/takes',8000)).json(); const there=new Map(away.map(x=>[x.take.id,x]));
    for(const t of here) if(!there.has(t.id)) delete takeSent[t.id];
    waitingTakes=here.filter(t=>!t.binned&&!there.has(t.id)).length;
    if(copyOn){
      for(const id of [...takeGone]){if(live)return; if(there.has(id)&&!there.get(id).left)await tellMini(`/take/${id}/bin`,'{}',8000); takeGone=takeGone.filter(x=>x!==id);kept('take-gone',takeGone)}
      for(const t of here){
        if(live) return; if(refused.has(t.id)) continue; const about=aboutTake(t,songs), on=there.get(t.id); if(on?takeSent[t.id]===tag(about):t.binned) continue;
        try{if(on) await tellMini(`/take/${t.id}/about`,about,8000);
        else{
          let x; try{x=await soundOf(t)}catch(e){log(`take ${t.part} ${t.n} not copied: ${e.message}`);continue} const j=new TextEncoder().encode(about), n=new Uint8Array(4); new DataView(n.buffer).setUint32(0,j.length,true);
          const r=await tellMini('/take/'+t.id,new Blob([n,j,x]),600000); if(!r.ok) throw new Error('the Mini doesn’t take copies yet'); waitingTakes--; sent++;
        }}catch(e){if(e.status!==409&&e.status!==400)throw e; refused.add(t.id); log(`the Mini wouldn’t take ${t.part} ${t.n}: ${e.status}`); continue}
        takeSent[t.id]=tag(about); kept('take-sent',takeSent);
      }
      if(sent||look) away=await(await ask('/takes',8000)).json();
    }
    copyBad=''; if(sent) log(`copied ${sent} ${sent>1?'takes':'take'} to the Mini`);
  }catch(e){if(e.name!=='AbortError'){const b=e.status===507?'The Mini is out of room, so takes aren’t being copied.':'';if(copyBad!==(b||e.message))log('copying takes: '+e.message);copyBad=b||e.message}}
  finally{copying=false;kept('take-sent',takeSent);showCopies()}
}
const copySoon=(ms=3000)=>{clearTimeout(copyLater);copyLater=setTimeout(copyTakes,ms)};
/* Bringing takes back: ones this phone doesn't have, or has binned. */
async function fetchTakes(list){
  let got=0; for(const x of list){
    const t={...x.take}, song0=x.song, here=(await allTakes()).filter(o=>o.song===t.song), old=here.find(o=>o.id===t.id);
    if(song0.own){const s=await get('songs',song0.id); if(!s) await saveSong({...song0,key:song0.key??NaN,added:Date.now()}); else if(!(s.seconds>=t.b)){s.seconds=t.b;await saveSong(s)}}
    const rest=here.filter(o=>o.id!==t.id&&o.part===t.part&&!o.binned); delete t.binned; if(rest.some(o=>o.n===t.n)) t.n=Math.max(...rest.map(o=>o.n))+1; t.used=!!song0.own&&!rest.some(o=>o.used);
    if(old) await putTakes(ts=>ts.put(t));
    else{const y=new Int16Array(await(await ask(`/take/${t.id}/sound`,600000)).arrayBuffer()); if(y.length!==x.samples) throw new Error('only part of it arrived');
      await putTakes((ts,ps)=>{for(let k=0;k*PIECE<y.length;k++)ps.put(y.slice(k*PIECE,(k+1)*PIECE),[t.id,k]);ts.put(t)})}
    takeGone=takeGone.filter(i=>i!==t.id); kept('take-gone',takeGone); if(lastBinned?.takes.some(x=>x.id===t.id)) lastBinned=null; got++;
  } log(`fetched ${got} ${got>1?'takes':'take'} from the Mini`); return got;
}
const many=n=>n+(n>1?' takes':' take');
async function showCopies(){
  const b=$('copies'), here=await takesHere().catch(()=>[]); b.hidden=!mini||!(here.length||away?.length);
  b.textContent=!copyOn?'Takes aren’t copied to the Mini':waitingTakes>0?`${many(waitingTakes)} waiting to be copied to the Mini`:'Takes are copied to the Mini'; if(!$('copysheet').hidden) await drawCopies(here);
}
let copyNote='', fetchingTakes=false;
async function drawCopies(here){
  here??=await takesHere(); const have=new Set(here.filter(t=>!t.binned).map(t=>t.id)), onPhone=new Set((await allSongs()).map(s=>s.id)), miss=(away||[]).filter(x=>!have.has(x.take.id)), groups=new Map();
  for(const x of miss.filter(x=>!x.left)) groups.set(x.song.id,[...(groups.get(x.song.id)||[]),x]);
  const row=(name,what,list)=>el('div',{className:'row'},el('span',{className:'what'},el('b',{textContent:name}),el('span',{className:'soft',textContent:what})),el('button',{className:'out get',textContent:'Get',ariaLabel:`Get ${name}, ${what}`,onclick:async()=>{
    if(fetchingTakes) return; fetchingTakes=true; copyNote='Getting '+(list.length>1?'them':'it')+'…'; drawCopies();
    try{await fetchTakes(list);const s=list[0].song;copyNote=s.own||onPhone.has(s.id)||s.id==='example'?`Back on this phone, in “${name}”.`:`On this phone. Get the song “${name}” too, to hear ${list.length>1?'them':'it'}.`;drawSongs();copySoon(100)}catch(e){copyNote='Couldn’t get '+(list.length>1?'them all':'it')+': '+(e.name==='QuotaExceededError'?'the phone is out of room':/^only/.test(e.message)?e.message:'the Mini can’t be reached')+'.'} fetchingTakes=false; drawCopies()}}));
  const title=x=>x.song.title||'A song', binned=miss.filter(x=>x.left).sort((a,b)=>b.left-a.left);
  $('copyrows').replaceChildren(
    el('div',{className:'line'},el('span',{},'Keep a copy on the Mini',el('small',{textContent:copyOn?(waitingTakes>0?`${many(waitingTakes)} waiting. They go by themselves when Groovefool is open and Tailscale is on.`:'All copied.'):'Off. New takes stay on this phone only.'})),flip(copyOn,()=>{copyOn=!copyOn;kept('copies',copyOn);showCopies();if(copyOn)copyTakes(true)},'Keep a copy on the Mini')),
    ...(copyOn&&copyBad.startsWith('The Mini')?[el('p',{className:'soft',textContent:copyBad})]:[]), el('p',{className:'soft',role:'status',textContent:copyNote,hidden:!copyNote}),
    ...(groups.size?[field('Not on this phone',el('div',{},...[...groups.values()].map(l=>row(title(l[0]),many(l.length),l))))]:[]),
    ...(binned.length?[field('Binned',el('div',{},...binned.map(x=>row(title(x),`${x.take.part}, take ${x.take.n} · ${x.left} more ${x.left>1?'days':'day'}`,[x]))))]:[]));
}
$('copies').onclick=()=>{copyNote='';$('copysheet').hidden=false;drawCopies();copyTakes(true)};
$('copydone').onclick=$('copyshade').onclick=()=>{$('copysheet').hidden=true};
setInterval(()=>{if(!document.hidden)copyTakes()},20000); showCopies(); copySoon(1500);
