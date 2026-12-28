'use strict';
/* The big pages of Sound: EQ, Comp and Reverb. They take the whole screen, for a take that needs real work. What's stored and the simple page: shape.js. The sums: room.js, comp.js. */
const Desk=(()=>{
  const {clamp}=Room, HUES=['#e57f8b','#eb9a5c','#e8c25a','#9ccf62','#4fc3a1','#5bb4e0','#8d9cf0','#c48be0'], NAMES=['Low cut','Low shelf','Bell 1','Bell 2','Bell 3','High shelf','Bell 4','High cut'];
  const ICON={locut:'M3 17C8 17 8 5 14 5H23',lowshelf:'M3 5H8C14 5 12 13 18 13H23',peaking:'M3 15C10 15 9 4 13 4S16 15 23 15',highshelf:'M3 13H8C14 13 12 5 18 5H23',hicut:'M3 5H12C18 5 18 17 23 17'}, FONT='-apple-system,system-ui,sans-serif';
  const hz=f=>f>=1000?(f/1000).toFixed(f>=10000?1:2)+' kHz':Math.round(f)+' Hz', db=v=>(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(1)+' dB', pc=v=>Math.round(v)+'%', ms=v=>(v<10?v.toFixed(1):Math.round(v))+' ms';
  let at=null, sel=3, knobs=[], pic=null, g=null, W=0, H=0, said=null; // at: the page that's open; sel: the EQ band picked
  const settled=()=>{const old=$('tonerows').querySelector('.presets');if(old&&at)old.replaceWith(presets(at,()=>({eq:pageEq,comp:pageComp,verb:pageVerb})[at]()))};
  /* ---- knobs, turned by dragging up and down; two quick taps put one back ---- */
  const arc=(a,z)=>{const p=t=>{const r=(-135+t*270)*Math.PI/180;return [(29+21*Math.sin(r)).toFixed(1),(28-21*Math.cos(r)).toFixed(1)]},[x,y]=p(a),[X,Y]=p(z);return `M${x} ${y}A21 21 0 ${z-a>.667?1:0} 1 ${X} ${Y}`};
  function knob(name,{min,max,log,step=0,home,get,set,say,mid,color='#4fc3a1',dim}){
    const to=v=>log?Math.log(v/min)/Math.log(max/min):(v-min)/(max-min), from=t=>{const v=log?min*(max/min)**t:min+(max-min)*t;return step?+(Math.round(v/step)*step).toFixed(3):+v.toPrecision(4)};
    const k=el('div',{className:'knob'+(dim?' dim':''),tabIndex:dim?-1:0,ariaDisabled:dim?'true':null}), dial=el('div'), val=el('b'); k.append(dial,val,el('span',{textContent:name})); for(const [a,v] of [['role','slider'],['aria-label',name],['aria-valuemin',min],['aria-valuemax',max]])k.setAttribute(a,v);
    const show=k.show=()=>{const t=clamp(to(get()),0,1),o=mid===undefined?0:to(mid),r=(-135+t*270)*Math.PI/180;dial.innerHTML=`<svg viewBox="0 0 58 54"><path d="${arc(0,1)}" style="stroke:#3a3f48"/>${Math.abs(t-o)>.004?`<path d="${arc(Math.min(o,t),Math.max(o,t))}" style="stroke:${color}"/>`:''}<circle cx="29" cy="28" r="14"/><path class="hand" d="M${29+5*Math.sin(r)} ${28-5*Math.cos(r)}L${29+13*Math.sin(r)} ${28-13*Math.cos(r)}"/></svg>`;val.textContent=say(get());k.setAttribute('aria-valuenow',+(+get()).toFixed(3));k.setAttribute('aria-valuetext',say(get()))};
    const go=v=>{const x=clamp(v,min,max);if(x!==get())set(x);show()}; let d=null,last=0;
    k.onpointerdown=e=>{e.preventDefault();try{k.setPointerCapture(e.pointerId)}catch(x){} k.focus({preventScroll:true});const n=Date.now();if(n-last<330){last=0;d=null;go(home());return}last=n;d={y:e.clientY,x:e.clientX,t:to(get())}};
    k.onpointermove=e=>{if(!d)return;const m=(d.y-e.clientY)+(e.clientX-d.x)*.5;if(Math.abs(m)>3)last=0;else if(last)return;go(from(clamp(d.t+m/(e.shiftKey?900:190),0,1)))}; k.onpointerup=k.onpointercancel=()=>{if(d)settled();d=null};
    k.onkeydown=e=>{const m={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1}[e.key];if(m){e.preventDefault();e.stopPropagation();go(step?get()+m*step:from(clamp(to(get())+m*.01,0,1)))}}; show(); return k;
  }
  const knobRow=(n,...list)=>{knobs=list;const d=el('div',{className:'knobs'},...list);d.style.setProperty('--n',n);return d};
  /* ---- the picture ---- */
  function canvas(label,big){const c=el('canvas',{ariaLabel:label,className:big?'pic big':'pic'});c.setAttribute('role','img');pic=c;g=c.getContext('2d');return c}
  function fit(){const r=pic.getBoundingClientRect(),d=Math.min(3,devicePixelRatio||1),w=Math.round(r.width*d),h=Math.round(r.height*d);if(pic.width!==w||pic.height!==h){pic.width=w;pic.height=h}g.setTransform(d,0,0,d,0,0);W=r.width;H=r.height;g.clearRect(0,0,W,H);g.font='11px '+FONT;g.textAlign='center'}
  const spot=e=>{const r=pic.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]};
  function tag(){if(!said)return;g.font='600 14px '+FONT;g.textAlign='center';const w=g.measureText(said).width+20;g.fillStyle='#16181cd9';g.beginPath();g.roundRect(W/2-w/2,8,w,26,8);g.fill();g.fillStyle='#e6e8eb';g.fillText(said,W/2,26)}
  /* ---- EQ ---- */
  const kind=()=>toneSet().eq?.kind||0, face=()=>Room.FACES[kind()], bands=()=>Room.bands(toneSet());
  const X=f=>Math.log(f/20)/Math.log(1000)*W, F=x=>20*1000**clamp(x/W,0,1), span=()=>kind()?14:26, Y=v=>H/2-v/span()*(H/2-10), V=y=>(H/2-y)/(H/2-10)*span();
  /* One band changed: only what differs from how it comes is kept. */
  function setBand(i,o){
    const t=toneSet(), d=Room.BANDS[i], easy=Room.EASY[i], b={...bands()[i],on:true,...o}, e=clean({f:b.f!==d.f&&+b.f.toPrecision(4),q:!d.s&&b.q!==d.q&&+b.q.toPrecision(3),s:d.s&&b.s!==d.s&&b.s,g:!easy&&b.g,on:d.s&&b.on,off:!d.s&&!b.on});
    if(toneOf.hear)toneOf.hear=[b.f,Math.max(1.2,b.q||1.2)]; toneTo({eq:{...t.eq,b:clean({...t.eq?.b,[i]:e})},...(easy?{[easy]:b.g}:{})});
  }
  const bins=new Float32Array(4096), level=new Float32Array(2048), one=new Float32Array(32);
  function spectrum(a,line,fill){a.getFloatFrequencyData(bins);g.beginPath();g.moveTo(0,H);for(let x=0;x<=W;x+=2){const lo=F(x-1)/RATE*8192,hi=F(x+1)/RATE*8192;let v=-200;if(hi-lo<1){const i=lo|0,t=lo-i;v=bins[i]*(1-t)+bins[i+1]*t}else for(let i=lo|0;i<=hi;i++)v=Math.max(v,bins[i]);v+=4*Math.log2(F(x)/1000);g.lineTo(x,clamp(H*(1-(v+92)/80),0,H))}g.lineTo(W,H);if(fill){g.fillStyle=fill;g.fill()}if(line){g.strokeStyle=line;g.lineWidth=1.2;g.stroke()}}
  let drag=null, moving=null, lastBar=null, tapped=0; const fingers=new Map();
  const dot=b=>[X(b.f),Y(b.s?(b.on?-3:0):b.g)], bar=i=>{const n=face().length;return [W*i/n,W/n]};
  function drawEq(){
    fit(); const k=kind(), t=toneSet(), o=toneLane();
    for(const v of k?[-12,-6,0,6,12]:[-24,-12,0,12,24]){g.fillStyle=v?'#262a31':'#4a505b';g.fillRect(0,Y(v),W,1);g.fillStyle='#8f96a1';g.textAlign='left';if(v)g.fillText((v>0?'+':'−')+Math.abs(v),4,Y(v)-3)} g.textAlign='center';
    if(!k)for(const [f,s] of [[50,'50'],[100,'100'],[200,'200'],[500,'500'],[1000,'1k'],[2000,'2k'],[5000,'5k'],[10000,'10k']]){g.fillStyle='#262a31';g.fillRect(X(f),0,1,H);g.fillStyle='#8f96a1';g.fillText(s,X(f),H-5)}
    if(o&&playing){const p=probe(o);spectrum(p.pre,'rgba(176,182,191,.35)');spectrum(p.post,null,'rgba(91,180,224,.22)')}
    if(k)face().forEach((f,i)=>{const [x,w]=bar(i),v=t.eq['g'+k]?.[i]||0,y=Y(v);g.fillStyle=v?'rgba(79,195,161,.45)':'#2a2f37';g.fillRect(x+w*.2,Math.min(y,Y(0)),w*.6,Math.max(2,Math.abs(y-Y(0))));g.fillStyle=moving===i?'#fff':'#4fc3a1';g.beginPath();g.roundRect(x+1,y-4,w-2,8,3);g.fill();if(k===10||[4,7,10,13,17,20,23,26,29].includes(i)){g.fillStyle='#8f96a1';g.fillText(f>=1000?f/1000+'k':Math.round(f),x+w/2,H-5)}});
    else{const all=bands(),b=all[sel],list=Room.stages(t),own=Room.stages({[Room.EASY[sel]||'x']:b.g,eq:{b:{[sel]:t.eq?.b?.[sel]}}}), line=(l,x)=>Y(clamp(Room.lift(l,F(x)),-40,40));
      if(own.length){g.beginPath();g.moveTo(0,Y(0));for(let x=0;x<=W;x+=2)g.lineTo(x,line(own,x));g.lineTo(W,Y(0));g.fillStyle=HUES[sel]+'33';g.fill()}
      g.beginPath();for(let x=0;x<=W;x+=1.5)g.lineTo(x,line(list,x));g.strokeStyle=toneAway('eq')?'#8f96a1':'#fff';g.lineWidth=2.2;g.stroke();
      all.forEach((b,i)=>{const [x,y]=dot(b);g.globalAlpha=b.on?1:.35;g.beginPath();g.arc(x,y,i===sel?13:9,0,7);g.fillStyle=HUES[i];g.fill();if(i===sel){g.strokeStyle='#fff';g.lineWidth=2.5;g.stroke()}g.globalAlpha=1})}
    tag();
  }
  const apart=()=>{const [a,b]=[...fingers.values()];return Math.max(20,Math.hypot(a[0]-b[0],a[1]-b[1]))};
  function tell(){const k=kind(),b=bands()[sel];said=k?moving===null?null:`${hz(face()[moving])}  ${db(toneSet().eq['g'+k]?.[moving]||0)}`:drag?`${hz(b.f)}  ${b.s?b.s+' dB/oct':db(b.g)+'  Q '+b.q.toFixed(2)}`:null}
  function paint(x,y){ // the graphic EQ: a finger drawn across sets every band it passes
    const k=kind(),n=face().length,i=clamp(Math.floor(x/W*n),0,n-1),l=[...(toneSet().eq['g'+k]||Array(n).fill(0))]; let v=clamp(Math.round(V(y)*2)/2,-12,12); if(Math.abs(v)<.8)v=0;
    const a=lastBar??[i,v]; for(let j=Math.min(a[0],i);j<=Math.max(a[0],i);j++)l[j]=j===i?v:Math.round((a[1]+(v-a[1])*(j-a[0])/(i-a[0]||1))*2)/2; lastBar=[i,v];moving=i;toneTo({eq:{...toneSet().eq,['g'+k]:l.some(v=>v)?l:0}});tell();
  }
  function touchEq(c){
    c.onpointerdown=e=>{e.preventDefault();try{c.setPointerCapture(e.pointerId)}catch(x){} const [x,y]=spot(e);fingers.set(e.pointerId,[x,y]);
      if(kind()){lastBar=null;paint(x,y);return} const all=bands(); if(fingers.size===2){if(!all[sel].s)drag={pinch:apart(),q:all[sel].q};return}
      let best=0,far=1e9;all.forEach((b,i)=>{const [u,v]=dot(b),d=Math.hypot(u-x,v-y)-(i===sel?6:0);if(d<far){far=d;best=i}}); if(far>44)return; const was=sel===best,b=all[best],n=Date.now(); sel=best;
      if(was&&n-tapped<330){tapped=0;drag=null;setBand(sel,b.s?{on:!b.on}:{g:0});pageEq();return} tapped=n; const [u,v]=dot(b);drag={dx:u-x,dy:v-y,x,y,moved:false};if(toneOf.hear){hearIt(true)}if(!was)pageEq(true)};
    c.onpointermove=e=>{if(!fingers.has(e.pointerId))return;const [x,y]=spot(e);fingers.set(e.pointerId,[x,y]);if(kind()){paint(x,y);return} if(!drag)return; const b=bands()[sel];
      if(drag.pinch){if(fingers.size===2)setBand(sel,{q:clamp(drag.q*drag.pinch/apart(),.1,30)})}else{if(!drag.moved&&Math.hypot(x-drag.x,y-drag.y)<4)return;drag.moved=true;tapped=0;setBand(sel,{f:+F(x+drag.dx).toPrecision(4),...(b.s?{}:{g:clamp(Math.round(V(y+drag.dy)*2)/2,-24,24)})})} tell();icons();knobs.forEach(k=>k.show())};
    c.onpointerup=c.onpointercancel=e=>{fingers.delete(e.pointerId);if(!fingers.size){drag=null;moving=null;lastBar=null}else if(drag?.pinch)drag=null;tell();if(!fingers.size)freshRow()};
    c.addEventListener('wheel',e=>{const b=bands()[sel];if(kind()||b.s)return;e.preventDefault();setBand(sel,{q:clamp(b.q*2**(e.deltaY/200),.1,30)});knobs.forEach(k=>k.show())},{passive:false});
  }
  const hearIt=on=>{const b=bands()[sel];toneOf.hear=on?[b.f,Math.max(1.2,b.q||1.2)]:null;mixNow()};
  let strip8=null; const icons=()=>strip8?.replaceChildren(...bands().map((b,i)=>{const k=el('button',{className:b.on?'':'off',ariaLabel:NAMES[i]+(b.on?'':', off'),title:NAMES[i],onclick:()=>{if(sel===i)setBand(i,{on:!b.on});else sel=i;if(toneOf.hear)hearIt(true);pageEq(true)}});k.style.setProperty('--c',HUES[i]);k.innerHTML=`<svg viewBox="0 0 26 20" aria-hidden="true"><path d="${ICON[b.t]}" style="stroke:${HUES[i]}"/></svg>`;press(k,sel===i);return k}));
  let under=null, prow=null; const freshRow=()=>{if(prow?.isConnected)prow.replaceChildren(presets('eq',()=>pageEq()))}; // made again when a change ends, so the name in it is right
  function pageEq(keep){ // keep: the picture stays, because a finger is on it
    const k=kind(), b=()=>bands()[sel], d=Room.BANDS[sel], color=HUES[sel], set=o=>{setBand(sel,o);icons()}, out=knob('Output',{min:-24,max:12,step:.5,mid:0,home:()=>0,get:()=>toneSet().eq?.out||0,set:v=>toneTo({eq:{...toneSet().eq,out:v}}),say:db});
    if(!keep){const c=canvas('The EQ curve, over the sound',true);touchEq(c);
      const hear=el('button',{id:'tonehear',className:'btn hot',textContent:'Listen',hidden:!!k,onclick:()=>{hearIt(!toneOf.hear);press(hear,toneOf.hear)}});press(hear,toneOf.hear);
      under=el('div',{className:'under'});prow=el('div');$('tonerows').replaceChildren(el('div',{className:'head'},segs('Kind of EQ',[[0,'Parametric'],[10,'10-band'],[31,'31-band']],k,v=>{toneOf.hear=null;moving=null;toneTo({eq:{...toneSet().eq,kind:v}});pageEq()}),hear),prow,c,under)}
    freshRow();
    strip8=k?null:el('div',{className:'eight'}); icons();
    under.replaceChildren(...(strip8?[strip8]:[]),k?knobRow(1,out):knobRow(4,knob('Frequency',{min:20,max:20000,log:true,home:()=>d.f,get:()=>b().f,set:v=>set({f:v}),say:hz,color}),
      d.s?knob('Slope',{min:12,max:48,step:12,home:()=>d.s,get:()=>b().s,set:v=>set({s:v}),say:v=>v+' dB/oct',color}):knob('Gain',{min:-24,max:24,step:.5,mid:0,home:()=>0,get:()=>b().g,set:v=>set({g:v}),say:db,color}),
      knob('Q',{min:.1,max:30,log:true,home:()=>d.q??1,get:()=>b().q??1,set:v=>set({q:v}),say:v=>d.t==='peaking'?v.toFixed(2):'–',color,dim:d.t!=='peaking'}),out));
  }
  /* ---- the compressor: the sound going by, the threshold across it (drag it), and how far it's being turned down, from the top ---- */
  let past=[], pull=null; const CY=v=>-v/60*(H-8)+4, trimNow=()=>toneOf.take?toneLane()?.gain||1:1;
  function drawComp(){
    fit(); const c=Comp.full(toneSet().comp), o=toneLane(); for(const v of [-12,-24,-36,-48]){g.fillStyle='#262a31';g.fillRect(0,CY(v),W,1);g.fillStyle='#8f96a1';g.textAlign='left';g.fillText('−'+-v,4,CY(v)-3)}
    if(o&&playing){const p=probe(o);p.post.getFloatTimeDomainData(level);let m=0;for(const v of level)m=Math.max(m,Math.abs(v));let d=0;if(o.comp){p.down.getFloatTimeDomainData(one);d=Math.min(0,one[31])}past.push([20*Math.log10(m*trimNow()+1e-4),d]);while(past.length>W/2)past.shift()}
    const n=past.length,x=i=>W-(n-i)*2; g.fillStyle='rgba(91,180,224,.35)';past.forEach(([v],i)=>{const y=clamp(CY(v),0,H);g.fillRect(x(i),y,2,H-y)});
    if(c){g.beginPath();past.forEach(([,d],i)=>g.lineTo(x(i),CY(d)));g.strokeStyle='#e8c25a';g.lineWidth=2.2;g.stroke();const y=CY(c.thr);g.fillStyle='#fff';g.fillRect(0,y-1,W,2);g.beginPath();g.roundRect(W-74,y-13,68,26,8);g.fill();g.fillStyle='#10201b';g.font='600 13px '+FONT;g.textAlign='center';g.fillText('−'+Math.round(-c.thr)+' dB',W-40,y+5);
      const d=n?past[n-1][1]:0;g.fillStyle='#e8c25a';g.textAlign='left';g.fillText(d<-.05?`−${(-d).toFixed(1)} dB`:'0 dB',28,20)}
  }
  function pageComp(){
    const c=canvas('How loud it is, and how far the compressor turns it down',true), now=()=>Comp.full(toneSet().comp)||Comp.KINDS.Gentle, on=!!toneSet().comp, type=toneSet().comp?.type, home=Comp.KINDS[type]||Comp.KINDS.Gentle, set=(k,v)=>toneTo({comp:{...toneSet().comp,[k]:v}}), k=(name,key,o)=>knob(name,{...o,home:()=>home[key],get:()=>now()[key],set:v=>set(key,v),dim:!on});
    const move=e=>{const y=spot(e)[1];set('thr',Math.round(clamp(-(y-4)/(H-8)*60,-60,0)));knobs.forEach(k=>k.show())}; c.onpointerdown=e=>{if(!toneSet().comp)return;e.preventDefault();try{c.setPointerCapture(e.pointerId)}catch(x){} pull=true;move(e)}; c.onpointermove=e=>{if(pull)move(e)}; c.onpointerup=c.onpointercancel=()=>{pull=null;settled()};
    $('tonerows').replaceChildren(segs('How hard',[[undefined,'Off'],...Object.keys(Comp.KINDS).map(k=>[k,k])],type,v=>{toneTo({comp:v?{type:v}:0});pageComp()}),presets('comp',()=>pageComp()),c,knobRow(4,
      k('Threshold','thr',{min:-60,max:0,step:1,say:v=>db(v).replace('.0','')}),k('Ratio','ratio',{min:1,max:20,log:true,say:v=>v.toFixed(1)+':1'}),k('Attack','atk',{min:.1,max:200,log:true,say:ms}),k('Release','rel',{min:10,max:1500,log:true,say:ms}),
      k('Knee','knee',{min:0,max:24,step:1,say:v=>v+' dB'}),k('Make-up','gain',{min:0,max:24,step:.5,say:db}),k('Mix','mix',{min:0,max:100,step:1,say:pc}),k('Side low cut','cut',{min:20,max:500,log:true,say:v=>v<=20?'Off':hz(v)})));
  }
  /* ---- the reverb: how it dies away. One for the whole song; only the send is this part's ---- */
  let shape=null, shaping=0;
  function drawVerb(){
    if(!shape) return; const h=Room.full(my.mix[HALL]); fit(); const wait=h.pre/1000,total=Math.max(1,h.decay*1.05+wait+.1),st=total>6?2:total>2.5?1:total>1.2?.5:.2, x=t=>4+t/total*(W-4);
    for(let t=st;t<total-st*.2;t+=st){g.fillStyle='#262a31';g.fillRect(x(t),0,1,H-18);g.fillStyle='#8f96a1';g.fillText(+t.toFixed(1)+' s',x(t),H-5)} g.fillStyle='#e8c25a';g.fillRect(1,12,3,H-30);
    for(let p=5;p<W;p+=3){const a=(p-4)/(W-4)*total*RATE|0,z=(p-1)/(W-4)*total*RATE|0;let m=0;for(let j=a;j<z&&j<shape[0].length;j++)m=Math.max(m,Math.abs(shape[0][j]),Math.abs(shape[1][j]));if(!m)continue;const v=clamp((20*Math.log10(m)+85)/72,0,1)*(H-34);g.fillStyle=h.type!=='Plate'&&a/RATE-wait<.012+h.big/100*.11?'#4fc3a1':'#5bb4e0';g.fillRect(p,H-18-v,2,v)}
  }
  const reshape=()=>{clearTimeout(shaping);shaping=setTimeout(()=>{if(at==='verb'){shape=Room.clap(my.mix[HALL]);drawVerb()}},130)};
  function pageVerb(){
    const c=canvas('How the reverb dies away',true), full=()=>Room.full(my.mix[HALL]), home=Room.SPACES[full().type], k=(name,key,o)=>knob(name,{...o,dim:o.dim||!ownsRoom(),home:()=>home[key]??0,get:()=>full()[key],set:v=>{setRoom(key,v);if(key!=='ret')reshape()}});
    const all=ownsRoom(), room=roomSeg(()=>{wetten();pageVerb()}); if(!all){greyed(room);greyed(c)}
    $('tonerows').replaceChildren(room,presets('verb',()=>pageVerb()),c,knobRow(5,
      knob('Send',{min:0,max:100,step:1,home:()=>0,get:()=>toneSet().reverb||0,set:v=>toneTo({reverb:v}),say:pc,color:'#e8c25a'}),k('Decay','decay',{min:.2,max:10,log:true,say:v=>(+v).toFixed(2)+' s'}),k('Pre-delay','pre',{min:0,max:200,step:1,say:ms}),k('Size','big',{min:0,max:100,step:1,say:pc}),k('Early','early',{min:0,max:95,step:1,say:pc,dim:full().type==='Plate'}),
      k('Damping','damp',{min:1000,max:16000,log:true,say:hz}),k('Low cut','lo',{min:20,max:1000,log:true,say:hz}),k('High cut','hi',{min:1000,max:20000,log:true,say:hz}),k('Width','width',{min:0,max:100,step:1,say:pc}),k('Return','ret',{min:-24,max:12,step:.5,mid:0,say:db}))); knobs[0].classList.add('mine'); shape=Room.clap(my.mix[HALL]); drawVerb();
  }
  /* ---- presets: ready-made ones for EQ, and your own for all three pages ----
     Yours live on the shelf (songs.js) as preset:<page>:<when made>, {n: name, v: settings} as text, so they're there for every song and go to your other devices. */
  const READY={eq:{Vocal:{high:2,eq:{b:{0:{on:true,f:90},2:{f:300,g:-2.5},4:{f:3200,g:2.5}}}},Warm:{low:3,high:-2.5},Bright:{low:-1.5,high:4,eq:{b:{5:{f:8000}}}},'Bass voice':{low:3,mid:2,eq:{b:{0:{on:true,f:40},1:{f:120},2:{f:350,g:-3},3:{f:1800}}}},
    'Less boomy':{low:-4,eq:{b:{0:{on:true,f:100}}}},'Less boxy':{eq:{b:{2:{f:450,q:1.2,g:-5}}}},'Less harsh':{eq:{b:{4:{f:3000,q:1.4,g:-4.5}}}},'Softer esses':{eq:{b:{6:{f:7000,g:-5}}}},Telephone:{mid:4,eq:{b:{0:{on:true,f:300},3:{f:1500},7:{on:true,f:3400,s:24}}}}}};
  const flat=o=>o&&typeof o==='object'?'{'+Object.keys(o).sort().filter(k=>o[k]&&k!=='size').map(k=>k+':'+flat(o[k])).join()+'}':String(o);
  const nowSet={eq:()=>{const {low,mid,high,eq}=toneSet();return clean({low,mid,high,eq})},comp:()=>toneSet().comp||null,verb:()=>({size:'Own',type:'Chamber',...my.mix[HALL]})};
  const putSet={eq:v=>toneTo({low:0,mid:0,high:0,eq:0,...v}),comp:v=>toneTo({comp:v}),verb:v=>{if(Object.keys(v).some(k=>k!=='size'&&k!=='type')||v.type!=='Chamber')my.mix[HALL]=v;else delete my.mix[HALL];wetten();mixNow();keep()}};
  const own=p=>Object.entries(shelfNow()).filter(([k,[,v]])=>v&&k.startsWith('preset:'+p+':')).flatMap(([k,[,v]])=>{try{const d=JSON.parse(v);return [{k,n:d.n,v:d.v}]}catch(e){return []}}).sort((a,b)=>a.n.localeCompare(b.n));
  function presets(p,again){
    const mine=own(p), ready=Object.entries(READY[p]||{}).map(([n,v])=>({n,v})), now=nowSet[p](), empty=!now||flat(now)==='{}', is=empty?null:[...mine,...ready].find(x=>flat(x.v)===flat(now)), pick=el('select',{className:'btn',ariaLabel:'Presets'});
    const group=(label,l)=>l.length?[el('optgroup',{label},...l.map(x=>{const o=el('option',{textContent:x.n});o.selected=x===is;return o}))]:[], all=[...ready,...mine];
    const none=el('option',{textContent:mine.length+ready.length?'Presets':'No presets yet'}); none.selected=!is; pick.append(none,...group('Ready-made',ready),...group('Yours',mine)); pick.disabled=!all.length;
    pick.onchange=()=>{const x=all[pick.selectedIndex-1];if(x){toneOf.hear=null;putSet[p](structuredClone(x.v));log('preset: '+p)}again()};
    if(p==='verb'&&!ownsRoom()){pick.onchange=null;return el('div',{className:'presets'},greyed(pick),el('button',{className:'btn',textContent:'Set on Master',ariaLabel:'Set the room on the Master',onclick:toRoom}))} // the room is the Master's
    const save=el('button',{className:'btn',textContent:'Save',ariaLabel:'Save as preset',title:'Save as preset',disabled:empty,onclick:()=>{const n=prompt('Name this preset',is?.k?is.n:'')?.trim().slice(0,30);if(!n)return;const old=own(p).find(x=>x.n===n);if(old&&!confirm(`Replace your preset “${n}”?`))return;shelve({[old?.k||`preset:${p}:${Date.now()}`]:JSON.stringify({n,v:nowSet[p]()})});again()}});
    const away=el('button',{className:'btn',textContent:'Delete',ariaLabel:'Delete this preset',onclick:()=>{if(confirm(`Delete your preset “${is.n}”? The sound here stays as it is.`)){shelve({[is.k]:null});again()}}});
    return el('div',{className:'presets'},pick,is?.k?away:save);
  }
  /* ---- which page ---- */
  let looking=0; function look(){looking=0;if(!at||!toneOf||!pic?.isConnected)return;if(at==='eq')drawEq();else if(at==='comp')drawComp();if(at!=='verb')looking=requestAnimationFrame(look)}
  function draw(p){if(at!==p||!playing)past=[];at=p;said=null;drag=null;moving=null;fingers.clear();(p==='eq'?pageEq:p==='comp'?pageComp:pageVerb)();if(!looking&&p!=='verb')looking=requestAnimationFrame(look)}
  function stop(){at=null;pic=null;strip8=null;clearTimeout(shaping);if(ctx)unprobe()}
  addEventListener('resize',()=>{if(at==='verb'&&pic?.isConnected)drawVerb()});
  /* Only the picture, for the simple page (pads.js): the same drawing, without anything to take hold of. c: its canvas. */
  function look1(p,c){if(at!==p||!playing)past=[];at=p;said=null;drag=null;moving=null;knobs=[];pic=c;g=c.getContext('2d');if(p==='verb'){shape=Room.clap(my.mix[HALL]);drawVerb()}else if(!looking)looking=requestAnimationFrame(look)}
  return {draw,stop,hz,db,only:look1,reshape};
})();
