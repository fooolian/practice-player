'use strict';
/* Songs kept on this phone. 'songs' holds the small details and your settings; 'files' holds the sound.
   A song file is: "PRSONG01", the length of the details (4 bytes), the details as JSON, then short FLAC pieces one after another. */
const RATE=44100;
let db=null;
const kept=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||'null');v===null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch(e){return null}}; // small things, kept on this device outside the song store
const wait=r=>new Promise((yes,no)=>{r.onsuccess=()=>yes(r.result);r.onerror=()=>no(r.error)});
async function openStore(){
  if(db) return db;
  const r=indexedDB.open('practice',1);
  r.onupgradeneeded=()=>{r.result.createObjectStore('songs',{keyPath:'id'});r.result.createObjectStore('files')};
  db=await wait(r); db.onclose=()=>{db=null}; navigator.storage?.persist?.().catch(()=>{}); return db;
}
const get=async(store,key)=>wait((await openStore()).transaction(store).objectStore(store).get(key));
const allSongs=async()=>wait((await openStore()).transaction('songs').objectStore('songs').getAll());
async function write(fn){const t=(await openStore()).transaction(['songs','files'],'readwrite');fn(t.objectStore('songs'),t.objectStore('files'));
  return new Promise((yes,no)=>{t.oncomplete=()=>yes();t.onerror=t.onabort=()=>no(t.error||new Error('not saved'))})}
const saveSong=s=>write(songs=>songs.put(s));
const removeAll=()=>write((songs,files)=>{songs.clear();files.clear()});
const removeSong=id=>write((songs,files)=>{songs.delete(id);files.delete(id)});

async function readDetails(file){
  const head=new DataView(await file.slice(0,12).arrayBuffer());
  let magic=''; for(let i=0;i<8&&i<head.byteLength;i++) magic+=String.fromCharCode(head.getUint8(i));
  if(magic!=='PRSONG01') throw new Error('it isn’t a song prepared by the Mini');
  const n=head.getUint32(8,true), d=JSON.parse(await file.slice(12,12+n).text());
  if(file.size!==12+n+d.bytes) throw new Error('part of the file is missing. Send it again');
  return {details:d,start:12+n};
}
/* Adding a newer copy of a song you already have keeps your loops and settings. */
async function addFile(file){
  const {details:d}=await readDetails(file), old=await get('songs',d.id);
  const s={...d,parts:undefined,size:file.size,added:old?.added||Date.now(),my:old?.my||{}};
  const blob=new Blob([await file.arrayBuffer()]); // our own copy: the picked file can vanish later
  await write((songs,files)=>{songs.put(s);files.put(blob,d.id)});
  return s;
}
/* Turns a song into parts: 16-bit, one pair of channels each. Short pieces, one at a time, so memory never jumps. */
async function decodeSong(id,progress,given){ // 'given': the file itself, for splitter-compare
  const blob=given||await get('files',id); if(!blob) throw new Error('its sound isn’t on this phone');
  const {details:d,start}=await readDetails(blob), dec=new OfflineAudioContext(2,1,RATE), total=d.parts.reduce((n,p)=>n+p.pieces.length,0); let done=0;
  const parts=[];
  for(const p of d.parts){
    const ch=[new Int16Array(d.samples),new Int16Array(d.samples)]; let at=0;
    for(const [from,size] of p.pieces){
      const b=await dec.decodeAudioData(await blob.slice(start+from,start+from+size).arrayBuffer());
      const want=Math.min(d.piece,d.samples-at); if(Math.abs(b.length-want)>1) throw new Error(`a piece is ${b.length} long, not ${want}`);
      for(let c=0;c<2;c++){const x=b.getChannelData(Math.min(c,b.numberOfChannels-1)),y=ch[c],n=Math.min(b.length,d.samples-at);for(let i=0;i<n;i++)y[at+i]=Math.max(-32768,Math.min(32767,Math.round(x[i]*32768)))}
      at+=d.piece; progress?.(++done/total);
    }
    parts.push({name:p.name,channels:ch});
  }
  return {parts,gain:d.gain,peaks:d.peaks};
}
/* The built-in example, so there's something to play before any song arrives. */
const EXAMPLE={id:'example',title:'Example tune',artist:'Built in',bpm:100,key:0,minor:false,seconds:38.4,beats:null,
  lyrics:[{a:0.0,text:'Kettle on, the street still grey'},{a:4.8,text:'One light over the harbour wall'},{a:9.6,text:'Nothing here to put away'},{a:14.4,text:'Nobody waiting for a call'},{a:19.2,text:'Slow morning, take your time'},{a:24.0,text:'The day will find you anyway'},{a:28.8,text:'Coat on the hook, key in the door'},{a:33.6,text:'I know the way'}].map(l=>({...l,w:l.text.split(' ').slice(1).map((_,i)=>[i+1,+((i+1)*.6).toFixed(1)])}))}; // made-up words, like the tune: one a beat
function exampleSong(){
  const t=makeTune(RATE), n=t.parts[0].data.length, peaks=[];
  const parts=t.parts.map(p=>({name:{'Lead voice':'Voice',Backing:'Other'}[p.name]||p.name,channels:[0,1].map(()=>{const y=new Int16Array(n);for(let i=0;i<n;i++)y[i]=Math.max(-32768,Math.min(32767,p.data[i]*32767));return y})}));
  for(let k=0;k<300;k++){let m=0;for(let i=Math.floor(k*n/300);i<(k+1)*n/300;i+=7){let s=0;for(const p of parts)s+=p.channels[0][i]||0;m=Math.max(m,Math.abs(s))}peaks.push(m)}
  const top=Math.max(...peaks,1); return {parts,gain:.55,peaks:peaks.map(m=>m/top)};
}
