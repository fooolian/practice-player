'use strict';
/* ---- Sound, in Parts: EQ, compressor and reverb ----
   Added while playing; the song and your takes stay as they were. Kept inside the mix, so it carries to your other devices with the volumes: my.mix[part].tone, which room.js explains.
   A take of one of the song's own parts has its own (.mine), because the original often still plays before and after it, with a room of its own already.
   The room is one for the whole song: my.mix[HALL]. How it's played: setTone and setHall in sound.js. Here: what's stored, the row in Parts, and the simple page. The big pages: desk.js. */
/* An effect that's switched off keeps its settings to one side, under .away: {eq: {low, mid, high, eq}, comp: {comp}, verb: {reverb}}. What plays only looks at the rest, and so does version 40, which hears it as off.
   'settled' is a sound with those put back in, for showing them; moving any of them switches the effect on again (putTone). */
const HOLDS={eq:['low','mid','high','eq'],comp:['comp'],verb:['reverb']}, settled=t=>t?.away?Object.assign({...t},...Object.values(t.away),{away:undefined}):t||{};
const HALL='*room', MASTER='*master', TONES=[['low','Low'],['mid','Mid'],['high','High'],['reverb','Reverb']], PAGES=[['simple','Simple'],['eq','EQ'],['comp','Comp'],['verb','Reverb']];
const toneKey=(n,take)=>take&&theirs.includes(n)?'mine':'tone', clean=o=>Object.fromEntries(Object.entries(o).filter(([,v])=>v&&!(typeof v==='object'&&!Object.keys(v).length)));
let toneOf=null, page=pref('tonepage',{at:'simple'}); // toneOf, while its sheet is open: {n, take: your take's sound and not the original's, off: what's bypassed, hear: [Hz, Q] to hear only that area}
/* A part's sound as it should play now. */
function toneNow(n,take){
  const t=my.mix[n]?.[toneKey(n,take)]||null, o=toneOf; if(plain) return null; if(!o||o.n!==n||o.take!==take&&theirs.includes(n)) return t;
  if(o.hear) return {hear:o.hear}; if(!t||!o.off.size) return t; if(o.off.has('simple')) return null;
  const {low,mid,high,eq,comp,reverb}=t; return {...(o.off.has('eq')?{}:{low,mid,high,eq}),...(o.off.has('comp')?{}:{comp}),...(o.off.has('verb')?{}:{reverb})};
}
const inUse=n=>!!usedTake(n), bigEq=t=>t?.eq?.kind?t.eq['g'+t.eq.kind]?.some(v=>v):!!t?.eq&&(!!t.eq.out||Room.bands(t).some((b,i)=>!Room.EASY[i]&&b.on&&(b.s||b.g)));
const toneWords=(n,take=inUse(n))=>{const t=my.mix[n]?.[toneKey(n,take)],off=Object.keys(t?.away||{}).map(f=>({eq:'EQ',comp:'Comp',verb:'Reverb'})[f]+' off');return t?[...(t.eq?.kind?[]:TONES.slice(0,3).filter(([k])=>t[k]).map(([k,w])=>w+' '+sign(t[k]))),bigEq(t)?t.eq.kind?t.eq.kind+'-band EQ':'EQ':'',t.comp?'Comp':'',t.reverb?'Reverb '+t.reverb+'%':'',...off].filter(Boolean).join(', '):''};
/* Every change to a part's sound comes through here. Nothing is kept for zero. */
function putTone(n,key,o){const m=mix(n),was=m[key]||{},away={...was.away};for(const f in HOLDS)if(HOLDS[f].some(k=>k in o))delete away[f];const all=settled({...was,away:Object.fromEntries(Object.entries(was.away||{}).filter(([f])=>!away[f]))}),t=clean(Object.fromEntries(['low','mid','high','reverb','eq','comp','away'].map(k=>[k,k==='away'?away:k in o?o[k]:all[k]])));if(t.eq)t.eq=clean(t.eq);if(t.eq&&!Object.keys(t.eq).length)delete t.eq;if(Object.keys(t).length)m[key]=t;else delete m[key];mixNow();keep()}
/* An effect on or off, with its settings kept either way. */
const effectOn=(t,f)=>!t?.away?.[f]&&(f==='eq'?!!(t?.low||t?.mid||t?.high||t?.eq):!!t?.[HOLDS[f][0]]);
function switchTone(n,key,f){
  const m=mix(n), t={...m[key]}, away={...t.away}; plain=false;
  if(away[f]){Object.assign(t,away[f]);delete away[f]}else{const kept=clean(Object.fromEntries(HOLDS[f].map(k=>[k,t[k]])));if(!Object.keys(kept).length)return false;away[f]=kept;for(const k of HOLDS[f])delete t[k]}
  if(Object.keys(away).length)t.away=away;else delete t.away; m[key]=t; if(!Object.keys(t).length)delete m[key]; mixNow();keep();return true;
}
const setPart=(n,key,k,v)=>putTone(n,key,{[k]:v});
const chevron='<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
const soloPart=n=>{plain=false;my.solo=my.solo===n?null:n;my.also=[];mixed()};
const soloButton=n=>{const b=el('button',{className:'solo',textContent:'S',ariaLabel:'Solo '+partLabel(n),title:'Solo',onclick:()=>soloPart(n)});press(b,my.solo===n);return b};
function toneRow(n){
  const all=n===MASTER, said=toneWords(n), on=all||plain||(my.solo?heard(n):!mix(n).off), low=!plain&&my.solo&&!heard(n)&&behind&&!mix(n).off;
  const name=el('button',{className:'name',onclick:()=>all?openTone(n):tapName(n)},el('i'),el('span',{},el('b',{textContent:nameOf(n)}),...(usedTake(n)?[el('small',{textContent:'take '+usedTake(n).n})]:[]))); press(name,on||low);
  const set=el('button',{className:'btn toneset'+(said?'':' soft'),ariaLabel:`Sound of ${nameOf(n)}: ${said||'flat, as recorded'}`,onclick:()=>openTone(n)},el('span',{textContent:said||'Flat'})); set.insertAdjacentHTML('beforeend',chevron);
  const d=el('div',{className:'part toned'+(all?' master':'')+(on?'':low?' low':' off')},name,set,...(all?[]:[soloButton(n)])); d.style.setProperty('--c',all?'#e6e8eb':hue(n)); return d;
}
/* On the screen after a take: straight to that take's sound. */
const toneLine=n=>el('div',{className:'line'},el('span',{},'Sound',el('small',{textContent:toneWords(n,true)||'As you sang it'})),el('button',{className:'btn',textContent:'Set',ariaLabel:'Set the sound of your take',onclick:()=>openTone(n,true)}));
function openTone(n,take=inUse(n)){toneOf={n,take:n===MASTER?false:theirs.includes(n)?take:true,off:new Set(),hear:null};plain=false;$('tonesheet').hidden=false;drawTone();mixNow();$('tonedone').focus({preventScroll:true})}
const nameOf=n=>n===MASTER?'Master':partLabel(n);
const toneAt=()=>toneKey(toneOf.n,toneOf.take), toneSet=()=>settled(my.mix[toneOf.n]?.[toneAt()]), toneAway=f=>!!my.mix[toneOf.n]?.[toneAt()]?.away?.[f], toneLane=()=>toneOf.n===MASTER?bus:toneOf.take?slotOf(toneOf.n):lanes[parts.indexOf(toneOf.n)];
/* A knob or slider moved: what you hear is what you set, so it isn't bypassed any more. */
const toneTo=o=>{toneOf.off.delete(page.at);toneOf.off.delete('simple');toneHead();putTone(toneOf.n,toneAt(),o)};
/* One thing about the room. Only what differs from how that kind of room comes is kept. */
function setRoom(key,v){const h={...Room.full(my.mix[HALL]),[key]:v},type=h.type,home=Room.SPACES[type],own=Object.fromEntries(Object.entries(h).filter(([q,v])=>q!=='type'&&q!=='size'&&v!==(home[q]??0)));if(type==='Chamber'&&!Object.keys(own).length)delete my.mix[HALL];else my.mix[HALL]={size:'Own',type,...own};mixNow();keep()}
const pickRoom=v=>{const h=Room.full(my.mix[HALL]);if(v==='Chamber'&&h.type!==v)delete my.mix[HALL];else if(v!==h.type)my.mix[HALL]={size:'Own',type:v};mixNow();keep()}; // size: so versions 26 and 27 know there's something here
const roomSeg=after=>segs('The room',Object.keys(Room.SPACES).map(k=>[k,k]),Room.full(my.mix[HALL]).type,v=>{pickRoom(v);after()});
/* The one room belongs to the Master (version 33): there it's chosen and shaped. On a part or a take only the send is its own, and the rest shows, greyed.
   Choosing a room with nothing sent to it would be silent, so then the Master sends a little; if a part already does, nothing is added. */
