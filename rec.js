/* Runs beside the sound engine. Passes on every sample the microphone gives, stamped with the engine's own clock,
   so a take can be lined up with the song exactly. */
class Rec extends AudioWorkletProcessor{
  constructor(){super();this.b=new Float32Array(2048);this.n=0;this.start=0;this.missing=0;this.done=false;this.port.onmessage=()=>{this.done=true}}
  process(inputs){
    const x=inputs[0]&&inputs[0][0];
    if(this.n===0) this.start=currentFrame;
    if(x) this.b.set(x,this.n); else{this.b.fill(0,this.n,this.n+128);this.missing+=128}
    this.n+=128;
    if(this.n===2048){const b=this.b;this.port.postMessage({frame:this.start,data:b,missing:this.missing},[b.buffer]);this.b=new Float32Array(2048);this.n=0;this.missing=0}
    return !this.done;
  }
}
registerProcessor('rec',Rec);
