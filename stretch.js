/* Runs the sound engine (SignalsmithStretch.js) flat out in the background instead of live, for saving a song at another speed or key.
   The engine expects to live inside an audio player: these few stand-ins are the parts of one it uses. */
let Processor=null;
self.sampleRate=44100; self.currentTime=0;
self.AudioWorkletProcessor=class{constructor(){const p={onmessage:null,out:null,postMessage(d){p.out?.(d)}};this.port=p}};
self.registerProcessor=(name,cls)=>{Processor=cls};
importScripts('SignalsmithStretch.js');
/* Changing speed or key makes some peaks taller than a file can hold. Like the player's own limiter, this turns down only those moments:
   it looks 6 thousandths of a second ahead, eases down, and comes back up over about 80. */
function limiter(top=.98,N=256,back=1-Math.exp(-1/(.08*44100))){
  const L=new Float32Array(N),R=new Float32Array(N),need=new Float32Array(N).fill(1),ease=new Float32Array(N).fill(1); let at=0,held=1,sum=N,least=1,lowest=0,n=0;
  return (l,r,out)=>{ // gives back the pair from N-1 samples ago
    const p=Math.max(Math.abs(l),Math.abs(r)),g=p>top?top/p:1; L[at]=l;R[at]=r;need[at]=g;
    if(g<=least){least=g;lowest=n}else if(n-lowest>=N){least=2;for(let k=N-1;k>=0;k--){const j=(at-k+N)%N;if(need[j]<=least){least=need[j];lowest=n-k}}}
    held=least<held?least:held+(least-held)*back; sum+=held-ease[at]; ease[at]=held; n++; at=(at+1)%N; const v=Math.min(1,sum/N); out[0]=L[at]*v; out[1]=R[at]*v};
}
onmessage=async e=>{
  const {channels,rate,speed,semitones}=e.data;
  try{
    self.sampleRate=rate; const node=new Processor({numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2]});
    await new Promise(r=>{node.port.out=d=>{if(d[0]==='ready')r()}}); node.port.out=null;
    const send=(...d)=>node.port.onmessage({data:[0,...d]}), total=Math.round(channels[0].length/speed);
    send('configure',{blockMs:120,intervalMs:30}); send('addBuffers',channels);
    send('schedule',{active:true,input:0,output:node.outputLatencySeconds,rate:speed,semitones});
    const B=128, N=256, skip=Math.round(node.inputLatencySeconds*rate)+N-1, all=total+skip; // the engine's own lateness (60 ms at every speed, measured) and the limiter's, left off the front
    const BIG=B*4096, block=[new Float32Array(B),new Float32Array(B)], two=new Float32Array(2), limit=limiter(.98,N); let y=null, at=0, made=0;
    for(let i=0;i<all;i+=B){
      self.currentTime=i/rate; block[0].fill(0); block[1].fill(0); node.process([[]],[block],{});
      for(let k=0;k<B;k++){
        limit(block[0][k],block[1][k],two); if(i+k<skip||made>=total) continue; made++;
        if(!y){y=new Int16Array(Math.min(BIG,total-made+1)*2);at=0}
        y[at++]=Math.max(-32768,Math.min(32767,Math.round(two[0]*32768))); y[at++]=Math.max(-32768,Math.min(32767,Math.round(two[1]*32768)));
        if(at===y.length){postMessage({piece:y,done:made/total},[y.buffer]);y=null}
      }
    }
    postMessage({end:true});
  }catch(err){postMessage({error:String(err?.message||err)})}
};
