// Runs inside the top-level page. Keep all helpers inside this function for Playwright.
async function assist({trip,person,preview=false,retry=false,acceptCookies=false,captchaCode=null}){
 const allowed=preview?'https://rehearsal.invalid':'https://irs.thsrc.com.tw'
 if(location.origin!==allowed||!/^\/IMINT(?:\/|$)/i.test(location.pathname)||window.top!==window)return 'outside'
 const visible=e=>!e.disabled&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden'
 const all=sel=>Array.from(document.querySelectorAll(sel)).filter(visible)
 const norm=s=>s.replace(/\s/g,'').replace(/臺/g,'台')
 // THSR spells its button ID "Accpet". Never match generic agreement buttons.
 function privacy(){
  const panel=document.getElementById('cookiePolicy')
  if(!panel||!visible(panel))return null
  const button=panel.querySelector('button#cookieAccpetBtn')
  const text=norm(panel.innerText)
  const recognized=button&&visible(button)&&button.type==='button'&&
   norm(button.innerText)==='我同意'&&text.includes('個人資料使用說明')&&
   text.includes('Cookie分析和其他追蹤技術')
  if(recognized&&acceptCookies===true&&!window.__thsrConsentAttempted){
   window.__thsrConsentAttempted=true
   button.click()
  }
  // Wait for the next inspection even if the event hides the notice synchronously.
  window.__thsrRunnerStage=null
  return 'privacy'
 }
 if(privacy())return 'privacy'
 const desc=e=>[e.id,e.name,e.getAttribute('aria-label'),e.placeholder,...Array.from(e.labels||[],l=>l.innerText)].join(' ')
 function one(sel,re){
  const list=all(sel).filter(e=>re.test(desc(e)))
  return list.length===1?list[0]:null
 }
 const pick=(re)=>one('select',re)
 const input='input:not([type]),input[type=text],input[type=email],input[type=tel],input[type=date],input[type=number]'
 const origin=/startStation|originStation|出發站|起程站/i
 const dest=/endStation|destinationStation|到達站|抵達站/i
 const captcha=()=>one(input,/homeCaptcha:securityCode|\bsecurityCode\b|captcha|驗證碼|驗証碼/i)
 const findExact=re=>{
  const list=all(input).filter(e=>[e.id,e.name].some(n=>re.test(n)))
  return list.length===1?list[0]:null
 }
 const id=()=>findExact(/(?:^|:)(?:idNumber|contactIdNumber|bookingIdNumber)$/i)
 const phone=()=>findExact(/(?:^|:)(?:mobilePhone|contactMobile|cellPhone)$/i)
 const email=()=>findExact(/(?:^|:)(?:email|contactEmail)$/i)
 const contact=()=>id()&&(phone()||email())
 const isTrip=()=>pick(origin)&&pick(dest)
 const stage=contact()?'contact':isTrip()?'trip':null
 if(!stage)return 'waiting'
 const needsCaptchaFill=stage==='trip'&&captchaCode&&captcha()&&(!captcha().value||retry)
 if(!retry&&!needsCaptchaFill&&window.__thsrRunnerStage===stage)return 'done'
 if(stage==='contact'&&!person)return 'needsContact'
 if(stage==='contact'&&(!contact()||!id().form||[phone(),email()].some(e=>e&&e.form!==id().form)))return 'ambiguous'
 const pause=ms=>new Promise(r=>setTimeout(r,ms))
 const checks=[]
 let dateField=null
 const openCalendars=()=>all('.flatpickr-calendar.open')
 const departure=()=>{
  const matches=all(input).filter(e=>e.readOnly&&/出發日期|去程日期/.test(e.parentElement?.innerText||''))
  return matches.length===1?matches[0]:null
 }
 function displayedDate(){
  const parts=departure()?.value.match(/^\s*(\d{1,2})\/(\d{1,2})(?:\s|\(|$)/)
  return !!parts&&Number(parts[1])===Number(trip.date.slice(5,7))&&Number(parts[2])===Number(trip.date.slice(8))
 }
 // The read-only display omits the year. Match the complete label of the
 // clicked day first, then verify the display after the calendar closes.
 async function chooseDeparture(field){
  const months='一 二 三 四 五 六 七 八 九 十 十一 十二'.split(' ')
  const [year,month,day]=trip.date.split('-').map(Number)
  const wanted=year*12+month
  const enabled=e=>visible(e)&&!e.classList.contains('hidden')&&
   !e.classList.contains('flatpickr-disabled')&&e.getAttribute('aria-disabled')!=='true'
  function parseDay(el){
   const m=norm(el.getAttribute('aria-label')||'').match(/^([一二三四五六七八九十]+)月(\d{1,2}),(\d{4})$/)
   if(!m||!months.includes(m[1]))return null
   return {el,period:Number(m[3])*12+months.indexOf(m[1])+1,day:Number(m[2])}
  }
  if(!openCalendars().length)field.click()
  for(let i=0;i<12&&!openCalendars().length;i++)await pause(50)
  let last=''
  for(let step=0;step<4;step++){
   const panels=openCalendars()
   if(privacy()||panels.length!==1)return false
   const panel=panels[0]
   const days=Array.from(panel.querySelectorAll('.flatpickr-day'))
    .filter(el=>visible(el)&&!el.classList.contains('hidden'))
    .map(parseDay).filter(Boolean)
   if(!days.length)return false
   const matches=days.filter(d=>d.period===wanted&&d.day===day&&enabled(d.el))
   if(matches.length===1){
    matches[0].el.click()
    for(let i=0;i<15;i++){
     await pause(50)
     if(!openCalendars().length&&displayedDate())return true
    }
    return false
   }
   // A date in a displayed month may be disabled. Never substitute another day.
   const periods=days.map(d=>d.period)
   const first=Math.min(...periods),lastMonth=Math.max(...periods)
   if((wanted>=first&&wanted<=lastMonth)||last===first||step===3)return false
   last=first
   const direction=wanted<first?'.flatpickr-prev-month':'.flatpickr-next-month'
   const arrows=Array.from(panel.querySelectorAll(direction)).filter(enabled)
   if(arrows.length!==1)return false
   arrows[0].click()
   await pause(350)
  }
  return false
 }
 function set(e,v){
  if(!e||e.value===v||e.readOnly)return
  const proto=e.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto,'value').set.call(e,v)
  for(const type of ['input','change'])e.dispatchEvent(new Event(type,{bubbles:true}))
 }
 function select(label,re,match){
  const e=pick(re)
  const valid=o=>o&&!o.disabled&&match(norm(o.text))
  const opts=Array.from(e?.options||[]).filter(valid)
  if(opts.length===1)set(e,opts[0].value)
  checks.push([label,()=>valid(pick(re)?.selectedOptions[0])])
 }
 function radio(label,re,optional=false){
  const locate=()=>one('input[type=radio]',re)
  const e=locate()
  if(!e&&optional)return
  if(e&&!e.checked)e.click()
  checks.push([label,()=>locate()?.checked])
 }
 function write(label,find,v){
  const field=find()
  if(!field?.value&&field?.form===id()?.form)set(field,v)
  checks.push([label,()=>find()?.value===v])
 }
 if(stage==='trip'){
  const direction=/tripCon[:_]typesoftrip/i
  const cabin=/trainCon[:_]trainRadioGroup/i
  if(pick(direction))select('單程',direction,s=>s==='單程')
  else radio('單程',/單程|oneway/i)
  radio('依時間查詢',/依時間|按時間|bookingMethod1\b|bookingMethod\s+時間\s*$/i,true)
  if(pick(cabin))select('車廂',cabin,s=>s===trip.car+'對號座'||s===trip.car)
  else radio('車廂',trip.car==='標準車廂'?/標準車廂|standard/i:/商務車廂|business/i)
  await pause(180)
  if(privacy())return 'privacy'
  select('出發站',origin,s=>s===trip.from)
  await pause(300)
  if(privacy())return 'privacy'
  select('到達站',dest,s=>s===trip.to)
  await pause(200)
  if(privacy())return 'privacy'
  const date=()=>one(input,/toTimeInputField|outboundDate|departureDate|去程日期|乘車日/i)
  dateField=departure()
  if(dateField){
   const clicked=await chooseDeparture(dateField)
   checks.push(['日期',()=>clicked&&displayedDate()])
  }else{
   const d=date()
   if(d)set(d,d.type==='date'||d.value.includes('-')?trip.date:trip.date.replaceAll('-','/'))
   checks.push(['日期',()=>date()?.value.replaceAll('/','-').slice(0,10)===trip.date])
  }
  await pause(220)
  if(privacy())return 'privacy'
  select('出發時間',/toTimeTable|departureTime|outboundTime|去程時間/i,s=>s.padStart(5,'0')===trip.time)
  select('全票',/ticketPanel:rows:0:ticketAmount|adultTicket|全票/i,s=>s.replace(/張$/,'')===trip.count)
 }else{
  radio('手機選項',/mobileInputRadio|行動電話|手機號碼/i,true)
  await pause(200)
  if(privacy())return 'privacy'
  if(!contact())return 'ambiguous'
  write('證號',id,person.id)
  write('手機',phone,person.phone)
  if(person.email)write('電子郵件',email,person.email)
 }
 await pause(350)
 if(privacy())return 'privacy'
 const missing=checks.filter(([,ok])=>!ok()).map(([name])=>name)
 const code=stage==='trip'&&captcha()
 if(code && captchaCode && (!code.value || retry)){set(code, captchaCode)}
 function focusCode(){
  const field=captcha()
  if(!field||openCalendars().length||privacy())return
  field.scrollIntoView?.({block:'center',inline:'nearest'})
  field.focus()
 }
 const active=document.activeElement
 if(code&&!code.value&&!missing.includes('日期')&&(!active||active===document.body||active===dateField||active.type==='radio'||active.id==='cookieAccpetBtn')){
  focusCode()
 }
 window.__thsrRunnerStage=stage
 const labels=missing.map(name=>name==='日期'?'出發日期（'+trip.date+'）':name)
 const note=(labels.length?'請手動核對或補填 '+labels.join('、')+'。':'已填入可辨識欄位，請核對。')+
  (stage==='trip'?'請自行輸入驗證碼、查詢並選車。':'請核對旅客資料並自行確認訂票。')
 document.getElementById('thsr-helper-notice')?.remove()
 const box=document.createElement('div')
 box.id='thsr-helper-notice'
 box.style.cssText='position:fixed;bottom:14px;right:12px;z-index:2147483646;width:280px;max-width:80vw;background:#133834;color:white;padding:14px;border-radius:12px;font:15px/1.6 system-ui;box-shadow:0 5px 22px #0003'
 const close=document.createElement('button')
 close.type='button';close.textContent='×';close.style.cssText='float:right;color:white;background:none;border:0;cursor:pointer;font-size:18px'
 close.onclick=()=>box.remove()
 box.append(close,document.createTextNode(note))
 if(code){
  const focus=document.createElement('button')
  focus.type='button'
  focus.textContent='前往驗證碼（輸入或貼上）'
  focus.style.cssText='display:block;margin-top:8px;padding:5px 10px;border:0;border-radius:5px;background:#ffcb93;color:#153b37;cursor:pointer'
  focus.onclick=focusCode
  box.append(focus)
 }
 document.body.append(box)
 return {stage,note,missing}
}
module.exports=assist
