/* EQ and reverb: the sums. The page plays them with the browser's own filters and the room made here; saving a file does the same sums by hand,
   on the page or in the background (stretch.js). No page code here. Which part has what: shape.js. The compressor: comp.js. */
const Room=(()=>{
  const RATE=44100, dB=v=>10**(v/20), clamp=(v,a,z)=>Math.max(a,Math.min(z,v));
  /* ---- EQ ----
     Eight bands, laid out like Logic's Channel EQ. Low, Mid and High on the simple screen are three of them, so there is only ever one EQ, seen two ways.
     A part's sound: {low, mid, high, reverb, eq:{b:{band: what differs}, kind: 10 or 31 for the graphic one, g10:[], g31:[], out}, comp} */
  const BANDS=[{t:'locut',f:80,s:24},{t:'lowshelf',f:220,q:.7},{t:'peaking',f:400,q:1},{t:'peaking',f:1000,q:.7},{t:'peaking',f:2500,q:1},{t:'highshelf',f:4500,q:.7},{t:'peaking',f:7500,q:2},{t:'hicut',f:14000,s:12}], EASY={1:'low',3:'mid',5:'high'};
  const FACES={10:[31.5,63,125,250,500,1000,2000,4000,8000,16000],31:[20,25,31.5,40,50,63,80,100,125,160,200,250,315,400,500,630,800,1000,1250,1600,2000,2500,3150,4000,5000,6300,8000,10000,12500,16000,20000]};
  const STEEP={12:[.7071],24:[.5412,1.3066],36:[.5176,.7071,1.9319],48:[.5098,.6013,.9,2.5629]}; // a steep cut is several gentle ones on top of each other
  const bands=t=>BANDS.map((d,i)=>{const o=t?.eq?.b?.[i]||{};return {...d,...o,g:EASY[i]?t?.[EASY[i]]||0:o.g||0,on:d.s?!!o.on:!o.off}});
  /* Every filter in use: [the browser's name for it, Hz, Q, dB] */
  function stages(t){
    if(!t) return []; const k=t.eq?.kind;
    if(k) return FACES[k].flatMap((f,i)=>t.eq['g'+k]?.[i]?[['peaking',f,k===10?1.41:4.32,t.eq['g'+k][i]]]:[]);
    return bands(t).flatMap(b=>!b.on?[]:b.s?STEEP[b.s].map(q=>[b.t==='locut'?'highpass':'lowpass',b.f,q,0]):b.g?[[b.t,b.f,b.q,b.g]]:[]);
  }
  /* The browser's own filters: the same formulas (webaudio.github.io/web-audio-api). Six numbers, not yet divided by the fourth. */
  function numbers([type,f,Q,g]){
    const w=2*Math.PI*Math.min(f,21500)/RATE, c=Math.cos(w), s=Math.sin(w), A=10**(g/40), a=s/2/Q;
    if(type==='peaking') return [1+a*A,-2*c,1-a*A,1+a/A,-2*c,1-a/A];
    if(type==='highpass'||type==='lowpass'){const m=type==='highpass'?-1:1,k=1-m*c;return [k/2,m*k,k/2,1+a,-2*c,1-a]}
    const m=type==='lowshelf'?1:-1, S=s*Math.SQRT1_2*2*Math.sqrt(A); return [A*(A+1-m*(A-1)*c+S),m*2*A*(A-1-m*(A+1)*c),A*(A+1-m*(A-1)*c-S),A+1+m*(A-1)*c+S,-m*2*(A-1+m*(A+1)*c),A+1+m*(A-1)*c-S];
  }
  /* How much a set of filters lifts or lowers one pitch, in dB: for drawing the curve. */
  const lift=(list,at)=>{const p=2*Math.PI*at/RATE,x=Math.cos(p),y=Math.sin(p),X=Math.cos(2*p),Y=Math.sin(2*p),h=(a,b,c)=>Math.hypot(a+b*x+c*X,b*y+c*Y);return 20*Math.log10(list.reduce((v,s)=>{const b=numbers(s);return v*h(b[0],b[1],b[2])/h(b[3],b[4],b[5])},1)+1e-9)};
  function run(list,gain=1){
    const all=list.map(s=>{const b=numbers(s);return {b:b.map(v=>v/b[3]),mem:[new Float64Array(4),new Float64Array(4)]}});
    return (x,ear)=>{for(const {b:[b0,b1,b2,,a1,a2],mem} of all){let [p,q,r,s]=mem[ear];for(let i=0;i<x.length;i++){const v=x[i],o=b0*v+b1*p+b2*q-a1*r-a2*s;q=p;p=v;s=r;r=o;x[i]=o}mem[ear].set([p,q,r,s])} if(gain!==1)for(let i=0;i<x.length;i++)x[i]*=gain; return x};
  }
  /* A part's EQ by hand, or null for none. shift: made for a song that's about to be moved by so many semitones. */
  const filter=(t,shift=0)=>{const l=stages(t).map(([a,f,q,g])=>[a,f*2**(-shift/12),q,g]),o=t?.eq?.out||0;return l.length||o?run(l,dB(o)):null};
  /* ---- the reverb ----
     big: how large (%). early: how much is the first few walls (%). damp: how soon the highs die (Hz). pre: the wait before it answers (ms). lo, hi: cut below and above. ret: how loud it comes back (dB). */
  const SPACES={Ambience:{decay:.35,big:25,pre:0,damp:9000,early:75,lo:200,hi:14000,width:100},Room:{decay:.7,big:35,pre:5,damp:6000,early:60,lo:150,hi:12000,width:80},Chamber:{decay:1.2,big:45,pre:12,damp:5500,early:40,lo:180,hi:11000,width:90},Plate:{decay:1.8,big:5,pre:20,damp:9500,early:0,lo:250,hi:15000,width:100},Hall:{decay:2.8,big:80,pre:30,damp:3800,early:30,lo:160,hi:9000,width:100}};
  const WAS={Small:{type:'Room',decay:.5},Large:{type:'Hall',decay:2.4}}; // the three rooms of versions 26 and 27; Medium is the Chamber
  const full=h=>{const o=h?.type?h:WAS[h?.size]||{},type=SPACES[o.type]?o.type:'Chamber';return {...SPACES[type],ret:0,...o,type}};
  /* What one clap would sound like in it. Made from numbers that look random but are the same every time, so every device has the same room. */
  const made=new Map();
  function clap(h){
    const o=full(h), key=JSON.stringify(Object.keys(SPACES.Room).map(k=>o[k]).concat(o.type)); if(made.has(key)) return made.get(key); if(made.size>2) made.delete(made.keys().next().value);
    const {decay,big,damp,early,pre,lo,hi,width,type}=o, long=decay*1.2, body=Math.round((long*.95+.08)*RATE), wait=Math.round(pre/1000*RATE), n=body+wait, build=type==='Plate'?.001:.002+big/100*.09, reach=.012+big/100*.11, walls=type==='Plate'?0:9+Math.round(big/8), mix=walls?early/100:0;
    const ears=[1,2].map(ear=>{
      let seed=ear*7919+Math.round(big)*13; const any=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/2147483648-1};
      const x=new Float32Array(body), w=new Float32Array(body), out=new Float32Array(n); let y=0,z=0,k=.5,e=1;
      for(let i=0;i<body;i++){const t=i/RATE; if(!(i&31)){k=1-Math.exp(-2*Math.PI*(damp*.35+(17000-damp*.35)*Math.exp(-t*7/long))/RATE);e=Math.exp(-6.9*t/long)*Math.min(1,.05+(t/build)**1.5)} y+=k*(any()-y);z+=k*(y-z);x[i]=z*e*Math.min(1,(body-i)/1500)} // the highs die away first
      for(let i=0;i<walls;i++){const at=(.002+reach*((i+.6+.35*any())/walls)**1.2)*RATE,a=(any()<0?-1:1)*Math.exp(-2.2*i/walls);for(let j=0;j<22;j++)if(at+j<body)w[at+j|0]+=a*Math.exp(-j/(3+i*.5))*(j?.5:1)}
      const all=a=>Math.sqrt(a.reduce((s,v)=>s+v*v,0))||1, p=all(x), q=all(w), a=Math.sqrt(1-mix)/p, b=Math.sqrt(mix)/q; for(let i=0;i<body;i++)out[wait+i]=x[i]*a+w[i]*b; // at 100% the room is as loud as the part
      return run([['highpass',lo,.7071,0],['lowpass',hi,.7071,0]])(out,0)});
    const s=width/100; for(let i=0;i<n;i++){const l=ears[0][i],r=ears[1][i];ears[0][i]=(l*(1+s)+r*(1-s))/2;ears[1][i]=(r*(1+s)+l*(1-s))/2}
    made.set(key,ears); return ears;
  }
  const send=v=>v?(v/100)**1.5:0;
  function turner(n){ // a fast Fourier transform, for one size
    const C=new Float64Array(n/2),S=new Float64Array(n/2); for(let k=0;k<n/2;k++){C[k]=Math.cos(2*Math.PI*k/n);S[k]=-Math.sin(2*Math.PI*k/n)}
    return (re,im)=>{for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
      for(let len=2;len<=n;len<<=1){const h=len/2,st=n/len;for(let i=0;i<n;i+=len)for(let k=0;k<h;k++){const c=C[k*st],s=S[k*st],a=i+k,j=a+h,r=re[j]*c-im[j]*s,m=re[j]*s+im[j]*c;re[j]=re[a]-r;im[j]=im[a]-m;re[a]+=r;im[a]+=m}}};
  }
  /* What the room answers, a stretch at a time: gives back left and right, as long as what went in, and keeps the rest for next time. */
  function answer(h){
    const [l,r]=clap(h), up=dB(full(h).ret), len=l.length; let n=65536; while(n<len*2)n*=2; const hop=n-len, turn=turner(n), hr=new Float64Array(n), hi=new Float64Array(n); for(let i=0;i<len;i++){hr[i]=l[i]*up;hi[i]=r[i]*up} turn(hr,hi); let L=new Float32Array(len),R=new Float32Array(len);
    return {tail:len,push(x){const outL=new Float32Array(x.length),outR=new Float32Array(x.length);
      for(let at=0;at<x.length;at+=hop){const m=Math.min(hop,x.length-at),re=new Float64Array(n),im=new Float64Array(n);re.set(x.subarray(at,at+m));turn(re,im);
        for(let k=0;k<n;k++){const a=re[k]*hr[k]-im[k]*hi[k];im[k]=-(re[k]*hi[k]+im[k]*hr[k]);re[k]=a} turn(re,im); // turned round, so the same sum works backwards; left comes out in one half, right in the other
        for(let i=0;i<len;i++){re[i]+=L[i]*n;im[i]-=R[i]*n} for(let i=0;i<m;i++){outL[at+i]=re[i]/n;outR[at+i]=-im[i]/n} for(let i=0;i<len;i++){L[i]=re[m+i]/n;R[i]=-im[m+i]/n}}
      return [outL,outR]}};
  }
  /* The master, for a file: the same as live. m: {tone, vol, by}, by being how much louder it's heard than it is in the file, so the compressor's threshold means the same. */
  function finish(m){
    if(!m||!m.tone&&!m.vol) return null; const eq=filter(m.tone), c=Comp.full(m.tone?.comp), k=c&&Comp.make(RATE), v=m.vol<=-40?0:dB(m.vol||0); k?.set(c,m.by);
    return (l,r)=>{eq?.(l,0);eq?.(r,1);k?.run(l,r,l.length);if(v!==1)for(let i=0;i<l.length;i++){l[i]*=v;r[i]*=v}};
  }
  return {finish,BANDS,EASY,FACES,SPACES,clamp,bands,stages,lift,filter,full,clap,send,answer};
})();
