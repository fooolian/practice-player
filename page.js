'use strict';
/* The Song page on a phone (version 42, from the drawing in preview/draw-song-page.html). Not in a Mac-sized window: that keeps the close-up, the strip and the list side by side.
   Upright: a thin picture of the song with the sections over it, the list, Sections or Loops. On its side: the same picture with a lane for each part, and no list.
   Zoomed in, the picture is one section or loop with a little on either side, two handles for its ends, and the tools for it.
   Everything that changes a section or a loop is app.js's own (mine, moveEdge, moveLoop, undo), so undoing and carrying to other devices are the same everywhere. */
const Page=(()=>{
  const H=document.documentElement, on=()=>!wide.matches, clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), YEL='#f2c14e';
  let zi=null, zv=null, foc=null, by='section', naming=false, of=null, seen=-1, drag=null, first={t:0}; // zi: the section zoomed into; zv: the stretch shown, {a, b}; foc: the lane previous and next follow (null: the whole song)
  /* Which way round the phone is: the tabs go beside the camera. Turned to the right, the camera is on the right. */
  function frame(){H.classList.toggle('phone',on());H.classList.toggle('side',on()&&lying.matches);H.classList.toggle('flip',on()&&lying.matches&&window.orientation===-90);const to=$(on()?'lanes':'whole');if($('seek').parentNode!==to)to.append($('seek'))}
  frame(); // turned: app.js calls it before it draws, or the page would be drawn for the way the phone was (version 43)
  addEventListener('resize',frame); addEventListener('orientationchange',()=>{frame();setTimeout(()=>{frame();wave()},300)});
  const side=()=>H.classList.contains('side');

  /* ---- colours ---- */
  const KNOWN={Verse:'#3d6fb8','Pre-chorus':'#2b8296',Chorus:'#24866a',Bridge:'#7a5aa8',Tag:'#8a6a3a'}, MORE=['#5a67a8','#9a4f6d','#8a6a3a','#5d7a35','#4f7f93','#7a5aa8'];
  const tints=()=>{const m={},s=secs();let n=0;for(const {name} of s)m[name]??=KNOWN[name]||MORE[n++%MORE.length];return s.map(x=>m[x.name])};

  /* ---- zooming ---- */
  const shownPart=()=>zv||{a:0,b:length}, zoomTo=(a,b)=>{const m=Math.max(1.5,(b-a)*.14);zv={a:Math.max(0,a-m),b:Math.min(length,b+m)}};
  const own=()=>{const l=settings.loop;return l&&picked()<0?l:null}; // a loop that isn't a section
  const target=()=>settings.loop||[secs()[zi].a,ends(zi)];
  function zoomIn(){if(!length)return;zi=here();const l=settings.loop;if(l)zi=Math.max(0,secs().findLastIndex(s=>s.a<=l[0]+.01));const [a,b]=l||[secs()[zi].a,ends(zi)];zoomTo(a,b)}
  const zoomOut=()=>{zi=zv=null;naming=false};
  const fitted=()=>{if(zv&&(zi===null||zi>=secs().length))zi=Math.min(secs().length-1,here())};

  /* ---- previous and next (the transport pad will take their place: keep all of it here and in #deck) ---- */
  const comesOf=n=>{const i=parts.indexOf(n);return lives[i]?.comes||takes.filter(t=>t.part===n&&t.used).map(t=>[t.a,t.b])};
  function comesAll(){const l=parts.flatMap(comesOf).sort((a,b)=>a[0]-b[0]),out=[];for(const [a,b] of l){const z=out.at(-1);if(z&&a-z[1]<2)z[1]=Math.max(z[1],b);else out.push([a,b])}return out}
  function step(d){
    if(busy||!length||live) return; follow();
    if(tab==='song'&&list==='loops'&&my.loops.length&&!zv){ // from loop to loop, round and round; previous goes to the start of this one first
      const l=[...my.loops].sort((p,q)=>p.a-q.a),on=settings.loop,i=on?l.findIndex(s=>s.a===on[0]&&s.b===on[1]):-1; if(d<0&&i>=0&&pos>on[0]+1.2){land(on[0]);return}
      loopTo(i>=0?l[(i+d+l.length)%l.length]:d>0?l.find(s=>s.a>pos)||l[0]:l.findLast(s=>s.a<pos)||l.at(-1)); return}
    const sound=tab==='song'&&side()&&by==='sound', starts=sound?(foc?comesOf(foc):comesAll()).map(c=>Math.max(0,c[0]-.4)):secs().map(s=>s.a), t=d>0?starts.find(t=>t>pos+.35):starts.findLast(t=>t<pos-1.2)??starts[0]; if(t===undefined) return;
    if(!sound&&picked()>=0)loopSection(secs().findLastIndex(s=>s.a<=t+.01));else{entered=-1;land(t)} if(zv){zoomIn();draw()}
  }
  const chase=()=>{if(zv&&(pos<zv.a||pos>=zv.b)){zoomIn();draw()}}; // the picture comes along when the transport pad (jog.js) leaves it

  /* ---- loops ---- */
  function loopTo(l,start){from=null;settings.loop=[l.a,l.b];if(start||pos<l.a||pos>=l.b)pos=l.a;change({active:playing,input:pos});my.pos=pos;keep();draw()}
  const loopOff=()=>$('loopoff').onclick();
  $('loopit').onclick=()=>{if(settings.loop||from!==null){loopOff();return} follow(); const i=zi??here(); loopTo({a:secs()[i].a,b:ends(i)})};
  $('zoomin').onclick=()=>{zoomIn();draw()};
  $('stepby').onclick=()=>{by=by==='section'?'sound':'section';draw()};
  function dropLoop(){const l=settings.loop,x=my.loops.find(x=>x.a===l?.[0]&&x.b===l?.[1]);return x}

  /* ---- the list ---- */
  const LOOP='<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4"/></svg>';
  function rows(){
    const l=settings.loop, col=tints(), lp=(on,name,fn)=>{const b=el('button',{className:'more loop',ariaLabel:'Loop '+name,innerHTML:LOOP,onclick:fn});press(b,on);return b}, at=picked();
    if(list==='sections') return [...secs().map((s,i)=>{const b=el('button',{className:'run',ariaLabel:`${called(i)}, ${Math.round(ends(i)-s.a)} seconds. Play it`,onclick:e=>{if(!e.detail)playSection(i)}},el('b',{textContent:called(i)}),el('span',{className:'soft num',textContent:mmss(ends(i)-s.a)}));b.dataset.i=i;
        const d=el('div',{className:'row sec'+(at===i?' on':'')},b,lp(at===i,called(i),()=>{follow();if(picked()===i)loopOff();else loopTo({a:s.a,b:ends(i)})}));d.style.setProperty('--t',col[i]);return d}),
      ...(my.sections&&song.sections?.length?[el('button',{className:'link quiet mid',textContent:'Put back the Mini’s guess',onclick:()=>{if(confirm('Put back the Mini’s guess? Your names and changes to these sections go.')){undoable();delete my.sections;settings.loop=null;zoomOut();change({active:playing,input:pos});keep();draw()}}})]:[]),snapper('Edges')];
    return [...my.loops.map(x=>{const on=!!l&&x.a===l[0]&&x.b===l[1], tr=el('div',{className:'tr'},...secs().map((s,i)=>{const e=el('em');e.style.cssText=`left:${s.a/length*100}%;width:${(ends(i)-s.a)/length*100-.5}%;background:${col[i]}`;return e})),u=el('u');u.style.cssText=`left:${x.a/length*100}%;width:${(x.b-x.a)/length*100}%`;tr.append(u);
        const b=el('button',{className:'run2',onclick:()=>{loopTo(x,true);if(!playing)go(true)}},el('b',{textContent:x.name}),el('span',{className:'soft num',textContent:mmss(x.b-x.a)}),tr);return el('div',{className:'row l2'+(on?' on':'')},b,lp(on,x.name,()=>{follow();if(on)loopOff();else loopTo(x)}))}),
      ...(my.loops.length?[]:[el('p',{className:'soft',textContent:'None yet. Tap Start loop, let it play, then End loop. Or loop a section.'})]),snapper('Loops')];
  }

  /* ---- zoomed in: the tools ---- */
  const btn=(t,fn,o={})=>{const b=el('button',{className:'btn'+(o.go?' go':''),textContent:t,onclick:fn,ariaLabel:o.label||null,disabled:!!o.off});if(!o.label)b.removeAttribute('aria-label');if(o.on!==undefined)press(b,o.on);return b};
  function nameIt(n){if(secs()[zi].name===n)return;mine()[zi].name=n;keep();draw()}
  function joinIt(){if(!zi)return;const was=picked();mine().splice(zi,1);keep();zi--;if(was>=0){settings.loop=null;change({active:playing,input:pos})}zoomTo(secs()[zi].a,ends(zi));draw()}
  function tools(){
    const l=settings.loop,x=dropLoop(),mine2=own();
    if(naming)return [...Object.keys(KNOWN).map(n=>btn(n,()=>nameIt(n),{on:secs()[zi].name===n})),btn('Other…',()=>{rename(zi)},{label:'Another name'}),btn('Done',()=>{naming=false;draw()},{go:true})];
    return [btn(l?'Loop off':'Loop it',$('loopit').onclick,{on:!!l}),
      ...(mine2?[]:[btn('Name',()=>{naming=true;draw()},{label:'Name this section'}),btn('Split',()=>{splitHere();if(zv&&!settings.loop){zoomIn();draw()}},{label:'Split the section at the line'}),btn('Join',joinIt,{label:'Join this section to the one before',off:!zi})]),
      ...(mine2&&!x?[btn('Save loop',$('loopset').onclick)]:[]),
      ...(mine2&&x?[btn('Rename',()=>{const n=prompt('Name this loop',x.name)?.trim().slice(0,40);if(n&&n!==x.name){undoable();x.name=n;keep();draw()}},{label:'Rename this loop'}),btn('Remove',()=>{if(confirm(`Remove the loop “${x.name}”?`)){undoable();my.loops=my.loops.filter(y=>y!==x);settings.loop=null;zoomOut();change({active:playing,input:pos});keep();draw()}},{label:'Remove this loop'})]:[]),
      btn('Undo',()=>{undo();fitted();draw()},{off:!past.length})];
  }
  function edges(){
    const l=settings.loop,i=picked(),end=(e,name)=>{const no=l&&i<0?false:e?(i>=0?i:zi)===secs().length-1:!(i>=0?i:zi), go=d=>()=>{const t=step2(l?l[e]:e?ends(zi):secs()[zi].a,d);if(l&&i<0)moveLoop(e,t);else moveEdge((i>=0?i:zi)+e,t)};
      return el('div',{},name,el('span',{},el('button',{textContent:'−',ariaLabel:name+' earlier',disabled:no,onclick:go(-1)}),el('button',{textContent:'+',ariaLabel:name+' later',disabled:no,onclick:go(1)})))};
    return el('div',{className:'edges'},end(0,'Start'),end(1,'End'));
  }
  const step2=(t,d)=>window.stepBeat(t,d);
  function panel(){
    const [a,b]=target(), x=dropLoop(), whole=btn('',()=>{zoomOut();draw()},{go:true,label:'Zoom out'}), t=el('div',{className:'fours'},...tools()); whole.id='zoomout'; whole.innerHTML=$('zoomin').innerHTML.replace('M10.500 7.800v5.400','');
    $('zoomed').replaceChildren(...(side()?[whole,t]:[el('h3',{},el('span',{textContent:own()?x?.name||'Your loop':called(zi)}),el('span',{className:'soft num',textContent:mmss(a)+' to '+mmss(b)}),whole),edges(),t]));
  }

  /* Everything on the page that isn't painted. From draw() in app.js, by way of drawLoops. */
  function show(){
    if(of!==song.id){of=song.id;zoomOut();foc=null;seen=-1} if(foc&&!parts.includes(foc))foc=null; fitted();
    const t=$('tab-song'); t.classList.toggle('zoom',!!zv); t.classList.toggle('looping',!!settings.loop); $('zoomed').hidden=!zv; if(zv)panel();
    const down=$('loops').scrollTop; $('loops').replaceChildren(...rows()); $('loops').scrollTop=down; $('loopset2').hidden=list==='sections';
    $('loopit').textContent=settings.loop||from!==null?'Loop off':'Loop it'; press($('loopit'),settings.loop); $('loopit').disabled=$('zoomin').disabled=!length;
    $('stepby').replaceChildren(el('b',{textContent:'By '+by}),foc?partLabel(foc):'Whole song'); $('stepby').setAttribute('aria-label',`Previous and next follow ${foc?partLabel(foc):'the whole song'}, by ${by}. Change to by ${by==='section'?'sound':'section'}`);
    Jog.draw();
    seen=-1; paint();
  }

  /* ---- the picture ---- */
  const FONT=(n,b=600)=>`${b} ${n}px -apple-system,system-ui,sans-serif`;
  const geo=(w,h)=>{const s=side(),X=s?66:16,top=s?30:20,n=s?parts.length:0,main=s?zv||!n?Math.max(40,Math.min(64,(h-60)*.27)):24:h-top-16,lane=n?(h-top-main-16)/n:0;return {X,W:w-X-(s?0:16),top,main,lane,row:y=>y<top?'names':!n||y<top+main?'m':parts[clamp(Math.floor((y-top-main)/lane),0,n-1)]}};
  let env=null; // the whole song's loudness, for the picture: the close-up's when zoomed in, or the stored outline
  const loudAt=(a,b)=>{const p=zv&&fine?fine:peaks,n=p?.length;if(!n)return 0;const k=p===fine?FINE:n/length;let m=0;for(let j=Math.max(0,Math.floor(a*k)),e=Math.min(n,Math.max(j+1,Math.floor(b*k)));j<e;j++)m=Math.max(m,p[j]);return m};
  function paint(){
    if(!on()||!song||!onView('song')) return; const o=board('lanespic'); if(!o||!length) return; const {g,w,h}=o, G=geo(w,h), {X,top,main,lane}=G, v=shownPart(), k=G.W/(v.b-v.a), x=t=>X+(t-v.a)*k, low=h-16, now=here(), at=shown(), loops=list==='loops', l=chosen(), col=tints(), S=secs(), a=i=>startOf(i), b=i=>i+1<S.length?startOf(i+1):length, s=side(), inLoop=t=>!l||t>=l[0]&&t<l[1];
    g.textBaseline='middle'; g.save(); g.beginPath(); g.rect(X,0,G.W,h); g.clip();
    S.forEach((_,i)=>{const p=x(a(i)),q=x(b(i));if(q<X||p>w)return;const hit=zv?i===zi:i===now;g.fillStyle=col[i];g.globalAlpha=loops?.22:hit?.62:.36;g.fillRect(p,top,q-p,main);if(!loops){g.globalAlpha=hit?1:.72;g.beginPath();g.roundRect(p+.75,0,Math.max(1,q-p-1.5),top-2,s?5:3);g.fill()}if(hit&&!loops){g.globalAlpha=.13;g.fillRect(p,top+main,q-p,low-top-main)}g.globalAlpha=1;g.fillStyle='#ffffff38';if(i)g.fillRect(p-.5,top,1,low-top)});
    if(zv&&song.beats?.length){g.fillStyle='#ffffff1c';for(const t of song.beats)if(t>v.a&&t<v.b)g.fillRect(x(t),top,1,main)}
    for(let p=X;p<X+G.W;p+=3){const t=v.a+(p-X)/k;if(t>length)break;const y=Math.max(1,loudAt(t,t+3/k)*(main/2-(main>30?4:1)));g.fillStyle=inLoop(t)?'#e3e7ec':'#7c838f';g.fillRect(p,top+main/2-y,2,y*2)}
    if(s)parts.forEach((n,i)=>{const y=top+main+i*lane,L=lives[i],vol=level(n).vol; if(foc===n){g.fillStyle='#ffffff14';g.fillRect(X,y,G.W,lane)}g.fillStyle='#2b2f37';g.fillRect(X,y,G.W,1);g.fillStyle=hue(n);const f=vol>0?clamp(vol**.4,.3,1):.16;
      if(!L){for(const t of takes)if(t.part===n&&t.used){g.globalAlpha=f*.7;g.fillRect(x(t.a),y+3,Math.max(2,(t.b-t.a)*k),lane-6)}g.globalAlpha=1;return}
      for(let p=X;p<X+G.W;p+=3){const t=v.a+(p-X)/k,z=Math.max(1,Math.floor(3/k*10));let e=-99;for(let j=Math.floor(t*10),m=j+z;j<m;j++)e=Math.max(e,L.loud[j]??-99);if(!L.comes.some(c=>c[0]<t+3/k&&c[1]>t))continue;const q=Math.max(2,clamp((e-L.own+24)/26,0,1)*(lane-5));g.globalAlpha=f*(inLoop(t)?1:.4);g.fillRect(p,y+(lane-q)/2,2,q)}g.globalAlpha=1});
    g.font=FONT(s?13:12);
    if(loops)my.loops.forEach((q,i)=>{const p=x(q.a),z=x(q.b),two=my.loops.some((r,j)=>j!==i&&r.b>q.a&&r.a<q.b),hh=two?(top-3)/2:top-3,y=two&&my.loops.some((r,j)=>j<i&&r.b>q.a&&r.a<q.b)?hh+1:0;if(z<X||p>w)return;g.globalAlpha=l&&q.a===l[0]&&q.b===l[1]?1:.75;g.fillStyle=YEL;g.beginPath();g.roundRect(p,y,Math.max(4,z-p),hh,3);g.fill();g.globalAlpha=1;g.fillStyle='#e9cf8b';if(s&&!two)g.fillText(q.name,Math.max(X,z)+5,top/2-1)});
    else S.forEach((_,i)=>{const p=Math.max(x(a(i)),X),q=Math.min(x(b(i)),X+G.W);if(q-p<14)return;g.fillStyle='#fff';if(g.measureText(called(i)).width<(q-p-8)*1.2)g.fillText(called(i),p+5,top/2-.5,q-p-8)});
    if(l){const p=x(l[0]),q=x(l[1]);g.fillStyle=YEL+'1c';g.fillRect(p,top,q-p,low-top);g.strokeStyle=YEL;g.lineWidth=2.5;g.strokeRect(p,top+1,Math.max(2,q-p),low-top-2)}
    if(zv)for(const e of handles()){const t=pull&&pull.k===e.k&&pull.end===e.end?pull.t:e.t,p=x(t);g.fillStyle=settings.loop?YEL:'#fff';g.fillRect(p-1.5,top,3,low-top);g.beginPath();g.arc(p,top+main/2,14,0,7);g.fill();g.fillStyle='#16181c';g.fillRect(p-4,top+main/2-6,2,12);g.fillRect(p+2,top+main/2-6,2,12);
      if(pull?.moved&&pull.k===e.k&&pull.end===e.end){g.font=FONT(14);const n=exact(t),W=g.measureText(n).width+14,Lx=clamp(p-W/2,X+2,X+G.W-W-2);g.fillStyle='#e6e8eb';g.fillRect(Lx,top+main/2+18,W,22);g.fillStyle='#16181c';g.fillText(n,Lx+7,top+main/2+29);g.font=FONT(s?13:12)}}
    const gap=[1,2,5,10,15,30,60,120,300].find(n=>n*k>=46)||600; g.font=FONT(11,400); g.textAlign='center'; for(let t=Math.ceil(v.a/gap)*gap;t<v.b;t+=gap){const q=x(t);if(t<=0||q<X+14||q>X+G.W-14)continue;g.fillStyle='#6d7480';g.fillRect(q-.5,low,1,4);g.fillStyle='#9aa1ac';g.fillText(mmss(t),q,h-5)} g.textAlign='left';
    g.fillStyle='#fff'; g.fillRect(x(at)-1,top,2,low-top); g.restore();
    if(s){const tag=(n,c,y,z,lit)=>{if(lit){g.fillStyle='#3a3f48';g.beginPath();g.roundRect(0,y+1,X-4,z-2,6);g.fill()}g.fillStyle=lit?'#fff':c;g.font=FONT(13);g.fillText(n,6,y+z/2,X-14)};tag('Main mix','#e6e8eb',top,main,!foc);parts.forEach((n,i)=>tag(partLabel(n),hue(n),top+main+i*lane,lane,foc===n))}
    if(list==='sections'&&!s&&!zv&&now!==seen&&hand===null){seen=now;document.querySelectorAll('#loops .sec').forEach((r,i)=>r.classList.toggle('now',i===now));document.querySelectorAll('#loops .sec')[now]?.scrollIntoView({block:'nearest'})}
  }

  /* ---- fingers on the picture ----
     A tap goes there; on a name, to the start of that section or loop; on a lane, previous and next follow that part from then on. Two quick taps zoom in, or out again. Sliding moves you (inside a loop, no further than its ends); the sound moves on letting go.
     Zoomed in, the handles move the ends, by the beat. Two fingers apart or together: more or less of the song. */
  function handles(){const l=settings.loop,i=picked(),n=secs().length;if(l)return [0,1].filter(e=>i<0||i+e>0&&i+e<n).map(e=>({t:l[e],end:e,k:i<0?null:i+e}));return [0,1].filter(e=>zi+e>0&&zi+e<n).map(e=>({t:e?ends(zi):secs()[zi].a,end:-1,k:zi+e}))}
  function dragEnd(t){const p=pull,s=secs(),[lo,hi]=p.k!==null?[s[p.k-1].a+.3,ends(p.k)-.3]:p.end?[settings.loop[0]+.15,length]:[0,settings.loop[1]-.15];t=clamp(t,lo,hi);if(my.snap){const b=near(t);if(p.k===null&&(p.end?length-t<Math.abs(b-t):t<Math.abs(b-t)))t=p.end?length:0;else{t=b<lo?window.stepBeat(b,1):b>hi?window.stepBeat(b,-1):b;if(t<lo||t>hi)t=p.t}}p.t=Math.round(t*1000)/1000}
  const box=$('lanes'), fing=new Map();
  box.addEventListener('pointerdown',e=>{
    if(busy||live||!length||!on()||e.pointerType==='mouse'&&e.button) return; e.preventDefault(); try{box.setPointerCapture(e.pointerId)}catch(_){} fing.set(e.pointerId,e.clientX);
    if(fing.size===2&&drag&&!pull){const v=[...fing.values()];hand=null;drag={two:true,gap:Math.max(20,Math.abs(v[0]-v[1])),v:{...shownPart()},mid:0};const r=box.getBoundingClientRect(),G=geo(r.width,r.height);drag.mid=drag.v.a+((v[0]+v[1])/2-r.left-G.X)/G.W*(drag.v.b-drag.v.a);drag.f=(drag.mid-drag.v.a)/(drag.v.b-drag.v.a);wave();return}
    if(fing.size>1) return; follow(); const r=box.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,G=geo(r.width,r.height),v={...shownPart()},k=G.W/(v.b-v.a); drag={id:e.pointerId,r,x,y,G,v,k,row:G.row(y),tag:x<G.X&&side()};
    if(zv&&!drag.tag){const best=handles().map(h=>({h,d:Math.abs(G.X+(h.t-v.a)*k-x)})).sort((p,q)=>p.d-q.d)[0];if(best&&best.d<24){pull={...best.h,was:best.h.t};hand=pos;drag.off=best.h.t-(v.a+(x-G.X)/k)}}
  });
  box.addEventListener('pointermove',e=>{
    if(!fing.has(e.pointerId)) return; fing.set(e.pointerId,e.clientX); const d=drag; if(!d) return;
    if(d.two){const v=[...fing.values()];if(v.length<2)return;const span=clamp((d.v.b-d.v.a)*d.gap/Math.max(20,Math.abs(v[0]-v[1])),2,length);if(span>length*.97){if(zv){zoomOut();draw()}return}const a=clamp(d.mid-d.f*span,0,length-span),was=zv;if(!zv)zi=here();zv={a,b:a+span};if(!was)draw();else wave();return}
    if(e.pointerId!==d.id) return; const x=e.clientX-d.r.left; if(Math.abs(x-d.x)>5)d.moved=true; if(!d.moved||d.tag) return; const t=d.v.a+(x-d.G.X)/d.k;
    if(pull){pull.moved=true;dragEnd(t+d.off)}else hand=hold(t); wave()});
  const lift=ok=>e=>{
    if(!fing.delete(e.pointerId)) return; const d=drag; if(!d) return; if(d.two){if(!fing.size){drag=null;first={t:0};draw()}return} if(e.pointerId!==d.id) return; drag=null;
    const p=pull; if(p&&p.moved){pull=null;hand=null;first={t:0};if(ok&&p.t!==p.was){if(p.k!==null)moveEdge(p.k,p.t);else moveLoop(p.end,p.t)}wave();return} pull=null;
    if(!ok){hand=null;wave();return} if(d.moved){const t=hand;hand=null;first={t:0};if(t!==null)land(t);else wave();return} hand=null;
    const t=clamp(d.v.a+(d.x-d.G.X)/d.k,0,length-.05),now=Date.now(),twice=now-first.t<380&&Math.abs(d.x-first.x)<24&&Math.abs(d.y-first.y)<24; first=twice?{t:0}:{t:now,x:d.x,y:d.y};
    if(twice){if(zv)zoomOut();else{if(!d.tag)land(t);zoomIn()}draw();return}
    if(d.row==='names'&&!d.tag){const l=list==='loops'&&my.loops.filter(s=>t>s.a-2&&t<s.b+2).sort((p,q)=>p.b-p.a-q.b+q.a)[0];if(l)loopTo(l,true);else{const i=secs().findLastIndex(s=>s.a<=t);if(settings.loop&&picked()>=0&&picked()!==i)loopTo({a:secs()[i].a,b:ends(i)},true);else land(secs()[i].a);if(zv){zoomIn();draw()}}return}
    if(d.row!=='names'&&side())foc=d.row==='m'?null:d.row; if(d.tag)draw();else land(t)};
  box.addEventListener('pointerup',lift(true)); box.addEventListener('pointercancel',lift(false));
  $('title').addEventListener('click',()=>{if(on()&&!live)$('back').onclick()}); // upright, the name is the way back too
  document.querySelectorAll('[data-list]').forEach(b=>{const was=b.onclick;b.onclick=()=>{if(zv)zoomOut();was()}});
  return {on,side,frame,show,paint,step,chase,zoomed:()=>!!zv,busy:()=>fing.size>0};
})();
