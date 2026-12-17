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
 const share=new URL(location.href);share.hash='';share.search='';share.searchParams.set('song',project.id);$('shareURL').value=share.href;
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
 const [project,initial]=await Promise.all([api('project'),api('comments')]);
 const {tracks,lyrics,duration}=project;
 if(!tracks.length)throw Error('这首歌暂时没有可播放的版本');
 for(const song of songs)$('song').add(new Option(song.title+(song.artist?' · '+song.artist:''),song.id));
 $('song').value=project.id;
 $('song').onchange=()=>{
  if(locked){$('song').value=project.id;return}
  const next=new URL(location.href);
  next.searchParams.set('song',$('song').value);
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
  $('publish').hidden=false;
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
 project.onAudioError=e=>alertUser(e.code?e.message:'无法加载音频，请检查网络后重新点选 A 或 B。');
 let snapshot=initial,anchor=null,editing=null,locked=false,current=-1,follow=true,removeId=null;
 const trackName=id=>{
  const t=tracks.find(x=>x.id===id);return t?[t.version,t.kind||t.name].filter(Boolean).join(' · '):'';
 };
 const draftKey='tingji.draft.'+user.id+'.'+project.id;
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
   const label=trackName(a.track)+(anchor?' · 已锁定位置':'');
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
 function markers(from,view){
   $('markers').replaceChildren();
   for(const c of snapshot.comments){
     if(c.end<from||c.start>from+view)continue;
     const b=button('pin','',()=>jump(c));b.title=trackName(c.track)+' · '+c.text;b.setAttribute('aria-label',b.title);
     b.style.left=clamp((c.start-from)/view*100,0,99.3)+'%';
     b.style.width=Math.max(.24,(Math.min(c.end,from+view)-Math.max(c.start,from))/view*100)+'%';
     if(c.resolved)b.style.background='#62ae9a';
     $('markers').append(b);
   }
 }
 const player=makePlayer(project,clock,markers);
 const slots={A:$('slotA'),B:$('slotB')},sides=tracks.length>1?['A','B']:['A'];
 $('channelB').hidden=$('swapHint').hidden=tracks.length===1;
 for(const side of sides){
  const select=slots[side];
  const label=node('div','channelName');
  label.setAttribute('aria-hidden','true');
  label.append(node('span','trackVersion'),node('span','trackKind'));
  select.before(label);
  const groups=new Map();
  for(const tr of tracks){
   if(!groups.has(tr.version)){
    const group=node('optgroup');group.label=tr.version;select.append(group);groups.set(tr.version,group);
   }
   groups.get(tr.version).append(new Option(trackName(tr.id),tr.id));
  }
  $('side'+side).onclick=()=>choose(select.value,side);
  select.onchange=()=>choose(select.value,side);
 }
 const first=tracks[0],second=tracks.find(t=>t.version!==first.version&&t.kind===first.kind)||tracks.find(t=>t.version!==first.version)||tracks[1];
 const pair={A:first.id,B:second?.id};
 let active='A',changeId=0;
 function showTrack(id){
  const currentTrack=tracks.find(t=>t.id===id);
  if(!currentTrack)return;
  for(const side of sides){
   slots[side].value=pair[side];
   slots[side].title=trackName(pair[side]);
   const assigned=tracks.find(t=>t.id===pair[side]);
   $('channel'+side).querySelector('.trackVersion').textContent=assigned.version;
   $('channel'+side).querySelector('.trackKind').textContent=assigned.kind||assigned.name;
   $('channel'+side).classList.toggle('selected',side===active);
   $('side'+side).setAttribute('aria-pressed',String(side===active));
  }
  $('tracks').replaceChildren();
  for(const t of tracks.filter(x=>x.version===currentTrack.version)){
   const b=button('',t.kind||t.name,()=>choose(t.id,active));
   b.dataset.track=t.id;b.title=t.name;b.setAttribute('aria-pressed',String(t.id===id));$('tracks').append(b);
  }
 }
 async function choose(id,side){
  if(!tracks.some(t=>t.id===id))return false;
  const key=++changeId;
  const previous={...pair},before=active;
  const assigned=sides.find(s=>pair[s]===id);
  active=side||assigned||active;
  if(assigned&&assigned!==active)pair[assigned]=pair[active];
  pair[active]=id;
  const ok=await player.load(id);
  if(key!==changeId)return false;
  if(!ok){Object.assign(pair,previous);active=before}
  showTrack(player.current||pair[active]);renderNotes();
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
   const filter=$('filter').value,all=snapshot.comments;
   $('count').textContent=all.length;$('notes').replaceChildren();
   const chosen=all.filter(c=>filter==='all'||filter===c.status||(filter==='mine'&&c.author===user.id)||(filter==='done'&&c.resolved)||(filter==='track'&&c.track===player.current)).sort((a,b)=>a.start-b.start);
   if(!chosen.length){
    const box=node('div','empty');
    box.append(icon('message'),node('b','',all.length?'没有匹配的批注':'还没有批注'),node('span','',all.length?'试试其他筛选条件':'拖选波形，记下想调整的地方'));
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
    snapshot=await api('comments',change);renderNotes();status('已同步',true);return true;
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
   e.preventDefault();const text=$('note').value.trim();if(!text||!player.current||locked)return;
   if(editing&&!snapshot.comments.some(c=>c.id===editing.id&&c.updatedAt===editing.updatedAt)){
    const {track,start,end,singer,lyric}=anchor;anchor={track,start,end,singer,lyric};editing=null;stash();updateAnchor();
    alertUser('原批注已变化，保留了你的草稿。再次保存会新增一条。');return;
   }
   const data=editing?{action:'edit',id:editing.id,updatedAt:editing.updatedAt,text}:{...anchor||capture(),action:'create',text};
   if(await commit(data)){discard();$('note').blur();$('filter').value='all';renderNotes()}
 };
 $('download').onclick=()=>{
   const a=node('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({song:project.id,title:project.title,tracks:tracks.map(({id,name,version,kind})=>({id,name,version,kind})),...snapshot},null,2)],{type:'application/json'}));
   a.download=project.title+'-审听批注.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
 $('keys').onclick=()=>$('shortcuts').showModal();$('closeKeys').onclick=()=>$('shortcuts').close();
 document.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]'))return;
  if(e.target===$('note')&&e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();$('composer').requestSubmit();return}
  if(e.isComposing||e.altKey||e.metaKey||e.ctrlKey||e.target.matches('input,textarea,select')||!player.current)return;
  const k=e.key.toLowerCase();
  const actions={a:()=>choose(pair.A,'A'),b:()=>pair.B&&choose(pair.B,'B'),' ':player.toggle,l:player.cycle,r:player.replay,c:write,escape:()=>$('clear').click(),arrowleft:()=>player.move(-3),arrowright:()=>player.move(3),'+':()=>player.zoom(.5),'=':()=>player.zoom(.5),'-':()=>player.zoom(2)};
  if(actions[k]){e.preventDefault();actions[k]()}else if(/^[1-9]$/.test(k)&&tracks[+k-1])choose(tracks[+k-1].id);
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
 await choose(anchor?.track||first.id);if(anchor&&player.current)player.go(anchor.start,anchor.end);
 updateAnchor();reveal(current);
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
init().catch(e=>{
 status('未连接');
 $('gateMsg').textContent=e.code?e.message:'工作台暂时无法连接，请刷新重试。';
 alertUser('读取失败，请检查工作台连接。');
});
