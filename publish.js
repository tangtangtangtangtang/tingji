'use strict';
(()=>{
 const get=id=>document.getElementById(id);
 function parseLrc(text,duration){
  const rows=[];
  for(const raw of text.split(/\r?\n/)){
   const line=raw.trim();
   const stamps=[...line.matchAll(/\[(\d+):(\d{1,2}(?:\.\d+)?)\]/g)];
   const lyric=line.replace(/\[\d+:\d{1,2}(?:\.\d+)?\]/g,'').trim();
   if(!lyric)continue;
   const parts=lyric.match(/^(?:【([^】]*)】)?(.*)$/);
   for(const stamp of stamps){
    const time=Number(stamp[1])*60+Number(stamp[2]);
    if(time>duration||Number(stamp[2])>=60)throw Error('歌词时间超出范围，请检查 '+stamp[0]);
    if(parts[2].trim())rows.push({time,singer:parts[1]||'',text:parts[2].trim()});
   }
  }
  if(!rows.length)throw Error('未识别到时间轴，请使用带 [分:秒] 的 LRC 文件。');
  return rows.sort((a,b)=>a.time-b.time);
 }
 const dialog=document.createElement('dialog');
 dialog.id='publishing';
 dialog.innerHTML=`<form id="publisher">
 <div class="row"><h2>发布音频</h2><div class="spacer"></div><button type="button" id="pubClose" class="small">取消</button></div>
 <label>发布到<select id="pubMode"><option value="current"></option><option value="new">新增歌曲</option></select></label>
 <div id="newSongFields" hidden><label>歌名<input id="pubTitle" maxlength="100" placeholder="输入新歌名"></label>
 <label>演唱者（选填）<input id="pubArtist" maxlength="200" placeholder="可填写多位演唱者"></label></div>
 <label>音轨<select id="pubKind"><option value="混音">完整版</option><option>干声</option><option>和声</option><option>伴奏</option></select></label>
 <p class="sub">每次发布都会创建独立版本。未更换的音轨沿用上一版，批注从空白开始。</p>
 <label>版本名称（选填）<input id="pubLabel" maxlength="40" placeholder="例如 第一轮修复"></label>
 <label>更新说明（选填）<input id="pubNote" maxlength="300" placeholder="这次改了哪些地方？"></label>
 <label>试听音频<input id="pubFile" type="file" accept=".mp3,audio/mpeg" required></label>
 <div class="sub" id="pubHint"></div>
 <label>同步歌词（选填）<input id="pubLyrics" type="file" accept=".lrc,.txt"></label>
 <div class="sub">UTF-8 格式，每行如 [00:12.50]【演唱者】歌词。歌词由同一首歌的各音轨共用。</div>
 <div role="alert" id="pubMsg"></div>
 <div class="row"><div class="spacer"></div><button class="solid" id="pubGo">上传并发布</button></div>
 </form>`;
 document.body.append(dialog);
 let busy=false;
 dialog.oncancel=e=>{if(busy)e.preventDefault()};
 get('pubClose').onclick=()=>dialog.close();
 window.openPublish=project=>{
  const form=get('publisher'),msg=get('pubMsg'),mode=get('pubMode');
  form.reset();msg.textContent='';
  mode.options[0].textContent='发布新版 · '+project.title;
  mode.onchange=()=>{
   const add=mode.value==='new';
   get('newSongFields').hidden=!add;get('pubTitle').required=add;
   get('pubHint').textContent='仅限 MP3，最多 25 MB、20 分钟。'+(add?'首条音轨决定全曲时间轴。':'请与原曲对齐，时长 '+project.duration.toFixed(2)+' 秒。');
  };
  mode.onchange();
  form.onsubmit=async e=>{
   e.preventDefault();if(busy)return;
   const file=get('pubFile').files[0],lrc=get('pubLyrics').files[0];
   const val=id=>get(id).value.trim();
   const b={newSong:mode.value==='new',title:val('pubTitle'),artist:val('pubArtist'),kind:val('pubKind'),label:val('pubLabel'),version:new Date().toISOString(),note:val('pubNote')};
   let ctx;
   try{
    if(b.newSong&&!b.title)throw Error('请填写歌名。');
    if(!b.newSong&&project.tracks.some(t=>t.kind===b.kind)&&!confirm('确定发布新版本？原音频和批注可切回旧版查看。'))return;
    if(!file||!file.name.toLowerCase().endsWith('.mp3')||file.size>25000000)throw Error('请选择不超过 25 MB 的 MP3。');
    if(lrc&&!b.newSong&&project.lyrics.length&&!confirm('导入新歌词将更新新版本所有音轨的同步歌词。继续吗？'))return;
    busy=true;for(const field of form.elements)field.disabled=true;
    msg.textContent='正在检查音频与时间轴…';
    ctx=new AudioContext({sampleRate:44100});
    b.duration=(await ctx.decodeAudioData(await file.arrayBuffer())).duration;
    if(b.duration<1||b.duration>1200)throw Error('音轨长度应为 1 秒到 20 分钟。');
    if(!b.newSong&&Math.abs(project.duration-b.duration)>.08)throw Error('文件时长为 '+b.duration.toFixed(2)+' 秒，请先对齐时间轴，误差应小于 0.08 秒。');
    if(lrc){if(lrc.size>250000)throw Error('歌词文件过大。');b.lyrics=parseLrc(await lrc.text(),b.duration)}
    msg.textContent='正在上传到私有存储…';
    const sign=await api('upload',{});
    if(!sign.url.startsWith('https://ezpyxjlfaohvnzczlftz.supabase.co/storage/v1/object/upload/sign/'))throw Error('上传签名无效。');
    const r=await fetch(sign.url,{method:'PUT',headers:{'Content-Type':'audio/mpeg'},body:file,redirect:'error',credentials:'omit'});
    if(!r.ok)throw Error('上传失败，请检查网络或存储空间。');
    msg.textContent='正在更新曲库…';
    const result=await api('publish',{...b,file:sign.file});
    const next=new URL(location.href);next.searchParams.set('song',result.id);next.searchParams.delete('edition');location.assign(next);
   }catch(e){msg.textContent=e.name==='EncodingError'?'无法解码，请确认所选文件为可播放的 MP3。':e.message}
   finally{ctx?.close();busy=false;for(const field of form.elements)field.disabled=false}
  };
  dialog.showModal();
 };
})();
