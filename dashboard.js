function statusClass(status){
 return ['Баталсан','approved'].includes(status)?'status-ok':['Буцаасан','returned'].includes(status)?'status-returned':'status-pending'
}
function statusTag(status,label){return '<span class="tag '+statusClass(status)+'">'+esc(label)+'</span>'}
function dashboardStats(p){
 const logs=archivedLogs(p,today())
 const items=[
 [logs.filter(l=>l.type===types[0]).length,L('Өнөөдрийн үзлэг','今日检查'),'stat-blue',1],
 [p.logs.filter(l=>l.type===types[1]&&(!l.fixed||l.reason||l.status!=='Баталсан')).length,L('Нээлттэй зөрчил','待处理隐患'),'stat-red',5],
 [p.logs.filter(l=>!l.status).length+reportAttachments(p).filter(a=>a.status==='pending'||!a.status).length,L('Батлах хүлээгдэж буй','待审核'),'stat-amber',3]
 ]
 return '<section class=dashboard-overview><div class=section-heading><h2>'+L('Хяналтын үзүүлэлт','安全概览')+'</h2><small>'+esc(today())+'</small></div><div class=stat-grid>'+items.map(([n,label,style,i])=>'<div class="stat-card '+style+'"><div class=stat-icon>'+icon(i)+'</div><strong>'+n+'</strong><small>'+esc(label)+'</small></div>').join('')+'</div></section>'
}
function reportStats(logs){
 const counts=[[logs.length,L('Нийт бүртгэл','全部记录'),'stat-blue'],[logs.filter(l=>!l.status).length,L('Хүлээгдэж буй','待审核'),'stat-amber'],[logs.filter(l=>l.status==='Баталсан').length,L('Баталсан','已批准'),'stat-green']]
 return '<div class="stat-grid report-stats">'+counts.map(([n,label,style])=>'<div class="stat-card '+style+'"><strong>'+n+'</strong><small>'+esc(label)+'</small></div>').join('')+'</div>'
}
function operationTiles(){
 const symbols=[2,1,2,5,6,5,4]
 return '<div class=operations-grid>'+types.slice(2).map((t,i)=>'<button type=button class=operation-tile onclick="record('+(i+2)+')"><span class=operation-icon>'+icon(symbols[i])+'</span><span class=operation-text><strong>'+esc(t)+'</strong><small>'+esc(t===types[3]?L('Бригадын ирц, хүний тоо, 24 цагийн бүртгэл','班组出勤、人数、24 小时制'):hints[i+2])+'</small></span><span class=operation-arrow aria-hidden=true>›</span></button>').join('')+'</div>'
}

function reviewState(r){return ['Баталсан','Буцаасан','approved','returned'].includes(r?.status)}
function reviewInfo(r){
 if(!reviewState(r))return ''
 const label=['Баталсан','approved'].includes(r.status)?L('Баталсан','批准人'):L('Буцаасан','退回人')
 return '<div class="review-info"><b>'+label+': </b>'+raw(r.reviewedBy||L('Нэр бүртгэгдээгүй','未记录姓名'))+(r.reviewedAt?'<small data-raw>'+esc(r.reviewedAt)+'</small>':'')+(r.pending?'<small>'+L('Серверийн баталгаажуулалт хүлээгдэж байна','等待服务器确认')+'</small>':'')+'</div>'
}