const ownsRoom=()=>toneOf.n===MASTER, sent=()=>Object.values(my.mix).some(m=>m.tone?.reverb||m.mine?.reverb), wetten=()=>{if(!sent())toneTo({reverb:30})};
const greyed=e=>{for(const b of [e,...e.querySelectorAll('button,select')])if('disabled' in b)b.disabled=true;e.classList.add('grey');e.setAttribute('aria-disabled','true');return e};
const toRoom=()=>{const at=page.at;Pads.moveTo(MASTER);openTone(MASTER,false);page.at=at==='simple'?'simple':'verb';drawTone()};
function toneHead(){const o=toneOf;$('tonetitle').textContent=nameOf(o.n);$('tonesolo').hidden=o.n===MASTER;press($('tonesolo'),my.solo===o.n);press($('tonebypass'),o.off.has(page.at)||toneAway(page.at));tonePlay()}
function drawTone(){
  const o=toneOf,{n,take}=o, both=theirs.includes(n)&&takesOf(n).length>0; toneHead(); $('tonesheet').classList.toggle('full',page.at!=='simple');
  $('tonepages').replaceChildren(...(both?[segs('Whose sound',[[true,'Your take'],[false,'The original']],take,v=>{o.take=v;o.hear=null;mixNow();drawTone()})]:[]),segs('Page',Pads.paging()?PAGES.slice(1):PAGES,page.at,v=>{o.hear=null;if(Pads.paging()){Pads.turnTo(v);return}page.at=v;remember('tonepage',page);mixNow();drawTone()}),...(Pads.paging()?[segs('How much',[['simple','Simple'],['full','Advanced']],'full',v=>{if(v==='simple')Pads.easier()})]:[]));
  if(page.at!=='simple'){Desk.draw(page.at);return} Desk.stop();
  const now=toneSet, more=[bigEq(now())?'the EQ':'',now().comp?'the compressor':''].filter(Boolean).join(' and ');
  $('tonerows').replaceChildren(...TONES.map(([k,word])=>{const wet=k==='reverb',band=Object.entries(Room.EASY).find(([,q])=>q===k)?.[0],free=wet||!now().eq?.kind;
      return el('div',{className:'tone'},el('span',{textContent:word}),fader(word,wet?0:-12,wet?100:12,0,()=>free?now()[k]||0:0,v=>{const e=now().eq;toneTo({[k]:v,...(!wet&&(e?.kind||e?.b?.[band]?.off)?{eq:{...e,kind:0,b:clean({...e.b,[band]:clean({...e.b?.[band],off:0})})}}:{})});if(!free)drawTone()},wet?v=>v+'%':undefined,wet?5:1))}),
    ...(ownsRoom()?[field('The room, shared by every part',roomSeg(drawTone))]:[]),
    el('span',{className:'soft',textContent:more?`There’s more set in ${more}, and it’s still on.`:n===MASTER?'For everything at once, after each part’s own sound. Reverb here is added to every part’s own. The click and the notes to sing from stay as they are.':'Only added while it plays. '+(theirs.includes(n)&&!take?'The song itself doesn’t change.':'The take itself stays as you sang it.')}));
}
function tonePlay(){$('toneplay').textContent=playing||wanted?'Pause':'Play'} // the sheet covers the big Play button
$('toneplay').onclick=()=>$('play').onclick();
$('tonesolo').onclick=()=>{soloPart(toneOf.n);toneHead()};
$('tonebypass').onclick=()=>{const o=toneOf.off;if(HOLDS[page.at]){switchTone(toneOf.n,toneAt(),page.at);toneHead();return}o.has(page.at)?o.delete(page.at):o.add(page.at);mixNow();toneHead()};
$('toneback').onclick=()=>{const at=page.at,now=toneSet(),o=at==='simple'?{low:0,mid:0,high:0,reverb:0,eq:0,comp:0}:at==='comp'?{comp:0}:at==='verb'?{reverb:0}:now.eq?.kind?{eq:{...now.eq,['g'+now.eq.kind]:0,out:0}}:{low:0,mid:0,high:0,eq:{...now.eq,b:0,out:0}};
  if(at==='verb'&&ownsRoom()){const {type}=Room.full(my.mix[HALL]);if(type==='Chamber')delete my.mix[HALL];else my.mix[HALL]={size:'Own',type}} toneOf.hear=null;toneTo(o);drawTone()};
$('tonedone').onclick=$('toneshade').onclick=()=>{const n=toneOf?.n;$('tonesheet').hidden=true;toneOf=null;Desk.stop();Pads.closed();if(n){const t=[false,true].map(x=>toneWords(n,x)).join(' / '),h=Room.full(my.mix[HALL]);log(`sound set: ${n===MASTER?'Master':theirs.includes(n)?n:'own part'} ${t}, room ${h.type} ${(+h.decay).toFixed(1)} s`)}mixNow();draw()};
