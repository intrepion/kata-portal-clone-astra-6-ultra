import test from 'node:test';
import a from 'node:assert/strict';
import {Soundscape} from '../../src/audio.ts';
function harness({muted=false,denied=false,stopThrows=false,legacy=false}={}){
 let context;const written=[];
 const parameter=()=>({value:0,events:[],setValueAtTime(v,t){this.events.push(['value',v,t]);},exponentialRampToValueAtTime(v,t){this.events.push(['exponential',v,t]);},linearRampToValueAtTime(v,t){this.events.push(['linear',v,t]);},setTargetAtTime(v,t,d){this.events.push(['target',v,t,d]);},cancelScheduledValues(t){this.events.push(['cancel',t]);}});
 const node=()=>({gain:parameter(),frequency:parameter(),disconnected:false,stops:[],starts:[],connect(){},disconnect(){this.disconnected=true;},start(...v){this.starts.push(v);},stop(...v){this.stops.push(v);if(stopThrows&&!v.length)throw Error('already stopped');}});
 class Context{
  state='suspended';currentTime=3;sampleRate=200;destination={};osc=[];gains=[];resumeCount=0;
  constructor(){context=this;}
  async resume(){if(++this.resumeCount===1)throw Error('blocked');this.state='running';}
  async close(){this.state='closed';}
  createGain(){const n=node();this.gains.push(n);return n;}
  createOscillator(){const n=node();this.osc.push(n);return n;}
  createBuffer(_channels,count){return {getChannelData(){return new Float32Array(count);}};}
  createBufferSource(){return node();}
  createBiquadFilter(){return node();}
 }
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem(){if(denied)throw Error('private');return muted?'false':null;},
  setItem(k,v){if(denied)throw Error('private');written.push([k,v]);}
 }});
 globalThis.window=legacy?{webkitAudioContext:Context}:{AudioContext:Context};
 return {read:()=>context,written};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('a gesture retries blocked audio and mute persists without starting sound',async()=>{
 const h=harness({muted:true,legacy:true});
 const audio=new Soundscape();
 await audio.start();a.equal(h.read(),undefined);
 audio.setEnabled(true);await flush();
 const c=h.read();a.equal(c.state,'suspended');a.equal(c.resumeCount,1);
 audio.play('click');await flush();
 a.equal(c.state,'running');a.equal(c.resumeCount,2);
 a.equal(c.osc.length,3);a.deepEqual(c.osc[2].frequency.events[0],['value',880,3]);
 audio.setEnabled(false);
 a.deepEqual(h.written,[['parallax-sound','true'],['parallax-sound','false']]);
 a.equal(c.gains[0].gain.events.at(-1)[1],0);
 audio.play('blue');a.equal(c.osc.length,3);
 audio.dispose();audio.dispose();a.equal(c.state,'closed');
 audio.play('click');a.equal(c.osc.length,3);
});
test('cues schedule distinct voices, cap overlap and dispose if a source already stopped',async()=>{
 const h=harness({denied:true,stopThrows:true});
 const audio=new Soundscape();
 await audio.start();await audio.start();
 const c=h.read();
 for(const [cue,count] of Object.entries({blue:2,orange:2,teleport:3,pickup:2,drop:1,door:2,complete:4,respawn:2,error:2,click:1})){
  const start=c.osc.length;audio.play(cue);a.equal(c.osc.length-start,count,cue);
 }
 const voices=c.osc.slice(2);
 a.equal(voices.filter(v=>!v.disconnected).length,16);
 const latest=voices.at(-1);latest.onended();a.ok(latest.disconnected);
 audio.setEnabled(false);a.equal(audio.enabled,false);
 audio.dispose();a.ok(voices.every(v=>v.disconnected));
});
test('an absent audio API is harmless, and disposal ignores later changes',async()=>{
 const h=harness();
 globalThis.window={};
 const disabled=new Soundscape();
 await disabled.start();
 disabled.play('click');
 a.equal(h.read(),undefined);
 disabled.dispose();
 disabled.setEnabled(false);
 a.deepEqual(h.written,[]);
});
