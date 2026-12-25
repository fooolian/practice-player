/* Low, Mid, High and Reverb: the sums. The page plays them with the browser's own filters and the room made here; saving a file does the same sums by hand,
   on the page or in the background (stretch.js). No page code here. Which part has what: shape.js. */
const Room=(()=>{
  // what each slider moves: the browser's name for it, where it sits (Hz), and how wide
  const BANDS=[['low','lowshelf',220,1],['mid','peaking',1000,.7],['high','highshelf',4500,1]];
  /* The room itself: what one clap would sound like in it. secs: until it has died away; wait: before it answers. Made from numbers that look random but are the same every time, so every device has the same room. */
  const SIZES={Small:{secs:.5,wait:.004,build:.004},Medium:{secs:1.2,wait:.012,build:.012},Large:{secs:2.4,wait:.022,build:.03}}, made={};
  function clap(size){
    if(made[size]) return made[size]; const RATE=44100, {secs,wait,build}=SIZES[size]||SIZES.Medium, n=Math.round((wait+secs*.9)*RATE), first=Math.round(wait*RATE);
    return made[size]=[1,2].map(ear=>{
      let seed=ear*7919+Math.round(secs*100); const any=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/2147483648-1};
      const x=new Float32Array(n); let y=0,z=0,a=0,b=0,p=0,q=0;
      for(let i=first;i<n;i++){const t=(i-first)/RATE, k=1-Math.exp(-2*Math.PI*(2200+6000*Math.exp(-t*5/secs))/RATE); // the highs die away first
        y+=k*(any()-y); z+=k*(y-z); a=.974*(a+z-p);p=z; b=.974*(b+a-q);q=a; // and nothing much under 200 Hz, which only turns to mud
        x[i]=b*Math.exp(-6.9*t/secs)*Math.min(1,.15+t/build)*Math.min(1,(n-i)/2000)}
      for(let i=0;i<7;i++){const at=first+Math.round((.003+.05*Math.min(1,secs)*(i+.5+.4*any())/7)*RATE);if(at<n)x[at]+=(any()<0?-1:1)*.09*.8**i} // the first few walls
      const all=Math.sqrt(x.reduce((s,v)=>s+v*v,0)); return x.map(v=>v/all)}); // at 100% the room is as loud as the part
  }
  const send=v=>v?(v/100)**1.5:0;
  /* The browser's own three filters, done by hand: the same formulas (webaudio.github.io/web-audio-api). shift: made for a song that's about to be moved by so many semitones. */
  function filter(tone,shift=0){
    const list=BANDS.filter(([k])=>tone?.[k]).map(([k,type,f,Q])=>{
      const A=10**(tone[k]/40), w=2*Math.PI*f*2**(-shift/12)/44100, c=Math.cos(w), s=Math.sin(w), S=s*Math.SQRT1_2*2*Math.sqrt(A), al=s/2/Q; let b;
      if(type==='peaking') b=[1+al*A,-2*c,1-al*A,1+al/A,-2*c,1-al/A];
      else{const m=type==='lowshelf'?1:-1; b=[A*(A+1-m*(A-1)*c+S),m*2*A*(A-1-m*(A+1)*c),A*(A+1-m*(A-1)*c-S),A+1+m*(A-1)*c+S,-m*2*(A-1+m*(A+1)*c),A+1+m*(A-1)*c-S]}
      return {b:b.map(v=>v/b[3]),mem:[new Float64Array(4),new Float64Array(4)]}});
    return !list.length?null:(x,ear)=>{for(const {b:[b0,b1,b2,,a1,a2],mem} of list){let [p,q,r,s]=mem[ear];for(let i=0;i<x.length;i++){const v=x[i],o=b0*v+b1*p+b2*q-a1*r-a2*s;q=p;p=v;s=r;r=o;x[i]=o}mem[ear].set([p,q,r,s])} return x};
  }
  function turner(n){ // a fast Fourier transform, for one size
    const C=new Float64Array(n/2),S=new Float64Array(n/2); for(let k=0;k<n/2;k++){C[k]=Math.cos(2*Math.PI*k/n);S[k]=-Math.sin(2*Math.PI*k/n)}
    return (re,im)=>{for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
      for(let len=2;len<=n;len<<=1){const h=len/2,st=n/len;for(let i=0;i<n;i+=len)for(let k=0;k<h;k++){const c=C[k*st],s=S[k*st],a=i+k,j=a+h,r=re[j]*c-im[j]*s,m=re[j]*s+im[j]*c;re[j]=re[a]-r;im[j]=im[a]-m;re[a]+=r;im[a]+=m}}};
  }
  /* What the room answers, a stretch at a time: gives back left and right, as long as what went in, and keeps the rest for next time. */
  function answer(size){
    const [l,r]=clap(size), len=l.length; let n=65536; while(n<len*2.5)n*=2; const hop=n-len, turn=turner(n), hr=new Float64Array(n), hi=new Float64Array(n); hr.set(l);hi.set(r);turn(hr,hi); let L=new Float32Array(len),R=new Float32Array(len);
    return {tail:len,push(x){const outL=new Float32Array(x.length),outR=new Float32Array(x.length);
      for(let at=0;at<x.length;at+=hop){const m=Math.min(hop,x.length-at),re=new Float64Array(n),im=new Float64Array(n);re.set(x.subarray(at,at+m));turn(re,im);
        for(let k=0;k<n;k++){const a=re[k]*hr[k]-im[k]*hi[k];im[k]=-(re[k]*hi[k]+im[k]*hr[k]);re[k]=a} turn(re,im); // turned round, so the same sum works backwards; left comes out in one half, right in the other
        for(let i=0;i<len;i++){re[i]+=L[i]*n;im[i]-=R[i]*n} for(let i=0;i<m;i++){outL[at+i]=re[i]/n;outR[at+i]=-im[i]/n} for(let i=0;i<len;i++){L[i]=re[m+i]/n;R[i]=-im[m+i]/n}}
      return [outL,outR]}};
  }
  return {BANDS,SIZES,clap,send,filter,answer};
})();
