'use strict';
/* Editing the sections on one big waveform, for a MacBook, an iPad or a phone on its side. Coloured blocks above, the song below, its words under that.
   Drag a join and both sections change; click it and they become one; S divides where the line is; 1 to 8 name a section.
   Which one: the one picked by clicking its name, or else the one the line is in. Picking and naming never touch the playing. The arrows, a click in the waveform and Esc let go of it.
   Changes are the same ones the list makes (mine, undoable, keep in app.js), so Cmd-Z, the Mini and the other devices know nothing new.
   A start can be marked ok: you've moved it, made it, or said it's right. The Mini's own doubt comes as q in the song file; without it, doubts works it out from the words. */
const roomy=matchMedia('(min-width:640px)'), QUICK=['Intro','Verse','Pre-chorus','Chorus','Bridge','Instrumental','Outro','Tag'];
const TINTS={Intro:'#59616e',Outro:'#59616e',Verse:'#3d6fb8',Chorus:'#24866a','Pre-chorus':'#2b8296',Bridge:'#8557b3',Instrumental:'#97692a',Solo:'#97692a',Tag:'#a8505c'}, SPARE=['#5b6fa8','#8a5a78','#6d7f3e','#a05c42','#4f7f86','#77619c'];
const lettered=n=>/^[A-Z]$/.test(n);
const tint=n=>{const k=Object.keys(TINTS).find(k=>n===k||n.startsWith(k+' '));return k?TINTS[k]:SPARE[(lettered(n)?n.charCodeAt(0)-65:[...n].reduce((a,c)=>a*31+c.charCodeAt(0)>>>0,7))%SPARE.length]};
/* Why the Mini may be wrong about section i: [words] or nothing. */
function doubts(i){
  const S=secs(), s=S[i], why=[]; if(s.ok) return why; const own=!!my.sections&&!song.sections?.some(x=>Math.abs(x.a-s.a)<.002);
  if(i&&!own){
    const L=(song.lyrics||[]).filter(l=>l.a!==null), firsts=(song.stanzas||[]).map(([k])=>song.lyrics?.[k]?.a).filter(a=>a!=null), by=L.length>7&&L.length>song.lyrics.length*.5;
    if(s.q!==undefined?s.q:by&&!firsts.some(a=>a>s.a-.3&&a<s.a+1.2)) why.push('Not sure it starts here');
  }
  const long=j=>ends(j)-S[j].a, others=S.map((x,j)=>j).filter(j=>j!==i&&S[j].name===s.name); if(!lettered(s.name)&&others.length&&long(i)>14&&long(i)>1.6*Math.min(...others.map(long))) why.push(`Much longer than another ${s.name}: is something else hidden in it?`);
  return why;
}
const allRight=()=>!!my?.sections?.length&&my.sections.every(s=>s.ok);
/* Whether anything was moved, made, joined or named. Saying it's right doesn't count. */
const altered=()=>!!my?.sections&&(my.sections.length!==song.sections?.length||my.sections.some((s,i)=>s.a!==song.sections[i].a||s.name!==song.sections[i].name));
let openEditor;
(()=>{
  const box=$('editor'), stage=$('edstage'), lane=$('edlane'), pic=$('edpic'), strip=$('edstrip'); let open=false, left=0, per=6, drawn='', drag=null, hover=-1, naming=false, told=0, chase=true;
  const W=()=>stage.clientWidth, fit=()=>W()/length, x=t=>(t-left)*per, at=X=>left+(X-stage.getBoundingClientRect().left)/per;
  const place=()=>{per=Math.max(fit(),Math.min(240,per));left=Math.max(0,Math.min(length-W()/per,left))};
  let picked=null; // where the picked section starts: safer than its number, which changes with every cut, join and undo
  const pick=()=>picked===null?-1:secs().findIndex(s=>Math.abs(s.a-picked)<.002), it=()=>{const i=pick();return i<0?now():i}, idle=()=>pick()<0?'':`Names go to ${called(pick())}`;
  const tell=(s,ms=4000)=>{clearTimeout(told);told=0;$('edsay').textContent=s||idle();if(s)told=setTimeout(()=>{told=0;$('edsay').textContent=idle()},ms)};
  const now=()=>Math.max(0,secs().findLastIndex(s=>s.a<=follow()+.01)), edge=k=>drag?.k===k&&drag.moved?drag.t:secs()[k].a, until=k=>k+1<secs().length?edge(k+1):length;
  openEditor=()=>{if(!song||!length||busy||live)return;from=null;list='sections';open=true;picked=null;was=[];box.hidden=false;$('edtitle').textContent=song.title;drawn='';per=fit();left=0;chase=true;tell('');requestAnimationFrame(frame);log('section editor opened')};
  const close=()=>{open=false;naming=false;box.hidden=true;draw()};
  function zoomTo(by,X){const r=stage.getBoundingClientRect(),p=picked!==null&&pick()>0?picked:null;if(X===undefined&&p!==null&&by>1){per*=by;per=Math.max(fit(),Math.min(240,per));left=p-W()/2/per;chase=false;place();return}const c=X??(x(pos)>=0&&x(pos)<=W()?r.left+x(pos):r.left+W()/2),t=at(c);per*=by;per=Math.max(fit(),Math.min(240,per));left=t-(c-r.left)/per;place()}

  /* ---- changing things ---- */
  const letGo=()=>{picked=null;last=null;tell('')};
  const change1=f=>{const S=mine();f(S);keep();draw()}, loopOff=()=>{if(settings.loop){settings.loop=null;change({active:playing,input:pos})}};
  function divide(){const t=near(follow()),i=secs().findLastIndex(s=>s.a<=t);if(i<0||t-secs()[i].a<.3||ends(i)-t<.3){tell('There’s already a start here. Click a little further along, then press S.');return}loopOff();change1(S=>S.splice(i+1,0,{a:Math.round(t*1000)/1000,name:S[i].name,ok:1}));picked=secs()[i+1].a;tell('Divided. Press 1 to 8 to name the new one.')}
  function joinAt(k){if(k<1||k>=secs().length)return;const a=called(k-1),b=called(k);if(pick()===k)picked=secs()[k-1].a;loopOff();change1(S=>S.splice(k,1));tell(`${b} is now part of ${a}. ⌘Z puts it back.`)}
  /* The start of the section names go to, 0.05 seconds at a time, wherever the beat is. The music isn't touched. */
  function nudge(by){const i=it(),t=Math.round((secs()[i].a+by)*1000)/1000;if(!i){tell('The first section starts where the song does.');return}if(t<secs()[i-1].a+.3||t>ends(i)-.3)return;loopOff();moveEdge(i,t);my.sections[i].ok=1;keep();picked=t;tell(`${called(i)} starts at ${exact(t)}`)}
  function call(i,name){name=name?.trim().slice(0,30);const S=secs();if(!name||!S[i])return;const old=S[i].name,all=$('edall').checked&&S.filter(s=>s.name===old).length>1;if(old===name)return;change1(M=>M.forEach((s,j)=>{if(j===i||all&&s.name===old)s.name=name}))}
  function right(i){change1(S=>{S[i].ok=1})}
  function typeName(i){
    naming=true; const s=secs()[i], b=lane.querySelector(`[data-i="${i}"]`), f=el('input',{type:'text',value:s.name,maxLength:30,className:'edname',ariaLabel:'Name of this section'}); f.style.left=Math.max(0,x(s.a))+'px'; f.style.width=Math.max(130,Math.min(260,b?.offsetWidth||0))+'px';
    let over=false; const end=ok=>{if(over)return;over=true;naming=false;f.remove();if(ok)call(i,f.value);drawn=''}; f.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')end(true);if(e.key==='Escape')end(false)}; f.onblur=()=>end(true); stage.append(f); f.focus(); f.select();
  }

  /* ---- the picture ---- */
  function blocks(){
    const S=secs(), i=it(), mine2=pick()>=0, sig=JSON.stringify([S,left,per,W(),i,mine2,drag?.moved?drag.t:0,hover,allRight(),altered()]); if(sig===drawn||naming) return; drawn=sig;
    lane.replaceChildren(...S.flatMap((s,k)=>{
      const a=x(edge(k)),b=x(until(k)); if(b<-20||a>W()+20) return []; const why=doubts(k), d=el('button',{className:'edblock'+(k===i?mine2?' on picked':' on':'')+(why.length?' unsure':'')+(lettered(s.name)?' letter':''),title:[`${mmss(s.a)} to ${mmss(ends(k))}`,...why].join('. '),ariaLabel:`${called(k)}, ${mmss(s.a)} to ${mmss(ends(k))}${why.length?'. '+why.join('. '):''}`}); if(k===i&&mine2)press(d,true);
      d.dataset.i=k; d.style.cssText=`left:${a+1}px;width:${Math.max(3,b-a-2)}px;--t:${tint(s.name)}`; const n=el('span',{textContent:called(k)}); n.style.marginLeft=Math.max(0,-a)+'px'; if(why.length)d.append(el('i',{textContent:'?'})); d.append(n); return [d]}),
      ...S.slice(1).map((s,j)=>{const k=j+1,X=x(edge(k)),j1=el('span',{className:'edjoin'+(hover===k?' on':'')});j1.dataset.k=k;j1.style.left=X+'px';return j1}).filter(n=>{const X=parseFloat(n.style.left);return X>-9&&X<W()+9}));
    if(!told)put($('edsay'),idle()); const s=S[i], why=doubts(i), same=S.filter(z=>z.name===s.name).length; $('edwhich').textContent=called(i); $('edwhich').style.setProperty('--t',tint(s.name)); $('edwhy').textContent=why.join('. '); $('edright').hidden=!why.length;
    $('edallbox').hidden=same<2; const them=same===2?'both':`all ${same}`; $('edallname').replaceChildren(`Rename ${them}`,el('span',{className:'long',textContent:` ${s.name} sections`})); $('edallbox').title=`Ticked: a new name goes to ${them} ${s.name} sections`; document.querySelectorAll('#ednames button').forEach(b=>press(b,b.dataset.name===s.name)); $('edjoinb').disabled=!i;
    const done=allRight(), own=altered(); $('edcheck').textContent=done?'✓ Checked':own?'All now correct':'All correct'; press($('edcheck'),done); // it must never look as if it goes back to the Mini's guess
    $('edcheck').title=done?'Click to take the tick off. Your sections stay as they are.':own?'Keeps all your changes, and tells the Mini the sections are now right.':'Tells the Mini these sections are right. Nothing changes.'; $('edback').hidden=!own||!song.sections?.length; const left1=S.filter((z,k)=>doubts(k).length||lettered(z.name)).length; $('edcount').textContent=done?'':left1?`${left1} to check`:'';
  }
  // Drawn only when something has changed: everything but the line is kept in under, and while the song plays only the line moves over it. Drawing it all afresh 60 times a second made it lag.
  const under=document.createElement('canvas'), put=(n,s)=>{if(n.textContent!==s)n.textContent=s}, lit=(b,on)=>{if(b.getAttribute('aria-pressed')!==String(!!on))press(b,on)}; let was=[], drawings=0, bases=0;
  function canvas(c,w=c.clientWidth,h=c.clientHeight){const r=devicePixelRatio||1;if(c.width!==Math.round(w*r)||c.height!==Math.round(h*r)){c.width=Math.round(w*r);c.height=Math.round(h*r)}const g=c.getContext('2d');g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,w,h);return {g,w,h}}
  function picture(){
    const W1=pic.clientWidth,h1=pic.clientHeight,loop=settings.loop,base=[JSON.stringify(secs()),it(),left,per,W1,h1,strip.clientWidth,devicePixelRatio,drag?.moved?drag.t:0,drag?.k,hover,loop?.[0],loop?.[1],fine,my.lyrics||song.lyrics,song], fresh=base.some((v,k)=>v!==was[k]); if(!fresh&&was.at===pos)return; was=base; was.at=pos; drawings++;
    const top=canvas(pic); if(fresh){bases++;whole(W1,h1)} if(under.width&&under.height){top.g.setTransform(1,0,0,1,0,0);top.g.drawImage(under,0,0);const r=devicePixelRatio||1;top.g.setTransform(r,0,0,r,0,0)} line(top); small();
  }
  function whole(W1,h1){
    const {g,w,h}=canvas(under,W1,h1), S=secs(), i=it(), text=words().some(l=>l.a!==null)?words():[], H=text.length?h-30:h, z=left+w/per, mid=18+(H-18)/2, tall=(H-34)/2;
    S.forEach((s,k)=>{const a=Math.max(0,x(edge(k))),b=Math.min(w,x(until(k)));if(b<=a)return;g.globalAlpha=k===i?.42:.22;g.fillStyle=tint(s.name);g.fillRect(a,18,b-a,H-18);g.globalAlpha=1});
    if(settings.loop){g.fillStyle='#4fc3a1';g.fillRect(x(settings.loop[0]),18,(settings.loop[1]-settings.loop[0])*per,3)}
    const every=[1,2,5,10,15,30,60].find(n=>n*per>=64)||60; g.font='12px -apple-system,system-ui,sans-serif'; g.textBaseline='top'; for(let t=Math.ceil(left/every)*every;t<z;t+=every){g.fillStyle='#59606b';g.fillRect(x(t),12,1,6);g.fillStyle='#b0b6bf';if(x(t)+34<w)g.fillText(mmss(t),x(t)+4,2)}
    if(per>22&&song.beats){g.fillStyle='rgba(230,232,235,.13)';for(const t of song.beats)if(t>left&&t<z)g.fillRect(x(t),18,1,H-18)}
    if(fine){g.fillStyle='#c9ced6';for(let X=0,t0=Math.floor(left*per/3)*3/per;X<w+3;X+=3){const t=t0+X/per;if(t>=length)break;let m=0;for(let j=Math.floor(t*FINE),e=Math.max(j+1,Math.floor((t+3/per)*FINE));j<e&&j<fine.length;j++)m=Math.max(m,fine[j]);const y=Math.max(1,m*tall);g.fillRect(x(t),mid-y,2,2*y)}}
    for(let k=1;k<S.length;k++){const X=x(edge(k));if(X<-2||X>w+2)continue;const q=doubts(k).some(d=>d.startsWith('Not')),on=hover===k||drag?.k===k;g.strokeStyle=on?'#fff':q?'#f0b95a':'#e6e8eb';g.lineWidth=on?3:2;g.setLineDash(q&&!on?[5,4]:[]);g.beginPath();g.moveTo(X,18);g.lineTo(X,H);g.stroke()} g.setLineDash([]);
    if(text.length){g.fillStyle='#1f2228';g.fillRect(0,H,w,30);const firsts=new Set((song.stanzas||[]).map(([k])=>song.lyrics?.[k]?.a)),L=text.filter(l=>l.a!==null);g.textBaseline='middle';g.font='13px -apple-system,system-ui,sans-serif';
      L.forEach((l,k)=>{const a=x(l.a),b=k+1<L.length?x(L[k+1].a):w;if(b<0||a>w)return;const top=firsts.has(l.a);g.fillStyle=top?'#4fc3a1':'#59606b';g.fillRect(a,top?H-10:H,1.5,top?40:8);if(b-a<16)return;g.save();g.beginPath();g.rect(Math.max(0,a),H,Math.max(0,b-Math.max(0,a)-5),30);g.clip();g.fillStyle='#d5d9de';g.fillText(l.text,Math.max(2,a+5),H+16);g.restore()})}
  }
  function line({g,w,h}){
    const X=x(pos); g.fillStyle='#fff'; g.fillRect(X-1,0,2,h); g.beginPath();g.moveTo(X-6,0);g.lineTo(X+6,0);g.lineTo(X,8);g.fill();
    if(drag?.moved){const n=exact(drag.t);g.font='600 14px -apple-system,system-ui,sans-serif';g.textBaseline='top';const q=g.measureText(n).width+14,A=Math.max(2,Math.min(w-q-2,x(drag.t)-q/2));g.fillStyle='#fff';g.fillRect(A,24,q,22);g.fillStyle='#16181c';g.fillText(n,A+7,28)}
  }
  function small(){
    if(!strip.clientWidth)return; const S=secs(),o=canvas(strip),k=o.w/length; S.forEach((s,j)=>{o.g.fillStyle=tint(s.name);o.g.fillRect(edge(j)*k,4,Math.max(1,(until(j)-edge(j))*k-1),o.h-8)}); o.g.fillStyle='#fff';o.g.fillRect(pos*k-1,0,2,o.h); if(per>fit()*1.02){o.g.strokeStyle='#fff';o.g.lineWidth=2;o.g.strokeRect(left*k+1,1,W()/per*k-2,o.h-2)}
  }
  let seen=-1;
  function frame(){
    if(!open) return; requestAnimationFrame(frame); if(!song||$('player').hidden){open=false;box.hidden=true;return} if(document.hidden||!W()) return;
    const p=follow(); place(); if(!drag){if(playing&&chase&&(x(p)>W()*.92||x(p)<0)){left=p-W()*.08/per;place()}else if(!playing&&p!==seen&&(x(p)<0||x(p)>W())){left=p-W()/2/per;place()}} seen=p;
    if(drag?.moved&&drag.k&&per>fit()*1.02){const r=stage.getBoundingClientRect(),d=drag.X-r.left,out=d<24?d-24:d>r.width-24?d-r.width+24:0;if(out){left+=Math.max(-1,Math.min(1,out/24))*8/per;place();moving()}}
    blocks(); picture(); put($('edtime'),mmss(p)+' / '+mmss(length)); put($('edplay'),playing?'Pause':'Play'); if($('edundo').disabled!==!past.length)$('edundo').disabled=!past.length; lit($('edsnap'),my.snap); const flat=per<=fit()*1.02; if(strip.hidden!==flat)strip.hidden=flat;
  }

  /* ---- the mouse, or fingers ---- */
  function edgeNear(e){const r=stage.getBoundingClientRect(),X=e.clientX-r.left,S=secs();let best=0,d=1e9;const reach=e.pointerType==='mouse'?8:20;for(let k=1;k<S.length;k++){const f=x(S[k].a)-X,room=(f>0?S[k].a-S[k-1].a:ends(k)-S[k].a)*per/3;if(Math.abs(f)<=Math.min(reach,Math.max(3,room))&&Math.abs(f)<d){d=Math.abs(f);best=k}}return best} // in a very short section, most of it is still the section
  function moving(){const S=secs(),k=drag.k,lo=S[k-1].a+.3,hi=ends(k)-.3;let t=Math.max(lo,Math.min(hi,at(drag.X)+drag.off));if(my.snap&&!drag.free){let b=near(t);if(b<lo)b=step(b,1);if(b>hi)b=step(b,-1);if(b>=lo&&b<=hi)t=b}drag.t=Math.round(t*1000)/1000}
  const touches=new Map(); let gap=0;
  stage.addEventListener('pointerdown',e=>{
    if(naming||e.pointerType==='mouse'&&e.button)return; touches.set(e.pointerId,e.clientX); try{stage.setPointerCapture(e.pointerId)}catch(x){} if(touches.size===2){drag=null;const v=[...touches.values()];gap=Math.abs(v[0]-v[1]);return} if(touches.size>2)return;
    const k=edgeNear(e); drag={k,X:e.clientX,X0:e.clientX,left,off:k?secs()[k].a-at(e.clientX):0,t:k?secs()[k].a:0,moved:false,top:lane.contains(e.target),free:e.shiftKey,block:e.target.closest?.('.edblock')?.dataset.i}});
  stage.addEventListener('pointermove',e=>{
    if(touches.has(e.pointerId))touches.set(e.pointerId,e.clientX); if(touches.size===2){const v=[...touches.values()],g=Math.abs(v[0]-v[1]);if(g>10&&gap>10)zoomTo(g/gap,(v[0]+v[1])/2);gap=g;return}
    if(!drag){hover=e.pointerType==='mouse'?edgeNear(e):-1;stage.style.cursor=hover>0?'ew-resize':'';return}
    drag.X=e.clientX;drag.free=e.shiftKey;if(Math.abs(e.clientX-drag.X0)>=4)drag.moved=true;if(!drag.moved)return; if(drag.k)moving();else{chase=false;left=drag.left-(e.clientX-drag.X0)/per;place()}});
  const up=ok=>e=>{
    touches.delete(e.pointerId); const d=drag; drag=null; if(!d||!ok||touches.size)return;
    if(d.moved){if(d.k&&d.t!==secs()[d.k].a){const p=pick()===d.k;moveEdge(d.k,d.t);if(p)picked=secs()[d.k].a;if(my.sections){my.sections[d.k].ok=1;keep()}if(!playing)land(d.t)}return}
    if(d.k&&d.top){joinAt(d.k);return}
    if(d.block!==undefined){const i=+d.block;picked=secs()[i].a;tell('');const t=performance.now();if(last&&last.i===i&&t-last.t<450){last=null;typeName(i)}else last={i,t};return}
    letGo();chase=true;land(hold(at(e.clientX)))};
  let last=null; stage.addEventListener('pointerup',up(true)); stage.addEventListener('pointercancel',up(false)); stage.addEventListener('pointerleave',()=>{if(!drag)hover=-1});
  stage.addEventListener('wheel',e=>{e.preventDefault();if(drag||naming)return;if(e.ctrlKey||e.metaKey){zoomTo(Math.exp(-e.deltaY/100),e.clientX);return}chase=false;left+=(Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY)/per;place()},{passive:false});
  {let was=1;for(const k of ['gesturestart','gesturechange','gestureend'])stage.addEventListener(k,e=>{if(!mouse.matches)return;e.preventDefault();if(k==='gesturestart')was=1;else{zoomTo(e.scale/was,e.clientX);was=e.scale}},{passive:false})}
  const look=e=>{const r=strip.getBoundingClientRect();chase=false;left=(e.clientX-r.left)/r.width*length-W()/2/per;place()}; strip.addEventListener('pointerdown',e=>{strip.setPointerCapture(e.pointerId);look(e)}); strip.addEventListener('pointermove',e=>{if(e.buttons)look(e)});

  openEditor.drawn=()=>[drawings,bases]; // for the test

  /* ---- buttons and keys ---- */
  $('ednames').replaceChildren(...QUICK.map((n,i)=>{const b=el('button',{className:'btn',onclick:()=>call(it(),n)},el('kbd',{textContent:i+1}),n);b.dataset.name=n;b.style.setProperty('--t',tint(n));return b}),el('button',{className:'btn',textContent:'Other…',onclick:()=>typeName(it())}));
  $('edopen').onclick=openEditor; $('eddone').onclick=close; $('edplay').onclick=()=>{chase=true;$('play').onclick()}; $('eddivide').onclick=divide; $('edjoinb').onclick=()=>joinAt(it()); $('edundo').onclick=()=>{undo();tell('')}; $('edright').onclick=()=>right(it());
  $('edin').onclick=()=>zoomTo(1.6); $('edout').onclick=()=>zoomTo(1/1.6); $('edfit').onclick=()=>{per=fit();left=0}; $('edsnap').onclick=()=>{my.snap=!my.snap;keep()};
  $('edcheck').onclick=()=>{const on=!allRight();change1(S=>S.forEach(s=>{if(on)s.ok=1;else delete s.ok}));tell(on?(altered()?'Checked, with all your changes kept.':'Checked.')+' The Mini can learn from this one.':'Not ticked any more. Your sections stay as they are.')};
  $('edback').onclick=()=>{if(!confirm('Discard your changes and go back to the Mini’s guess? Your names and changes to these sections go.'))return;undoable();loopOff();delete my.sections;keep();draw();tell('Back to the Mini’s guess. ⌘Z brings yours back.')};
  addEventListener('keydown',e=>{
    if(!open){if(e.key==='e'&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&roomy.matches&&onView('song')&&!$('player').hidden&&tapping===null&&!document.querySelector('#sheet:not([hidden]),.over:not([hidden])')&&$('wordsheet').hidden&&!e.target.closest?.('input:not([type=range]):not([type=checkbox]),textarea,select')){e.preventDefault();e.stopImmediatePropagation();openEditor()}return}
    if(naming||e.isComposing) return; const k=e.key, mine1=f=>{e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)f()}; if(k==='Tab')return; if(k==='Escape'&&pick()>=0)return mine1(letGo); if(k==='Escape'||k==='e'&&!e.metaKey)return mine1(close); if(e.altKey&&!e.metaKey&&!e.ctrlKey&&(k==='ArrowLeft'||k==='ArrowRight')){e.preventDefault();e.stopImmediatePropagation();nudge(k==='ArrowLeft'?-.05:.05);return} if((e.metaKey||e.ctrlKey)&&k==='z')tell('');if(e.metaKey||e.ctrlKey||e.altKey)return;
    if(k==='s'||k==='S')mine1(divide);else if(k==='Backspace'||k==='Delete')mine1(()=>joinAt(it()));else if(QUICK[+k-1])mine1(()=>call(it(),QUICK[+k-1]));else if(k==='+'||k==='=')mine1(()=>zoomTo(1.6));else if(k==='-'||k==='_')mine1(()=>zoomTo(1/1.6));else if(k==='0')mine1($('edfit').onclick);
    else if(k==='Enter')mine1(()=>typeName(it()));else if(k==='y')mine1(()=>{if(doubts(it()).length)right(it())});else if(k.startsWith('Arrow')){letGo();chase=true}else if(e.code==='Space')chase=true;
  },true);
})();
