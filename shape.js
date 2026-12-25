'use strict';
/* ---- Sound, in Parts: low, mid, high and reverb ----
   Added while playing; the song and your takes stay as they were. Kept inside the mix, so it carries to your other devices with the volumes: my.mix[part].tone {low, mid, high (dB), reverb (%)}.
   A take of one of the song's own parts has its own (.mine), because the original often still plays before and after it, with a room of its own already.
   The room is one for the whole song: my.mix[HALL].size. How it's played: setTone and setHall in sound.js. */
const HALL='*room', TONES=[['low','Low'],['mid','Mid'],['high','High'],['reverb','Reverb']];
const toneKey=(n,take)=>take&&theirs.includes(n)?'mine':'tone', roomSize=()=>Room.SIZES[my?.mix[HALL]?.size]?my.mix[HALL].size:'Medium';
let bare=null; // the part you're hearing without its sound, while its sheet is open
const toneNow=(n,take)=>plain||bare===n?null:my.mix[n]?.[toneKey(n,take)]||null;
const inUse=n=>!!usedTake(n), toneWords=(n,take=inUse(n))=>{const t=my.mix[n]?.[toneKey(n,take)];return t?TONES.filter(([k])=>t[k]).map(([k,w])=>w+' '+(k==='reverb'?t[k]+'%':sign(t[k]))).join(', '):''};
function setPart(n,key,k,v){
  const m=mix(n), t={}; for(const [q] of TONES){const x=q===k?v:m[key]?.[q];if(x)t[q]=x} // always in the same order, and nothing kept for zero
  if(Object.keys(t).length)m[key]=t;else delete m[key]; mixNow(); keep();
}
const chevron='<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
function toneRow(n){
  const said=toneWords(n), on=plain||(my.solo?heard(n):!mix(n).off), low=!plain&&my.solo&&!heard(n)&&behind&&!mix(n).off;
  const name=el('button',{className:'name',onclick:()=>tapName(n)},el('i'),el('span',{},el('b',{textContent:partLabel(n)}),...(usedTake(n)?[el('small',{textContent:'take '+usedTake(n).n})]:[]))); press(name,on||low);
  const set=el('button',{className:'btn toneset'+(said?'':' soft'),ariaLabel:'Sound of '+partLabel(n),onclick:()=>openTone(n)},el('span',{textContent:said||'As recorded'})); set.insertAdjacentHTML('beforeend',chevron);
  const solo=el('button',{className:'solo',textContent:'Solo',onclick:()=>{plain=false;my.solo=my.solo===n?null:n;my.also=[];mixed()}}); press(solo,my.solo===n);
  const d=el('div',{className:'part toned'+(on?'':low?' low':' off')},name,set,solo); d.style.setProperty('--c',hue(n)); return d;
}
/* On the screen after a take: straight to that take's sound. */
const toneLine=n=>el('div',{className:'line'},el('span',{},'Sound',el('small',{textContent:toneWords(n,true)||'As you sang it'})),el('button',{className:'btn',textContent:'Set',ariaLabel:'Set the sound of your take',onclick:()=>openTone(n,true)}));
let toneOf=null; // {n, take: your take's sound, not the original's}
function openTone(n,take=inUse(n)){toneOf={n,take};plain=false;$('tonesheet').hidden=false;drawTone();mixNow();$('tonedone').focus({preventScroll:true})}
function drawTone(){
  const {n,take}=toneOf, both=theirs.includes(n)&&takesOf(n).length>0, key=toneKey(n,take), now=()=>my.mix[n]?.[key]||{}; $('tonetitle').textContent=partLabel(n)+': sound';
  const without=el('button',{className:'btn',textContent:'Without it',onclick:()=>{bare=bare===n?null:n;press(without,bare===n);mixNow()}}); press(without,bare===n);
  $('tonerows').replaceChildren(...(both?[segs('Whose sound',[[true,'Your take'],[false,'The original']],take,v=>{toneOf.take=v;drawTone()})]:[]),
    ...TONES.map(([k,word])=>{const wet=k==='reverb';return el('div',{className:'tone'},el('span',{textContent:word}),fader(word,wet?0:-12,wet?100:12,0,()=>now()[k]||0,v=>{if(bare){bare=null;press(without,false)}setPart(n,key,k,v)},wet?v=>v+'%':undefined,wet?5:1))}),
    field('The room, shared by every part',segs('The room',Object.keys(Room.SIZES).map(k=>[k,k]),roomSize(),v=>{if(v==='Medium')delete my.mix[HALL];else my.mix[HALL]={size:v};mixNow();keep();drawTone()})),
    el('div',{className:'trio'},el('button',{id:'toneplay',className:'btn',onclick:()=>$('play').onclick()}),without,el('button',{className:'btn',textContent:'Put back',onclick:()=>{delete mix(n)[key];bare=null;mixNow();keep();drawTone()}})),
    el('span',{className:'soft',textContent:'Only added while it plays. '+(theirs.includes(n)&&!take?'The song itself doesn’t change.':'The take itself stays as you sang it.')})); tonePlay();
}
function tonePlay(){if($('toneplay'))$('toneplay').textContent=playing||wanted?'Pause':'Play'} // the sheet covers the big Play button
$('tonedone').onclick=$('toneshade').onclick=()=>{const n=toneOf?.n;$('tonesheet').hidden=true;bare=null;toneOf=null;if(n){const t=[false,true].map(x=>toneWords(n,x)).join(' / ');log(`sound set: ${theirs.includes(n)?n:'own part'} ${t}, room ${roomSize()}`)}mixNow();draw()};
