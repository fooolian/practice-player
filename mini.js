'use strict';
/* Songs that arrive by themselves. The Mini offers its finished songs at a private address only your own devices can reach; this looks
   there whenever the Songs page is showing. The address is kept on this phone, never in these files. A song you've removed doesn't
   come back by itself: it's listed with a Get button instead. */
let mini=kept('mini'), had=kept('mini-had')||{}, far=[], fetching=false, reached=null, missed=0; // had: which version of each song this phone has been given
const note=s=>{$('note').textContent=s}, onSongs=()=>!$('songs').hidden&&!document.hidden;
const ask=(path,ms)=>fetch(mini+path,{signal:AbortSignal.timeout(ms),cache:'no-store',credentials:'omit'}).then(r=>{if(!r.ok)throw new Error('the Mini said '+r.status);return r});
let again=0;
async function lookAtMini(tapped){
  if(!mini||fetching||!(tapped||onSongs())) return; fetching=true; clearTimeout(again);
  try{
    const list=await(await ask('/songs',8000)).json(); await carryShelf(); await carry(list); const cleared=await letGoOf(list); const here=new Map((await allSongs()).map(s=>[s.id,s]));
    if(reached!==true)log('reached the Mini: '+list.length+' songs'); reached=true; missed=0;
    for(const s of list) if(here.get(s.id)?.size===s.size) had[s.id]=s.stamp; // added by hand earlier
    kept('mini-had',had); far=list.filter(s=>!here.has(s.id)&&had[s.id]); const fresh=list.filter(s=>had[s.id]!==s.stamp); let got=0;
    for(const s of fresh){if(!onSongs())break;if(await bring(s,fresh.length>1?` (${got+1} of ${fresh.length})`:''))got++}
    if(got)await carry(list); // a song that comes back brings your changes with it
    if(got)note(got>1?got+' songs arrived from the Mini.':`“${fresh[0].title}” arrived from the Mini.`);else if(cleared)note(cleared>1?cleared+' old versions cleared away.':'An old version cleared away.');else if(tapped)note('Connected to the Mini. Nothing new.');
  }catch(e){if(reached!==false||tapped)log('the Mini: '+e.message);reached=false;
    /* Tailscale can be set to wake when this asks for the Mini, which takes a moment: so ask again soon, twice, before giving up. */
    if(!e.message.startsWith('Couldn')&&missed++<2){if(tapped)note('Waiting for Tailscale…');again=setTimeout(()=>lookAtMini(tapped),2500)}
    else if(tapped||/^Couldn/.test(e.message))note(e.message.startsWith('Couldn')?e.message:'Couldn’t reach the Mini. Is Tailscale on, on this phone?')}
  finally{fetching=false;showMini();drawSongs();if(reached)copyTakes(true);else showCopies()}
}
/* Your changes, the same on every device. The Mini keeps the newest of each thing (loops, sections, words, mix, speed, key...); this sends
   what changed here and takes in what changed elsewhere. 'dirty': something here hasn't reached the Mini yet. 'got': the Mini's count when we last looked. */
