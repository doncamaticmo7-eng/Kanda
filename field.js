const presets=[
['Хамгаалалтын бүс хэрэглээгүй','未系安全带',1],['Хамгаалалтын малгайгүй','未戴安全帽',0],['Цахилгааны утасны судал ил гарсан','电线芯裸露',4],['Хамгаалалтын хашлага дутуу','防护栏杆缺失',1],['Лифтний хонгилын хаалт дутуу','电梯井口防护缺失',6],['Өндрөөс эд зүйл шидсэн','高处抛物',1],['Шат, вандангийн тавцан дутуу','脚手架铺板不全',2],['Өргөх бүсийг тусгаарлаагүй','吊装区域未隔离',3],['Гал унтраагуур байхгүй','未配备灭火器',5]]
function issueFields(){return '<label>'+L('Түгээмэл зөрчил','常见隐患')+'<select name=preset onchange="pickIssue(this)"><option value="">'+L('Өөрөө бичих','手动填写')+'</option>'+presets.map(([a,b],i)=>'<option data-raw value="'+i+'">'+L(a,b)+'</option>').join('')+'</select></label>'+select(L('Ноцтой байдал','严重程度'),'severity',[L('Ердийн','普通'),L('Ноцтой','严重')])}
function pickIssue(el){let a=presets[el.value];el.form.elements.body.required=!a;if(a)el.form.elements.kind.selectedIndex=a[2]}
function issueLabel(l){let a=presets[l.preset];return [l.critical?L('Ноцтой','严重'):'',a?L(a[0],a[1]):''].filter(Boolean).join(' · ')}
function signatureBox(t){return '<fieldset><legend>'+L(t===1?'Шаардлага хүлээн авсан':'Зааварчилгаа авсан',t===1?'整改要求签收':'交底签收')+'</legend><small>'+L('Гарын үсэг · Заавал биш','签名 · 选填')+'</small><div id=signers></div>'+btn(L('＋ Гарын үсэг','＋ 添加签名'),'addSigner()','wide')+'</fieldset>'}
function addSigner(){
 let row=document.createElement('div');row.className='signer';row.innerHTML='<input placeholder="'+L('Овог нэр','姓名')+'"><canvas width=720 height=260></canvas><div class=row>'+btn(L('Цэвэрлэх','重写'),'this.parentNode.parentNode.resetInk()')+btn(L('Хасах','移除'),'this.parentNode.parentNode.remove()')+'</div>'
 $('signers').append(row)
 let c=row.querySelector('canvas'),x=c.getContext('2d'),active=false
 row.resetInk=()=>{x.fillStyle='white';x.fillRect(0,0,720,260);row.ink=false};row.resetInk()
 x.lineWidth=4;x.strokeStyle='#10335b';x.lineCap='round'
 function point(e){let r=c.getBoundingClientRect();return [(e.clientX-r.left)*720/r.width,(e.clientY-r.top)*260/r.height]}
 c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);active=true;x.beginPath();x.moveTo(...point(e))}
 c.onpointermove=e=>{if(active){x.lineTo(...point(e));x.stroke();row.ink=true}}
 c.onpointerup=c.onpointercancel=()=>active=false
}
function stamp(){return new Date(Date.now()+28800000).toISOString().slice(0,19).replace('T',' ')+' UTC+8'}
function imageFrom(src){return new Promise((ok,no)=>{let im=new Image();im.onload=()=>ok(im);im.onerror=no;im.src=src})}
async function compress(file,title,when){
 if(!file?.size)return ''
 let url=URL.createObjectURL(file)
 try{
 let im=await imageFrom(url),c=document.createElement('canvas'),x=c.getContext('2d')
 for(let limit of [1600,1280,1024,800,640]){
 let scale=Math.min(1,limit/Math.max(im.width,im.height));c.width=Math.max(1,Math.round(im.width*scale));c.height=Math.max(1,Math.round(im.height*scale));x.drawImage(im,0,0,c.width,c.height)
 if(title){let h=Math.min(c.width/15,c.height/8);x.fillStyle='#031631db';x.fillRect(0,c.height-h*2,c.width,2*h);x.fillStyle='white';x.font='bold '+h*.65+'px sans-serif';x.fillText(title,h*.3,c.height-h*1.17,c.width-h*.6);x.font=h*.47+'px sans-serif';x.fillText('Бүртгэсэн / 登记 · '+when,h*.3,c.height-h*.35,c.width-h*.6)}
 for(let q of [.86,.74,.62,.48,.34]){let result=c.toDataURL('image/jpeg',q);if(result.length<400000)return result}
 }
 throw Error()
 }finally{URL.revokeObjectURL(url)}
}
function evidence(l,i){
 return (l.repairs||[]).map(v=>v.pic?'<img class=photo src="'+esc(v.pic)+'">':'').join('')+(l.signs?.length?'<details><summary>'+L('Гарын үсэг','签名')+' · '+l.signs.length+'</summary>'+l.signs.map(v=>'<p>'+raw(v.name)+' · '+esc(v.at)+'</p><img class=photo src="'+esc(v.image)+'">').join('')+'</details>':'')+(l.type===types[1]?btn(L('Зураг хуваалцах · WeChat','分享图片 · 微信'),'shareCard('+i+')','wide'):'')
}
const today=()=>stamp().slice(0,10)
function dailyButton(){return '<div class=row>'+btn(L('Өдрийн тайлан хуваалцах','分享日报'),'shareCard(-1)','wide')+'</div>'}
async function shareCard(i){
 const p=project(),l=p.logs[i],day=i<0?activeReportDay():null
 let logs=i<0?archivedLogs(p,day):[l]
 if(!logs.length)return alert(L('Энэ өдөр огноотой шинэ бүртгэл алга.','当日没有带日期的新记录。'))
 try{
 const c=document.createElement('canvas'),x=c.getContext('2d');c.width=960
 const lines=[]
 function wrap(s){for(let a of s.split('\n')){let line='';x.font='31px sans-serif';for(let ch of a){if(x.measureText(line+ch).width>850){lines.push(line);line=''}line+=ch}lines.push(line)}}
 let title=l?L('Зөрчил','隐患'):L('Өдрийн тайлан','日报')
 wrap(p.name+'  /  '+(l?l.block:day))
 if(l){wrap(l.date+' · '+l.name);wrap(bodyText(l));wrap(l.fixed||L('Нээлттэй','待整改'));if(l.reason)wrap(l.reason)}
 else{
 wrap(L('Нийт бүртгэл','总记录')+' · '+logs.length)
 for(let type of types){let n=logs.filter(x=>x.type===type).length;if(n)wrap(trans(type)+'  ·  '+n)}
 wrap(L('Нээлттэй зөрчил','待整改隐患')+' · '+logs.filter(x=>x.type===types[1]&&(!x.fixed||x.reason)).length)
 for(let a of logs.filter(x=>x.critical))wrap(a.block+' · '+(issueLabel(a))+' '+(a.note||''))
 }
 let photos=l?[l.pic,l.repairs?.at(-1)?.pic].map((src,n)=>({src,n})).filter(v=>v.src):[]
 if(lines.length>140)throw Error()
 c.height=260+lines.length*48+photos.length*600
 x.fillStyle='white';x.fillRect(0,0,960,c.height);x.fillStyle='#08254a';x.fillRect(0,0,960,150);x.fillStyle='white';x.font='bold 30px sans-serif';x.fillText('КАНДА ХХК  /  HSE',46,54);x.font='bold 48px sans-serif';x.fillText(title,46,118)
 x.fillStyle='#112f51';x.font='31px sans-serif';let y=210
 for(let line of lines){x.fillText(line,48,y,864);y+=48}
 for(let {src,n} of photos){let im=await imageFrom(src),k=Math.min(860/im.width,540/im.height);x.fillText(n?L('Арилгасан','整改后'):L('Илэрсэн','整改前'),48,y);x.drawImage(im,48,y+12,k*im.width,k*im.height);y+=600}
 let blob=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.86));if(!blob)throw Error()
 let file=new File([blob],'Kanda-'+(day||today())+'.jpg',{type:'image/jpeg'}),url=URL.createObjectURL(blob)
 dlg.innerHTML='<div class=row><h3>'+title+'</h3>'+btn('✕','dlg.close()','push')+'</div><img class=photo src="'+url+'"><button type=button class="wide primary" id=sendCard>WeChat · '+L('Хуваалцах','分享')+'</button><p><a download="'+file.name+'" href="'+url+'">'+L('Зураг татах','保存图片')+'</a></p><small>'+L('Хуваалцах цэснээс WeChat болон группээ сонгоно уу.','请在分享菜单中选择微信和群聊。')+'</small>'
 $('sendCard').hidden=!navigator.canShare?.({files:[file]})
 $('sendCard').onclick=async()=>{try{await navigator.share({files:[file]})}catch(e){if(e.name!=='AbortError')alert(L('Зургаа татаж хуваалцана уу.','请保存图片后分享。'))}}
 dlg.addEventListener('close',()=>URL.revokeObjectURL(url),{once:true});dlg.showModal()
 }catch{alert(L('Зураг бэлтгэж чадсангүй. CSV тайланг ашиглана уу.','生成图片失败，请使用 CSV。'))}
}
function acknowledge(i){
 if(!allowed(1))return
 let l=project().logs[i]
 if(l?.type!==types[1]||l.fixed)return
 form(L('Шаардлага хүлээн авах','签收整改要求'),'<p class=note>'+raw(bodyText(l))+'</p>'+signatureBox(1),async()=>{
 let signs=collectSigns()
 if(!signs?.length)return alert(L('Нэр, гарын үсэг шаардлагатай','请填写姓名并签字'))
 if(allowed(1)&&project().logs[i]===l)await save(()=>{l.signs=[...(l.signs||[]),...signs]})
 })
 addSigner()
}
function collectSigns(){
 let signs=[]
 for(const row of dlg.querySelectorAll('.signer')){
 let name=row.querySelector('input').value.trim()
 if(!name||!row.ink)return null
 signs.push({name,image:row.querySelector('canvas').toDataURL(),at:stamp()})
 }
 return signs
}
function inspectionPhotoPicker(){
 return '<fieldset class=inspection-picker><legend>'+L('Үзлэгийн зураг','检查照片')+'</legend><p class=muted>'+L('Олон зураг сонгох эсвэл дахин нэмж оруулна.','可一次选择多张图片，也可继续添加。')+'</p><label class=photo-add>'+L('＋ Зураг нэмэх','＋ 添加照片')+'<input type=file accept="image/*" multiple id=inspectionFiles aria-label="'+L('Зураг нэмэх','添加照片')+'"></label><p class=muted id=inspectionPhotoCount role=status></p><div id=inspectionPhotoGrid class=inspection-grid></div></fieldset>'
}
function setupInspectionPicker(f){
 const input=f.querySelector('#inspectionFiles'),grid=f.querySelector('#inspectionPhotoGrid'),count=f.querySelector('#inspectionPhotoCount'),submit=f.querySelector('button.primary')
 const state={pics:[],busy:false};f.inspectionPhotos=state
 function render(){
 count.textContent=state.busy?L('Зураг боловсруулж байна…','正在处理照片…'):state.pics.length+' '+L('зураг сонгосон','张已选择')
 grid.replaceChildren()
 state.pics.forEach((pic,i)=>{
 const el=document.createElement('div'),im=document.createElement('img'),remove=document.createElement('button')
 el.className='inspection-thumb';im.src=pic;im.alt=L('Үзлэгийн зураг','检查照片')+' '+(i+1)
 remove.type='button';remove.textContent='×';remove.setAttribute('aria-label',L('Зураг хасах','删除照片')+' '+(i+1))
 remove.disabled=state.busy;remove.onclick=()=>{state.pics.splice(i,1);render()}
 el.append(im,remove);grid.append(el)
 })
 }
 input.onchange=async()=>{
 if(state.busy)return
 const selected=Array.from(input.files||[]);input.value=''
 if(!selected.length)return
 state.busy=true;input.disabled=true;submit.disabled=true;render()
 let failed=0
 try{
 for(const file of selected){
 if(!f.isConnected||!dlg.open)break
 try{const pic=await compress(file,'',stamp());if(pic)state.pics.push(pic);else failed++}catch{failed++}
 }
 }finally{state.busy=false;input.disabled=false;submit.disabled=false;if(f.isConnected&&dlg.open){render();if(failed)alert(failed+' '+L('зураг уншиж чадсангүй. Бусад зураг хадгалагдсан.','张图片读取失败，其余照片已保留。'))}}
 }
 render()
}
function recordPhotos(l){return Array.isArray(l.pics)&&l.pics.length?l.pics:l.pic?[l.pic]:[]}
function inspectionPhotoGallery(l){
 const photos=recordPhotos(l)
 if(!photos.length)return ''
 return '<div class=record-photo-grid>'+photos.map((pic,i)=>'<img loading="lazy" class=photo src="'+esc(pic)+'" alt="'+L('Үзлэгийн зураг','检查照片')+' '+(i+1)+'">').join('')+'</div>'+(photos.length>1?'<small>'+photos.length+' '+L('зураг','张照片')+'</small>':'')
}
