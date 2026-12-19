// Dashboard additions. Existing logs and IndexedDB/outbox format are unchanged.
const wsCache=new Map(), wsBusy=new Set(), wsNotified=new Set()
let wsAccount='', weatherBusy=false, weatherLastTry=0
const wsKey=p=>me?.id+':'+p?._id
const wsInfo=p=>wsCache.get(wsKey(p))||{}
const noticeLifetime=12*3600000
function liveNotices(rows,now=Date.now()){return (rows||[]).filter(a=>Date.parse(a.created_at)+noticeLifetime>now)}
const alertRows=p=>liveNotices(wsInfo(p).alerts)
const wsDay=()=>new Date(Date.now()+28800000).toISOString().slice(0,10)
function safetyDays(p){
 const info=wsInfo(p)
 if(!info.start)return null
 const from=[info.start,info.last_accident||''].sort().at(-1)
 const days=Math.floor((Date.parse(wsDay())-Date.parse(from))/86400000)
 return Number.isFinite(days)?Math.max(0,days):null
}
function getWeather(){
 try{return JSON.parse(localStorage.getItem(pagesNamespace+'weather-ub-v1')||'null')}catch{return null}
}
function weatherText(){
 const w=getWeather()
 if(!w||Date.now()-w.saved>12*3600000)return L('Мэдээлэл алга','暂无数据')
 return esc(w.temp)+'°C · '+esc(w.wind)+' m/s'+(Date.now()-w.saved>3*3600000||!navigator.onLine?' · '+L('Хуучин','缓存'):'')
}
function weatherDetails(){
 const w=getWeather()
 return '<b>'+L('Улаанбаатар · Урьдчилсан мэдээ','乌兰巴托 · 天气预报')+'</b><strong>'+weatherText()+'</strong>'+(w?'<small data-raw>'+esc(w.time.replace('T',' ').slice(0,16))+' UTC</small>':'')+'<small>'+L('MET Norway · Газрын түвшний загварын мэдээ. Кран, өндрийн ажлын шийдвэрт талбайн хэмжилт ашиглана.','MET Norway · 预报数据。起重、高处作业须使用现场实测。')+'</small>'
}
async function fetchWeather(){
 if(!navigator.onLine||weatherBusy||Date.now()-weatherLastTry<600000||getWeather()?.saved>Date.now()-3*3600000)return
 weatherBusy=true;weatherLastTry=Date.now()
 try{
  // Approximate city point only; no user or project location is transmitted.
  const r=await fetch('https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=47.92&lon=106.92',{signal:AbortSignal.timeout(12000)})
  if(!r.ok)throw Error('weather')
  const d=(await r.json()).properties.timeseries[0],m=d.data.instant.details
  if(!Number.isFinite(m.air_temperature)||!Number.isFinite(m.wind_speed))throw Error('weather values')
  localStorage.setItem(pagesNamespace+'weather-ub-v1',JSON.stringify({temp:m.air_temperature,wind:m.wind_speed,time:d.time,saved:Date.now()}))
  if(me&&!dlg.open&&page===0&&!senior())draw()
 }catch{}finally{weatherBusy=false}
}
function heroInsights(p){
 const n=safetyDays(p)
 return '<div class=hero-insights><button class=safety-hero onclick="overviewList(\'safety\')"><span>'+L('Осолгүй ажилласан','无事故天数')+'</span><strong>'+(n===null?'—':n+' '+L('хоног','天'))+'</strong></button><div class=weather-hero>☀ '+L('Улаанбаатар · Урьдчилсан','乌兰巴托 · 预报')+'<br><b>'+weatherText()+'</b></div></div>'
}
function quickPanel(p){
 const alerts=alertRows(p),latest=alerts[0],waiting=pendingItems(p).length,issues=openIssues(p)
 const due=p.logs.filter(l=>l.type===types[8]&&l.due&&l.phase!=='Гүйцэтгэсэн'&&l.due<=wsDay()).length
 return '<aside class=quick-panel><h2>'+L('Шуурхай мэдээлэл','即时信息')+'</h2><button class=quick-block onclick="overviewList(\'pending\')"><b>'+L('Хүлээгдэж буй','待审核')+'</b><span>'+waiting+' '+L('бүртгэл, тайлан','条记录、报告')+'</span></button><button class=quick-block onclick="overviewList(\'issues\')"><b>'+L('Нээлттэй зөрчил','待处理隐患')+'</b><span>'+issues.length+' '+L('бүртгэл','条记录')+'</span></button><button class=quick-block onclick="overviewList(\'due\')"><b>'+L('Хугацаа тулсан даалгавар','到期任务')+'</b><span>'+due+' '+L('даалгавар','项任务')+'</span></button><div class=quick-block>'+weatherDetails()+'</div><button class=quick-block onclick=alertsDialog()><b>'+L('Идэвхтэй мэдэгдэл','当前通知')+'</b><span data-raw>'+esc(latest?.title||L('Мэдэгдэл алга','暂无通知'))+'</span>'+(latest?'<small data-raw>'+esc(noticeLocal(latest.created_at))+'</small>':'')+'</button></aside>'
}
function updateSyncBadge(){
 const el=$('syncBadge');if(!el)return;el.hidden=!me
 if(!me)return
 const ok=navigator.onLine&&!syncError&&!syncing&&!queue.length
 el.className=ok?'sync-online':'sync-wait'
 el.textContent=syncing?L('Синк…','同步中…'):!navigator.onLine?L('Офлайн','离线')+(queue.length?' · '+queue.length:''):syncError?L('Синк алдаа','同步失败'):queue.length?L('Хүлээж буй','待同步')+' '+queue.length:L('Онлайн','在线')
 el.title=ok?L('Сүлжээтэй, хүлээгдэж буй өөрчлөлтгүй','在线，无待同步变更'):L('Синк төлөвийг шалгах','查看同步状态')
}
function workspaceDraw(){
 const p=project(),active=!!me&&!!p
 if(wsAccount!==me?.id){wsCache.clear();wsNotified.clear();$('alertToast')?.remove();wsAccount=me?.id}
 document.body.classList.toggle('signed-in',!!me)
 if(me&&!senior()&&innerWidth>=1000)$('role').textContent=me.name+' · '+roleName(me.role)+' ▾'
 $('breadcrumb').textContent=me&&page===4?L('Төслийн удирдлага','项目管理'):me?L('Төслийн хяналтын самбар','项目控制台')+(p?' / '+p.name:''):''
 $('bell').hidden=!active;$('quickIssue').hidden=!active
 $('quickIssue').textContent=L('+ Зөрчил','+ 隐患')
 $('bell').textContent='🔔'+(active&&alertRows(p).length?' '+alertRows(p).length:'')
 updateSyncBadge()
 scheduleNotices()
 if(active){loadWorkspace(p);if(!senior()&&page===0)fetchWeather()}
}
async function loadWorkspace(p,force=false){
 const k=wsKey(p)
 if(!me||!navigator.onLine||wsBusy.has(k)||(!force&&Date.now()-(wsCache.get(k)?.fetched||0)<30000))return
 wsBusy.add(k)
 try{
  const value=await rpc('hse_workspace',{pid:p._id})
  value.alerts=liveNotices(value.alerts)
  if(value.alerts.length>=30){
   try{const full=await rpc('hse_notice_feed',{pid:p._id,archived:false});if(!Array.isArray(full))throw Error();value.alerts=liveNotices(full)}
   catch{value.truncated=true}
  }
  if(wsKey(project())!==k||!me)return
  const previous=wsCache.get(k);wsCache.set(k,{...value,fetched:Date.now()})
  if(previous&&previous.alerts){
   const old=new Set(previous.alerts.map(a=>a.id))
   for(const a of value.alerts||[])if(!old.has(a.id)&&!wsNotified.has(a.id)){
    wsNotified.add(a.id)
    if(!dlg.open&&document.visibilityState==='visible')showInAppAlert(a)
   }
  }
  if(!dlg.open)draw()
 }catch{if(me&&wsKey(project())===k)wsCache.set(k,{...wsCache.get(k),fetched:Date.now(),unavailable:true})}
 finally{wsBusy.delete(k);if(me&&wsKey(project())===k&&dlg.open){scheduleNotices();paintToday(p);$('bell').textContent='🔔'+(alertRows(p).length?' '+alertRows(p).length:'')}}
}
function showInAppAlert(a){
 let e=$('alertToast');if(!e){e=document.createElement('button');e.id='alertToast';e.className='alert-toast';e.onclick=()=>{e.remove();alertsDialog()};document.body.appendChild(e)}
 e.dataset.noticeId=a.id
 e.textContent=L('Шинэ шуурхай мэдээлэл: ','新通知：')+a.title
 setTimeout(()=>e.remove(),12000)
}
function overviewList(filter){
 if(!me||senior()||!project())return
 if(filter==='safety')return safetyDialog()
 const p=project(),title={inspection:L('Өнөөдрийн үзлэг','今日检查'),issues:L('Нээлттэй зөрчил','待处理隐患'),pending:L('Батлах хүлээгдэж буй','待审核'),due:L('Хугацаа тулсан даалгавар','到期任务')}[filter]
 let rows=p.logs.map((l,i)=>({l,i})).filter(({l})=>filter==='inspection'?l.type===types[0]&&reportDayOf(l)===today():filter==='issues'?openIssues(p).includes(l):filter==='due'?l.type===types[8]&&l.due&&l.due<=wsDay()&&l.phase!=='Гүйцэтгэсэн':!l.status)
 dlg.innerHTML='<div class=row><h3>'+esc(title)+'</h3>'+btn('✕','dlg.close()','push')+'</div>'+rows.map(({l,i})=>'<button class="wide overview-row" onclick="jumpRecord('+i+')"><b>'+esc(trans(l.type))+' · '+raw(l.block)+'</b><small>'+raw(l.date)+' · '+raw(l.name)+'</small></button>').join('')+(filter==='pending'?reportAttachments(p).map((a,i)=>a.status==='pending'||!a.status?'<button class="wide overview-row" onclick="jumpAttachment('+i+')"><b>'+raw(a.filename)+'</b><small>'+raw(a.day)+'</small></button>':'').join(''):'')+(!rows.length&&(filter!=='pending'||!pendingItems(p).length)?'<p class=muted>'+L('Бүртгэл алга','暂无记录')+'</p>':'')
 if(!dlg.open)dlg.showModal()
}
function jumpRecord(i){
 const l=project()?.logs[i];if(!l||senior()||syncing)return
 dlg.close();page=3;archiveSelectedDay=reportDayOf(l)||'undated';draw();document.getElementById('log-'+i)?.scrollIntoView({block:'start'})
}
function jumpAttachment(i){
 const a=reportAttachments(project())[i];if(!a||senior()||syncing)return
 dlg.close();page=3;archiveSelectedDay=reportDayOf(a)||'undated';draw();document.querySelector('.report-attachments')?.scrollIntoView({block:'start'})
}
function safetyDialog(){
 const p=project();if(!p||senior())return
 const info=wsInfo(p)
 dlg.innerHTML='<div class=row><h3>'+L('Осолгүй ажилласан хоног','无事故天数')+'</h3>'+btn('✕','dlg.close()','push')+'</div><p>'+L('Бүртгэсэн эхлэх огноо болон хамгийн сүүлд бүртгэсэн ослын огнооноос тооцно. Баталгаажаагүй хугацааг автоматаар тооцохгүй.','根据已确认起始日期和最近登记的事故日期计算；未设置时不显示。')+'</p><p>'+L('Эхлэх огноо','起始日期')+': '+raw(info.start||'—')+'</p><p>'+L('Сүүлчийн бүртгэсэн осол','最近登记事故')+': '+raw(info.last_accident||'—')+'</p><p><b>'+raw(safetyDays(p)??'—')+' '+L('хоног','天')+'</b></p>'+(admin?'<form id=safetyForm><label>'+L('Тооцох эхлэх огноо','统计起始日期')+'<input type=date name=start required max="'+wsDay()+'" value="'+esc(info.start||'')+'"></label><button class="primary wide">'+L('Хадгалах','保存')+'</button></form>':'')
 if(!dlg.open)dlg.showModal()
 if(admin)$('safetyForm').onsubmit=async e=>{e.preventDefault();try{await rpc('hse_safety_start',{pid:p._id,start_day:e.target.start.value});dlg.close();await loadWorkspace(p,true)}catch{alert(L('SQL шинэчлэлт болон холболтыг шалгана уу.','请检查SQL更新及连接。'))}}
}
function noticeLocal(value){
 const ms=Date.parse(value)
 return Number.isFinite(ms)?new Date(ms+28800000).toISOString().slice(0,16).replace('T',' '):''
}
function noticeCards(rows){
 return rows.map(a=>'<article class=card><b data-raw>'+esc(a.title)+'</b><p class=note data-raw>'+esc(a.message)+'</p><small data-raw>'+esc(a.sender_name)+' · '+esc(noticeLocal(a.created_at))+' UTC+8</small></article>').join('')
}
function noticeTabs(history){
 return '<div class=notice-tabs>'+btn(L('Идэвхтэй','当前通知'),'alertsDialog()',history?'':'primary')+btn(L('Архив','归档通知'),'openNoticeArchive()',history?'primary':'')+'</div>'
}
function alertsDialog(){
 const p=project();if(!me||!p)return
 dlg.innerHTML='<div class=row><h3>'+L('Шуурхай мэдээлэл','紧急通知')+'</h3>'+btn('✕','dlg.close()','push')+'</div>'+noticeTabs(false)+
 '<p class=muted>'+L('Мэдэгдэл бүр илгээснээс хойш 12 цагийн дараа архивт орно.','每条通知在发布12小时后自动归档。')+'</p><div id=todayNotices></div>'+
 (admin||me.role===1?btn(L('+ Мэдээлэл илгээх','+ 发布通知'),'composeAlert()','primary wide'):'')+
 '<p></p>'+btn(L('Утасны мэдэгдэл идэвхжүүлэх','启用手机通知'),'subscribePush()','wide')+
 '<p class=muted>'+L('Аюултай нөхцөлд зөвхөн аппын мэдэгдэлд найдахгүй.','紧急危险时不可仅依赖应用通知。')+'</p>'
 paintToday(p)
 if(!dlg.open)dlg.showModal()
 loadWorkspace(p,true)
}
function paintToday(p){
 const list=$('todayNotices');if(!list)return
 const info=wsInfo(p)
 const warning=info.unavailable||!navigator.onLine?L('Холболтгүй эсвэл мэдээлэл шинэчлэгдээгүй.','连接失败或数据未更新。'):info.truncated?L('Сүүлийн 30 мэдэгдэл. 8.6 SQL шинэчлэлтийг шалгана уу.','仅显示最近30条，请检查8.6 SQL更新。'):''
 list.innerHTML=(warning?'<p class=muted>'+warning+'</p>':'')+(info.alerts?noticeCards(alertRows(p))||'<p>'+L('Идэвхтэй мэдэгдэл алга.','暂无当前通知。')+'</p>':warning?'':L('Уншиж байна…','加载中…'))
}
function openNoticeArchive(){
 if(!me||!project())return
 dlg.innerHTML='<div class=row><h3>'+L('Мэдэгдлийн архив','历史通知')+'</h3>'+btn('✕','dlg.close()','push')+'</div>'+noticeTabs(true)+
 '<label>'+L('Илгээсэн огноогоор шүүх','按发布日期筛选')+'<input id=noticeDate type=date max="'+wsDay()+'"></label>'+
 btn(L('Бүх огноо','所有日期'),'allNoticeDates()','wide')+'<div id=pastNotices></div><div id=archiveMore></div>'
 $('noticeDate').onchange=()=>readPastNotices()
 if(!dlg.open)dlg.showModal()
 readPastNotices()
}
function allNoticeDates(){$('noticeDate').value='';readPastNotices()}
let noticeRequest=0,noticeCursor=null
async function readPastNotices(more=false){
 const p=project(),key=wsKey(p),day=$('noticeDate').value,list=$('pastNotices'),footer=$('archiveMore'),seq=++noticeRequest
 if(!more){noticeCursor=null;list.innerHTML=''}
 footer.textContent=L('Уншиж байна…','加载中…')
 const current=()=>me&&project()&&wsKey(project())===key&&seq===noticeRequest&&dlg.open&&$('pastNotices')===list&&$('noticeDate').value===day
 try{
  if(!navigator.onLine)throw Error()
  const rows=await rpc('hse_notice_feed',{pid:p._id,archived:true,sent_day:day||null,before_time:noticeCursor?.created_at||null,before_id:noticeCursor?.id||null})
  if(!Array.isArray(rows))throw Error()
  if(!current())return
  const batch=rows.slice(0,30)
  list.insertAdjacentHTML('beforeend',noticeCards(batch))
  if(!more&&!batch.length)list.textContent=L('Архивт мэдэгдэл алга.','暂无归档通知。')
  noticeCursor=batch.at(-1)
  footer.innerHTML=rows.length>30?btn(L('Өмнөх мэдэгдлүүд','加载更早通知'),'readPastNotices(true)','wide'):''
 }catch{if(current())footer.innerHTML='<p>'+L('Архив уншиж чадсангүй. Интернэт болон 8.6 SQL шинэчлэлтийг шалгана уу.','无法加载历史通知，请检查网络与8.6 SQL更新。')+'</p>'+btn(L('Дахин оролдох','重试'),'readPastNotices('+more+')')}
}
let expiryTimer
function scheduleNotices(){
 clearTimeout(expiryTimer)
 if(!me||!project())return
 const now=Date.now(),ends=alertRows(project()).map(a=>Date.parse(a.created_at)+noticeLifetime)
 const next=ends.reduce((min,end)=>Math.min(min,end),Infinity)
 if(Number.isFinite(next))expiryTimer=setTimeout(refreshNotices,Math.max(10,next-now+5))
}
function refreshNotices(){
 const p=project()
 if(!me||!p)return
 const active=alertRows(p)
 $('bell').textContent='🔔'+(active.length?' '+active.length:'')
 const toast=$('alertToast')
 if(toast&&!active.some(a=>a.id===toast.dataset.noticeId))toast.remove()
 if(!page&&!senior()&&root.querySelector('.quick-panel')){
  root.querySelector('.quick-panel').outerHTML=quickPanel(p)
  localize(root.querySelector('.quick-panel'))
 }
 if(dlg.open&&$('todayNotices'))paintToday(p)
 if(dlg.open&&$('noticeDate')){
  $('noticeDate').max=wsDay()
  if(navigator.onLine)readPastNotices()
 }
 scheduleNotices()
}
window.addEventListener('pageshow',refreshNotices)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshNotices()})
function composeAlert(){
 if(!me||!(admin||me.role===1)||!project())return
 if(!navigator.onLine)return alert(L('Шуурхай мэдээлэл илгээхэд интернэт шаардлагатай.','发布通知需要网络。'))
 const p=project();dlg.close()
 form(L('Шуурхай мэдээлэл илгээх','发布紧急通知'),'<p>'+raw(p.name)+'</p><label>'+L('Гарчиг','标题')+'<input name=title required maxlength=100></label><label>'+L('Мэдээлэл','内容')+'<textarea name=message required maxlength=1000></textarea></label>',async f=>{
  let id
  try{id=await rpc('hse_publish_alert',{pid:p._id,heading:f.title,content:f.message})}catch{alert(L('Мэдээлэл илгээгдсэнгүй. SQL, сүлжээг шалгана уу.','发布失败，请检查SQL与网络。'));return}
  dlg.close();await loadWorkspace(p,true)
  try{const result=await pushCall({action:'send',id});alert(L('Мэдээлэл хадгалагдлаа. Push үйлчилгээ хүлээн авсан: ','公告已保存。推送服务已接收：')+result.accepted+' / '+result.total)}
  catch{alert(L('Мэдээлэл апп дотор хадгалагдсан. Утасны push үйлчилгээ хараахан тохируулаагүй эсвэл амжилтгүй.','公告已保存；手机推送尚未配置或失败。'))}
 })
}
async function pushCall(body){await getToken();return http('/functions/v1/hse-push',{method:'POST',body})}
function vapidBytes(s){const t=atob((s+'='.repeat((4-s.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(t,c=>c.charCodeAt(0))}
async function subscribePush(){
 if(!me||!navigator.onLine||!('serviceWorker'in navigator)||!('PushManager'in window)||!('Notification'in window))return alert(L('Суулгасан апп болон интернэт шаардлагатай. iPhone: нүүр дэлгэцэд суулгаж нээнэ.','需要联网的已安装应用；iPhone请从主屏幕打开。'))
 try{
  if(await Notification.requestPermission()!=='granted')throw Error('permission')
  const k=await pushCall({action:'key'}),reg=await navigator.serviceWorker.ready
  let sub=await reg.pushManager.getSubscription()
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:vapidBytes(k.key)})
  await rpc('hse_save_push',{subscription:sub.toJSON()})
  alert(L('Энэ төхөөрөмжийн мэдэгдэл идэвхжлээ.','此设备通知已启用。'))
 }catch{alert(L('Push тохиргоо эсвэл мэдэгдлийн зөвшөөрөл шаардлагатай.','需要配置推送服务或通知权限。'))}
}
async function unsubscribePush(silent=false){
 if(!('serviceWorker'in navigator)||!('PushManager'in window))return
 const reg=await navigator.serviceWorker.getRegistration(),sub=await reg?.pushManager.getSubscription();if(!sub)return
 if(navigator.onLine)try{await rpc('hse_remove_push',{address:sub.endpoint})}catch{}
 await sub.unsubscribe()
}

if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.type==='kanda-alert'&&me&&project())loadWorkspace(project(),true)})
