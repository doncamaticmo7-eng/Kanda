(()=>{
const bar=document.getElementById('installBar'),button=document.getElementById('installBtn'),state=document.getElementById('offlineState'),guide=document.getElementById('guide')
const standalone=matchMedia('(display-mode: standalone)'),ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
let promptEvent,installed=false,ready=0
const runningInstalled=()=>installed||standalone.matches||navigator.standalone===true
window.isKandaInstalled=runningInstalled
function update(){
 button.hidden=runningInstalled()
 bar.hidden=Boolean(me)||button.hidden&&ready===1&&navigator.onLine
 button.textContent='↓  '+L('Апп суулгах','安装应用')
 state.textContent=!navigator.onLine?L('Интернэтгүй','离线'):ready===1?L('Офлайн ашиглахад бэлэн','离线可用'):ready===0?L('Бэлтгэж байна…','准备中…'):L('Офлайн горим бэлэн биш','离线模式尚未就绪')
}
function instructions(){
 let apple='<h3>iPhone · Safari</h3><ol><li>'+L('Холбоосыг Safari дээр нээнэ.','在 Safari 中打开链接。')+'</li><li>'+L('Хуваалцах → Add to Home Screen сонгоно.','选择分享 → 添加到主屏幕。')+'</li><li>'+L('Open as Web App сонголт байвал асаагаад Add дарна.','如有“作为网页 App 打开”选项，请开启并点击“添加”。')+'</li></ol>'
 let android='<h3>Android · Chrome</h3><ol><li>'+L('Холбоосыг Chrome дээр нээнэ.','在 Chrome 中打开链接。')+'</li><li>'+L('⋮ → Add to Home screen → Install сонгоно.','点击 ⋮ → 添加到主屏幕 → 安装。')+'</li></ol>'
 guide.innerHTML='<div class=row><img class=setup-icon src=icon-180.png alt="КАНДА"><h2>ХАБЭА Хяналтын Систем</h2><button class=push aria-label="Close">✕</button></div><p>'+L('Нүүр дэлгэцэд суулгаад дүрс дээр дарж нээнэ.','添加到主屏幕后，点击图标启动应用。')+'</p>'+(ios?apple+android:android+apple)+'<p class=muted>'+L('Суулгасны дараа аппыг интернэттэй үед нээнэ үү. Хөтөч дээрх бүртгэл апп руу автоматаар шилжихгүй байж болно.','安装后请联网打开一次。浏览器中的数据可能不会自动转移。')+'</p>'
 guide.querySelector('button').onclick=()=>guide.close()
 guide.showModal()
}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e;update()})
window.addEventListener('appinstalled',()=>{installed=true;update()})
window.showAppInstall=async()=>{
 if(runningInstalled())return
 if(typeof dlg!=='undefined'&&dlg.open)dlg.close()
 if(!promptEvent)return instructions()
 let e=promptEvent;promptEvent=null
 try{await e.prompt();let choice=await e.userChoice;if(choice?.outcome==='accepted'){installed=true;update()}}catch{instructions()}
}
button.onclick=()=>window.showAppInstall()
window.addEventListener("accountchange",update)
new MutationObserver(update).observe(document.documentElement,{attributes:true,attributeFilter:['lang']})
for(let event of ['online','offline'])window.addEventListener(event,update)
standalone.addEventListener?.('change',update)
update()
async function prepare(){
 try{
 const reg=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
 if(!reg.active)await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(reject,18000))])
 const matching=(await caches.keys()).filter(k=>k.startsWith('kanda-hse-shell-'+encodeURIComponent(new URL('./',location.href).pathname)+'-'))
 ready=-1
 for(const key of matching){const cache=await caches.open(key);if(await cache.match(new URL('./',location.href).href)&&await cache.match(new URL('./access.js',location.href).href)){ready=1;break}}

 }catch{ready=-1}
 update()
}
prepare()
})()
