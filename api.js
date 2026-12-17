'use strict';
(()=>{
 const endpoint='https://ezpyxjlfaohvnzczlftz.supabase.co/functions/v1/tingji';
 const key='tingji.session.v1';
 let edition=new URLSearchParams(location.search).get('edition')||'';
 window.api=async(route,body)=>{
  const token=sessionStorage.getItem(key)||'';
  if(route==='me'&&!token)return {user:null};
  const song=new URLSearchParams(location.search).get('song')||'';
  const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
   credentials:'omit',cache:'no-store',redirect:'error',body:JSON.stringify({route,body,song,token,edition})});
  const data=await res.json();
  if(!res.ok){
   if(res.status===401&&route!=='login'){
    sessionStorage.removeItem(key);
    if(route==='me')return {user:null};
    location.reload();
   }
   throw Object.assign(Error(data?.error||'云端服务暂时无法连接，请重试。'),{code:res.status,data});
  }
  if(route==='project')edition=data.edition||'';
  if(route==='login')sessionStorage.setItem(key,data.token);
  if(route==='logout')sessionStorage.removeItem(key);
  return data;
 };
})();
