// Brigade attendance: explicit 24-hour controls, independent of device locale.
const attendanceRoles=['Ахлах ажилтан','ИТА','Бусад']
const attendanceRoleCN=['班组长','工程技术人员','其他']
const countFields=[
 ['present','Ирсэн хүн','出勤人数'],
 ['onLeave','Чөлөөтэй','请假'],
 ['sick','Өвчтэй','病假'],
 ['absent','Тасалсан','缺勤']
]
function clock24(key,caption,required){
 const hours=Array.from({length:24},(_,i)=>String(i).padStart(2,'0'))
 const mins=Array.from({length:60},(_,i)=>String(i).padStart(2,'0'))
 return '<fieldset class="attendance-clock"><legend>'+caption+'</legend><div class="clock-selects"><label>'+L('Цаг (00–23)','小时 (00–23)')+'<select data-raw aria-label="'+caption+' '+L('цаг','小时')+'" name="'+key+'Hour" '+(required?'required':'')+'><option value="">--</option>'+hours.map(h=>'<option value="'+h+'">'+h+'</option>').join('')+'</select></label><span>:</span><label>'+L('Минут','分钟')+'<select data-raw aria-label="'+caption+' '+L('минут','分钟')+'" name="'+key+'Minute">'+mins.map(m=>'<option value="'+m+'">'+m+'</option>').join('')+'</select></label></div></fieldset>'
}
function attendanceForm(day){
 return '<label>'+L('Огноо','日期')+'<input required type=date name=day value="'+esc(day)+'"></label>'+
 '<label>'+L('Бригадын нэр','班组名称')+'<input required name=team placeholder="'+L('Жишээ: Арматурын бригад','例如：钢筋班组')+'"></label>'+
 '<label>'+L('Хариуцсан албан тушаал','负责人职务')+'<select name=leadRole>'+attendanceRoles.map((v,i)=>'<option data-raw value="'+v+'">'+L(v,attendanceRoleCN[i])+'</option>').join('')+'</select></label>'+
 '<label>'+L('Ахлах ажилтан / ИТА-гийн нэр','班组长 / 工程技术人员姓名')+'<input required name=lead placeholder="'+L('Овог, нэр','姓名')+'"></label>'+
 '<fieldset class=attendance-count><legend>'+L('Бригадын ирц','班组出勤')+'</legend><div class=grid>'+
 countFields.map(([k,mn,cn])=>'<label>'+L(mn,cn)+'<input type=number inputmode=numeric name="'+k+'" min=0 max=100000 step=1 '+(k==='present'?'required placeholder="0"':'value="0"')+'></label>').join('')+
 '</div><div class=attendance-total id=attendanceTotal role=status></div></fieldset>'+
 '<div id=attendanceTimes>'+clock24('arrive',L('Ирсэн цаг','到岗时间'),true)+clock24('leave',L('Тарсан цаг (заавал биш)','离岗时间（选填）'),false)+'</div>'
}
function setupAttendanceForm(form){
 const el=form.elements,times=form.querySelector('#attendanceTimes'),total=form.querySelector('#attendanceTotal')
 function update(){
  const hide=el.present.value!==''&&Number(el.present.value)===0
  const counts=countFields.map(([k])=>Number(el.namedItem(k).value)||0)
  total.textContent=L('Нийт хүн: ','总人数：')+counts.reduce((a,b)=>a+b,0)
  times.hidden=hide
  for(const key of ['arriveHour','arriveMinute','leaveHour','leaveMinute'])el.namedItem(key).disabled=hide
  el.arriveHour.required=!hide
 }
 for(const [key] of countFields)el.namedItem(key).addEventListener('input',update)
 update()
}
function parseClock(hour,minute){
 if(!hour)return ''
 if(!/^(?:[01]\d|2[0-3])$/.test(hour)||!/^([0-5]\d)$/.test(minute||''))throw Error('time')
 return hour+':'+minute
}
function normalizeAttendance(f){
 if(!String(f.team||'').trim()||!String(f.lead||'').trim()||!attendanceRoles.includes(f.leadRole))throw Error('required')
 if(!f.day||!/^\d{4}-\d{2}-\d{2}$/.test(f.day)||normalizedReportDay(f.day)!==f.day)throw Error('date')
 if(f.present===''||f.present==null)throw Error('count')
 let total=0
 for(const [key] of countFields){
  const val=String(f[key]??'').trim()||'0'
  if(!/^\d+$/.test(val)||Number(val)>100000)throw Error('count')
  f[key]=Number(val);total+=f[key]
 }
 if(!total)throw Error('zero')
 f.totalPeople=total
 f.arrive=f.present?parseClock(f.arriveHour,f.arriveMinute):''
 f.leave=f.present?parseClock(f.leaveHour,f.leaveMinute):''
 if(f.present&&!f.arrive)throw Error('time')
 for(const key of ['arriveHour','arriveMinute','leaveHour','leaveMinute'])delete f[key]
 f.attendanceMode='brigade'
 f.attendanceNote=String(f.body||'').trim()
 return f
}
function attendanceParts(f,chinese=false){
 const tr=(a,b)=>chinese?b:a, roleIndex=attendanceRoles.indexOf(f.leadRole)
 const lines=[
  tr('Огноо','日期')+' — '+f.day,
  tr('Бригадын нэр','班组名称')+' — '+f.team,
  tr('Хариуцсан албан тушаал','负责人职务')+' — '+(chinese&&roleIndex>=0?attendanceRoleCN[roleIndex]:f.leadRole),
  tr('Хариуцсан хүний нэр','负责人姓名')+' — '+f.lead,
  ...countFields.map(([k,mn,cn])=>tr(mn,cn)+' — '+f[k]),
  tr('Нийт хүн','总人数')+' — '+f.totalPeople
 ]
 if(f.arrive)lines.push(tr('Ирсэн цаг','到岗时间')+' — '+f.arrive)
 if(f.leave)lines.push(tr('Тарсан цаг','离岗时间')+' — '+f.leave)
 if(f.attendanceNote)lines.push(tr('Тэмдэглэл','备注')+' — '+f.attendanceNote)
 return lines
}
