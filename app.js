'use strict';
const node=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el};
const button=(cls,text,fn)=>{const b=node('button',cls,text);b.type='button';b.onclick=fn;return b};
function badge(s){const b=node('span','singer',s);b.dataset.tone=[...s].reduce((n,c)=>(n*31+c.codePointAt(0))%5,0);return b}
function status(text,ok=false){$('status').textContent=text;$('status').classList.toggle('ok',ok)}
function alertUser(text){$('notice').textContent=text;$('notice').hidden=!text}
let user;
function drawSignature(){
 const line=$('soundprint'),ns=line.namespaceURI;
 for(let i=0;i<80;i++){
  const x=i*4+2,u=i/80,h=1.5+Math.abs(Math.sin(Math.PI*u*4.6)*Math.sin(Math.PI*u))*(14+23*Math.abs(Math.sin(i*1.9)));
  const bar=document.createElementNS(ns,'rect');
  for(const [k,v] of Object.entries({x,y:40-h,width:2.4,height:h*2,rx:1.2,fill:i>45?'#e87569':'#7564db'}))bar.setAttribute(k,v);
  line.append(bar);
 }
}
function setupSharing(project){
 let mutation=false;
 const message=t=>$('adminMsg').textContent=t;
 const share=new URL(location.href);share.hash='';share.search='';share.searchParams.set('song',project.id);if(project.edition&&project.editions[0].id!==project.edition)share.searchParams.set('edition',project.edition);$('shareURL').value=share.href;
 async function refresh(){
  const {members}=await api('admin');
  $('people').replaceChildren();
  for(const m of members){
   const row=node('div','row'),issue=button('issue',m.active?'重置':'生成邀请码',()=>invite(m,true));
   issue.dataset.issue=m.id;
   row.append(badge(m.name),node('div','spacer'),issue);
   if(m.active){const revoke=button('revoke','撤销',()=>invite(m,false));revoke.dataset.revoke=m.id;row.append(revoke)}
   $('people').append(row);
  }
 }
 async function run(data,after){
  if(mutation)return;
  mutation=true;message('');
  try{
   const result=await api('admin',data);
   if($('sharing').open)after?.(result);
   await refresh();
  }catch(e){message(e.message)}
  finally{mutation=false}
 }
 function clearInvite(){$('invite').hidden=true;$('code').value=''}
 function invite(m,issue){
  if(m.active&&!window.confirm((issue?'重置':'撤销')+m.name+' 的邀请码？旧码和当前登录会立即失效。'))return;
  clearInvite();
  run({action:issue?'issue':'revoke',id:m.id},result=>{
   if(!result.code)return;
   $('recipient').textContent=m.name+' · 请现在复制，关闭后无法再查看';
   $('code').value=result.code;$('invite').hidden=false;$('invite').scrollIntoView({block:'nearest'});
  });
 }
 function copy(source,btn){
  $(btn).onclick=async()=>{
   try{await navigator.clipboard.writeText($(source).value);const label=$(btn).textContent;$(btn).textContent='已复制';setTimeout(()=>$(btn).textContent=label,1400)}
   catch{$(source).select();message('已选中，按 ⌘ C 复制。')}
  };
 }
 copy('code','copyCode');copy('shareURL','copyURL');
 $('manage').hidden=false;
 $('manage').onclick=()=>{
  $('sharing').showModal();message('');
  refresh().catch(()=>message('暂时无法读取成员列表。'));
 };
 $('closeManage').onclick=()=>$('sharing').close();
 $('sharing').onclose=clearInvite;
}
async function init(){
 drawSignature();
 user=(await api('me')).user;
 if(!user){
  $('join').hidden=false;$('gateMsg').textContent='';
  $('join').onsubmit=async e=>{
   e.preventDefault();
   const submit=$('join').querySelector('button');submit.disabled=true;submit.textContent='正在登录…';
   try{await api('login',{code:$('pass').value.trim()});location.reload()}
   catch(e){$('gateMsg').textContent=e.code?e.message:'无法登录，请检查网络后再试。';$('pass').select();submit.disabled=false;submit.textContent='进入工作台'}
  };return;
 }
 const {songs}=await api('library');
 if(!songs.length)throw Error('曲库暂时没有歌曲');
 const songId=new URLSearchParams(location.search).get('song');
 if(songId&&!songs.some(song=>song.id===songId)){
  const root=new URL(location.href);root.search='';location.replace(root);return;
 }
 if(!songId){
  const url=new URL(location.href);
  url.searchParams.set('song',songs[0].id);
  history.replaceState(null,'',url);
 }
 let project;
 try{project=await api('project')}catch(e){
  if(e.code===404&&new URLSearchParams(location.search).has('edition')){
   const u=new URL(location.href);u.searchParams.delete('edition');location.replace(u);return
  }
  throw e;
 }
 const initial=await api('comments');
 const versions=project.editions||[],isLatest=!versions.length||versions[0].id===project.edition;
 const switchKey='tingji.listen.'+user.id+'.'+project.id;
 const formatDate=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 for(const [i,v] of versions.entries()){
  const when=v.publishedAt?' · '+formatDate.format(new Date(v.publishedAt)).replace(/^\d{4}\//,''):'';
  $('edition').add(new Option((i===0?'最新 · ':'')+v.label+when,v.id));
 }
 if(versions.length){
  $('editionBar').hidden=false;$('edition').value=project.edition;
  const release=versions.find(v=>v.id===project.edition);
  if(release?.publishedAt)$('edition').title=release.label+' · '+formatDate.format(new Date(release.publishedAt))+'（北京时间）';
  $('editionHint').textContent=isLatest?'批注按版本保存':'正在听历史版本';
  $('editionBar').classList.toggle('past',!isLatest);
  $('edition').onchange=()=>{
   if(locked){$('edition').value=project.edition;return}
   player.pause();
   const url=new URL(location.href),id=$('edition').value;
   if(id===versions[0].id)url.searchParams.delete('edition');else url.searchParams.set('edition',id);
   const kind=tracks.find(t=>t.id===player.current)?.kind;
   try{sessionStorage.setItem(switchKey,JSON.stringify({id,kind,at:player.now(),range:player.selection,loop:$('loop').getAttribute('aria-pressed')==='true'}))}catch{}
   location.assign(url);
  };
 }
 const {lyrics,duration}=project;
 const labels={'混音':'完整版','干声':'干声','和声':'和声','伴奏':'伴奏'};
 const hints={'混音':'主唱、和声与伴奏一起听','干声':'只听主唱，检查咬字和音色','和声':'只听和声与应答，部分段落留白','伴奏':'只听乐器和节奏'};
 const tracks=Object.keys(labels).map(k=>project.tracks.find(t=>t.kind===k)).filter(Boolean)
   .map(t=>({...t,name:labels[t.kind],note:hints[t.kind]}));
 project.tracks=tracks;
 const isCurrent=c=>tracks.some(t=>t.id===c.track);
 initial.comments=initial.comments.filter(isCurrent);
 if(!tracks.length)throw Error('这首歌暂时没有可播放的音轨');
 for(const song of songs)$('song').add(new Option(song.title+(song.artist?' · '+song.artist:''),song.id));
 $('song').value=project.id;
 $('song').onchange=()=>{
  if(locked){$('song').value=project.id;return}
  const next=new URL(location.href);
  next.searchParams.set('song',$('song').value);next.searchParams.delete('edition');
  $('song').value=project.id;
  location.assign(next);
 };
 $('songTitle').textContent=project.title;$('artist').textContent=project.artist||'';
 $('length').textContent='/ '+timecode(duration);
 document.title=project.title+' · 听记';
 $('gate').hidden=true;document.querySelector('header').hidden=false;document.querySelector('main').hidden=false;
 $('account').textContent=user.name;
 if(user.admin){
  setupSharing(project);
  $('publish').hidden=!isLatest;
  $('publish').onclick=()=>{player.pause();openPublish(project)};
 }
 $('logout').hidden=false;
 $('logout').onclick=async()=>{
  player.pause();
  try{
   await api('logout',{});
   try{for(const key of Object.keys(sessionStorage))if(key.startsWith('tingji.draft.'+user.id+'.'))sessionStorage.removeItem(key)}catch{}
   location.reload();
  }catch{alertUser('退出失败，请检查连接。')}
 };
 project.audioURL=async item=>(await api('audio/'+item.id)).url;
 project.onAudioError=e=>alertUser(e.code?e.message:'无法加载音频，请检查网络后重新选择音轨。');
 let snapshot=initial,anchor=null,editing=null,locked=false,current=-1,follow=true,removeId=null;
 const trackName=id=>tracks.find(t=>t.id===id)?.name||'';
 const draftKey='tingji.draft.'+user.id+'.'+project.id+(project.edition&&project.edition!=='base'?'.'+project.edition:'');
 const at=time=>{let k=-1;while(k+1<lyrics.length&&lyrics[k+1].time<=time+.00001)k++;return k};
 function metadata(track,start,end){
  start=clamp(Math.round(start*1000)/1000,0,duration);end=clamp(Math.round(end*1000)/1000,start,duration);
  const i=at(start),j=at(Math.max(start,end-.001));
  const rows=lyrics.slice(Math.max(0,i),j+1).filter((r,n)=>n||i===-1||j===i||(lyrics[i+1]?.time-start>.15));
  const singer=[...new Set(rows.map(v=>v.singer))].join(' / ')||(lyrics.length?'前奏':'');
  return {start,end,track,singer,lyric:rows.map(v=>v.text).join(' / ')};
 }
 const capture=()=>{const t=player.now(),s=player.selection;return metadata(player.current,s?s.start:t,s?s.end:t)};
 function updateAnchor(){
   if(!player.current)return;
   const a=anchor||capture();
   $('target').textContent=rangeText(a);
   $('who').hidden=!a.singer;
   if($('who').textContent!==a.singer)$('who').replaceChildren(badge(a.singer));
   const label=anchor&&a.track!==player.current?'草稿已锁定在'+trackName(a.track)+'，保存后可评价其他音轨':'正在评价 · '+trackName(a.track)+(anchor?' · 已锁定位置':'');
   if($('onTrack').textContent!==label)$('onTrack').textContent=label;
   $('save').disabled=locked||!$('note').value.trim();
   $('discard').hidden=!anchor;$('tip').hidden=!!anchor;
   $('save').textContent=editing?'保存修改':'保存批注';
 }
 function setFollow(on){follow=on;$('follow').setAttribute('aria-pressed',String(on))}
 function reveal(k){const el=$('lines').children[k],box=$('lines');if(el)box.scrollTop+=el.getBoundingClientRect().top-box.getBoundingClientRect().top-box.clientHeight*.37}
 let lastTrack='';
 function clock(time,sel,track){
   const k=at(time);
   if(k!==current){
    $('lines').children[current]?.classList.remove('active');current=k;
    $('lines').children[current]?.classList.add('active');if(follow)reveal(current);
   }
   if(track!==lastTrack){lastTrack=track;showTrack(track);renderNotes()}
   if(!anchor)updateAnchor();
 }
 // Bubble preferences are local to the listener. The waveform keeps its own drag surface.
 const bubbleKey='tingji.bubbles.'+user.id,folded=new Set(),picked=new Map();
 const toggle=$('bubbleToggle'),rail=$('bubbles'),detail=$('bubbleDetail');
 let enabled=true,detailId=null;
 try{enabled=localStorage.getItem(bubbleKey)!=='off'}catch{}
 function syncToggle(){
   toggle.setAttribute('aria-pressed',String(enabled));
   toggle.title=enabled?'隐藏批注气泡，保留时间标记':'显示批注气泡';
 }
 syncToggle();
 toggle.onclick=()=>{
   enabled=!enabled;syncToggle();
   try{localStorage.setItem(bubbleKey,enabled?'on':'off')}catch{}
   markers(...player.view());
 };
 $('bubbleClose').onclick=()=>detail.close();
 detail.onclose=()=>{detailId=null};
 function showThread(c){
   detailId=c.id;
   const thread=$('bubbleThread');
   thread.replaceChildren(node('div','sub',trackName(c.track)+' · '+rangeText(c)+' · '+stages[c.status]));
   for(const item of [c,...c.replies]){
     const row=node('div',item===c?'':'answer');
     row.append(badge(item.authorName),node('p','',item.text));thread.append(row);
   }
   $('bubbleReplay').onclick=()=>{detail.close();jump(c)};
   $('bubbleReply').onclick=()=>{detail.close();respond(c)};
   if(!detail.open){detail.showModal();thread.scrollTop=0}
 }
 function pick(c,expand=true){
   if(expand)folded.delete(c.id);
   picked.set(c.id,performance.now());
   markers(...player.view());
 }
 function bubbles(items){
   rail.replaceChildren();rail.hidden=!enabled||!items.length;
   if(rail.hidden)return;
   const width=rail.clientWidth;
   if(!width)return;
   // Each cell can hold one readable card. Close timestamps share paging controls.
   const cells=Math.max(1,Math.floor((width+10)/224)),span=width/cells;
   const groups=Array.from({length:cells},()=>[]);
   for(const item of items)groups[Math.min(cells-1,Math.floor(item.x*cells))].push(item);
   for(const [cell,group] of groups.entries()){
     if(!group.length)continue;
     const i=group.reduce((best,{c},n)=>(picked.get(c.id)||0)>(picked.get(group[best].c.id)||0)?n:best,0);
     const {c,x}=group[i],compact=folded.has(c.id),many=group.length>1;
     const card=node('div','bubble'+(compact?' compact':'')+(c.resolved?' done':''));
     const w=Math.min(span-(cells===1?0:10),compact?(many?190:98):many?276:236);
     const gap=cells===1?0:5;
     const left=clamp(x*width-w/2,cell*span+gap,(cell+1)*span-w-gap);
     card.style.width=w+'px';card.style.left=left+'px';
     card.style.setProperty('--tip',clamp(x*width-left,10,w-10)+'px');
     const row=node('div','row');
     function control(cls,text,title,action,symbol){
       const b=button(cls,text,action);b.title=title;b.setAttribute('aria-label',title);
       if(symbol)b.prepend(icon(symbol));
       row.append(b);return b;
     }
     function selectBubble(target,focus,expand=false){
       pick(target,expand);rail.querySelector('[data-cell="'+cell+'"] .'+focus)?.focus({preventScroll:true});
     }
     const stamp=timecode(c.start,false);
     if(compact){
       control('bubble-chip',stamp,'展开 '+c.authorName+' 的批注',()=>selectBubble(c,'bubble-fold',true),'message');
     }else{
       control('bubble-play',stamp,'复听 '+rangeText(c),()=>jump(c),'play');
       row.append(node('strong','',c.authorName));
     }
     row.append(node('div','spacer'));
     if(many){
       const turn=(d,cls)=>selectBubble(group[(i+d+group.length)%group.length].c,cls);
       control('bubble-prev','‹','上一条批注',()=>turn(-1,'bubble-prev'));
       row.append(node('span','bubble-page',(i+1)+'/'+group.length));
       control('bubble-next','›','下一条批注',()=>turn(1,'bubble-next'));
     }
     if(!compact)control('bubble-fold','','收起这条批注',()=>{
       folded.add(c.id);markers(...player.view());
       rail.querySelector('[data-cell="'+cell+'"] .bubble-chip')?.focus({preventScroll:true});
     },'minus');
     card.dataset.cell=cell;card.append(row);
     if(!compact){
       const text=button('bubble-text',c.text,()=>showThread(c));
       text.title='查看全文和回复';text.setAttribute('aria-label',c.text+'，查看全文和回复');
       card.append(text);
     }
     rail.append(card);
   }
 }
 function markers(from,view){
   $('markers').replaceChildren();
   const items=[];
   for(const c of snapshot.comments){
     if(!isCurrent(c)||c.track!==player.current||c.end<from||c.start>from+view)continue;
     const start=Math.max(c.start,from),end=Math.min(c.end,from+view);
     items.push({c,x:clamp(((start+end)/2-from)/view,0,1)});
     const b=button('pin','',()=>jump(c));
     b.title=c.authorName+' · '+c.text;b.setAttribute('aria-label',b.title);
     b.style.left='min('+((start-from)/view*100)+'%, calc(100% - 5px))';
     b.style.width=Math.max(.24,(end-start)/view*100)+'%';
     if(c.resolved)b.style.background='#62ae9a';
     $('markers').append(b);
   }
   bubbles(items.sort((a,b)=>a.x-b.x));
 }
 const player=makePlayer(project,clock,markers);
 const first=tracks[0];
 let changeId=0;
 for(const t of tracks){
  const b=button('',t.name,()=>choose(t.id));
  b.dataset.track=t.id;b.title=hints[t.kind];$('tracks').append(b);
 }
 function showTrack(id){
  const t=tracks.find(t=>t.id===id);
  if(!t)return;
  for(const b of $('tracks').children)b.setAttribute('aria-pressed',String(b.dataset.track===id));
  $('harmonyCue').hidden=t.kind!=='和声'||!project.harmonyCue;
  $('note').placeholder='这段'+t.name+'听起来怎么样？';
 }
 $('harmonyCue').onclick=()=>{
   const c=project.harmonyCue;if(c)player.go(c.start,c.end,true);
 };
 async function choose(id){
  if(!tracks.some(t=>t.id===id))return false;
  if(locked)return false;
  const key=++changeId;
  if(anchor&&!editing&&!$('note').value.trim())discard();
  $('tracks').setAttribute('aria-busy','true');
  $('composer').inert=true;rail.inert=true;
  const ok=await player.load(id);
  if(key!==changeId)return false;
  $('composer').inert=false;rail.inert=false;
  $('tracks').setAttribute('aria-busy','false');
  showTrack(player.current||id);
  if(ok&&anchor&&anchor.track!==id){
   $('note').placeholder='当前草稿仍属于'+trackName(anchor.track);
   $('onTrack').textContent='草稿已锁定在'+trackName(anchor.track)+'，保存后可评价其他音轨';
  }
  renderNotes();updateAnchor();
  return ok;
 }
 showTrack(first.id);
 function select(start,end){
   setFollow(true);player.go(start,end,player.playing);reveal(at(start));
 }
 lyrics.forEach((r,i)=>{
   const b=button('line','',()=>select(r.time,lyrics[i+1]?.time??duration));
   b.append(node('time','',timecode(r.time,false)),badge(r.singer),node('span','',r.text));$('lines').append(b);
 });
 $('lines').onwheel=$('lines').ontouchstart=()=>setFollow(false);
 $('follow').onclick=()=>{setFollow(!follow);if(follow)reveal(current)};
 if(!lyrics.length)document.querySelector('.lyrics').hidden=true;
 for(const spot of project.spots||[]){
  const b=button('','',()=>{select(spot.start,spot.end);if(!player.playing)player.toggle()});
  b.append(icon('sound'),node('span','',spot.label),node('time','',timecode(spot.start,false)));
  $('spots').hidden=false;$('spots').append(b);
 }
 async function jump(c){
   player.pause();
   if(c.track!==player.current&&!(await choose(c.track)))return;
   if(enabled)pick(c);
   setFollow(true);player.go(c.start,c.end,true);reveal(at(c.start));
 }
 function stash(){
   try{if(anchor)sessionStorage.setItem(draftKey,JSON.stringify({anchor,editing,text:$('note').value}));else sessionStorage.removeItem(draftKey)}
   catch{alertUser('浏览器无法保留草稿，请在离开前保存批注。')}
 }
 function lock(){
   if(!anchor&&player.current)anchor=capture();
   updateAnchor();stash();
 }
 function discard(){anchor=null;editing=null;$('note').value='';updateAnchor();stash()}
 function write(){if(!player.current)return;lock();$('note').focus()}
 $('annotate').onclick=write;$('note').onfocus=lock;$('note').oninput=()=>{lock();updateAnchor()};
 $('note').onblur=()=>{if(!$('note').value&&!editing)discard()};
 $('discard').onclick=discard;
 function edit(c){
   if(locked)return;
   if(editing?.id===c.id){$('note').focus();return}
   if(anchor&&$('note').value.trim()&&editing?.id!==c.id){alertUser('请先保存或放弃当前草稿。');return}
   player.pause();editing=c;anchor=c;$('note').value=c.text;write();alertUser('');
 }
 const stages={open:'待处理',fixed:'已修复',review:'待复听',confirmed:'已确认'};
 const own=item=>user.admin||item.author===user.id;
 let replyTarget=null;
 function respond(c,r){
  replyTarget={id:c.id,...(r?{action:'editReply',replyId:r.id,updatedAt:r.updatedAt}:{action:'reply'})};
  $('replyTitle').textContent=r?'修改回复':'回复 '+c.authorName;
  $('quote').textContent=rangeText(c)+' · '+c.text;
  $('replyMsg').textContent='';$('response').value=r?.text||'';$('discussion').showModal();$('response').focus();
 }
 function remove(c,r){
  removeId={action:r?'deleteReply':'delete',id:c.id,updatedAt:(r||c).updatedAt,replyId:r?.id};
  $('confirm').querySelector('h2').textContent=r?'删除这条回复？':'删除整条讨论？';$('confirm').showModal();
 }
 function renderNotes(){
   const filter=$('filter').value,all=snapshot.comments.filter(isCurrent);
   if(detail.open){const c=all.find(item=>item.id===detailId);if(c)showThread(c);else detail.close()}
   $('count').textContent=all.length;$('notes').replaceChildren();
   const chosen=all.filter(c=>filter==='all'||filter===c.status||(filter==='mine'&&c.author===user.id)||(filter==='done'&&c.resolved)||(filter==='track'&&c.track===player.current)).sort((a,b)=>a.start-b.start);
   $('count').textContent=chosen.length;
   $('notesTitle').textContent=filter==='track'&&player.current?trackName(player.current)+'批注':'批注';
   if(!chosen.length){
    const box=node('div','empty');
    box.append(icon('message'),node('b','',filter==='track'?'这条音轨还没有批注':all.length?'没有匹配的批注':'还没有批注'),node('span','',filter!=='track'&&all.length?'试试其他筛选条件':'拖选波形，记下想调整的地方'));
    $('notes').append(box);
   }
   for(const c of chosen){
    const el=node('article','comment'+(c.resolved?' done':''));
    const link=button('jump',rangeText(c),()=>jump(c));link.prepend(icon('play'));
    const title=node('div','row');title.append(link,node('div','spacer'),badge(c.authorName));
    const actions=node('div','row');
    if(own(c)){
     const st=node('select','stage');st.setAttribute('aria-label','处理状态');
     for(const [k,v] of Object.entries(stages))st.add(new Option(v,k));
     st.value=c.status;
     st.onchange=async()=>{if(!await commit({action:'status',id:c.id,updatedAt:c.updatedAt,status:st.value}))renderNotes()};
     actions.append(st);
    }else actions.append(node('span','state',stages[c.status]));
    actions.append(node('div','spacer'),button('reply','回复',()=>respond(c)));
    if(own(c)){
     actions.append(button('edit','编辑',()=>edit(c)));
     if(user.admin||c.replies.every(r=>own(r)))actions.append(button('remove','删除',()=>remove(c)));
    }
    el.append(title,node('div','sub',[trackName(c.track),c.singer].filter(Boolean).join(' · ')),node('p','',c.text),actions);
    for(const r of c.replies){
     const box=node('div','answer'),line=node('div','row');
     line.append(badge(r.authorName),node('div','spacer'));
     if(own(r))line.append(button('edit','编辑',()=>respond(c,r)),button('remove','删除',()=>remove(c,r)));
     box.append(line,node('p','',r.text));el.append(box);
    }
    $('notes').append(el);
   }
   markers(...player.view());
 }
 $('filter').onchange=renderNotes;
 async function commit(change){
   if(locked)return false;
   locked=true;$('note').readOnly=true;$('discard').disabled=true;updateAnchor();status('保存中');alertUser('');
   try{
    const next=await api('comments',change);
    if(change.action==='create'||change.action==='edit'){
      const saved=change.action==='edit'?next.comments.find(c=>c.id===change.id):
        next.comments.findLast(c=>c.author===user.id&&c.track===change.track&&c.start===change.start&&c.text===change.text);
      if(saved){folded.delete(saved.id);picked.set(saved.id,performance.now())}
    }
    snapshot=next;renderNotes();status('已同步',true);return true;
   }catch(e){
    if(e.code===409){snapshot=e.data;renderNotes();status('已同步',true);alertUser('这条讨论有变化，请核对新版。你的草稿仍在。')}
    else{status('保存失败');alertUser(e.code?e.message:'请检查网络，草稿已保留。')}
    return false;
   }finally{locked=false;$('note').readOnly=false;$('discard').disabled=false;updateAnchor()}
 }
 $('cancelReply').onclick=()=>$('discussion').close();
 $('replyForm').onsubmit=async e=>{
   e.preventDefault();const text=$('response').value.trim();if(!text||locked)return;
   $('response').readOnly=true;$('sendReply').disabled=true;
   if(await commit({...replyTarget,text}))$('discussion').close();
   else $('replyMsg').textContent=$('notice').textContent+' 请复制文字后重试。';
   $('response').readOnly=false;$('sendReply').disabled=false;
 };
 $('cancelDelete').onclick=()=>$('confirm').close();
 $('confirmDelete').onclick=async()=>{
   $('confirm').close();const target=removeId;
   if(await commit(target)&&target.action==='delete'&&editing?.id===target.id)discard();
 };
 $('composer').onsubmit=async e=>{
   e.preventDefault();const text=$('note').value.trim();if(!text||!player.current||locked||$('composer').inert)return;
   if(editing&&!snapshot.comments.some(c=>c.id===editing.id&&c.updatedAt===editing.updatedAt)){
    const {track,start,end,singer,lyric}=anchor;anchor={track,start,end,singer,lyric};editing=null;stash();updateAnchor();
    alertUser('原批注已变化，保留了你的草稿。再次保存会新增一条。');return;
   }
   const data=editing?{action:'edit',id:editing.id,updatedAt:editing.updatedAt,text}:{...anchor||capture(),action:'create',text};
   if(await commit(data)){discard();$('note').blur();$('filter').value=data.track&&data.track!==player.current?'all':'track';renderNotes()}
 };
 $('download').onclick=()=>{
   const a=node('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({song:project.id,title:project.title,edition:versions.find(v=>v.id===project.edition),tracks:tracks.map(({id,name})=>({id,name})),...snapshot},null,2)],{type:'application/json'}));
   a.download=project.title+'-'+(versions.find(v=>v.id===project.edition)?.label||'当前版')+'-审听批注.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
 $('keys').onclick=()=>$('shortcuts').showModal();$('closeKeys').onclick=()=>$('shortcuts').close();
 document.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]'))return;
  if(e.target===$('note')&&e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();$('composer').requestSubmit();return}
  if(e.isComposing||e.altKey||e.metaKey||e.ctrlKey||e.target.matches('input,textarea,select')||!player.current)return;
  if(e.key===' '&&e.target.closest('#bubbles, #bubbleToggle'))return;
  const k=e.key.toLowerCase();
  const actions={' ':player.toggle,l:player.cycle,r:player.replay,c:write,escape:()=>$('clear').click(),arrowleft:()=>player.move(-3),arrowright:()=>player.move(3),'+':()=>player.zoom(.5),'=':()=>player.zoom(.5),'-':()=>player.zoom(2)};
  if(actions[k]){e.preventDefault();actions[k]()}else if(/^[1-4]$/.test(k)&&tracks[+k-1])choose(tracks[+k-1].id);
 });
 let syncing=false;
 async function sync(){
  if(locked||syncing||document.hidden)return;
  syncing=true;
  try{
   const next=await api('comments?since='+snapshot.revision);
   if(!locked&&next&&next.revision>snapshot.revision){snapshot=next;renderNotes()}
   if(!locked)status('已同步',true);
  }catch{if(!locked)status('连接中断')}
  finally{syncing=false}
 }
 window.addEventListener('focus',sync);document.addEventListener('visibilitychange',sync);setInterval(sync,20000);
 let draft;try{draft=JSON.parse(sessionStorage.getItem(draftKey))}catch{}
 if(draft?.text&&tracks.some(x=>x.id===draft.anchor?.track)){anchor=draft.anchor;editing=draft.editing;$('note').value=draft.text}
 renderNotes();status('已同步',true);
 let restore;
 try{restore=JSON.parse(sessionStorage.getItem(switchKey));sessionStorage.removeItem(switchKey)}catch{}
 if(!restore||restore.id!==project.edition)restore=null;
 await choose(anchor?.track||tracks.find(t=>t.kind===restore?.kind)?.id||first.id);
 if(anchor&&player.current)player.go(anchor.start,anchor.end);
 else if(restore&&player.current){
  const r=restore.range;player.go(r?.start??restore.at,r?.end??restore.at,false,restore.loop);
 }
 updateAnchor();reveal(current);
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
init().catch(e=>{
 status('未连接');
 $('gateMsg').textContent=e.code?e.message:'工作台暂时无法连接，请刷新重试。';
 alertUser('读取失败，请检查工作台连接。');
});