let carrying=false, later=0;
const isOpen=id=>!$('player').hidden&&song?.id===id;
const inMiddle=()=>live||tapping!==null||hand!==null||held||Pads.busy()||Page.busy()||Ducks.busy()||Tempo.busy()||Jog.busy()||!$('wordsheet').hidden||Writing.busy();
async function carry(list){
  if(carrying) return; carrying=true; let took=0;
  if(live){carrying=false;return} try{for(const s of await allSongs()){const f=list.find(x=>x.id===s.id);if(!f||f.mine===undefined)continue;const m=isOpen(s.id)?my:(s.my||{});if(!m.when)dated(m);if(m.dirty||(m.got||0)!==f.mine)try{took+=await exchange(s.id,m)}catch(e){refusedOne(e,s)}}}
  catch(e){log('carrying changes: '+e.message)}finally{carrying=false} if(took)log('changes taken in for '+took+(took>1?' songs':' song'));
}
/* Songs the Mini has put away go from this device too. Anything you changed in one is sent to the Mini first; if that fails, the song stays for now. */
async function letGoOf(list){
  let n=0; try{const old=await(await ask('/gone',8000)).json(), on=new Set(list.map(s=>s.id));
    const sung=new Set((await allTakes()).map(t=>t.song)); // a song you've recorded over stays, so your takes keep their place
    for(const s of await allSongs()){const o=!s.own&&!sung.has(s.id)&&!on.has(s.id)&&old.find(x=>x.id?x.id===s.id:x.title===s.title); if(!o) continue; const m=s.my||{};if(!m.when)dated(m);
      if(o.id&&m.dirty) try{await exchange(s.id,m)}catch(e){refusedOne(e,s);continue} await removeSong(s.id); delete had[s.id]; kept('mini-had',had); n++; log('cleared away '+s.title)}}
  catch(e){log('clearing away: '+e.message)} return n;
}
/* The Mini answered, but wouldn't take this song's changes: they stay here, marked, and the other songs still get their turn. Anything else means it can't be reached, so there's no point in asking for the rest. */
function refusedOne(e,s){if(!/^the Mini said/.test(e.message))throw e;log(`changes to ${s.title} not taken: ${e.message}`)}
async function exchange(id,m){
  if(isOpen(id)&&inMiddle()) return 0; const sent={...m.when}, body={}; for(const k in sent){const v=carried(m,k);body[k]=[sent[k],v===undefined?null:v]}
  const r=await fetch(mini+'/mine/'+id,{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(8000),cache:'no-store',credentials:'omit'}); if(!r.ok) throw new Error('the Mini said '+r.status);
  const back=await r.json(), open=isOpen(id); if(open&&inMiddle()) return 0;
  // read it again: it may have been opened, closed or changed while the Mini was answering
  const s=open?song:await get('songs',id); if(!s) return 0; const now=open?my:(s.my||{}); now.when??={}; const got=[];
  for(const [k,[when,v]] of Object.entries(back.things)){if(!(k in CARRIED)||now.when[k]!==sent[k])continue;const mine=carried(now,k);if(JSON.stringify(mine===undefined?null:mine)!==JSON.stringify(v))got.push([k,v]);now.when[k]=when}
  now.got=back.n; now.dirty=Object.keys(now.when).some(k=>now.when[k]!==back.things[k]?.[0]);
  if(open) takeIn(got); else for(const [k,v] of got){if(v===null)delete now[k];else now[k]=v}
  s.my=now; await saveSong(s); return got.length?1:0;
}
/* While a song is open: a few seconds after you change something, and now and then in case another device changed it. */
function carrySoon(ms=2500){clearTimeout(later);later=setTimeout(carryOpen,ms)}
async function carryOpen(){
  if(!mini||carrying||$('player').hidden||!song||song===EXAMPLE||song.own||live||!my) return; const id=song.id; carrying=true;
  try{if(my.dirty)await exchange(id,my);else if(!document.hidden){const f=(await(await ask('/songs',8000)).json()).find(x=>x.id===id);if(f?.mine!==undefined&&isOpen(id)&&(my.got||0)!==f.mine)await exchange(id,my)}}
  catch(e){}finally{carrying=false} // no Mini just now: it stays marked, and goes next time
}
async function collect(s,which=''){
  note(`Getting “${s.title}”${which}…`);
  try{await addFile(await(await ask('/song/'+s.id,600000)).blob())}catch(e){throw new Error(`Couldn’t get “${s.title}”: ${e.name==='QuotaExceededError'?'the phone is out of room':e.message}.`)}
  had[s.id]=s.stamp;kept('mini-had',had);far=far.filter(x=>x.id!==s.id);log('got '+s.title);drawSongs();
}
/* A song still on the Mini. Its name brings it and opens it; Get only brings it. Neither waits for whatever else is being fetched. arriving: on their way now. openNext: the one to open when it's here, unless you've opened another since. */
const arriving=new Set(); let openNext=null;
async function bring(s,which){
  if(arriving.has(s.id)) return false; arriving.add(s.id); drawSongs();
  try{
    await collect(s,which); if(openNext?.id!==s.id) return true; const mine=openNext.turn===turn; openNext=null; let got=await get('songs',s.id);
    if(mine&&got&&s.mine)try{const m=got.my||{};if(!m.when)dated(m);await exchange(s.id,m);got=await get('songs',s.id)}catch(e){} // your changes first, so it opens as you left it
    if(mine&&got&&onSongs()) openSong(got); return true;
  }finally{arriving.delete(s.id);if(openNext?.id===s.id)openNext=null;drawSongs()}
}
const fetchOne=async(s,open)=>{if(open)openNext={id:s.id,turn};try{if(arriving.has(s.id))drawSongs();else if(await bring(s)&&onSongs())note(`“${s.title}” is here.`)}catch(e){note(e.message)}};
const farRow=s=>{const on=arriving.has(s.id);return el('div',{className:'row far'},el('button',{className:'what',onclick:()=>fetchOne(s,true)},el('b',{textContent:s.title}),el('span',{className:'soft',textContent:!on?'On the Mini':openNext?.id===s.id?'Coming from the Mini, then it opens…':'Coming from the Mini…'})),
  el('button',{className:'out get',textContent:'Get',ariaLabel:'Get '+s.title,disabled:on,onclick:()=>fetchOne(s,false)}))};
function showMini(){$('mini').textContent=!mini?'Connect to the Mini':reached===false?(missed>2?'Can’t reach the Mini just now':'Looking for the Mini…'):'Connected to the Mini'}
$('mini').onclick=()=>{
  const v=prompt(mini?'The Mini’s address. Clear it to disconnect.':'Paste the Mini’s address',mini?mini.replace('https://',''):''); if(v===null) return;
  const t=v.trim().replace(/\/+$/,''); if(!t){mini=null;reached=null;far=[];away=null;kept('mini',null);showMini();showCopies();drawSongs();note('Disconnected from the Mini.');return}
  try{const u=new URL(/^https?:\/\//.test(t)?t:'https://'+t);if(u.protocol!=='https:'&&u.hostname!=='127.0.0.1')throw 0;mini=u.origin}catch(e){note('That doesn’t look like an address.');return}
  kept('mini',mini);reached=null;missed=0;note('Looking for the Mini…');lookAtMini(true);
};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)missed=0;lookAtMini();carryOpen()}); setInterval(()=>{if(!document.hidden)carryOpen()},20000); setInterval(lookAtMini,30000); showMini(); drawSongs(); addEventListener('DOMContentLoaded',lookAtMini); // once every file is in: it uses things from later ones
