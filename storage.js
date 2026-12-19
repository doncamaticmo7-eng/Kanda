const pagesNamespace='kanda.pages:'+new URL('./',location.href).pathname+':'
let db,revision=0,writing=false,uploading=false,failed=false,archive='',dirty=false
const sessionKey=pagesNamespace+'remember'
function remember(u,enabled){
 localStorage.removeItem(sessionKey)
 if(enabled)localStorage.setItem(sessionKey,JSON.stringify({name:u.name,role:u.role,site:u.site,salt:u.salt,demo:!users.includes(u),until:Date.now()+7*86400000}))
}
function loadSession(){
 let s=JSON.parse(localStorage.getItem(sessionKey)||'null')
 if(!s||s.until<Date.now())return
 let u=s.demo&&[1,2,3].includes(s.role)&&!users.some(x=>x.role===s.role)?s:users.find(x=>x.name===s.name&&x.role===s.role&&x.salt===s.salt&&x.site===s.site)
 if(!u||u.role===3&&!data[u.site])return
 me=u;admin=u.role===0;idx=senior()?u.site:-1;page=senior()?0:4
}
async function boot(){
 try{
 db=await new Promise((ok,no)=>{let r=indexedDB.open(pagesNamespace+'data',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>ok(r.result);r.onerror=no})
 let state=await new Promise((ok,no)=>{let r=db.transaction('state').objectStore('state').get('current');r.onsuccess=()=>ok(r.result);r.onerror=no})
 if(state){data=state.data;revision=state.revision;archive=state.archive;dirty=state.dirty}
 loadSession()
 }catch{root.textContent=L('Сан нээгдсэнгүй. Хөтчийн хадгалах тохиргоог шалгана уу.','无法打开数据库，请检查浏览器存储设置。');return}
 refresh()
}
function writeState(){
 return new Promise((ok,no)=>{
 let tx=db.transaction('state','readwrite'),o=tx.objectStore('state'),r=o.get('current')
 r.onsuccess=()=>{if((r.result?.revision||0)!==revision){tx.abort();return}
 o.put({data,archive,dirty,revision:revision+1},'current')}
 tx.oncomplete=()=>{revision++;ok()};tx.onabort=no
 })
}
async function save(fn){
 if(writing)return false
 writing=true
 let before=structuredClone(data),prev=dirty
 try{
 fn()
 data.forEach((p,i)=>p.logs.forEach((l,j)=>{
 let old=before[i]?.logs[j+pIndex(before[i],p)]
 if(!l.uid||!old||JSON.stringify(old)!==JSON.stringify(l)){l.uid ||= crypto.randomUUID();l.pending=true}
 }))
 dirty=true;await writeState()
 }catch{data=before;dirty=prev;alert(L('Хадгалаагүй. Сул зайгаа шалгаж, өөр цонхонд өөрчилсөн бол дахин ачаална уу.','未保存。请检查空间或刷新其他窗口中的更改。'));return false}
 finally{writing=false}
 dlg.close();draw();return true
}
function pIndex(old,p){return (old?.logs.length||0)-p.logs.length}
function statusBar(){
 const b=$('queue');b.hidden=!me;if(!me)return
 b.textContent=L('Зөвхөн төхөөрөмжид · Нэгдсэн сервергүй','仅本机 · 无共享服务器')
 b.onclick=admin?backupMenu:null
}
function backupMenu(){
 if(!admin)return
 dlg.innerHTML='<div class=row><h3>'+L('Нөөц файл','本地备份')+'</h3>'+btn('✕','dlg.close()','push')+'</div><p>'+L('Төслийн бүртгэл, зураг, хавсралтыг нууц үгээр шифрлэсэн файл болгон хадгална. Нэвтрэх эрх орохгүй. Нууц үгээ тусад нь хадгалаарай.','使用口令加密保存项目记录、照片及附件，不含账号。请另存口令。')+'</p>'+btn(L('Нөөц файл татах','下载备份'),'downloadLocalBackup()','primary wide')+'<p></p><label>'+L('Нөөц файлаас сэргээх','从备份文件恢复')+'<input id=localRestore type=file accept=".kanda-backup" onchange="restoreLocalBackup(this)"></label>'
 if(!dlg.open)dlg.showModal()
}
async function backupKey(password,salt){
 const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function encryptLocalBackup(copy,password){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),key=await backupKey(password,salt)
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(copy)))
 return new Blob([new TextEncoder().encode('KHSE1'),salt,iv,cipher],{type:'application/octet-stream'})
}
async function decryptLocalBackup(file,password){
 const b=new Uint8Array(await file.arrayBuffer())
 if(b.length<49||new TextDecoder().decode(b.slice(0,5))!=='KHSE1')throw Error('invalid backup')
 const key=await backupKey(password,b.slice(5,21))
 const copy=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(21,33)},key,b.slice(33))))
 if(!Array.isArray(copy)||!copy.length||copy.some(p=>typeof p.name!=='string'||typeof p.blocks!=='string'||!Array.isArray(p.docs)||!Array.isArray(p.logs)||(p.attachments!=null&&!Array.isArray(p.attachments))))throw Error('invalid data')
 return copy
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
async function restoreLocalBackup(input){
 const f=input.files?.[0];input.value=''
 if(!admin||!f||writing)return
 const password=prompt(L('Нөөц файлын нууц үг','备份口令'))
 if(!password)return
 try{
 const copy=await decryptLocalBackup(f,password)
 if(!admin||writing)return
 if(!confirm(L('Одоогийн төслийн бүх мэдээллийг нөөцөөр солих уу?','是否使用备份覆盖当前全部项目数据？')))return
 if(await save(()=>{data=copy;idx=-1;page=4}))alert(L('Сэргээсэн. Хэрэглэгчийн төслийн эрхийг шалгана уу.','恢复成功，请核对账号项目权限。'))
 }catch{alert(L('Нөөц файл эсвэл нууц үг буруу байна.','备份文件或口令错误。'))}
}
