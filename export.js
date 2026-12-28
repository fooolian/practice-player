'use strict';
/* Saving or sending: the song as you hear it, the original, or one part, as a WAV file through the phone's own Share sheet.
   Worked out 20 seconds at a time from the stored song, so memory never jumps. At the speed and key you've set, or the song's own;
   changing them uses the same engine as playing does, run flat out in the background (stretch.js).
   Two taps, because a phone only opens its Share sheet straight from a tap, and making the file takes a moment. */
let made=null, making=0;
let how='set';
const changed=()=>settings.speed!==100||settings.semis!==0, atNow=()=>[settings.speed!==100?percent(settings.speed):'',settings.semis?(song.own&&my.key==null?'key '+sign(settings.semis):'in '+keyName((my.key??song.key)+settings.semis,song.minor)):''].filter(Boolean).join(', ');
/* gives(name): how loud and where each part should be, or null to leave it out */
/* sung: your own takes that play: [{name, from, data, gain}]. Each silences the song's own part where it plays, exactly as the player does. */
/* master: {tone, vol}, for My mix. */
/* tones(name, whether it's your take): its EQ, compressor and reverb, if any; room: the reverb's settings */
async function makeWav(s,gives,progress,whole,at,sung=[],tones=()=>null,room=null,master=null){
  const blob=s.own?null:await get('files',s.id); if(!blob&&!s.own) throw new Error('its sound isn’t on this phone');
  const {details:d,start}=blob?await readDetails(blob):{details:{parts:[],samples:Math.round(s.seconds*RATE),piece:RATE*20,gain:1}},mine=sung.map(t=>({...t,g:gives(t.name)})).filter(t=>t.g&&t.g.vol>0),dec=new OfflineAudioContext(2,1,RATE),use=d.parts.map(p=>({p,g:gives(p.name)})).filter(x=>x.g&&x.g.vol>0),count=Math.ceil(d.samples/d.piece);
  if(!use.length&&!mine.length) throw new Error('every part is off');
  const all=master?.tone?.reverb, wet=!!all||[...use.map(({p})=>tones(p.name)),...mine.map(t=>tones(t.name,true))].some(t=>t?.reverb), sends=[], heard=g=>master&&{...master,by:(s.gain??d.gain)*.94/g};
  const pass=async(gain,share,from)=>{const level=gain,last=at?null:Room.finish(heard(gain));let peak=0;const out=[],hall=wet&&!at?Room.answer(room):null; for(const x of [...use,...mine]){const t=x.p?tones(x.p.name):tones(x.name,true),c=Comp.full(t?.comp);x.eq=Room.filter(t,at?.semis);x.send=Room.send(t?.reverb)+Room.send(all);x.comp=c&&Comp.make(RATE);x.comp?.set(c,x.p?1:x.gain,at?.speed??1,at?.semis)} sends.length=0;
    for(let k=0;k<count;k++){const n=Math.min(d.piece,d.samples-k*d.piece),L=new Float32Array(n),R=new Float32Array(n),S=wet?new Float32Array(n):null;
      // In the same order as when it plays: silent where your take is, then pan (the sums the phone's own control does), EQ, compressor, volume, and the reverb's share.
      const put=(l,r,m,from,{g,eq,comp,send},v)=>{const x=g.pan||0; if(x){const t=(x<=0?x+1:x)*Math.PI/2,c=Math.cos(t),q=Math.sin(t);for(let i=0;i<m;i++){const u=l[i],w=r[i];l[i]=x<0?u+w*c:u*c;r[i]=x<0?w*q:w+u*q}}
        eq?.(l,0);eq?.(r,1);comp?.run(l,r,m); for(let i=0;i<m;i++){const a=l[i]*v,z=r[i]*v;L[from+i]+=a;R[from+i]+=z;if(send)S[from+i]+=(a+z)*.5*send}};
      for(const x of use){const [a,z]=x.p.pieces[k],b=await dec.decodeAudioData(await blob.slice(start+a,start+a+z).arrayBuffer()),l=b.getChannelData(0),r=b.numberOfChannels>1?b.getChannelData(1):l.slice(),m=Math.min(n,b.length),over=sung.find(t=>t.name===x.p.name);
        if(over)for(let i=Math.max(0,over.from-k*d.piece),A=over.from-k*d.piece,Z=Math.min(m,A+over.data.length);i<Z;i++){const q=Math.max(0,1-Math.min(i-A,A+over.data.length-i)/FADE);l[i]*=q;r[i]*=q}
        put(l,r,m,0,x,x.g.vol*gain)}
      for(const x of mine){const o=k*d.piece-x.from,i0=Math.max(0,-o),z=Math.min(n,x.data.length-o),quiet=x.eq||x.comp; if(z<=i0&&!quiet) continue; // with an EQ or compressor, also what rings on after it
        const l=new Float32Array(n);for(let i=i0;i<z;i++)l[i]=x.data[o+i]/32768;put(l,l.slice(),n,0,x,x.g.vol*x.gain*level)}
      const add=(L,R)=>{last?.(L,R);const n=L.length,y=new Int16Array(n*2);for(let i=0;i<n;i++){const u=L[i],w=R[i];peak=Math.max(peak,Math.abs(u),Math.abs(w));y[i*2]=Math.max(-32768,Math.min(32767,Math.round(u*32768)));y[i*2+1]=Math.max(-32768,Math.min(32767,Math.round(w*32768)))}
      out.push(y)};
      if(hall){const [l,r]=hall.push(S);for(let i=0;i<n;i++){L[i]+=l[i];R[i]+=r[i]}} else if(wet) sends.push(Int16Array.from(S,v=>Math.max(-32768,Math.min(32767,Math.round(v*16384))))); // half size, so a loud one fits
      add(L,R); if(hall&&k===count-1) add(...hall.push(new Float32Array(hall.tail))); progress(from+(k+1)/count*share)} // the room dies away after the last note
    return {out,peak}};
  // Parts all share one level, so they still add up to the song. A mix that would be too loud for the file is made again, a little quieter.
  const gain=whole?d.gain:Math.min(1,d.gain),first=at?.25:1; let used=gain,{out,peak}=await pass(gain,first,0); if((whole||sung.length)&&peak>1) ({out}=await pass(used=gain*.99/peak,first,0));
  if(at){out=await stretched(out,d.samples,at,p=>progress(first+p*(1-first)),wet?{sends,room}:null,heard(used))}
  const n=out.reduce((a,b)=>a+b.length/2,0), bytes=n*4,h=new DataView(new ArrayBuffer(44)),w=(o,t)=>[...t].forEach((c,i)=>h.setUint8(o+i,c.charCodeAt(0)));
  w(0,'RIFF');h.setUint32(4,36+bytes,true);w(8,'WAVEfmt ');h.setUint32(16,16,true);h.setUint16(20,1,true);h.setUint16(22,2,true);h.setUint32(24,RATE,true);h.setUint32(28,RATE*4,true);h.setUint16(32,4,true);h.setUint16(34,16,true);w(36,'data');h.setUint32(40,bytes,true);
  return new Blob([h,...out],{type:'audio/wav'});
}
/* Pairs of samples in, pairs out, at another speed (1: the same) and key (in semitones). */
let helper=null;
function stretched(pieces,n,at,progress,hall,master){
  helper?.terminate(); const w=helper=new Worker('stretch.js'), L=new Int16Array(n), R=new Int16Array(n); let i=0;
  for(const p of pieces.splice(0)) for(let k=0;k<p.length;k+=2){L[i]=p[k];R[i++]=p[k+1]}
  const S=hall&&joined(hall.sends);
  return new Promise((yes,no)=>{const out=[],end=()=>{w.terminate();if(helper===w)helper=null};
    w.onerror=e=>{end();no(new Error(e.message||'the sound engine didn’t start'))};
    w.onmessage=e=>{const m=e.data;if(m.error){end();no(new Error(m.error))}else if(m.piece){out.push(m.piece);progress(m.done)}else if(m.end){end();yes(out)}};
    w.postMessage({channels:S?[L,R,S]:[L,R],room:hall?.room,master,rate:RATE,speed:at.speed,semitones:at.semis},S?[L.buffer,R.buffer,S.buffer]:[L.buffer,R.buffer])});
}
async function prepareOut(label,gives,whole,withTakes,tones,room,master){
  const mine=++making,s=song,at=how==='set'&&changed()?{speed:settings.speed/100,semis:settings.semis}:null; if(at)label+=` (${atNow().replace('♯','#').replace('♭','b')})`; helper?.terminate(); helper=null; made=null; $('outgo').hidden=true; $('outnote').textContent=`Making “${label}”…`;
  try{const sung=withTakes?await sungNow(whole):[];const b=await makeWav(s,gives,p=>{if(mine===making)$('outnote').textContent=`Making “${label}”… ${Math.min(100,Math.round(p*100))}%`},whole,at,sung,tones,room,master); if(mine!==making) return;
    made=new File([b],`${s.title} - ${label}.wav`.replace(/[\/:\\]/g,'-'),{type:'audio/wav'});
    $('outnote').textContent=`“${label}” is ready: ${Math.round(b.size/1e6)} MB.`; $('outgo').textContent='Save or send '+label; $('outgo').hidden=false; $('outgo').scrollIntoView({block:'nearest'}); log(`made ${label}: ${Math.round(b.size/1e6)} MB`)}
  catch(e){if(mine!==making)return;log('making a file failed: '+e.message);$('outnote').textContent=`Couldn’t make “${label}”: ${e.message}.`}
}
$('outgo').onclick=async()=>{
  if(!made) return;
  try{if(navigator.canShare?.({files:[made]})){await navigator.share({files:[made]});log('shared '+made.name)}
    else{const u=URL.createObjectURL(made),a=el('a',{href:u,download:made.name});a.click();setTimeout(()=>URL.revokeObjectURL(u),60000);$('outnote').textContent='Saved to your downloads.'}}
  catch(e){if(e.name!=='AbortError'){log('sharing failed: '+e.name+' '+e.message);$('outnote').textContent='The Share sheet didn’t open. Tap once more.'}}
};
document.querySelectorAll('[data-how]').forEach(b=>b.onclick=()=>{how=b.dataset.how;making++;made=null;$('outgo').hidden=true;drawOuts()});
function drawOuts(){
  $('outhow').hidden=true;
  const row=(label,about,fn)=>el('div',{className:'row'},el('button',{onclick:fn},el('b',{textContent:label}),...(about?[el('span',{className:'soft',textContent:about})]:[])));
  if(song===EXAMPLE||busy||!length){$('outs').replaceChildren();$('outnote').textContent=busy?'Wait until the song has opened.':song.own?'Nothing recorded yet.':'The example tune can’t be saved. Your own songs can.';return}
  const set=changed(); $('outhow').hidden=!set; document.querySelector('[data-how=own]').textContent=song.own?'As sung':'Original'; if(set) document.querySelector('[data-how=set]').textContent=atNow().replace(/^i/,'I'); document.querySelectorAll('[data-how]').forEach(b=>press(b,b.dataset.how===how));
  $('outnote').textContent=set?(how==='set'?'WAV files, at the speed and key you’ve set.':'WAV files, at the song’s own speed and key.'):'WAV files. Change the speed or key first, and they’re saved that way.';
  $('outs').replaceChildren(...Learn.row(row),row('My mix','As you hear it: volumes, pan, solo and sound',()=>{const now=Object.fromEntries(parts.map(n=>[n,level(n)])),has=Object.fromEntries(parts.map(n=>[n,[false,true].map(k=>structuredClone(toneNow(n,k)))]));prepareOut('My mix',n=>now[n],true,true,(n,take)=>has[n][take?1:0],{...my.mix[HALL]},{tone:structuredClone(toneNow(MASTER,false)),vol:plain?0:my.mix[MASTER]?.vol||0})}),
    ...(song.own?[]:[row('Whole song','As it was',()=>{const at=Object.fromEntries(parts.map(n=>[n,home(n)/100]));prepareOut('Whole song',n=>({vol:1,pan:at[n]}),true)})]),
    ...theirs.map(p=>row(partLabel(p),'',()=>prepareOut(partLabel(p),n=>n===p?{vol:1,pan:0}:null,false))),
    ...parts.filter(p=>usedTake(p)).map(p=>row(partLabel(p)+(theirs.includes(p)?' with your take':''),`Take ${usedTake(p).n}`,()=>prepareOut(partLabel(p)+(theirs.includes(p)?' with your take':''),n=>n===p?{vol:1,pan:0}:null,false,true))));
}
$('more').onclick=()=>{$('moresheet').hidden=false;$('moretitle').textContent=song.title;$('editsecs').hidden=!length;$('songname').hidden=!song.own;$('outgo').hidden=true;drawOuts();drawLevel();$('moredone').focus({preventScroll:true})};
$('moredone').onclick=$('moreshade').onclick=()=>{$('moresheet').hidden=true;making++;made=null;helper?.terminate();helper=null};
/* The takes that play now, ready to be added into a file. */
async function sungNow(whole){const out=[];if(whole&&plain)return out;for(const t of takes.filter(t=>t.used)){const f=await fitTake(t),s=slotOf(t.part);out.push({name:t.part,from:f.from,data:f.data,gain:(s?.gain??1)*(t.vol<=-40?0:10**(t.vol/20))})}return out}
$('songname').onclick=()=>{const v=prompt('Name this recording',song.title)?.trim().slice(0,60);if(v){song.title=v;$('title').textContent=v;saveSong(song).catch(e=>log('not saved: '+e.message))}};

/* On its side the Song page has no room for these two: its three dots hold the way back and the section editor. */
$('tosongs').onclick=()=>{$('moredone').onclick();$('back').onclick()}; $('editsecs').onclick=()=>{$('moredone').onclick();$('edopen').onclick()};
