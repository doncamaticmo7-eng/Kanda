const L=(mn,cn)=>zh?cn:mn
let me=null
const senior=()=>me?.role===3,roleName=r=>L(['Админ','ХАБЭА ажилтан','Инженер','Ажилтан'],['管理员','安全员','工程师','员工'])[r]||'—'
function loginPage(){
 $('role').hidden=true;$('nav').innerHTML=''
 root.innerHTML=hero('ХАБЭА Хяналтын Систем',L('Нэвтрэх','登录'),'')+
 '<form class=card id=auth><label>'+L('Имэйл','电子邮箱')+'<input type=email name=email required autocomplete=username></label><label>'+L('Нууц үг','密码')+'<input type=password name=password required autocomplete=current-password></label><label class=row><input type=checkbox name=remember checked>'+L('Энэ хувийн төхөөрөмжид нэвтрэлтийг санах','在此私人设备上保持登录')+'</label><button class="primary wide">'+L('Нэвтрэх','登录')+'</button></form><p class=muted>'+L('Cloud туршилт · Админаас бүртгэлтэй эрх авна. Анхны нэвтрэлтэд интернэт шаардлагатай.','云端试用 · 请联系管理员开通。首次登录需联网。')+'</p>'
 $('auth').onsubmit=async e=>{
  e.preventDefault()
  if(!navigator.onLine)return alert(L('Анх нэвтрэхэд интернэт шаардлагатай.','首次登录需要联网。'))
  const f=Object.fromEntries(new FormData(e.target)),b=e.target.querySelector('button')
  b.disabled=true
  try{
   const token=await http('/auth/v1/token?grant_type=password',{method:'POST',auth:false,body:{email:f.email.trim(),password:f.password}})
   sessionRemember=!!f.remember;storeToken(normalizeToken(token))
   await openCache(token.user.id)
   const p=await pullProfile()
   applyProfile(p);idx=senior()?0:-1;page=senior()?0:4;await syncNow(true)
  }catch(err){
   storeToken(null);me=null;admin=false;data=[];idx=-1;page=4
   alert(L('Нэвтрэх боломжгүй. Имэйл, нууц үг, серверийн тохиргоо болон админы оноосон эрхийг шалгана уу.','登录失败，请检查邮箱、密码、服务器设置及管理员权限。'))
  }finally{b.disabled=false;draw()}
 }
}
async function logout(){
 if(syncing||writing)return alert(L('Синк дуусахыг хүлээнэ үү.','请等待同步完成。'))
 if(queue.length)return alert(L('Илгээгдээгүй бүртгэл байна. Синк хийсний дараа гарна уу.','存在未同步记录，请先同步。'))
 try{await unsubscribePush(true)}catch{}
 try{if(navigator.onLine)await http('/auth/v1/logout',{method:'POST'})}catch{}
 const id=cloudSession?.user?.id;storeToken(null);if(db){db.close();db=null}
 if(id)indexedDB.deleteDatabase(pagesNamespace+'cloud-v8:'+id)
 dlg.close();me=null;admin=false;data=[];queue=[];onlineProfile=null;idx=-1;page=4;draw()
}
function roles(){
 if(!me)return
 dlg.innerHTML='<div class=row><h3>'+roleName(me.role)+'</h3>'+btn('✕','dlg.close()','push')+'</div><p>'+raw(me.name)+'</p>'+
 btn(L('Миний нэр','我的姓名'),'editAdminName()','wide primary')+'<p></p>'+(admin?btn(L('Хэрэглэгчийн эрх','账号管理'),'manage()','wide')+'<p></p>'+btn(L('Хадгалалт ба архив','存储与归档'),'vaultMenu()','primary wide')+'<p></p>'+btn(L('Нөөц файл','本地备份'),'backupMenu()','wide'):'')+
 '<p></p>'+btn(L('Гарах','退出登录'),'logout()','wide danger')
 if(!dlg.open)dlg.showModal()
}
function adminNameReady(){
 return !!(admin&&me?.name?.trim()&&!/^(админ|admin|хабэа[- ]?(н |ын )?дарга|管理员|安全主管)$/iu.test(me.name.trim()))
}
function requireAdminName(){
 if(!admin)return false
 if(adminNameReady())return true
 alert(L('Батлахын өмнө профайлдаа өөрийн нэрийг оруулна уу.','审批前请先填写您的真实姓名。'))
 editAdminName();return false
}
function editAdminName(){
 if(!me)return
 if(!navigator.onLine||writing||syncing||queue.length)return alert(L('Нэр солихын өмнө интернэттэй холбогдож бүх бүртгэлээ синк хийнэ үү.','修改姓名前请联网并同步全部记录。'))
 dlg.innerHTML='<form id=adminNameForm><div class=row><h3>'+L('Миний нэр','我的姓名')+'</h3>'+btn('✕','dlg.close()','push')+'</div><label>'+L('Овог, нэр','真实姓名')+'<input name=label required maxlength=100 value="'+esc(!admin||adminNameReady()?me.name:'')+'" autocomplete=name></label><p class=muted>'+L('Шинэ бүртгэлд энэ нэр харагдана. Өмнөх бүртгэлийн нэр, нэвтрэх эрх болон төсөл өөрчлөгдөхгүй.','新记录使用此姓名。历史记录、权限及项目不变。')+'</p><button class="primary wide">'+L('Хадгалах','保存')+'</button></form>'
 if(!dlg.open)dlg.showModal()
 $('adminNameForm').onsubmit=async e=>{
  e.preventDefault()
  if(!me||writing||syncing||queue.length)return
  const name=e.target.elements.label.value.trim(),b=e.target.querySelector('button.primary')
  if(!name||(admin&&/^(админ|admin|хабэа[- ]?(н |ын )?дарга|管理员|安全主管)$/iu.test(name)))return alert(L('Өөрийн овог, нэрээ оруулна уу.','请输入您的真实姓名。'))
  b.disabled=true;writing=true
  try{
   await rpc('hse_change_my_name',{label:name})
   const profile=await pullProfile();applyProfile(profile)
   lastVerified=Date.now()
   await writeState()
   dlg.close();draw()
  }catch(err){
   console.warn('Name update failed',err.status,err.code)
   alert(L('Нэр хадгалахад алдаа гарлаа. SQL шинэчлэлт болон интернэтийн холболтыг шалгана уу.','姓名保存失败，请检查 SQL 更新和网络。'))
  }finally{b.disabled=false;writing=false}
 }
}
let cloudAccounts=[]
async function manage(){
 if(!admin)return
 dlg.innerHTML='<div class=row><h3>'+L('Хэрэглэгчийн эрх','账号管理')+'</h3>'+btn('✕','dlg.close()','push')+'</div><p>'+L('Ачаалж байна…','加载中…')+'</p>'
 if(!dlg.open)dlg.showModal()
 try{
  cloudAccounts=await rpc('hse_accounts')
  if(!admin||!dlg.open)return
  dlg.innerHTML='<div class=row><h3>'+L('Хэрэглэгчийн эрх','账号管理')+'</h3>'+btn('✕','dlg.close()','push')+'</div><p class=muted>'+L('Шинэ имэйлийг Supabase Authentication → Users хэсэгт үүсгээд энд эрх онооно.','请先在 Supabase Authentication → Users 创建用户，再在此分配权限。')+'</p>'+
  cloudAccounts.map((u,i)=>'<hr><div class=row><div>'+raw(u.name||u.email)+'<br><small>'+raw(u.email)+' · '+(u.role===null?L('Эрх оноогоогүй','未分配'):roleName(u.role))+(u.enabled===false?' · '+L('Идэвхгүй','禁用'):'')+'</small></div>'+(u.id===me.id||u.role===0?'':btn(L('Эрх оноох','分配权限'),'userEdit('+i+')','push'))+'</div>').join('')
 }catch{dlg.innerHTML='<p>'+L('Хэрэглэгчдийг уншиж чадсангүй. Онлайн үед дахин оролдоно уу.','无法加载账号，请联网后重试。')+'</p>'+btn('✕','dlg.close()','wide')}
}
function userEdit(i){
 const u=cloudAccounts[i];if(!admin||!u||u.id===me.id||u.role===0)return
 dlg.innerHTML='<form id=assignment><div class=row><h3>'+raw(u.email)+'</h3>'+btn('✕','dlg.close()','push')+'</div><label>'+L('Харагдах нэр','显示名称')+'<input name=label required maxlength=100 value="'+esc(u.name||'')+'"></label><label>'+L('Эрх','角色')+'<select name=rank>'+[1,2,3].map(n=>'<option value="'+n+'" '+(u.role===n?'selected':'')+'>'+roleName(n)+'</option>').join('')+'</select></label><fieldset><legend>'+L('Төсөл оноох','分配项目')+'</legend>'+data.map(p=>'<label class=row><input type=checkbox name=projects value="'+esc(p._id)+'" '+(u.projects.includes(p._id)?'checked':'')+'>'+raw(p.name)+'</label>').join('')+'</fieldset><label class=row><input type=checkbox name=active '+(u.enabled!==false?'checked':'')+'>'+L('Идэвхтэй','启用')+'</label><button class="primary wide">'+L('Хадгалах','保存')+'</button></form>'
 $('assignment').onsubmit=async e=>{
  e.preventDefault();const f=new FormData(e.target),projects=f.getAll('projects'),rank=+f.get('rank'),b=e.target.querySelector('button.primary')
  if(rank===3?projects.length!==1:!projects.length)return alert(L('Ажилтанд нэг, бусад эрхэд дор хаяж нэг төсөл сонгоно уу.','员工只能选择一个项目，其他角色至少一个。'))
  b.disabled=true
  try{await rpc('hse_assign',{target:u.id,label:f.get('label').trim(),rank,projects,active:f.has('active')});await manage()}
  catch{alert(L('Эрх хадгалагдсангүй. Серверийн холболт шалгана уу.','权限保存失败，请检查服务器。'))}finally{b.disabled=false}
 }
}
function allowed(t){return !!me&&(!senior()||(idx===me.site&&(t===1||t===2)))}
function closeIssue(i){
 if(!allowed(1))return
 let l=project().logs[i];if(!l||l.type!==types[1]||l.fixed&&!l.reason)return
 form(L('Зөрчил арилгах','隐患整改'),'<p>'+raw(bodyText(l))+'</p>'+field(L('Хийсэн арга хэмжээ','整改措施'),'fix','',true)+'<label>'+L('Арилгасан зураг','整改后照片')+'<input type=file accept="image/*" name=image></label>',async f=>{
 let at=stamp(),pic=await compress(f.image,project().name+' · '+l.block,at)
 if(allowed(1)&&project().logs[i]===l&&(!l.fixed||l.reason))await save(()=>{(l.repairs??=[]).push({pic,at,by:me.name});l.fixed=(l.fixed?l.fixed+'\n':'')+me.name+' · '+at+'\n'+f.fix;l.status='';l.reason=''})
 })
}
function issueAction(l,i){return l.type!==types[1]?'':l.fixed&&!l.reason?'<p class=note><b>'+L('Арилгасан','已整改')+'</b><br>'+raw(l.fixed)+'</p>':(!l.fixed&&!l.signs?.length?btn(L('Шаардлага хүлээн авах','签收整改要求'),'acknowledge('+i+')','wide'):'')+btn(L('Зөрчил арилгах','隐患整改'),'closeIssue('+i+')','wide')}
function seniorHome(){
 let p=project();$('nav').innerHTML='';if(!p){root.innerHTML='<p class=card>'+L('Төсөл оноогоогүй. Админтай холбогдоно уу.','尚未分配项目，请联系管理员。')+'</p>';return}
 root.innerHTML=hero(roleName(3),p.name,raw(me.name))+'<div class=grid>'+tile(5,L('Зөрчил бүртгэх','登记隐患'),L('Зураг, байршил','照片、位置'),'record(1)')+tile(1,L('Зааварчилгаа өгөх','安全交底'),L('Өдөр тутмын, анхан шатны','每日、初次'),'record(2)')+'</div><h2>'+L('Арилгах зөрчил','待整改隐患')+'</h2>'+(p.logs.map((l,i)=>l.type===types[1]&&(!l.fixed||l.reason)?'<article class=card><b>'+raw(l.block)+'</b> · '+esc(l.date)+'<p class=note>'+raw(bodyText(l))+'</p>'+(l.pic?'<img class=photo src="'+esc(l.pic)+'">':'')+raw(l.reason)+issueAction(l,i)+'</article>':'').join('')||'<p class=card>'+L('Нээлттэй зөрчил байхгүй','暂无待整改隐患')+'</p>')
}

