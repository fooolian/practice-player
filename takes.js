'use strict';
/* Your own takes. Kept apart from the songs, in their own store, so nothing that happens to a song can touch them. The Mini gets a second copy (copies.js).
   takes: {id, song, part, n, what (how much of the song, in words), a, b (seconds in the song), speed, semis (what the song was playing at),
           late (ms: how late this phone hears itself, when it was made), measured, nudge (ms, yours; + is later), vol (dB, yours), used, binned (when), state: 'recording' until it's finished}
   pieces: [take, 0], [take, 1]...: the sound as the microphone gave it, 16-bit, two seconds each, saved while you sing, so a crash loses two seconds at most.
           [take, 'song']: the same, changed to the song's own speed and key, if it was playing at another.
   The sound starts LEAD seconds before the song reached a. */
const LEAD=.5, PIECE=RATE*2, FADE=441;
let tdb=null, takes=[]; // takes: those of the song that's open, oldest first, without the binned ones
async function openTakes(){
  if(tdb) return tdb; const r=indexedDB.open('practice-takes',1);
  r.onupgradeneeded=()=>{r.result.createObjectStore('takes',{keyPath:'id'});r.result.createObjectStore('pieces')};
  tdb=await wait(r); tdb.onclose=()=>{tdb=null}; return tdb;
}
async function putTakes(fn){
  const d=await openTakes(); let t; try{t=d.transaction(['takes','pieces'],'readwrite',{durability:'strict'})}catch(e){tdb=null;t=(await openTakes()).transaction(['takes','pieces'],'readwrite')}
  fn(t.objectStore('takes'),t.objectStore('pieces')); return new Promise((yes,no)=>{t.oncomplete=()=>yes();t.onerror=t.onabort=()=>no(t.error||new Error('not saved'))});
}
const allTakes=async()=>wait((await openTakes()).transaction('takes').objectStore('takes').getAll());
const plainTake=t=>{const {raw,...rest}=t;return rest}; // raw: the sound itself, held only while the phone hasn't managed to save it
const saveTake=t=>putTakes(ts=>ts.put(plainTake(t))).catch(e=>log('take not saved: '+e.message));
const ofTake=id=>IDBKeyRange.bound([id],[id,[]]);
const deleteTake=id=>putTakes((ts,ps)=>{ts.delete(id);ps.delete(ofTake(id))});
const takesOf=n=>takes.filter(t=>t.part===n), usedTake=n=>takes.find(t=>t.part===n&&t.used);
async function soundOf(t){
  if(t.raw) return t.raw; const got=await wait((await openTakes()).transaction('pieces').objectStore('pieces').getAll(IDBKeyRange.bound([t.id,0],[t.id,1e9])));
  if(!got.length) throw new Error('its sound is missing'); return joined(got);
}
function joined(list){const x=new Int16Array(list.reduce((n,p)=>n+p.length,0));let at=0;for(const p of list){x.set(p,at);at+=p.length}return x}
/* Takes that were cut off (the phone closed Groovefool, or ran out of battery) are finished from what was saved. Binned ones go for good after a week. */
async function findTakes(s){
  const all=(await allTakes()).filter(t=>t.song===s.id); let mended=0;
  for(const t of all){
    if(t.binned&&Date.now()-t.binned>7*864e5){forgotten(t.id);await deleteTake(t.id).catch(()=>{});t.gone=true;continue}
    if(t.state!=='recording') continue;
    let len=0; try{len=(await soundOf(t)).length/RATE}catch(e){if(!e.message.includes('missing')){log('a take that was cut off couldn’t be read: '+e.message);continue}}
    const secs=(len-LEAD-t.late/1000)*t.speed/100;
    if(secs<.5){await deleteTake(t.id).catch(()=>{});t.gone=true;continue}
    t.b=t.b==null?t.a+secs:Math.min(t.b,t.a+secs); delete t.state; for(const o of all)if(o.part===t.part&&o.used){o.used=false;await saveTake(o)} t.used=true; await saveTake(t); mended++;
    if(s.own&&!(s.seconds>0)){s.seconds=t.b;await saveSong(s)} log(`finished a take that was cut off: ${t.part} ${t.n}, ${secs.toFixed(1)}s`);
  }
  return {list:all.filter(t=>!t.gone&&!t.binned).sort((x,y)=>x.id-y.id),mended};
}
/* The song may have been slower or in another key while you sang: this brings the take to the song's own speed and key, once, and keeps the result. */
async function inSongTime(t){
  const x=await soundOf(t); if(t.speed===100&&!t.semis) return x;
  const have=await wait((await openTakes()).transaction('pieces').objectStore('pieces').get([t.id,'song'])).catch(()=>null); if(have) return have;
  const out=await new Promise((yes,no)=>{const w=new Worker('stretch.js'),got=[],end=()=>w.terminate(); w.onerror=e=>{end();no(new Error(e.message||'the sound engine didn’t start'))};
    // it works in pairs, left and right: both are the same here
    w.onmessage=({data:m})=>{if(m.error){end();no(new Error(m.error))}else if(m.piece){const y=new Int16Array(m.piece.length/2);for(let i=0;i<y.length;i++)y[i]=m.piece[i*2];got.push(y)}else if(m.end){end();yes(joined(got))}};
    const L=x.slice(),R=x.slice(); w.postMessage({channels:[L,R],rate:RATE,speed:100/t.speed,semitones:-t.semis},[L.buffer,R.buffer])});
  await putTakes((_,ps)=>ps.put(out,[t.id,'song'])).catch(e=>log('changed take not kept: '+e.message)); return out;
}
/* A take ready to play: lined up with the song, as loud as the numbers allow, with soft ends. up: by how many dB that turned it up. loud: its level in dB, by the same sum as the song's parts. */
async function fitTake(t){
  const x=await inSongTime(t), k=t.speed/100, from=Math.round(t.a*RATE), n=Math.max(1,Math.round(t.b*RATE)-from), off=Math.round((LEAD+(t.late-t.nudge)/1000)*k*RATE), data=new Int16Array(n);
  let top=1; for(let i=Math.max(0,-off);i<n&&off+i<x.length;i++) top=Math.max(top,Math.abs(x[off+i]));
  const up=32000/top, have=Math.min(n,x.length-off); for(let i=Math.max(0,-off);i<have;i++) data[i]=x[off+i]*up*Math.min(1,i/FADE,(have-i)/FADE);
  const step=RATE/FINE, env=new Float32Array(Math.ceil(n/step)); for(let j=0;j<env.length;j++){let m=0;for(let i=j*step,e=Math.min(n,i+step);i<e;i+=5)m=Math.max(m,Math.abs(data[i]));env[j]=m/32768}
  return {from,data,env,up:20*Math.log10(up),...liveOf(data,from)};
}
/* As whenAll does for the song's parts: how loud, and when it's heard. Times are the song's. */
function liveOf(x,from){
  const step=RATE/10, K=Math.ceil(length*10)||Math.ceil((from+x.length)/step), loud=new Float32Array(K).fill(-100), k0=Math.floor(from/step), list=[];
  for(let k=k0;k<K;k++){let s=0,c=0;for(let i=Math.max(0,k*step-from),z=Math.min(x.length,(k+1)*step-from);i<z;i+=4){s+=x[i]*x[i];c++} if(c){loud[k]=10*Math.log10(s/c/1073741824+1e-10);list.push(loud[k])}}
  list.sort((a,b)=>a-b); const own=list[Math.floor(list.length*.95)]??-100; return {live:{loud,own,comes:heardTimes(loud,own-30)},loudness:own};
}
