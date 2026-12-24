'use strict';
/* Songs that arrive by themselves. The Mini offers its finished songs at a private address only your own devices can reach; this looks
   there whenever the Songs page is showing. The address is kept on this phone, never in these files. A song you've removed doesn't
   come back by itself: it's listed with a Get button instead. */
const kept=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||'null');v===null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch(e){return null}};
let mini=kept('mini'), had=kept('mini-had')||{}, far=[], fetching=false, reached=null, missed=0; // had: which version of each song this phone has been given
const note=s=>{$('note').textContent=s}, onSongs=()=>!$('songs').hidden&&!document.hidden;
const ask=(path,ms)=>fetch(mini+path,{signal:AbortSignal.timeout(ms),cache:'no-store',credentials:'omit'}).then(r=>{if(!r.ok)throw new Error('the Mini said '+r.status);return r});
let again=0;
async function lookAtMini(tapped){
  if(!mini||fetching||!(tapped||onSongs())) return; fetching=true; clearTimeout(again);
  try{
    const list=await(await ask('/songs',8000)).json(), here=new Map((await allSongs()).map(s=>[s.id,s]));
    if(reached!==true)log('reached the Mini: '+list.length+' songs'); reached=true; missed=0;
    for(const s of list) if(here.get(s.id)?.size===s.size) had[s.id]=s.stamp; // added by hand earlier
    kept('mini-had',had); far=list.filter(s=>!here.has(s.id)&&had[s.id]); const fresh=list.filter(s=>had[s.id]!==s.stamp); let got=0;
    for(const s of fresh){if(!onSongs())break;await collect(s,fresh.length>1?` (${got+1} of ${fresh.length})`:'');got++}
    if(got)note(got>1?got+' songs arrived from the Mini.':`“${fresh[0].title}” arrived from the Mini.`);else if(tapped)note('Connected to the Mini. Nothing new.');
  }catch(e){if(reached!==false||tapped)log('the Mini: '+e.message);reached=false;
    /* Tailscale can be set to wake when this asks for the Mini, which takes a moment: so ask again soon, twice, before giving up. */
    if(!e.message.startsWith('Couldn')&&missed++<2){if(tapped)note('Waiting for Tailscale…');again=setTimeout(()=>lookAtMini(tapped),2500)}
    else if(tapped||/^Couldn/.test(e.message))note(e.message.startsWith('Couldn')?e.message:'Couldn’t reach the Mini. Is Tailscale on, on this phone?')}
  finally{fetching=false;showMini();drawSongs()}
}
async function collect(s,which=''){
  note(`Getting “${s.title}”${which}…`);
  try{await addFile(await(await ask('/song/'+s.id,600000)).blob())}catch(e){throw new Error(`Couldn’t get “${s.title}”: ${e.name==='QuotaExceededError'?'the phone is out of room':e.message}.`)}
  had[s.id]=s.stamp;kept('mini-had',had);far=far.filter(x=>x.id!==s.id);log('got '+s.title);drawSongs();
}
const farRow=s=>el('div',{className:'row far'},el('span',{className:'what'},el('b',{textContent:s.title}),el('span',{className:'soft',textContent:'On the Mini'})),
  el('button',{className:'out get',textContent:'Get',ariaLabel:'Get '+s.title,onclick:async()=>{if(fetching)return;fetching=true;try{await collect(s);note(`“${s.title}” is on this phone.`)}catch(e){note(e.message)}finally{fetching=false}}}));
function showMini(){$('mini').textContent=!mini?'Connect to the Mini':reached===false?(missed>2?'Can’t reach the Mini just now':'Looking for the Mini…'):'Connected to the Mini'}
$('mini').onclick=()=>{
  const v=prompt(mini?'The Mini’s address. Clear it to disconnect.':'Paste the Mini’s address',mini?mini.replace('https://',''):''); if(v===null) return;
  const t=v.trim().replace(/\/+$/,''); if(!t){mini=null;reached=null;far=[];kept('mini',null);showMini();drawSongs();note('Disconnected from the Mini.');return}
  try{const u=new URL(/^https?:\/\//.test(t)?t:'https://'+t);if(u.protocol!=='https:'&&u.hostname!=='127.0.0.1')throw 0;mini=u.origin}catch(e){note('That doesn’t look like an address.');return}
  kept('mini',mini);reached=null;missed=0;note('Looking for the Mini…');lookAtMini(true);
};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)missed=0;lookAtMini()}); setInterval(lookAtMini,30000); showMini(); drawSongs(); lookAtMini();
