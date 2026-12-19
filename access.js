const L=(mn,cn)=>zh?cn:mn, accountKey=pagesNamespace+'accounts'
let users=[],me=null
try{users=JSON.parse(localStorage.getItem(accountKey)||'[]')}catch{}
const senior=()=>me?.role===3,roleName=r=>L(['Админ','ХАБЭА ажилтан','Инженер','Ажилтан'],['管理员','安全员','工程师','员工'])[r]
const roleList=(r=0,first=false)=>'<label>'+L('Нэвтрэх эрх','登录角色')+'<select name=rank onchange="showAssignment(this)">'+[0,1,2,3].map(n=>'<option value="'+n+'" '+(n===r?'selected ':'')+'>'+roleName(n)+'</option>').join('')+'</select></label>'
function showAssignment(el){
 const f=el.form,a=f.querySelector('#assign'),isAdmin=el.value==='0'
 if(a)a.hidden=el.value!=='3'
 for(const k of ['pin','again']){const input=f.elements.namedItem(k);if(input){input.disabled=!isAdmin;input.parentElement.hidden=!isAdmin;if(!isAdmin)input.value=''}}
 if(f.id==='auth'){
 const demo=!isAdmin&&!users.some(u=>u.role===+el.value)
 const name=f.elements.namedItem('username')
 name.disabled=demo;name.parentElement.hidden=demo
 f.querySelector('button').textContent=isAdmin&&!users.length?L('Админ үүсгэх','创建管理员'):L('Нэвтрэх','登录')
 $('demoNote').textContent=isAdmin?'':demo?L('Туршилтын эрхээр шууд нэвтэрнэ.','直接以试用角色登录。'):L('Бүртгэлтэй нэрээ оруулна уу. ПИН шаардлагагүй.','请输入已登记的用户名，无需口令。')
 $('loginTitle').textContent=isAdmin&&!users.length?L('Админ үүсгэх','创建管理员'):L('Нэвтрэх','登录')
 }
}
const pinField=(optional=false,legacy=false)=>'<label>'+L('ПИН код · 4–6 цифр','数字口令 · 4–6 位')+(optional?L(' (солих бол)','（修改时填写）'):'')+'<input type=password inputmode=numeric pattern="[0-9]{4,'+(legacy?12:6)+'}" maxlength="'+(legacy?12:6)+'" name=pin '+(optional?'':'required')+' autocomplete=off></label>'
async function digest(pin,salt){
 const enc=new TextEncoder(),k=await crypto.subtle.importKey('raw',enc.encode(pin),'PBKDF2',false,['deriveBits'])
 return [...new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(salt),iterations:250000,hash:'SHA-256'},k,256))].join('.')
}
async function account(name,role,site,pin,old){
 if(role!==0)return {name,role,site:role===3?site:null}
 let salt=pin?crypto.randomUUID():old.salt
 return {name,role,site:role===3?site:null,salt,hash:pin?await digest(pin,salt):old.hash}
}
function persist(next){try{localStorage.setItem(accountKey,JSON.stringify(next));users=next;return true}catch{alert(L('Эрх хадгалагдсангүй','无法保存账号'));return false}}
function loginPage(){
 let first=!users.length
 $('role').hidden=true;$('nav').innerHTML=''
 root.innerHTML=hero('ХАБЭА Хяналтын Систем',first?L('Админ үүсгэх','创建管理员'):L('Нэвтрэх','登录'),'').replace('<h1>','<h1 id=loginTitle>')+'<form class=card id=auth>'+roleList(0,first)+'<small id=demoNote></small>'+field(L('Нэвтрэх нэр','用户名'),'username')+pinField(false,!first)+'<label class=row><input type=checkbox name=remember>'+L('Энэ төхөөрөмжид 7 хоног санах','在本机保持登录 7 天')+'</label>'+(first?'<label>'+L('ПИН код давтах','确认口令')+'<input name=again required type=password inputmode=numeric></label>':'')+'<button class="primary wide">'+(first?L('Админ үүсгэх','创建管理员'):L('Нэвтрэх','登录'))+'</button></form><p class=muted>'+L('Туршилт · Нэвтрэх эрх зөвхөн энэ хөтөч дээр хадгалагдана.','试用版 · 账号仅保存在此浏览器。')+'</p>'
 $('auth').onsubmit=async e=>{
 e.preventDefault();let target=e.target,b=target.querySelector('button'),f=Object.fromEntries(new FormData(target)),rank=Number(f.rank),name=(f.username||'').trim()
 if(![0,1,2,3].includes(rank))return
 const demo=rank!==0&&!users.some(u=>u.role===rank)
 if(!demo&&!name)return
 b.disabled=true
 try{
 let u=users.find(x=>x.name===name&&x.role===+f.rank)
 if(demo)u={name:roleName(rank),role:rank,site:rank===3?0:null}
 else if(first&&rank===0){if(f.pin!==f.again)return alert(L('ПИН зөрж байна','两次口令不一致'));u=await account(name,0,null,f.pin);if(!target.isConnected||users.length||!persist([u]))return}
 else if(!u||(u.role===0&&(!f.pin||await digest(f.pin,u.salt)!==u.hash)))return alert(L('Эрх, нэр эсвэл ПИН буруу','角色、用户名或口令错误'))
 if(!target.isConnected)return
 if(u.role===3&&!data[u.site])return alert(L('Админаар төсөл оноолгуулна уу','请管理员分配项目'))
 remember(u,!!f.remember);me=u;admin=u.role===0;go(senior()?0:4,senior()?u.site:-1)
 }finally{b.disabled=false}}
}
function logout(){localStorage.removeItem(sessionKey);dlg.close();me=null;admin=false;idx=-1;page=4;draw()}
function roles(){
 if(!me)return
 dlg.innerHTML='<div class=row><h3>'+raw(me.name)+'</h3>'+btn('✕','dlg.close()','push')+'</div><p>'+roleName(me.role)+'</p>'+(admin?btn(L('Хэрэглэгчийн эрх','账号管理'),'manage()','wide primary')+'<p></p>'+btn(L('ПИН солих','更改口令'),'changePin()','wide')+'<p></p>'+btn(L('Нөөц файл','本地备份'),'backupMenu()','wide'):'')+(window.showAppInstall&&!window.isKandaInstalled?.()?'<p></p>'+btn(L('Апп суулгах','安装应用'),'window.showAppInstall()','wide'):'')+'<p></p>'+btn(L('Гарах','退出登录'),'logout()','wide danger');dlg.showModal()
}
function manage(){
 if(!admin)return
 dlg.innerHTML='<div class=row><h3>'+L('Хэрэглэгчийн эрх','账号管理')+'</h3>'+btn('✕','dlg.close()','push')+'</div>'+btn(L('＋ Хэрэглэгч нэмэх','＋ 添加账号'),'userEdit()','wide primary')+users.map((u,i)=>'<hr><div class=row><div>'+raw(u.name)+'<br><small>'+roleName(u.role)+(u.role===3?' · '+raw(data[u.site]?.name):'')+'</small></div>'+(u===me?'':btn(L('Засах','编辑'),'userEdit('+i+')','push'))+'</div>').join('')
 if(!dlg.open)dlg.showModal()
}
function userEdit(i=-1){
 if(!admin||users[i]===me)return
 let u=users[i];dlg.close()
 form(L('Хэрэглэгчийн эрх','账号管理'),field(L('Нэвтрэх нэр','用户名'),'username',u?.name)+roleList(u?.role??3)+'<label id=assign '+(u&&u.role!==3?'hidden':'')+'>'+L('Оноох төсөл','指定项目')+'<select name=site>'+data.map((p,j)=>'<option data-raw value="'+j+'" '+(j===u?.site?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label>'+pinField(u?.role===0),async f=>{
 if(users.some((x,j)=>j!==i&&x.name===f.username))return alert(L('Нэр давхардсан','用户名已存在'))
 let next=users.slice();next[i<0?next.length:i]=await account(f.username,+f.rank,+f.site,f.pin,u)
 if(admin&&persist(next))manage()
 })
 showAssignment(dlg.querySelector('select[name=rank]'))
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
 let p=project();$('nav').innerHTML=''
 root.innerHTML=hero(roleName(3),p.name,raw(me.name))+'<div class=grid>'+tile(5,L('Зөрчил бүртгэх','登记隐患'),L('Зураг, байршил','照片、位置'),'record(1)')+tile(1,L('Зааварчилгаа өгөх','安全交底'),L('Өдөр тутмын, анхан шатны','每日、初次'),'record(2)')+'</div><h2>'+L('Арилгах зөрчил','待整改隐患')+'</h2>'+(p.logs.map((l,i)=>l.type===types[1]&&(!l.fixed||l.reason)?'<article class=card><b>'+raw(l.block)+'</b> · '+esc(l.date)+'<p class=note>'+raw(bodyText(l))+'</p>'+(l.pic?'<img class=photo src="'+esc(l.pic)+'">':'')+raw(l.reason)+issueAction(l,i)+'</article>':'').join('')||'<p class=card>'+L('Нээлттэй зөрчил байхгүй','暂无待整改隐患')+'</p>')
}

function changePin(){
 if(!admin)return
 dlg.close()
 form(L('ПИН солих','更改口令'),'<label>'+L('Одоогийн ПИН','原口令')+'<input type=password name=old required inputmode=numeric></label>'+pinField(),async f=>{
 if(!admin||await digest(f.old,me.salt)!==me.hash)return alert(L('ПИН буруу','口令错误'))
 let next=users.slice(),i=users.indexOf(me)
 next[i]=await account(me.name,0,null,f.pin)
 if(persist(next)){me=next[i];localStorage.removeItem(sessionKey);dlg.close()}
 })
}
