// KANDA 8.7. Archive records from the server, not a possibly stale browser cache.
const vaultLimit=20000000, vaultBucket='kanda-archives'
const vMB=n=>(n/1e6).toFixed(2)+' MB'
const vDay=()=>new Date(Date.now()+28800000).toISOString().slice(0,10)
const vName=id=>'Kanda-'+id+'.zip'
const vPath=a=>a.pid+'/'+a.batch+'.zip'
const vAdmin=()=>admin===true&&me?.role===0
const vUUID=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
let vState=null,vUsageAt=0,vUsageUser='',vWarn=''
function vError(message){let err=Error(message);err.vault=true;throw err}
async function vHash(bytes){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')
}
function vSave(blob,name){
 const url=URL.createObjectURL(blob),a=document.createElement('a')
 a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),120000)
}
function vContainer(bytes){
 return zipDocx({'KANDA87.bin':bytes}).slice(0,undefined,'application/zip')
}
async function vOpen(blob,password){
 if(!blob||blob.size<150||blob.size>48000000)throw Error('size')
 const z=new Uint8Array(await blob.arrayBuffer()),head=new DataView(z.buffer)
 if(head.getUint32(0,true)!==0x04034b50||head.getUint16(8,true)!==0||head.getUint16(26,true)!==11||head.getUint16(28,true)!==0||rDec.decode(z.slice(30,41))!=='KANDA87.bin')throw Error('format')
 const b=z.subarray(41,41+head.getUint32(18,true))
 if(rDec.decode(b.slice(0,5))!=='KHSE1'||z.length!==b.length+120)throw Error('format')
 // Validate the ZIP directory and CRC as well as the authenticated contents.
 const canonical=new Uint8Array(await vContainer(b).arrayBuffer())
 if(canonical.length!==z.length||!canonical.every((x,i)=>x===z[i]))throw Error('damaged ZIP')
 const key=await backupKey(password,b.slice(5,21))
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(21,33)},key,b.subarray(33))
 const a=JSON.parse(rDec.decode(plain))
 if(a.format!=='KANDA87'||a.origin!==CLOUD_URL||!vUUID(a.pid)||!vUUID(a.batch)||!Array.isArray(a.records)||!a.records.length||a.records.length>200||new Set(a.records.map(r=>r.id)).size!==a.records.length)throw Error('invalid')
 for(const r of a.records){
  if(!vUUID(r.id)||!Number.isInteger(r.rev)||typeof r.payload!=='string'||!['log','attachment'].includes(r.kind)||!JSON.parse(r.payload))throw Error('record')
 }
 return a
}
async function vPack(a,password){return vContainer(new Uint8Array(await (await encryptLocalBackup(a,password)).arrayBuffer()))}
function vExtract(a){
 const files={}
 a.records.forEach((r,i)=>{
  const x=JSON.parse(r.payload),path=String(i+1).padStart(3,'0')+'-'+r.id+'/'
  files[path+'record.json']=r.payload
  files[path+'summary.txt']=[a.project,x.day,x.type||x.filename,x.name||x.by,x.block,x.body,x.note,x.fixed,x.status,x.reviewedBy,x.reviewedAt].filter(Boolean).join('\n')
  const pic=(s,n)=>{if(typeof s==='string'&&/^data:image\/(jpeg|png);base64,/.test(s))files[path+n+(s.startsWith('data:image/png')?'.png':'.jpg')]=rB64(s.split(',')[1])}
  pic(x.pic,'main');(x.pics||[]).forEach((s,j)=>pic(s,'photo-'+(j+1)))
  ;(x.repairs||[]).forEach((v,j)=>pic(v.pic,'repair-'+(j+1)))
  ;(x.signs||[]).forEach((v,j)=>pic(v.image,'signature-'+(j+1)))
  if(r.kind==='attachment'&&x.encoded)files[path+'report'+(x.mime==='application/pdf'?'.pdf':'.docx')]=rB64(x.encoded)
 })
 return zipDocx(files).slice(0,undefined,'application/zip')
}
function vSplit(rows){
 const parts=[];let bytes=0
 for(const r of rows){
  if(!parts.length||bytes+r.bytes>vaultLimit||parts.at(-1).length>=200){parts.push([]);bytes=0}
  parts.at(-1).push(r);bytes+=r.bytes
 }
 return parts
}
function vStatus(t){if($('vStatus'))$('vStatus').textContent=t}
function vValid(s){return s===vState&&vAdmin()&&s?.user===me.id&&dlg.open&&!!$('vault87')}
function vRequire(s){if(!vValid(s))throw Error('session')}
async function vRun(fn){
 const s=vState
 if(!vValid(s)||s.busy)return
 s.busy=true
 const controls=[...$('vault87').querySelectorAll('button,input,select')].filter(el=>!el.disabled)
 controls.forEach(el=>el.disabled=true)
 try{await fn(s)}catch(e){if(vValid(s))vStatus(e.vault?e.message:L('Үйлдэл дууссангүй. Сүлжээ, 8.7 SQL болон эрхээ шалгаад дахин тулгана уу.','操作未完成，请检查网络、8.7 SQL和权限后重新核对。'))}
 finally{s.busy=false;controls.forEach(el=>el.disabled=false);if(vValid(s)&&s.dirty){s.dirty=false;await syncNow(true)}}
}
function vMeter(label,n,cap){
 const pct=Math.ceil(n/cap*1000)/10
 return '<div><b>'+label+'</b> · '+vMB(n)+' / '+vMB(cap)+'<progress style="width:100%;accent-color:'+(pct>=80?'#b24b18':'#174c96')+'" max="100" value="'+pct+'"></progress><small>'+pct+'% · '+L('Үлдсэн','剩余')+' '+vMB(Math.max(0,cap-n))+'</small></div>'
}
function vSetUsage(u){
 vUsageAt=Date.now();vUsageUser=me.id
 vWarn=u.db>=400000000||u.storage>=800000000?L('Багтаамж 80%-д хүрсэн. Хадгалалт ба архив','用量达到80%，查看存储与归档'):''
 vBanner()
}
function vBanner(){
 $('vWarning')?.remove()
 if(!vAdmin()||vUsageUser!==me.id||!vWarn)return
 const b=document.createElement('button');b.id='vWarning';b.className='danger wide';b.textContent=vWarn;b.onclick=vaultMenu;root.prepend(b)
}
window.addEventListener('accountchange',async()=>{
 vBanner()
 if(!vAdmin()){vUsageUser='';vWarn='';return}
 if(!navigator.onLine||vUsageUser===me.id&&Date.now()-vUsageAt<600000)return
 const id=me.id;vUsageUser=id;vUsageAt=Date.now()
 try{const u=await rpc('hse_vault_usage');if(vAdmin()&&me.id===id)vSetUsage(u)}catch{}
})
async function vRefresh(s){
 const u=await rpc('hse_vault_usage');vRequire(s);s.usage=u;vSetUsage(u)
 $('vUsage').innerHTML=vMeter(L('Мэдээллийн сан','数据库'),u.db,500000000)+vMeter('Storage',u.storage,1000000000)+'<small>'+L('Төслийн ойролцоо хэрэглээ. Free багцын жишигтэй харьцуулсан.','本项目估算值，对照免费套餐额度。')+'</small>'
 const pid=$('vProject').value
 $('vCloud').innerHTML=u.files.map((f,i)=>f.path.startsWith(pid+'/')&&/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.zip$/.test(f.path)?'<p>'+esc(f.date.slice(0,10))+' · '+vMB(f.bytes)+' · '+esc(f.path.split('/')[1].slice(0,8))+' '+btn(L('ZIP татах','下载ZIP'),'vCloudGet('+i+')')+'</p>':'').join('')||L('Энэ төслийн үүлэн ZIP алга.','此项目暂无云端ZIP。')
 $('vCold').textContent=u.batches.filter(b=>b.project_id===pid).map(b=>b.vault_batch.slice(0,8)+' · '+b.n+' '+L('бүртгэл','条记录')).join(' / ')||'—'
}
function vaultMenu(){
 if(!vAdmin())return
 if(vState&&$('vault87')){const old=$('vProject').value;vState=null;dlg.dataset.vProject=old}
 const d=vDay()
 vState={user:me.id,busy:false,parts:[]}
 dlg.innerHTML='<div id=vault87><div class=row><h3>'+L('Хадгалалт ба архив','存储与归档')+'</h3>'+btn('✕','dlg.close()','push')+'</div><div id=vUsage>…</div><p id=vStatus role=status style="position:sticky;top:0;background:#e8f0fa;padding:10px;z-index:2;white-space:pre-wrap"></p>'+
 '<label>'+L('Төсөл','项目')+'<select id=vProject>'+data.map(p=>'<option value="'+esc(p._id)+'" '+((dlg.dataset.vProject?p._id===dlg.dataset.vProject:p===project())?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label>'+
 '<details open><summary>'+L('1. Нөөц татах','1. 导出备份')+'</summary><div class=row>'+btn(L('Энэ сар','本月'),'vRange(7)')+btn(L('Энэ жил','今年'),'vRange(4)')+'</div><div class=grid><label>'+L('Эхлэх','开始')+'<input id=vFrom type=date value="'+d.slice(0,7)+'-01"></label><label>'+L('Дуусах','结束')+'<input id=vTo type=date value="'+d+'"></label></div>'+
 btn(L('Бүртгэл тооцох','统计记录'),'vList()','wide')+'<div id=vParts></div></details><hr>'+
 '<details open><summary>'+L('2. Татсан ZIP шалгах, сэргээх','2. 核验、恢复ZIP')+'</summary><label>'+L('8.7 нөөц файл','8.7备份')+'<input type=file id=vFile accept=".zip"></label><label>'+L('Нөөцийн нууц үг','备份密码')+'<input type=password id=vPass autocomplete=off></label>'+btn(L('Нээж шалгах','打开并核验'),'vVerify()','wide primary')+'<div id=vActions></div></details><hr>'+
 '<details><summary>'+L('Үүлэн ZIP ба сулласан бүртгэл','云端ZIP和已释放记录')+'</summary><p id=vCloud></p><b>'+L('Сэргээхэд хэрэгтэй архивын дугаар','恢复所需归档编号')+'</b><p id=vCold></p></details><p class=muted>'+L('Өмнөх .kanda-backup файл энд нээгдэхгүй. ZIP болон нууц үгээ тусад нь найдвартай хадгална уу.','不支持旧版 .kanda-backup。请分别妥善保存ZIP和密码。')+'</p></div>'
 delete dlg.dataset.vProject
 if(!dlg.open)dlg.showModal()
 const s=vState
 dlg.addEventListener('close',()=>{if(vState===s){vState=null;if($('vault87'))dlg.innerHTML=''}},{once:true})
 $('vProject').onchange=()=>vaultMenu()
 $('vFrom').onchange=$('vTo').onchange=vReset
 $('vFile').onchange=()=>{s.archive=null;$('vActions').innerHTML='';$('vPass').value=''}
 vRun(async s=>{vStatus(L('Ачаалж байна…','加载中…'));await vRefresh(s);vStatus(L('Төсөл, хугацаагаа сонгоно уу.','请选择项目和日期范围。'))})
}
function vReset(){vState.parts=[];$('vParts').innerHTML=''}
function vRange(n){$('vFrom').value=vDay().slice(0,n)+(n===4?'-01-01':'-01');$('vTo').value=vDay();vReset()}
function vList(){return vRun(async s=>{
 vReset()
 const pid=$('vProject').value,first_day=$('vFrom').value,last_day=$('vTo').value
 if(!pid||!first_day||!last_day||first_day>last_day)vError(L('Төсөл, огноог шалгана уу.','请检查项目和日期。'))
 vStatus(L('Тооцож байна…','统计中…'))
 const rows=await rpc('hse_vault_list',{pid,first_day,last_day});vRequire(s)
 s.parts=vSplit(rows);s.range={pid,first_day,last_day,project:data.find(x=>x._id===pid).name}
 const ready=rows.filter(x=>x.eligible),sum=a=>a.reduce((n,x)=>n+x.bytes,0)
 vStatus(rows.length+' '+L('бүртгэл','条记录')+' · '+vMB(sum(rows))+'\n'+L('Суллах боломжтой','可释放')+' '+ready.length+' · ≈ '+vMB(sum(ready)))
 if(rows.length)$('vParts').innerHTML='<p class=muted>'+L('Хэсэг бүрийг тусад нь татна. Нууц үгээ мартвал сэргээх боломжгүй.','请分别下载每个分卷。密码丢失无法恢复。')+'</p><label>'+L('Шинэ нууц үг (12+ тэмдэгт)','新密码（12位以上）')+'<input id=vNew type=password autocomplete=new-password></label><label>'+L('Давтах','确认密码')+'<input id=vAgain type=password autocomplete=new-password></label>'+s.parts.map((part,i)=>'<p>'+btn('ZIP '+(i+1)+' / '+s.parts.length+' · '+part.length+' · '+vMB(sum(part))+' ↓','vExport('+i+')','primary wide')+'</p>').join('')
})}
function vExport(i){return vRun(async s=>{
 const password=$('vNew').value
 if(password.trim().length<12||password!==$('vAgain').value)vError(L('Нууц үг таарахгүй эсвэл хэт богино байна.','两次密码不一致或太短。'))
 const a={...s.range,origin:CLOUD_URL,format:'KANDA87',batch:crypto.randomUUID(),date:new Date().toISOString(),records:[]}
 for(const row of s.parts[i]){
  vRequire(s);vStatus(L('Татаж байна','下载中')+' '+(a.records.length+1)+' / '+s.parts[i].length)
  const rec=await rpc('hse_vault_export',{pid:a.pid,rid:row.id,expected:row.rev})
  if(rec.id!==row.id||rec.rev!==row.rev)throw Error('changed')
  a.records.push(rec)
 }
 const blob=await vPack(a,password);vRequire(s)
 if(blob.size>48000000)vError(L('Хугацааг багасгана уу.','请缩短时间范围。'))
 vSave(blob,vName(a.batch));vStatus(L('Татсан ZIP-ээ 2-р хэсэгт сонгож шалгана уу.','请在第2步选择已下载的ZIP进行核验。'))
})}
async function vCompare(a){
 const entries=[]
 for(const r of a.records)entries.push({id:r.id,rev:r.rev,hash:await vHash(rEnc.encode(r.payload))})
 const args={pid:a.pid,batch_id:a.batch,entries}
 const {results}=await rpc('hse_vault_check',{...args,mode_name:'check'})
 const ready=entries.filter(e=>results.some(r=>r.id===e.id&&r.state==='ready'))
 const restore=a.records.filter(e=>results.some(r=>r.id===e.id&&r.state==='restore'))
 return {args,ready,restore,changed:results.filter(r=>r.state==='changed').length}
}
function vVerify(){return vRun(async s=>{
 const file=$('vFile').files[0],password=$('vPass').value
 s.archive=null;$('vActions').innerHTML='';$('vPass').value=''
 vStatus(L('ZIP шалгаж байна…','正在核验…'))
 let a
 try{a=await vOpen(file,password)}catch{vError(L('8.7 ZIP файл, нууц үг эсвэл файлын бүрэн бүтэн байдлыг шалгана уу.','请检查8.7 ZIP、密码或文件完整性。'))}
 vRequire(s)
 if(a.pid!==$('vProject').value)vError(L('Архив өөр төслийнх байна. Төслөө сонгоно уу.','项目不匹配，请切换项目。'))
 s.archive={a,file}
 $('vActions').innerHTML='<p>'+esc(a.project)+' · '+esc(a.first_day)+' – '+esc(a.last_day)+' · '+a.records.length+'</p>'+btn(L('Эх файлуудыг задлан татах','导出明文文件'),'vUnpack()','wide')
 if(!navigator.onLine){vStatus(L('ZIP нээгдлээ. Сервертэй тулгахад сүлжээ шаардлагатай.','已解密，联网后可核对。'));return}
 const check=await vCompare(a);vRequire(s);Object.assign(s.archive,check)
 const {ready,restore,changed}=check
 vStatus(L('ZIP шалгасан','已核验')+' · '+a.records.length+'\n'+L('Суллах','可释放')+' '+ready.length+' · '+L('Сэргээх','可恢复')+' '+restore.length+' · '+L('Өөрчлөгдсөн','已变化')+' '+changed+' · '+L('Хамгаалсан','已保护')+' '+(a.records.length-ready.length-restore.length-changed))
 $('vActions').innerHTML+='<p>'+btn(L('Storage-д давхар хадгалах','备份至云存储'),'vCloudPut()','wide')+'</p>'+
 (restore.length?btn(L('Серверт сэргээх','恢复到服务器')+' · '+restore.length,'vRestore()','wide primary'):'')+
 (ready.length?'<details><summary>'+L('Суллах бүртгэлийн жагсаалт','可释放记录')+'</summary>'+ready.map(e=>{const x=JSON.parse(a.records.find(r=>r.id===e.id).payload);return '<p>'+esc(x.day||x.date)+' · '+esc(x.filename||x.type)+' · '+esc(x.block||'')+'</p>'}).join('')+'</details><p class=muted>'+L('Сулласан бүртгэл тайлангаас хасагдана. Сэргээхэд яг энэ ZIP болон нууц үг шаардлагатай. Хадгалах хугацаа, давхар нөөцөө шалгана уу.','释放后记录从报表移除。恢复需要此ZIP和密码，请确认保留期限与副本。')+'</p>'+btn(L('Зай суллах','释放空间')+' · '+ready.length,'vRelease()','wide danger'):'')+
 '<p>'+btn(L('Давхар ZIP-ийг Storage-аас хасах','从云存储移除此ZIP副本'),'vCloudRemove()','wide danger')+'</p>'
})}
function vUnpack(){
 if(!vAdmin()||!vState?.archive||!confirm(L('Задалсан ZIP нууц үггүй, зураг болон гарын үсэг агуулж болно. Татах уу?','明文ZIP可能包含照片和签名。确认下载？')))return
 const a=vState.archive.a;vSave(vExtract(a),'Kanda-files-'+a.batch+'.zip')
}
function vSafe(s){
 vRequire(s)
 if(!navigator.onLine||queue.length||syncing||writing||syncError)vError(L('Эхлээд бүх өөрчлөлтөө синк хийнэ үү.','请先完成同步。'))
}
function vRelease(){return vRun(async s=>{
 vSafe(s)
 const {a,args,ready}=s.archive
 if(!ready.length||prompt(a.project+' · '+ready.length+'\n'+L('Эдгээр бүртгэлийг серверийн жагсаалтаас хасна. ZIP-ээ өөр газарт давхар хадгалсан бол RELEASE гэж бичнэ үү.','记录将从服务器列表移除。已保存第二份备份后输入 RELEASE。'))!=='RELEASE')return
 vSafe(s);s.dirty=true
 const result=await rpc('hse_vault_check',{...args,entries:ready,mode_name:'release'})
 vRequire(s);$('vActions').innerHTML='';s.archive=null;vReset()
 vStatus(L('Сулласан бүртгэл','已释放记录')+' '+result.results.length+' · ≈ '+vMB(result.bytes)+' · '+L('Багтаамжийн тоо шууд буурахгүй байж болно.','用量可能延迟更新。'))
 await vRefresh(s)
})}
function vRestore(){return vRun(async s=>{
 vSafe(s)
 const {a,restore}=s.archive
 if(!restore.length||!confirm(a.project+' · '+restore.length+' '+L('бүртгэлийг сэргээх үү?','条记录，确认恢复？')))return
 vSafe(s);s.dirty=true;let n=0
 try{
  for(const rec of restore){vRequire(s);await rpc('hse_vault_restore',{pid:a.pid,rid:rec.id,batch_id:a.batch,original:rec.payload});vStatus(L('Сэргээсэн','已恢复')+' '+(++n)+' / '+restore.length)}
 }catch{vError(n+' / '+restore.length+' · '+L('Түр зогслоо. ZIP-ээ дахин шалгаад үлдсэнийг сэргээнэ үү.','已暂停，请重新核验ZIP并恢复剩余记录。'))}
 vRequire(s);$('vActions').innerHTML='';s.archive=null;vReset();await vRefresh(s)
})}
async function vObject(path,method='GET',blob){
 if(!vAdmin()||!/^([a-f0-9-]{36})\/([a-f0-9-]{36})\.zip$/.test(path))throw Error('path')
 await getToken()
 const headers={apikey:CLOUD_KEY,Authorization:'Bearer '+cloudSession.access_token}
 const route=method==='GET'?'authenticated/':''
 let body
 if(method==='POST'){headers['Content-Type']='application/zip';body=blob}
 if(method==='DELETE'){headers['Content-Type']='application/json';body=JSON.stringify({prefixes:[path]})}
 const res=await fetch(CLOUD_URL+'/storage/v1/object/'+route+vaultBucket+(method==='DELETE'?'':'/'+path),{method,headers,body,cache:'no-store'})
 if(!res.ok)throw Error('storage')
 return method==='GET'?res.blob():res.json()
}
function vCloudGet(i){return vRun(async s=>{
 const f=s.usage.files[i];const file=await vObject(f.path);vRequire(s);vSave(file,'Kanda-'+f.path.split('/')[1])
 vStatus(L('Татсан ZIP-ээ 2-р хэсэгт шалгана уу.','请在第2步验证ZIP。'))
})}
async function vMatchCloud(a,file){
 const remote=await vObject(vPath(a))
 if(await vHash(await remote.arrayBuffer())!==await vHash(await file.arrayBuffer()))vError(L('Үүлэн хувь болон татсан ZIP таарахгүй байна.','云端文件与本地ZIP不符。'))
}
function vCloudPut(){return vRun(async s=>{
 const {a,file}=s.archive
 vStatus(L('Үүлэн хувь хадгалж, шалгаж байна…','正在上传并核验…'))
 if(!s.usage?.files.some(f=>f.path===vPath(a)))await vObject(vPath(a),'POST',file)
 await vMatchCloud(a,file);await vRefresh(s);vStatus(L('Storage дахь хувь яг таарч байна.','云端副本验证一致。'))
})}
function vCloudRemove(){return vRun(async s=>{
 vSafe(s)
 const {a,file}=s.archive
 if(prompt(L('Зөвхөн үүлэн ZIP устна. Компьютерт давхар хуулбар байгаа бол DELETE ZIP гэж бичнэ үү.','仅删除云端ZIP。已另存本地副本后输入 DELETE ZIP。'))!=='DELETE ZIP')return
 await vMatchCloud(a,file);vSafe(s);await vObject(vPath(a),'DELETE');await vRefresh(s)
 if(s.usage.files.some(f=>f.path===vPath(a)))throw Error('delete')
 vStatus(L('Үүлэн ZIP хасагдлаа.','已删除云端ZIP。'))
})}
