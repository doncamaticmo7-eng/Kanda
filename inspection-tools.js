// Inspection actions and downloadable card, with an admin-only reversible archive.
function inspectionActions(l,i){
 if(l.type!==types[0]||!me||senior())return ''
 return '<div class="row inspection-actions">'+btn(L('↓ Үзлэг татах (PNG)','↓ 下载检查 (PNG)'),'downloadInspection('+i+')','wide')+(admin?btn(L('Устгах','移除'),'removeInspection('+i+')','danger wide'):'')+'</div>'
}
function inspectionReady(){
 if(!admin)return false
 if(!navigator.onLine||syncing||writing||queue.length){
  alert(L('Интернэттэй холбогдож бүртгэлээ синк хийсний дараа оролдоно уу.','请联网并完成同步后重试。'));return false
 }
 return true
}
async function removeInspection(i){
 const p=project(),l=p?.logs[i]
 if(!inspectionReady()||!l||l.type!==types[0]||!l.uid||!Number.isInteger(l._version))return
 const reason=prompt(L('Үзлэгийг идэвхтэй жагсаалтаас устгах шалтгаан. Дараа нь архивын хэсгээс сэргээж болно.','请输入移除原因。之后可从归档恢复。'))?.trim()
 if(!reason)return
 if(reason.length>1000)return alert(L('Шалтгаан 1000 тэмдэгтээс ихгүй байна.','原因不超过 1000 字。'))
 if(!confirm(L('Энэ үзлэгийг устгасан жагсаалт руу шилжүүлэх үү?','确认归档此检查？')))return
 if(!inspectionReady())return
 writing=true
 try{
  await rpc('hse_archive_inspection',{target:l.uid,expected:l._version,reason})
  p.logs=p.logs.filter(x=>x.uid!==l.uid)
  await writeState()
 }catch(e){alert(L('Үзлэг устгах боломжгүй. Серверийн синк болон SQL шинэчлэлтийг шалгана уу.','无法归档，请检查同步及 SQL 更新。'))}
 finally{writing=false;draw();syncNow(true)}
}
let removedInspections=[]
async function inspectionArchive(){
 if(!admin||!project())return
 if(!navigator.onLine)return alert(L('Архив харахад интернэт шаардлагатай.','查看归档需要联网。'))
 const pid=project()._id
 dlg.innerHTML='<div class=row><h3>'+L('Устгасан үзлэг','已归档检查')+'</h3>'+btn('✕','dlg.close()','push')+'</div><p>'+L('Ачаалж байна…','加载中…')+'</p>'
 if(!dlg.open)dlg.showModal()
 try{
  removedInspections=await rpc('hse_archived_inspections',{pid})
  if(!admin||!dlg.open||project()?._id!==pid)return
  dlg.innerHTML='<div class=row><h3>'+L('Устгасан үзлэг','已归档检查')+'</h3>'+btn('✕','dlg.close()','push')+'</div><p class=muted>'+L('Архивын бүртгэлээс сэргээхэд бүх зураг, баталгаажуулалт хэвээр үлдэнэ.','恢复后原照片与审批记录仍保留。')+'</p>'+
   (removedInspections.map((r,i)=>'<div class=card><b>'+raw(r.block)+'</b><p>'+raw(r.date)+' · '+raw(r.name)+'</p><small>'+L('Устгасан','归档人')+': '+raw(r.archive_name)+' · '+raw(r.archived_at)+'</small><p>'+raw(r.reason)+'</p>'+btn(L('Сэргээх','恢复'),'restoreInspection('+i+')','primary wide')+'</div>').join('')||'<p>'+L('Устгасан үзлэг байхгүй.','暂无归档检查。')+'</p>')
 }catch{if(dlg.open)dlg.innerHTML='<p>'+L('Архивыг уншиж чадсангүй.','无法读取归档。')+'</p>'+btn('✕','dlg.close()','wide')}
}
async function restoreInspection(i){
 const r=removedInspections[i]
 if(!r||!inspectionReady()||!confirm(L('Энэ үзлэгийг сэргээх үү?','确认恢复？')))return
 writing=true
 try{await rpc('hse_restore_inspection',{target:r.id,expected:r.rev});dlg.close()}
 catch{alert(L('Сэргээж чадсангүй. Дахин синк хийнэ үү.','恢复失败，请重新同步。'))}
 finally{writing=false}
 if(!dlg.open)await syncNow(true)
}
// Rebuild the same card layout in a single image; all photos are preserved.
function wrappedLines(ctx,value,max){
 const lines=[]
 for(const paragraph of String(value??'').split('\n')){
  let line=''
  for(const word of paragraph.split(/(\s+)/)){
   if(!word)continue
   if(line&&ctx.measureText(line+word).width>max){lines.push(line.trimEnd());line=''}
   if(ctx.measureText(word).width>max){
    for(const c of word){if(line&&ctx.measureText(line+c).width>max){lines.push(line);line=''}line+=c}
   }else line+=word
  }
  lines.push(line.trimEnd())
 }
 return lines
}
function safePhoto(src){return typeof src==='string'&&/^data:image\/(jpeg|png);base64,/.test(src)}
async function renderInspectionCard(p,l){
 const c=document.createElement('canvas'),x=c.getContext('2d')
 const W=1200,M=40,inner=W-M*2-40, left=M+20
 const photos=await Promise.all(recordPhotos(l).map(async src=>{try{return safePhoto(src)?await imageFrom(src):null}catch{return null}}))
 const caption=trans(l.type)+' · '+l.block
 const state=trans(l.status||'Хүлээгдэж байна')
 const title=wrappedLinesWithFont('bold 35px system-ui, sans-serif',caption)
 function wrappedLinesWithFont(font,value){x.font=font;return wrappedLines(x,value,inner-16)}
 const meta=wrappedLinesWithFont('22px system-ui, sans-serif',String(l.date||'')+' · '+String(l.name||''))
 const approval=reviewState(l)?wrappedLinesWithFont('bold 24px system-ui, sans-serif',(l.status==='Баталсан'?L('Баталсан: ','批准人：'):L('Буцаасан: ','退回人：'))+(l.reviewedBy||L('Нэр бүртгэгдээгүй','未记录姓名'))):[]
 const time=approval.length?wrappedLinesWithFont('21px system-ui, sans-serif',l.reviewedAt||''):[]
 const body=wrappedLinesWithFont('26px system-ui, sans-serif',bodyText(l))
 const reason=l.reason?wrappedLinesWithFont('24px system-ui, sans-serif',L('Шалтгаан: ','原因：')+l.reason):[]
 const cols=photos.length===1?1:2,gap=12,photoW=(inner-(cols-1)*gap)/cols
 let rows=[]
 for(let i=0;i<photos.length;i+=cols){
  const items=photos.slice(i,i+cols),h=Math.max(190,...items.map(im=>im?Math.min(620,photoW*im.height/im.width):190))
  rows.push({items,h})
 }
 const base=100+title.length*43+meta.length*30+(approval.length?42+approval.length*32+time.length*28+(l.pending?30:0):0)+body.length*38+reason.length*35+100
 const rawH=base+rows.reduce((n,r)=>n+r.h+gap,0)
 const scale=Math.min(1,9000/rawH,Math.sqrt(10000000/(W*rawH)))
 c.width=Math.max(1,Math.floor(W*scale));c.height=Math.max(1,Math.ceil(rawH*scale))
 x.scale(scale,scale)
 x.fillStyle='#eef3f9';x.fillRect(0,0,W,rawH)
 x.fillStyle='#ffffff';roundRect(x,M,20,W-M*2,rawH-40,20);x.fill()
 x.strokeStyle='#dce5ef';x.lineWidth=1.5;roundRect(x,M,20,W-M*2,rawH-40,20);x.stroke()
 let y=48
 const pill=l.status==='Баталсан'?['#e4f4eb','#13643d']:l.status==='Буцаасан'?['#fce8ec','#aa2946']:['#fff2d9','#8d5c14']
 x.font='bold 23px system-ui, sans-serif';let pillW=Math.min(inner,x.measureText(state).width+26);x.fillStyle=pill[0];roundRect(x,left,y,pillW,37,9);x.fill();x.fillStyle=pill[1];x.fillText(state,left+13,y+26);y+=60
 function write(lines,font,color,step,dx=0){x.font=font;x.fillStyle=color;for(const line of lines){x.fillText(line,left+dx,y);y+=step}}
 y+=12;write(title,'bold 35px system-ui, sans-serif','#122849',43)
 write(meta,'22px system-ui, sans-serif','#576d89',30)
 if(approval.length){
  const h=42+approval.length*32+time.length*28+(l.pending?30:0)
  x.fillStyle='#edf6f2';roundRect(x,left,y,inner,h,12);x.fill();x.strokeStyle='#cbe5da';x.stroke()
  y+=28;write(approval,'bold 24px system-ui, sans-serif','#1a5b47',32,13)
  write(time,'21px system-ui, sans-serif','#4a6b65',28,13)
  if(l.pending)write([L('Серверийн баталгаажуулалт хүлээгдэж байна','等待服务器确认')],'21px system-ui, sans-serif','#4a6b65',30,13)
  y+=24
 }
 y+=24;write(body,'26px system-ui, sans-serif','#122849',38)
 if(reason.length)write(reason,'24px system-ui, sans-serif','#ad3246',35)
 y+=8
 for(const row of rows){
  row.items.forEach((im,i)=>{
   const px=left+i*(photoW+gap)
   x.fillStyle='#eef3f9';roundRect(x,px,y,photoW,row.h,11);x.fill()
   if(im){const ratio=Math.min(photoW/im.width,row.h/im.height),w=im.width*ratio,h=im.height*ratio
    x.save();roundRect(x,px,y,photoW,row.h,11);x.clip();x.drawImage(im,px+(photoW-w)/2,y+(row.h-h)/2,w,h);x.restore()
   }else{x.fillStyle='#576d89';x.font='22px system-ui, sans-serif';x.fillText(L('Зураг уншигдсангүй','图片无法读取'),px+15,y+40)}
  });y+=row.h+gap
 }
 return new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('PNG')),'image/png'))
}
function roundRect(x,a,b,w,h,r){r=Math.min(r,w/2,h/2);x.beginPath();x.moveTo(a+r,b);x.arcTo(a+w,b,a+w,b+h,r);x.arcTo(a+w,b+h,a,b+h,r);x.arcTo(a,b+h,a,b,r);x.arcTo(a,b,a+w,b,r);x.closePath()}
async function downloadInspection(i){
 const p=project(),l=p?.logs[i],actor=me
 if(!actor||senior()||!l||l.type!==types[0])return
 dlg.innerHTML='<div class=row><h3>'+L('Үзлэг татах','下载检查')+'</h3>'+btn('✕','dlg.close()','push')+'</div><p>'+L('Зураг бэлтгэж байна…','正在生成图片…')+'</p>'
 if(!dlg.open)dlg.showModal()
 try{
  const blob=await renderInspectionCard(p,l)
  if(!dlg.open||me!==actor||project()!==p)return
  const filename='Kanda-HSE-Inspection-'+(reportDayOf(l)||today())+'-'+String(l.block||'').replace(/[^\w.\-]/g,'_')+'.png'
  const url=URL.createObjectURL(blob),file=new File([blob],filename,{type:'image/png'})
  dlg.innerHTML='<div class=row><h3>'+L('Үзлэг татах','下载检查')+'</h3>'+btn('✕','dlg.close()','push')+'</div><img class=photo src="'+url+'" alt="'+L('Үзлэгийн карт','检查卡片')+'"><p><a class="inspection-download-link" href="'+url+'" download="'+esc(filename)+'">'+L('↓ PNG зураг татах','↓ 下载 PNG')+'</a></p><button id=shareInspection class="primary wide">'+L('Хуваалцах / Files-д хадгалах','分享 / 保存到文件')+'</button>'
  $('shareInspection').hidden=!navigator.canShare?.({files:[file]})
  $('shareInspection').onclick=async()=>{try{await navigator.share({files:[file]})}catch(e){if(e.name!=='AbortError')alert(L('PNG татах холбоосыг ашиглана уу.','请使用 PNG 下载链接。'))}}
  dlg.addEventListener('close',()=>URL.revokeObjectURL(url),{once:true})
 }catch{if(dlg.open)dlg.innerHTML='<p>'+L('Үзлэгийн зураг үүсгэж чадсангүй.','无法生成检查图片。')+'</p>'+btn('✕','dlg.close()','wide')}
}
