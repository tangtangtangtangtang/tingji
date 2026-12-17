'use strict';
const $=id=>document.getElementById(id);
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
function timecode(t,precise=true){
  let n=Math.floor(t*100+.00001), pad=v=>String(v).padStart(2,'0');
  return pad(Math.floor(n/6000))+':'+pad(Math.floor(n/100)%60)+(precise?'.'+pad(n%100):'');
}
const rangeText=({start,end})=>timecode(start)+(end>start?' – '+timecode(end):'');
const paths={
 play:'M7 4L20 12 7 20Z',pause:'M7 4v16M17 4v16',focus:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M9 12h6m-3-3v6',
 keys:'M2 5h20v14H2zM5 9h.2m3 0h.2m3 0h.2m3 0h.2m3 0h.2M5 12h.2m3 0h.2m3 0h.2m3 0h.2m3 0h.2M8 15h8',
 back:'M5 8H1.5V4.5M2 8a9 9 0 1 1 .6 9M10 9q4-2 4 .9 0 2.1-2.5 2.1 3.2 0 2.8 2.5-.4 2.2-4.5 1.1',
 next:'M19 8h3.5V4.5M22 8a9 9 0 1 0-.6 9M10 9q4-2 4 .9 0 2.1-2.5 2.1 3.2 0 2.8 2.5-.4 2.2-4.5 1.1',
 loop:'M16 2l4 4-4 4M20 6H7a4 4 0 0 0-4 4v2m5 10-4-4 4-4M4 18h13a4 4 0 0 0 4-4v-2',
 message:'M5 4h14q2 0 2 2v10q0 2-2 2H10l-6 4V6q0-2 1-2ZM8 9h9m-9 4h5',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',minus:'M5 12h14',plus:'M5 12h14M12 5v14',
 select:'M3 4v16M21 4v16M7 8v8m5-11v14m5-10v6',close:'M6 6l12 12M6 18 18 6',
 sound:'M3 10v4m4-9v14m5-16v18m5-14v10m4-7v4'
};
function icon(k){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(svg.namespaceURI,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 for(const [name,value] of Object.entries({d:paths[k],stroke:'currentColor','stroke-width':k==='pause'?4:1.8,'stroke-linecap':'round','stroke-linejoin':'round',fill:k==='play'?'currentColor':'none'}))p.setAttribute(name,value);
 svg.append(p);return svg;
}
document.querySelectorAll('[data-icon]').forEach(el=>el.prepend(icon(el.dataset.icon)));
function makePlayer(project,onChange,onView){
 const dur=project.duration,wave=$('wave'),canvas=$('plot'),ctx=canvas.getContext('2d');
 const audio=new AudioContext({sampleRate:44100}),cache=new Map();
 let track='',pos=0,source=null,at=0,rate=1,sel=null,loop=false,busy=false,request=0;
 let view=dur,from=0,drag=null,peaks=null,frame=0,resumeLoad=false;
 const percent=t=>(t-from)/view*100;
 function now(){
   if(!source)return pos;
   const t=pos+(audio.currentTime-at)*rate;
   if(loop&&sel&&t>=sel.end)return sel.start+(t-sel.start)%(sel.end-sel.start);
   return Math.min(t,sel?sel.end:dur);
 }
 function pause(){
   if(!source)return;
   pos=now();source.onended=null;source.stop();source.disconnect();source=null;
   $('play').replaceChildren(icon('play'));$('play').setAttribute('aria-label','播放');cancelAnimationFrame(frame);
 }
 function start(){
   if(busy||!track)return;
   pause();audio.resume().catch(()=>{});if(sel&&(pos<sel.start||pos>=sel.end-.001))pos=sel.start;
   else if(pos>=dur-.001)pos=0;
   const src=audio.createBufferSource();source=src;src.buffer=cache.get(track).buf;
   src.playbackRate.value=rate;src.connect(audio.destination);at=audio.currentTime;
   src.loop=!!(sel&&loop);if(src.loop){src.loopStart=sel.start;src.loopEnd=sel.end}
   src.onended=()=>{if(source!==src)return;const stop=sel?sel.end:dur;pause();pos=stop;update()};
   if(sel&&!loop)src.start(0,pos,sel.end-pos);else src.start(0,pos);
   $('play').replaceChildren(icon('pause'));$('play').setAttribute('aria-label','暂停');tick();
 }
 function tick(){if(source){update();frame=requestAnimationFrame(tick)}}
 function toggle(){if(source){pause();update()}else start()}
 function go(a,b=a,play=false,repeat=false){
   pause();a=clamp(a,0,dur);b=clamp(b,0,dur);pos=Math.min(a,b);
   sel=Math.abs(a-b)>=.04?{start:pos,end:Math.max(a,b)}:null;loop=!!sel&&repeat;
   if(pos<from||pos>from+view||(sel&&sel.end>from+view)){
     if(sel)view=Math.min(dur,Math.max(view,(sel.end-pos)*1.3));
     from=clamp(pos-view*.18,0,dur-view);draw();
   }
   update();if(play)start();
 }
 function move(delta){go(now()+delta,now()+delta,!!source)}
 function replay(){if(!sel)return;pause();pos=sel.start;start()}
 function cycle(){
   if(!sel){const p=now();go(Math.min(p,dur-.1),Math.min(dur,p+3),!!source)}
   const was=!!source;pause();loop=!loop;update();if(was)start();
 }
 function tickSize(step){return [.05,.1,.2,.5,1,2,5,10,15,20,30,45,60,120].find(x=>x>=step)||180}
 function draw(){
   const W=wave.clientWidth,H=wave.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
   canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);ctx.scale(dpr,dpr);
   ctx.font='11px Menlo, monospace';ctx.fillStyle='#74798f';ctx.strokeStyle='#edeef5';ctx.lineWidth=1;
   const step=tickSize(view*(view<12?87:64)/W);
   for(let t=Math.ceil(from/step)*step;t<from+view;t+=step){
     const x=Math.round((t-from)/view*W)+.5;
     ctx.beginPath();ctx.moveTo(x,23);ctx.lineTo(x,H-16);ctx.stroke();
     let text=timecode(t,step<1);ctx.fillText(text,clamp(x-ctx.measureText(text).width/2,0,W-ctx.measureText(text).width),13);
   }
   if(peaks){
     const mid=(H+9)/2,amp=(H-54)/2;
     const spacing=W>580?3:2;
     for(let i=0;i<W;i+=spacing){
       const a=Math.floor((from+i/W*view)*peaks.length/dur),b=Math.ceil((from+(i+spacing)/W*view)*peaks.length/dur);
       let h=0;for(let j=a;j<Math.min(b,peaks.length);j++)h=Math.max(h,peaks[j]);
       const size=Math.max(.85,Math.pow(h,.77)*amp);
       ctx.fillStyle=h>.015?'#7566d9':'#c4bedf';ctx.fillRect(i,mid-size,spacing-.75,2*size);
     }
   }
   $('scroll').hidden=view>=dur;$('scroll').value=view>=dur?0:from/(dur-view)*10000;
   $('fit').textContent=view>=dur?'全曲':(dur/view).toFixed(0)+'×';
   $('zoomOut').disabled=view>=dur;$('zoomIn').disabled=view<=1.2;
   onView(from,view);
 }
 function update(){
   const p=now();
   if(source&&(p<from||p>from+view)){from=clamp(p-view*.16,0,dur-view);draw()}
   $('clock').textContent=timecode(p);
   $('head').style.left=percent(p)+'%';$('head').hidden=p<from||p>from+view;
   const box=$('selection');box.hidden=!sel||sel.end<from||sel.start>from+view;
   if(!box.hidden){
    const a=clamp(percent(sel.start),0,100),b=clamp(percent(sel.end),0,100);
    box.style.left=a+'%';box.style.width=(b-a)+'%';
    box.firstElementChild.hidden=sel.start<from;box.lastElementChild.hidden=sel.end>from+view;
   }
   $('loop').setAttribute('aria-pressed',String(loop));$('clear').hidden=!sel;
   const text=sel?rangeText(sel):'拖动波形选段，点击定位';
   if($('range').lastChild.textContent!==text)$('range').lastChild.textContent=text;
   onChange(p,sel,track);
 }
 function zoom(factor){
   let center=sel?(sel.start+sel.end)/2:now();
   view=clamp(view*factor,1.2,dur);from=clamp(center-view/2,0,dur-view);draw();update();
 }
 async function load(id){
   const item=project.tracks.find(v=>v.id===id);if(!item)return false;
   const key=++request;
   if(!busy)resumeLoad=!!source;pause();busy=true;$('play').disabled=true;
   $('loading').hidden=false;$('loading').textContent='正在读取'+item.name+'…';
   try{
     if(!cache.has(id)){
       
       const url=project.audioURL ? await project.audioURL(item) : item.url;
       const res=await fetch(url,{redirect:'error',referrerPolicy:'no-referrer'});if(!res.ok)throw Error('音频读取失败');
       const buf=await audio.decodeAudioData(await res.arrayBuffer());if(key!==request)return false;
       if(Math.abs(buf.duration-dur)>.08)throw Error('音轨时长不匹配');
       const samples=buf.getChannelData(0),pk=new Float32Array(Math.ceil(samples.length/64));let peak=0;
       for(let i=0;i<samples.length;i++){const v=Math.abs(samples[i]);if(v>pk[i>>6])pk[i>>6]=v;if(v>peak)peak=v}
       for(let i=0;i<pk.length;i++)pk[i]=Math.min(1,pk[i]/Math.max(.01,peak*.84));
       cache.set(id,{buf,pk});
     }
     if(key!==request)return false;
     track=id;peaks=cache.get(id).pk;
     if(cache.size>3)cache.delete([...cache.keys()].find(k=>k!==id&&k!==$('slotA').value&&k!==$('slotB').value));
     $('version').textContent=item.note||item.name;
     $('loading').hidden=true;busy=false;$('play').disabled=false;draw();update();if(resumeLoad)start();return true;
   }catch(e){
     if(key===request){project.onAudioError?.(e);busy=false;$('play').disabled=!track;$('loading').textContent='读取失败，请重新选择音轨';if(track){$('loading').hidden=true;$('version').textContent='切换失败，仍为'+project.tracks.find(v=>v.id===track).name}}
     return false;
   }
 }
 const when=e=>{const r=wave.getBoundingClientRect();return clamp(from+(e.clientX-r.left)/r.width*view+(drag?.offset||0),from,from+view)};
 wave.onpointerdown=e=>{
   if(busy||!track||e.button!==0||e.target.closest('.pin'))return;
   const handle=e.target.closest('.handle');drag={x:e.clientX,offset:handle?(handle.classList.contains('left')?sel.start:sel.end)-when(e):0,anchor:handle?(handle.classList.contains('left')?sel.end:sel.start):when(e),was:!!source,loop,handle};
   pause();wave.setPointerCapture(e.pointerId);
 };
 wave.onpointermove=e=>{
   if(!drag)return;
   if(drag.handle||Math.abs(e.clientX-drag.x)>3){
     const p=when(e);sel={start:Math.min(drag.anchor,p),end:Math.max(drag.anchor,p)};pos=sel.start;update()
   }
 };
 wave.onpointerup=e=>{
   if(!drag)return;
   const d=drag;const p=when(e);drag=null;
   if(!d.handle&&Math.abs(e.clientX-d.x)<=3)go(p,p,d.was);else go(d.anchor,p,d.was,d.loop);
 };
 wave.onpointercancel=()=>{drag=null;if(sel&&sel.end-sel.start<.04)go(pos);else update()};
 $('zoomIn').onclick=()=>zoom(.5);$('zoomOut').onclick=()=>zoom(2);$('fit').onclick=()=>zoom(1000);
 $('scroll').oninput=e=>{from=+e.target.value/10000*(dur-view);draw();update()};
 $('play').onclick=toggle;$('loop').onclick=cycle;$('clear').onclick=()=>go(now(),now(),!!source);
 $('back').onclick=()=>move(-3);$('next').onclick=()=>move(3);
 $('speed').onclick=()=>{const was=!!source;pause();rate=({1:.85,.85:.7,.7:1.2,1.2:1})[rate];$('speed').textContent=rate+'×';if(was)start()};
 new ResizeObserver(()=>{if(track){draw();update()}}).observe(wave);
 return {load,go,now,toggle,cycle,replay,move,zoom,update,view:()=>[from,view],pause,
   get current(){return track},get playing(){return !!source},get selection(){return sel}};
}
