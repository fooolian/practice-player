'use strict';
/* Saving or sending: the song as you hear it, the original, or one part, as a WAV file through the phone's own Share sheet.
   Worked out 20 seconds at a time from the stored song, so memory never jumps. At the speed and key you've set, or the song's own;
   changing them uses the same engine as playing does, run flat out in the background (stretch.js).
   Two taps, because a phone only opens its Share sheet straight from a tap, and making the file takes a moment. */
let made=null, making=0;
let how='set';
const changed=()=>settings.speed!==100||settings.semis!==0, atNow=()=>[settings.speed!==100?settings.speed+'%':'',settings.semis?(song.own&&my.key==null?'key '+sign(settings.semis):'in '+keyName((my.key??song.key)+settings.semis,song.minor)):''].filter(Boolean).join(', ');
/* gives(name): how loud and where each part should be, or null to leave it out */
/* sung: your own takes that play: [{name, from, data, gain}]. Each silences the song's own part where it plays, exactly as the player does. */
async function makeWav(s,gives,progress,whole,at,sung=[]){
  const blob=s.own?null:await get('files',s.id); if(!blob&&!s.own) throw new Error('its sound isn’t on this phone');
  const {details:d,start}=blob?await readDetails(blob):{details:{parts:[],samples:Math.round(s.seconds*RATE),piece:RATE*20,gain:1}},mine=sung.map(t=>({...t,g:gives(t.name)})).filter(t=>t.g&&t.g.vol>0),dec=new OfflineAudioContext(2,1,RATE),use=d.parts.map(p=>({p,g:gives(p.name)})).filter(x=>x.g&&x.g.vol>0),count=Math.ceil(d.samples/d.piece);
  if(!use.length&&!mine.length) throw new Error('every part is off');
  const pass=async(gain,share,from)=>{const level=gain;let peak=0;const out=[];
    for(let k=0;k<count;k++){const n=Math.min(d.piece,d.samples-k*d.piece),L=new Float32Array(n),R=new Float32Array(n);
      for(const {p,g} of use){const [a,z]=p.pieces[k],b=await dec.decodeAudioData(await blob.slice(start+a,start+a+z).arrayBuffer()),l=b.getChannelData(0),r=b.getChannelData(Math.min(1,b.numberOfChannels-1)),x=g.pan||0,t=(x<=0?x+1:x)*Math.PI/2,c=Math.cos(t),q=Math.sin(t),v=g.vol*gain,m=Math.min(n,b.length);
        // the same sums the phone's own left-and-right control does
        const over=sung.find(t=>t.name===p.name),A=over?over.from-k*d.piece:0,Z=over?A+over.data.length:0;
        for(let i=0;i<m;i++){const o=over&&i>=A&&i<Z?Math.max(0,1-Math.min(i-A,Z-i)/FADE)*v:v,u=l[i]*o,w=r[i]*o;if(x<=0){L[i]+=x?u+w*c:u;R[i]+=x?w*q:w}else{L[i]+=u*c;R[i]+=w+u*q}}}
      for(const {g,from,data,gain} of mine){const x=g.pan||0,t=(x<=0?x+1:x)*Math.PI/2,c=Math.cos(t),q=Math.sin(t),v=g.vol*gain*level/32768,l=x<=0?(x?1+c:1):c,r=x<=0?(x?q:1):1+q,o=k*d.piece-from;for(let i=Math.max(0,-o),z=Math.min(n,data.length-o);i<z;i++){const y=data[o+i]*v;L[i]+=y*l;R[i]+=y*r}}
      const y=new Int16Array(n*2);for(let i=0;i<n;i++){const u=L[i],w=R[i];peak=Math.max(peak,Math.abs(u),Math.abs(w));y[i*2]=Math.max(-32768,Math.min(32767,Math.round(u*32768)));y[i*2+1]=Math.max(-32768,Math.min(32767,Math.round(w*32768)))}
      out.push(y);progress(from+(k+1)/count*share)}
    return {out,peak}};
  // Parts all share one level, so they still add up to the song. A mix that would be too loud for the file is made again, a little quieter.
  const gain=whole?d.gain:Math.min(1,d.gain),first=at?.25:1; let {out,peak}=await pass(gain,first,0); if((whole||sung.length)&&peak>1) ({out}=await pass(gain*.99/peak,first,0)); let n=d.samples;
  if(at){out=await stretched(out,d.samples,at,p=>progress(first+p*(1-first)));n=out.reduce((a,b)=>a+b.length/2,0)}
  const bytes=n*4,h=new DataView(new ArrayBuffer(44)),w=(o,t)=>[...t].forEach((c,i)=>h.setUint8(o+i,c.charCodeAt(0)));
  w(0,'RIFF');h.setUint32(4,36+bytes,true);w(8,'WAVEfmt ');h.setUint32(16,16,true);h.setUint16(20,1,true);h.setUint16(22,2,true);h.setUint32(24,RATE,true);h.setUint32(28,RATE*4,true);h.setUint16(32,4,true);h.setUint16(34,16,true);w(36,'data');h.setUint32(40,bytes,true);
  return new Blob([h,...out],{type:'audio/wav'});
}
/* Pairs of samples in, pairs out, at another speed (1: the same) and key (in semitones). */
let helper=null;
function stretched(pieces,n,at,progress){
  helper?.terminate(); const w=helper=new Worker('stretch.js'), L=new Int16Array(n), R=new Int16Array(n); let i=0;
  for(const p of pieces.splice(0)) for(let k=0;k<p.length;k+=2){L[i]=p[k];R[i++]=p[k+1]}
  return new Promise((yes,no)=>{const out=[],end=()=>{w.terminate();if(helper===w)helper=null};
    w.onerror=e=>{end();no(new Error(e.message||'the sound engine didn’t start'))};
    w.onmessage=e=>{const m=e.data;if(m.error){end();no(new Error(m.error))}else if(m.piece){out.push(m.piece);progress(m.done)}else if(m.end){end();yes(out)}};
    w.postMessage({channels:[L,R],rate:RATE,speed:at.speed,semitones:at.semis},[L.buffer,R.buffer])});
}
async function prepareOut(label,gives,whole,withTakes){
  const mine=++making,s=song,at=how==='set'&&changed()?{speed:settings.speed/100,semis:settings.semis}:null; if(at)label+=` (${atNow().replace('♯','#').replace('♭','b')})`; helper?.terminate(); helper=null; made=null; $('outgo').hidden=true; $('outnote').textContent=`Making “${label}”…`;
  try{const sung=withTakes?await sungNow(whole):[];const b=await makeWav(s,gives,p=>{if(mine===making)$('outnote').textContent=`Making “${label}”… ${Math.min(100,Math.round(p*100))}%`},whole,at,sung); if(mine!==making) return;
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
  $('outs').replaceChildren(row('My mix','With your volumes, pan and solo',()=>{const now=Object.fromEntries(parts.map(n=>[n,level(n)]));prepareOut('My mix',n=>now[n],true,true)}),
    ...(song.own?[]:[row('Whole song','As it was',()=>{const at=Object.fromEntries(parts.map(n=>[n,home(n)/100]));prepareOut('Whole song',n=>({vol:1,pan:at[n]}),true)})]),
    ...theirs.map(p=>row(partLabel(p),'',()=>prepareOut(partLabel(p),n=>n===p?{vol:1,pan:0}:null,false))),
    ...parts.filter(p=>usedTake(p)).map(p=>row(partLabel(p)+(theirs.includes(p)?' with your take':''),`Take ${usedTake(p).n}`,()=>prepareOut(partLabel(p)+(theirs.includes(p)?' with your take':''),n=>n===p?{vol:1,pan:0}:null,false,true))));
}
$('more').onclick=()=>{$('moresheet').hidden=false;$('songname').hidden=!song.own;$('outgo').hidden=true;drawOuts();drawLevel();$('moredone').focus({preventScroll:true})};
$('moredone').onclick=$('moreshade').onclick=()=>{$('moresheet').hidden=true;making++;made=null;helper?.terminate();helper=null};
/* The takes that play now, ready to be added into a file. */
async function sungNow(whole){const out=[];if(whole&&plain)return out;for(const t of takes.filter(t=>t.used)){const f=await fitTake(t),s=slotOf(t.part);out.push({name:t.part,from:f.from,data:f.data,gain:(s?.gain??1)*(t.vol<=-40?0:10**(t.vol/20))})}return out}
$('songname').onclick=()=>{const v=prompt('Name this recording',song.title)?.trim().slice(0,60);if(v){song.title=v;$('title').textContent=v;saveSong(song).catch(e=>log('not saved: '+e.message))}};
