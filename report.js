// Generate an editable DOCX using the original supplied Word template.
const rEnc=new TextEncoder(),rDec=new TextDecoder()
const rB64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const rXml=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;').replace(/\r?\n/g,'</w:t><w:br/><w:t xml:space="preserve">')
const rFill=(s,values)=>s.replace(/@@(\w+)@@/g,(m,k)=>Object.hasOwn(values,k)?rXml(values[k]):m)
const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=(i&1)?(i>>>1)^0xedb88320:i>>>1;return i>>>0})
function zipDocx(files){
 const local=[],central=[];let off=0,cs=0
 for(const [name,raw] of Object.entries(files)){
 const n=rEnc.encode(name),b=typeof raw==='string'?rEnc.encode(raw):raw
 let crc=0xffffffff;for(let x of b)crc=(crc>>>8)^crcTable[(crc^x)&255];crc=(crc^0xffffffff)>>>0
 let h=new Uint8Array(30+n.length),v=new DataView(h.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint32(14,crc,true);v.setUint32(18,b.length,true);v.setUint32(22,b.length,true);v.setUint16(26,n.length,true);h.set(n,30)
 let c=new Uint8Array(46+n.length),w=new DataView(c.buffer);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,0x800,true);w.setUint32(16,crc,true);w.setUint32(20,b.length,true);w.setUint32(24,b.length,true);w.setUint16(28,n.length,true);w.setUint32(42,off,true);c.set(n,46)
 local.push(h,b);central.push(c);off+=h.length+b.length;cs+=c.length
 }
 let e=new Uint8Array(22),v=new DataView(e.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,central.length,true);v.setUint16(10,central.length,true);v.setUint32(12,cs,true);v.setUint32(16,off,true)
 return new Blob([...local,...central,e],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'})
}
let archiveSelectedDay=''
function normalizedReportDay(value){
 const m=String(value||'').match(/(\d{4})[.\/-](\d{1,2})[.\/-](\d{1,2})(?:\D|$)/)
 if(!m)return ''
 const d=m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0')
 try{return new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d?d:''}catch{return ''}
}
function reportDayOf(l){return normalizedReportDay(l.day)||normalizedReportDay(l.date)||''}
function activeReportDay(){return archiveSelectedDay||today()}
function matchesArchive(value,day=activeReportDay()){return day==='undated'?!value:value===day}
function archivedLogs(p,day=activeReportDay()){return p.logs.filter(l=>matchesArchive(reportDayOf(l),day))}
function archivedAttachments(p,day=activeReportDay()){return reportAttachments(p).filter(a=>matchesArchive(reportDayOf(a),day))}
function archiveDates(p){
 const days=new Set([today(),...p.logs.map(reportDayOf),...reportAttachments(p).map(reportDayOf)])
 return [...days].filter(Boolean).sort().reverse().concat(days.has('')?['undated']:[])
}
function selectArchiveDay(day){
 if(!me||senior()||page!==3)return
 if(day!=='undated'&&!normalizedReportDay(day))return
 archiveSelectedDay=day;draw()
}
function archiveDateLabel(d){return d==='undated'?L('Огноогүй бүртгэл','无日期记录'):d===today()?d+' · '+L('Өнөөдөр','今天'):d}
function archivePicker(p){
 const day=activeReportDay(),days=archiveDates(p)
 if(!days.includes(day))days.push(day)
 return '<section class="card archive-picker"><div class=row><h3>'+L('Өдрийн архив','按日归档')+'</h3>'+btn(L('Өнөөдөр','今天'),"selectArchiveDay(today())")+'</div><label>'+L('Огноо сонгох','选择日期')+'<input type=date id=reportDay value="'+(day==='undated'?'':esc(day))+'" onchange="selectArchiveDay(this.value)"></label><label>'+L('Бүртгэлтэй өдрүүд','有记录的日期')+'<select id=archiveDays onchange="selectArchiveDay(this.value)">'+days.map(d=>'<option value="'+esc(d)+'" '+(d===day?'selected':'')+' data-raw>'+esc(archiveDateLabel(d))+' · '+(archivedLogs(p,d).length+archivedAttachments(p,d).length)+' '+L('бүртгэл','条记录')+'</option>').join('')+'</select></label></section>'
}
function reportInput(label,key,value='',kind='text'){return '<label>'+esc(label)+'<input name="'+key+'" type="'+kind+'" value="'+esc(value)+'" '+(kind==='number'?'min="0" step="any"':'')+'></label>'}
const ptwNames=['Өндрийн ажил / Шат тавцан','Галын болон гагнуурын ажил','Өргөх механизм / Краны ажил','Арматур, хэв хашмал, цутгалт','Цахилгаан ба хязгаарлагдмал орчин','Газар шороо, ухмалын ажил']
const incNames=['FAT','LTI','RWC / MTC','FAC','Near Miss','Property/Env']
function countSigns(a){return new Set(a.flatMap(l=>(l.signs||[]).map(s=>s.name.trim())).filter(Boolean)).size}
function reportIssue(l){let preset=presets[l.preset];return [preset?.[0],l.note||(!preset?l.body:'')].filter(Boolean).join(' · ')}
function mayReviewReport(){return me?.role===0&&admin===true}
function createDailyReport(){
 if(!me||senior()||!project()||activeReportDay()==='undated')return
 const p=project(),day=activeReportDay(),logs=archivedLogs(p,day),vio=p.logs.filter(l=>l.type===types[1]&&(reportDayOf(l)===day||l.repairs?.some(r=>String(r.at).slice(0,10)===day))),tbt=logs.filter(l=>l.type===types[2]&&l.kind==='Өдөр тутмын'),ind=logs.filter(l=>l.type===types[2]&&l.kind==='Анхан шатны'),train=logs.filter(l=>l.type===types[4]||l.type===types[2]&&l.kind==='Давтан'),inc=logs.filter(l=>l.type===types[7])
 const tbtCount=countSigns(tbt),inCount=countSigns(ind),trainCount=countSigns(train)
 let html='<p class=muted>'+L('Таны Word загвар · HSE-FRM-001 / 001A. Бүртгэлээс авсан утгыг шалгаж, хоосон талбарыг нөхнө үү. Зөрчлийн төлөв нь тайлан гаргах үеийн төлөв.','Word 模板 · HSE-FRM-001 / 001A。请核对自动填充内容，补充空白字段。隐患状态为导出时状态。')+'</p><p>'+esc(day)+' · '+esc(p.name)+' · '+logs.length+' '+L('бүртгэл','条记录')+' · '+vio.length+' '+L('зөрчил','项隐患')+'</p>'
 html+='<h3>1. '+L('Ерөнхий мэдээлэл, хүн-цаг','基本信息与工时')+'</h3>'+reportInput('Байгууллага / Төслийн нэр','project','КАНДА ХХК / '+p.name)+reportInput('Талбайн байршил / Объект','location',p.blocks)+reportInput('Цаг агаар','weather')+reportInput('Ажлын цагийн хуваарь','hours','')+reportInput('Ерөнхий гүйцэтгэгчийн ажилчид','main','','number')+reportInput('Туслан гүйцэтгэгчийн ажилчид','subs','','number')+reportInput('Өдрийн нийт хүн-цаг (Man-Hours)','manhours','','number')
 html+='<h3>2. '+L('Өндөр эрсдэлтэй ажил / PTW','高风险作业 / PTW')+'</h3>'+ptwNames.map((n,i)=>'<details><summary>'+esc(n)+'</summary>'+['block','contractor','permit','state'].map((key,j)=>reportInput(['Байршил','Гүйцэтгэгч','PTW №','Хяналтын төлөв'][j],'ptw'+(i+1)+'_'+key)).join('')+'</details>').join('')
 html+='<h3>3. '+L('Зааварчилгаа ба сургалт','安全交底与培训')+'</h3>'+reportInput('Өглөөний ярианы сэдэв','tbt',[...new Set(tbt.map(l=>l.reportSubject||l.subject||l.body).filter(Boolean))].join(' / '))+reportInput('Оролцсон ажилчид (тоо)','tbtcount',tbtCount||'','number')+reportInput('Анхан шатны зааварчилгаа (хүн)','induction',inCount||'','number')+reportInput('Давтан / Сэдэвчилсэн сургалт (хүн)','training',trainCount||'','number')
 html+='<h3>4. '+L('Осол, ослын дөхөлт','事故与未遂事件')+'</h3><small>'+L('Баталгаажсан тоог оруулна. Хоосон утгыг 0 гэж үзэхгүй.','请输入核实数量，空白不视为零。')+'</small>'+incNames.map((c,i)=>'<details '+(i>=4?'open':'')+'><summary>'+c+'</summary>'+reportInput('Тоо','inc'+(i+1),i===4?(inc.filter(l=>l.kind==='Осолд дөхсөн').length||''):i===5?(inc.filter(l=>l.kind==='Эд хөрөнгийн хохирол').length||''):'','number')+reportInput('Тайлбар / Авсан арга хэмжээ','incnote'+(i+1),i>=4?inc.filter(l=>l.kind===(i===4?'Осолд дөхсөн':'Эд хөрөнгийн хохирол')).map(l=>l.body).join(' / '):'')+'</details>').join('')
 html+='<h3>5. '+L('Зөрчил ба арилгалт','隐患与整改')+'</h3><p>'+vio.length+' '+L('зөрчил, өмнө/дараах зураг автоматаар хавсарна.','项隐患，自动附整改前后照片。')+'</p><h3>6. '+L('ХХХ, эмх цэгц, маргаашийн ажил','防护用品、现场整理与明日计划')+'</h3>'+reportInput('ХХХ-ийн үнэлгээ / тайлбар','ppe')+reportInput('Талбайн эмх цэгц','housekeeping')+reportInput('Маргаашийн өндөр эрсдэлтэй ажил','tomorrow')+reportInput('Тайлан гаргасан','prepared',me.name)+ (mayReviewReport()?'<label>'+L('Танилцсан (Админ)','审阅人（管理员）')+'<input name=reviewed readonly value="'+esc(adminNameReady()?me.name:'')+'"></label>'+(!adminNameReady()?'<small>'+L('Профайлдаа нэрээ бүртгүүлнэ үү.','请在个人资料中填写姓名。')+'</small>':''):'')
 dlg.innerHTML='<form id=wordReport><div class=row><h3>'+L('Өдөр тутмын Word тайлан','每日 Word 报告')+'</h3>'+btn('✕','dlg.close()','push')+'</div>'+html+'<button class="primary wide">'+L('Word тайлан татах (.docx)','下载 Word 报告 (.docx)')+'</button></form>'
 dlg.querySelector('form').onsubmit=async e=>{
 e.preventDefault();const b=e.target.querySelector('button.primary');b.disabled=true
 try{let f=Object.fromEntries(new FormData(e.target));if(!mayReviewReport())delete f.reviewed;let file=await buildDailyDocx(f,day,vio,logs.filter(l=>l.type===types[0]))
 let url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download='HSE-FRM-001_'+day+'.docx';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)
 }catch(e){console.error(e);alert(L('Word тайлан үүсгэж чадсангүй. Дахин оролдоно уу.','无法生成 Word 报告，请重试。'))}finally{b.disabled=false}
 }
 localize(dlg);dlg.showModal()
}
function reportValues(f,day){
 const v={...f,date:day.replaceAll('-','.')},nonempty=(x)=>x!==''&&x!=null
 if(nonempty(f.main)&&nonempty(f.subs))v.total=Number(f.main)+Number(f.subs);else v.total=''
 if(nonempty(f.tbtcount)){v.tbtcount=f.tbtcount+' хүн'+(v.total>0?' ('+Math.round(f.tbtcount/v.total*1000)/10+'%)':'')}
 for(let k of ['induction','training'])if(nonempty(v[k]))v[k]+=' хүн'
 v.prepared='Тайлан гаргасан: '+(f.prepared||'_________________')+' /Гарын үсэг/'
 v.reviewed='Танилцсан: Админ '+((mayReviewReport()&&adminNameReady()&&me.name)||'_________________')+' /Гарын үсэг/'
 return v
}
async function buildDailyDocx(f,day,issues,inspections=[]){
 let files=Object.fromEntries(Object.entries(HSE_TEMPLATE.files).map(([k,v])=>[k,rB64(v)])),rels=rDec.decode(files['word/_rels/document.xml.rels']),content=rDec.decode(files['[Content_Types].xml']),seq=0
 let v=reportValues(f,day),rows=[],photos=[]
 async function photo(src){
 if(!src||!/^data:image\/(jpeg|png);base64,/.test(src))return rXml('Зураг хавсаргаагүй')
 let id=++seq,ext=src.startsWith('data:image/png')?'png':'jpg',name='hse-report-'+id+'.'+ext
 let im=await imageFrom(src),k=Math.min(3.25*914400/im.width,2.05*914400/im.height),cx=Math.round(im.width*k),cy=Math.round(im.height*k)
 files['word/media/'+name]=rB64(src.split(',')[1]);rels=rels.replace('</Relationships>','<Relationship Id="rHsePhoto'+id+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/'+name+'"/></Relationships>')
 if(!content.includes('Extension="'+ext+'"'))content=content.replace('</Types>','<Default Extension="'+ext+'" ContentType="image/'+(ext==='jpg'?'jpeg':'png')+'"/></Types>')
 return '</w:t><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="'+(7000+id)+'" name="'+name+'"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="'+id+'" name="'+name+'"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rHsePhoto'+id+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing><w:t>'
 }
 for(const [i,l] of issues.entries()){
 const repair=l.repairs?.at(-1),status=l.fixed&&!l.reason&&l.status==='Баталсан'?'Хаагдсан':l.fixed&&!l.reason?'Арилгасан, баталгаажуулалт хүлээгдэж буй':'Нээлттэй',desc=reportIssue(l)
 rows.push(rFill(HSE_TEMPLATE.row,{v_number:i+1,v_description:desc,v_block:l.block,v_risk:l.critical?'Өндөр':l.risk||'Үнэлээгүй',v_owner:l.owner,v_status:status+(reviewState(l)&&l.reviewedBy?' · '+(l.status==='Баталсан'?'Баталсан: ':'Буцаасан: ')+l.reviewedBy:'')}))
 let block=rFill(HSE_TEMPLATE.photo,{photohead:'Зөрчил №'+(i+1)+' | '+l.block+' / '+desc+' | '+status,beforeNote:'Бүртгэсэн: '+l.date+' / '+(l.name||'')+(reviewState(l)&&l.reviewedBy?'\n'+(l.status==='Баталсан'?'Баталсан: ':'Буцаасан: ')+l.reviewedBy+' / '+(l.reviewedAt||''):''),afterNote:repair?'Арилгасан: '+repair.at+' / '+repair.by+(l.fixed?' / '+l.fixed:''):'Арилгасан зураг бүртгэгдээгүй'})
 const beforePhoto=await photo(l.pic),afterPhoto=await photo(repair?.pic)
 block=block.replace('@@before@@',()=>beforePhoto).replace('@@after@@',()=>afterPhoto)
 photos.push(block)
 }
 if(!rows.length)rows.push(rFill(HSE_TEMPLATE.row,{v_number:'—',v_description:'Сонгосон өдөр зөрчлийн бүртгэл байхгүй',v_block:'',v_risk:'',v_owner:'',v_status:'—'}))
 if(!photos.length)photos.push(rFill(HSE_TEMPLATE.photo,{photohead:'Сонгосон өдөр зөрчлийн фото бүртгэл байхгүй',before:'—',after:'—',beforeNote:'—',afterNote:'—'}))
 const inspectionBlocks=[]
 for(const l of inspections){
 const pics=recordPhotos(l)
 for(let i=0;i<pics.length;i+=2){
 let page=rFill(HSE_TEMPLATE.photo.replace('ИЛЭРСЭН ҮЕИЙН ЗУРАГ (ӨМНӨ / BEFORE)','ҮЗЛЭГИЙН ЗУРАГ '+(i+1)).replace('АРИЛГАСАН ҮЕИЙН ЗУРАГ (ДАРАА / AFTER)',pics[i+1]?'ҮЗЛЭГИЙН ЗУРАГ '+(i+2):'—'),{photohead:'Үзлэгийн фото хавсралт | '+l.block+' / '+(l.category||l.type),beforeNote:l.date+' / '+l.name,afterNote:pics[i+1]?l.date+' / '+l.name:'—'})
 const a=await photo(pics[i]),b=pics[i+1]?await photo(pics[i+1]):'—'
 inspectionBlocks.push(page.replace('@@before@@',()=>a).replace('@@after@@',()=>b))
 }}
 photos.push(...inspectionBlocks)
 let xml=rFill(HSE_TEMPLATE.xml,v).replace('@@VIOLATION_ROWS@@',()=>rows.join('')).replace('@@PHOTO_TABLES@@',()=>photos.join('<w:p><w:pPr><w:spacing w:after="80"/></w:pPr></w:p>'))
 xml=xml.replace(/@@\w+@@/g,'')
 files['word/document.xml']=xml;files['word/_rels/document.xml.rels']=rels;files['[Content_Types].xml']=content
 return zipDocx(files)
}
function reportAttachments(p){return Array.isArray(p.attachments)?p.attachments:[]}
function canAttachReport(){return !!me&&!senior()&&!!project()}
function attachmentStatus(a){return a.status==='approved'?L('Баталсан','已批准'):a.status==='returned'?L('Буцаасан','已退回'):L('Хүлээгдэж буй','待审核')}
function attachmentSize(n){return n<1048576?Math.max(1,Math.round(n/1024))+' KB':(n/1048576).toFixed(1)+' MB'}
function attachmentsPanel(p){
 return '<section class="card report-attachments"><h3>'+L('Хавсаргасан тайлан','报告附件')+' · '+archivedAttachments(p).length+'</h3><p class=muted>'+L('Татаж засварласан Word эсвэл PDF тайлангаа энэ хэсэгт хавсаргана.','在此上传下载后编辑的 Word 或 PDF 报告。')+'</p>'+btn(L('＋ Тайлан хавсаргах','＋ 上传报告'),'attachDailyReport()','wide primary')+
 (reportAttachments(p).map((a,i)=>!matchesArchive(reportDayOf(a))?'':'<div class="attachment-item">'+statusTag(a.status,attachmentStatus(a))+'<strong class=attachment-name>'+raw(a.filename)+'</strong><small>'+esc(a.day)+' · '+attachmentSize(a.size)+' · '+raw(a.by)+'</small>'+reviewInfo(a)+(a.note?'<p class=note>'+raw(a.note)+'</p>':'')+(a.reason?'<p class=note>'+L('Буцаасан шалтгаан: ','退回原因：')+raw(a.reason)+'</p>':'')+'<div class=row>'+btn(L('↓ Татах','↓ 下载'),'downloadAttachment('+i+')')+(mayReviewReport()&&a.status!=='approved'?btn(L('Батлах','批准'),'reviewAttachment('+i+',true)','primary'):'')+(mayReviewReport()&&a.status!=='returned'?btn(L('Буцаах','退回'),'reviewAttachment('+i+',false)','danger'):'')+'</div></div>').join('')||'<p class=muted>'+L('Хавсаргасан файл байхгүй.','尚无附件。')+'</p>')+'</section>'
}
async function encodeReportAttachment(file){
 const name=file.name||'',ext=name.split('.').pop().toLowerCase()
 if(!['docx','pdf'].includes(ext)||file.size===0)throw new Error('type')
 // Backup accepts a 50MB encrypted snapshot. Reject individual attachments that alone exceed it.
 if(file.size>5000000)throw new Error('size')
 const b=new Uint8Array(await file.arrayBuffer())
 const valid=ext==='docx'?b[0]===80&&b[1]===75&&b[2]===3&&b[3]===4:b[0]===37&&b[1]===80&&b[2]===68&&b[3]===70&&b[4]===45
 if(!valid)throw new Error('type')
 let chunks=[];for(let i=0;i<b.length;i+=32768)chunks.push(String.fromCharCode(...b.subarray(i,i+32768)))
 return {filename:name,size:b.length,mime:ext==='docx'?'application/vnd.openxmlformats-officedocument.wordprocessingml.document':'application/pdf',encoded:btoa(chunks.join(''))}
}
function attachDailyReport(){
 if(!canAttachReport())return
 const p=project(),actor=me,day=activeReportDay()==='undated'?today():activeReportDay()
 dlg.innerHTML='<form id=attachReport><div class=row><h3>'+L('Тайлан хавсаргах','上传报告')+'</h3>'+btn('✕','dlg.close()','push')+'</div><p class=muted>'+raw(p.name)+'</p><label>'+L('Тайлангийн огноо','报告日期')+'<input name=reportDate type=date required value="'+esc(day)+'"></label><label>'+L('Word эсвэл PDF файл','Word 或 PDF 文件')+'<input name=reportFile type=file accept=".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required></label><label>'+L('Тэмдэглэл (заавал биш)','备注（选填）')+'<textarea name=note></textarea></label><button type=submit class="primary wide">'+L('Хавсаргаж хадгалах','保存附件')+'</button></form>'
 const form=dlg.querySelector('form')
 form.onsubmit=async e=>{
 e.preventDefault();let b=form.querySelector('button.primary');if(b.disabled)return
 const file=form.elements.reportFile.files?.[0],day=form.elements.reportDate.value,note=form.elements.note.value.trim()
 if(!file||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!canAttachReport()||me!==actor||project()!==p)return
 b.disabled=true
 try{
 let record=await encodeReportAttachment(file)
 if(!form.isConnected||!dlg.open||me!==actor||!canAttachReport()||project()!==p)return
 if(await save(()=>{(p.attachments??=[]).unshift({...record,id:crypto.randomUUID(),day,note,by:actor.name,at:stamp(),status:'pending',pending:true})})&&me===actor&&project()===p)selectArchiveDay(day)
 }catch(err){alert(err.message==='size'?L('Нэг файл 5 MB-аас их байж болохгүй.','单个文件不能超过 5 MB。'):L('Файлыг уншиж чадсангүй. Word (.docx) эсвэл PDF сонгоно уу.','无法读取文件，请选择 Word (.docx) 或 PDF。'))}finally{b.disabled=false}
 }
 dlg.showModal()
}
function downloadAttachment(i){
 if(!canAttachReport())return
 const a=reportAttachments(project())[i];if(!a)return
 try{
 const file=new Blob([rB64(a.encoded)],{type:a.mime}),url=URL.createObjectURL(file),link=document.createElement('a')
 link.href=url;link.download=a.filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000)
 }catch{alert(L('Файлыг татаж чадсангүй.','无法下载文件。'))}
}
async function reviewAttachment(i,approve){
 if(!canAttachReport()||!mayReviewReport()||!requireAdminName())return
 const a=reportAttachments(project())[i];if(!a)return
 let reason=approve?'':prompt(L('Буцаах шалтгаан','退回原因'))?.trim()
 if(!approve&&!reason)return
 await save(()=>Object.assign(a,{status:approve?'approved':'returned',reason,reviewedBy:me.name,reviewedAt:stamp(),pending:true}))
}
