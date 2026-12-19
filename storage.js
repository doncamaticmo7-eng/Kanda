const pagesNamespace='kanda.pages:'+new URL('./',location.href).pathname+':'
const sessionKey=pagesNamespace+'cloud-session-v8'
let db,revision=0,writing=false,syncing=false,cloudSession=null,queue=[],lastVerified=0,syncError='',onlineProfile=null,sessionRemember=false,refreshing=null
const cloudMessage=(mn,cn)=>L(mn,cn)
function readToken(){
 try{
  const local=localStorage.getItem(sessionKey),session=sessionStorage.getItem(sessionKey)
  sessionRemember=!!local
  return JSON.parse(local||session||'null')
 }catch{return null}
}
function storeToken(token){
 cloudSession=token
 localStorage.removeItem(sessionKey);sessionStorage.removeItem(sessionKey)
 if(token)(sessionRemember?localStorage:sessionStorage).setItem(sessionKey,JSON.stringify(token))
}
async function http(path,{method='GET',body,auth=true,headers={}}={}){
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),30000)
 try{
  const h={apikey:CLOUD_KEY,Accept:'application/json',...headers}
  if(auth&&cloudSession?.access_token)h.Authorization='Bearer '+cloudSession.access_token
  if(body!==undefined)h['Content-Type']='application/json'
  const res=await fetch(CLOUD_URL+path,{method,headers:h,body:body===undefined?undefined:JSON.stringify(body),signal:c.signal,cache:'no-store'})
  const txt=await res.text()
  let result=null;try{result=txt?JSON.parse(txt):null}catch{}
  if(!res.ok){let e=Error(result?.message||result?.msg||result?.error_description||'HTTP '+res.status);e.status=res.status;e.code=result?.code;throw e}
  return result
 }finally{clearTimeout(timer)}
}
function normalizeToken(t){return {...t,expires_at:t.expires_at||Math.floor(Date.now()/1000)+(t.expires_in||3600)}}
async function getToken(){
 if(!cloudSession)throw Error('login required')
 if(cloudSession.expires_at>Date.now()/1000+90)return
 if(!refreshing)refreshing=(async()=>{
  let t;try{t=await http('/auth/v1/token?grant_type=refresh_token',{method:'POST',auth:false,body:{refresh_token:cloudSession.refresh_token}})}catch(e){if(e.status===400||e.status===401||e.status===403)e.auth=true;throw e}
  storeToken(normalizeToken(t))
 })().finally(()=>{refreshing=null})
 await refreshing
}
async function api(path,options={}){await getToken();return http('/rest/v1/'+path,options)}
async function rpc(name,body={}){return api('rpc/'+name,{method:'POST',body})}
async function pullProfile(){
 const id=cloudSession?.user?.id
 if(!id)throw Error('login required')
 const rows=await api('hse_profiles?select=user_id,display_name,role,enabled&user_id=eq.'+encodeURIComponent(id))
 if(rows.length!==1||!rows[0].enabled){let e=Error('account not enabled');e.status=403;throw e}
 return rows[0]
}
async function openCache(id){
 if(db)db.close()
 db=await new Promise((ok,no)=>{let r=indexedDB.open(pagesNamespace+'cloud-v8:'+id,1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>ok(r.result);r.onerror=no})
 const state=await new Promise((ok,no)=>{let r=db.transaction('state').objectStore('state').get('current');r.onsuccess=()=>ok(r.result);r.onerror=no})
 data=state?.data||[];queue=state?.queue||[];revision=state?.revision||0;lastVerified=state?.lastVerified||0;onlineProfile=state?.profile||null
}
function writeState(){
 return new Promise((ok,no)=>{
 const tx=db.transaction('state','readwrite'),o=tx.objectStore('state'),r=o.get('current')
 r.onsuccess=()=>{if((r.result?.revision||0)!==revision){tx.abort();return}
 o.put({data,queue,profile:onlineProfile,lastVerified,revision:revision+1},'current')}
 tx.oncomplete=()=>{revision++;ok()};tx.onabort=()=>no(Error('Another tab or storage error'));tx.onerror=()=>no(tx.error)
 })
}
function applyProfile(profile){
 onlineProfile=profile
 me={id:profile.user_id,name:profile.display_name,role:profile.role,site:profile.role===3?0:null}
 admin=me.role===0
}
async function paged(table,q,limit=10){
 let all=[]
 for(let offset=0;;offset+=limit){
  const rows=await api(table+'?'+q+'&limit='+limit+'&offset='+offset)
  if(!Array.isArray(rows))throw Error('invalid response')
  all.push(...rows)
  if(rows.length<limit)return all
 }
}
async function fetchRemote(){
 const profile=await pullProfile()
 const projects=await paged('hse_projects','select=id,name,blocks,docs,rev&order=id',100)
 // Pull only project-authorized metadata first. Never reuse optimistic or older revisions.
 const meta=await paged('hse_records','select=id,project_id,kind,rev&order=created_at.desc,id',250)
 const cached=new Map()
 for(const site of data)for(const [key,id,kind] of [['logs','uid','log'],['attachments','id','attachment']]){
  for(const item of site[key]||[])if(!item.pending)cached.set(item[id],{site:site._id,kind,item})
 }
 const records=[],missing=[]
 for(const row of meta){
  const old=cached.get(row.id)
  if(old&&old.site===row.project_id&&old.kind===row.kind&&old.item._version===row.rev)row.payload=old.item
  else missing.push(row)
  records.push(row)
 }
 for(const kind of ['log','attachment']){
  const changed=missing.filter(r=>r.kind===kind),step=kind==='log'?4:1
  for(let n=0;n<changed.length;n+=step){
   const part=changed.slice(n,n+step)
   const fresh=await api('hse_records?select=id,project_id,kind,payload,rev&id=in.('+part.map(r=>r.id).join(',')+')')
   for(const item of part){
    const found=fresh.find(x=>x.id===item.id&&x.project_id===item.project_id&&x.kind===item.kind)
    if(!found)throw Error('Record visibility changed during sync')
    Object.assign(item,found)
   }
  }
 }
 const next=projects.map(p=>({_id:p.id,_version:p.rev,name:p.name,blocks:p.blocks,docs:p.docs,logs:[],attachments:[]}))
 const byId=new Map(next.map(p=>[p._id,p]))
 for(const row of records){
  const p=byId.get(row.project_id);if(!p)continue
  const payload={...row.payload,_version:row.rev,pending:false}
  if(row.kind==='log')p.logs.push({...payload,uid:row.id})
  else p.attachments.push({...payload,id:row.id})
 }
 const current=project()?._id
 data=next;applyProfile(profile);lastVerified=Date.now()
 idx=senior()?0:data.findIndex(p=>p._id===current)
 if(!senior()&&idx<0)page=4
 if(senior()&&data.length!==1){idx=-1;page=4}
 await writeState()
}
function clean(x){const copy={...x};delete copy._version;delete copy.pending;return copy}
function projectBody(p){return {name:p.name,blocks:p.blocks,docs:p.docs}}
function changes(before,after){
 const ops=[],old=new Map(before.map(p=>[p._id,p]))
 function enqueue(entity,p,target,previous,payload,obj){
  const expected=previous?previous._version:0
  if(!Number.isInteger(expected))throw Error('invalid revision')
  if(JSON.stringify(payload).length>7800000)throw Error('size')
  ops.push({op_id:crypto.randomUUID(),target,project_id:p._id,entity,expected,body:payload})
  obj._version=expected+1;if(entity!=='project')obj.pending=true
 }
 for(const p of after){
  p._id ||= crypto.randomUUID()
  const prev=old.get(p._id)
  if(!prev||JSON.stringify(projectBody(p))!==JSON.stringify(projectBody(prev)))enqueue('project',p,p._id,prev,projectBody(p),p)
  for(const [property,key,entity] of [['logs','uid','log'],['attachments','id','attachment']]){
   const previous=new Map((prev?.[property]||[]).map(x=>[x[key],x]))
   for(const obj of p[property]||[]){
    obj[key] ||= crypto.randomUUID()
    const prior=previous.get(obj[key])
    if(!prior||JSON.stringify(clean(prior))!==JSON.stringify(clean(obj)))enqueue(entity,p,obj[key],prior,clean(obj),obj)
    previous.delete(obj[key])
   }
   if(previous.size)throw Error('Deletion not supported')
  }
  old.delete(p._id)
 }
 if(old.size)throw Error('Project deletion not supported')
 return ops
}
async function save(fn){
 if(!me||!db||writing||syncing){alert(L('Синк хийгдэж байна. Дахин оролдоно уу.','正在同步，请重试。'));return false}
 writing=true
 const before=structuredClone(data),oldQueue=queue.slice()
 try{fn();queue.push(...changes(before,data));await writeState()}
 catch(e){data=before;queue=oldQueue;alert(e.message==='size'?L('Файл хэт том байна. Зургийн тоо эсвэл файлын хэмжээг багасгана уу.','文件过大，请减小文件大小。'):L('Хадгалж чадсангүй. Өөр цонх ашиглаж байгаа эсэх болон сул зайг шалгана уу.','保存失败，请检查其他窗口和存储空间。'));return false}
 finally{writing=false}
 dlg.close();draw()
 setTimeout(syncNow,0)
 return true
}
async function syncNow(force=false){
 if(!me||!cloudSession||!db||writing||syncing||!navigator.onLine||(!force&&dlg.open))return
 syncing=true;syncError='';statusBar()
 const oldData=data,oldProfile=onlineProfile,oldVerified=lastVerified
 try{
  const profile=await pullProfile()
  if(profile.role!==me.role){throw Object.assign(Error('Role changed. Sign in again.'),{status:403})}
  while(queue.length){
   const first=queue[0];await rpc('hse_apply',first)
   queue.shift()
   try{await writeState()}catch(e){queue.unshift(first);throw e}
  }
  await fetchRemote()
 }catch(e){
  syncError=e.auth||e.status===401||e.status===403?'auth':e.code==='40001'||e.status===409?'conflict':'network'
  // If server access was revoked, hide records immediately. Keep pending queue for recovery by same user.
  if(syncError==='auth'){me=null;admin=false;data=[];idx=-1;page=4;storeToken(null);dlg.close()}
  else if(!queue.length){data=oldData;onlineProfile=oldProfile;lastVerified=oldVerified}
  console.warn('Cloud sync failed',e.status,e.code,e.message)
 }finally{syncing=false;if(!dlg.open)draw();else statusBar()}
}
function statusBar(){
 const b=$('queue');b.hidden=!me;if(!me)return
 let status=syncing?L('Синк хийж байна…','同步中…'):syncError==='conflict'?L('Зөрчилдсөн өөрчлөлт · админд мэдэгдэнэ үү','数据冲突 · 请联系管理员'):syncError?L('Синк амжилтгүй · дахин оролдох','同步失败 · 重试'):!navigator.onLine?L('Офлайн','离线'):L('Cloud · холбогдсон','Cloud · 已连接')
 b.textContent=status+' · '+L('Хүлээгдэж буй','待同步')+': '+queue.length
 b.onclick=()=>syncDetails();updateSyncBadge()
}
function syncDetails(){
 dlg.innerHTML='<div class=row><h3>'+L('Cloud синк','云同步')+'</h3>'+btn('✕','dlg.close()','push')+'</div><p>'+L('Илгээгээгүй өөрчлөлт','待同步变更')+': '+queue.length+'</p>'+(syncError==='conflict'?'<p>'+L('Өөр хүн энэ бүртгэлийг өөрчилсөн байна. Дарааллыг устгахгүй хадгалсан. Админтай тулгаж шийднэ үү.','其他人已修改该记录。待同步数据已保留，请联系管理员。')+'</p>':'')+btn(L('Дахин синк хийх','重新同步'),'dlg.close();syncNow(true)','primary wide')+(admin?'<p></p>'+btn(L('Нөөц татах','下载备份'),'backupMenu()','wide'):'')
 if(!dlg.open)dlg.showModal()
}
async function boot(){
 cloudSession=readToken()
 if(cloudSession?.user?.id){
  try{
   await openCache(cloudSession.user.id)
   if(!navigator.onLine){
    if(!onlineProfile||!lastVerified||Date.now()-lastVerified>7*86400000)throw Error('Online login required')
    applyProfile(onlineProfile);idx=senior()?0:-1;page=senior()?0:4
   }else{
    const p=await pullProfile();applyProfile(p);idx=senior()?0:-1;page=senior()?0:4
    await syncNow(true)
   }
  }catch(e){
   if(!e.status&&!e.auth&&cloudSession&&onlineProfile&&Date.now()-lastVerified<=7*86400000){
    applyProfile(onlineProfile);idx=senior()?0:-1;page=senior()?0:4;syncError='network'
   }else{storeToken(null);me=null;admin=false;data=[];idx=-1;page=4}
  }
 }
 refresh()
}
window.addEventListener('online',()=>syncNow())
window.addEventListener('offline',()=>statusBar())
setInterval(()=>{if(document.visibilityState==='visible')syncNow()},30000)
window.addEventListener('focus',()=>syncNow())
async function backupKey(password,salt){
 const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function encryptLocalBackup(copy,password){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),key=await backupKey(password,salt)
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(copy)))
 return new Blob([new TextEncoder().encode('KHSE1'),salt,iv,cipher],{type:'application/octet-stream'})
}
async function downloadLocalBackup(){
 if(!admin)return
 const password=prompt(L('Нөөц файлын нууц үг (урт, таахад хэцүү үг хэрэглэнэ үү)','备份口令（建议使用长且难猜的口令）'))
 if(!password)return
 try{
 const blob=await encryptLocalBackup(data,password),url=URL.createObjectURL(blob),a=document.createElement('a')
 a.href=url;a.download='Kanda-HSE-'+today()+'.kanda-backup';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)
 }catch{alert(L('Нөөц файл үүсгэж чадсангүй','无法生成备份'))}
}

function backupMenu(){
 if(!admin)return
 dlg.innerHTML='<div class=row><h3>'+L('Шифрлэсэн нөөц','加密备份')+'</h3>'+btn('✕','dlg.close()','push')+'</div><p>'+L('Төхөөрөмжид татсан мэдээллийг шифрлэсэн нөөц болгон хадгална. Cloud руу сэргээх боломж одоогоор байхгүй.','将本机已下载的数据保存为加密备份。暂不支持恢复到云端。')+'</p>'+btn(L('Нөөц файл татах','下载备份'),'downloadLocalBackup()','primary wide')
 if(!dlg.open)dlg.showModal()
}
