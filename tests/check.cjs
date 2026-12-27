const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const {until,inspect}=require('../main.cjs')
const model=require('../src/model.cjs')
const {trip:demoTrip,person,html}=require('./demo.cjs')
const trip={...demoTrip,date:'2030-05-10'}
const setup=fs.readFileSync(require.resolve('../src/settings.html'),'utf8')
for(const body of [setup,html])new vm.Script(body.split('<script>')[1].split('</script>')[0])
const pageURL='https://irs.thsrc.com.tw/IMINT?locale=tw'
function fixture(){
 const form={},elements=[],calls=[],window={}
 window.top=window
 const document={
  activeElement:null,body:{append(){}},getElementById(){return null},
  createElement:()=>({append(){},style:{}}),createTextNode:t=>t,
  querySelectorAll:s=>s.startsWith('.')?[]:elements.filter(e=>e.type===(s==='select'?'select':s==='input[type=radio]'?'radio':'text'))
 }
 class Control{
  constructor(id,type='text',options=[]){
   this.id=this.name=id;this.type=type;this.form=form;this.style={}
   this.tagName=type==='select'?'SELECT':'INPUT'
   this.options=options.map((text,i)=>({text,value:String(i)}))
   this._v='';elements.push(this)
  }
  get value(){return this._v}
  set value(v){this._v=v}
  get selectedOptions(){return this.options.filter(o=>o.value===this._v)}
  getClientRects(){return this.hidden?[]:[{}]}
  getAttribute(){return ''}
  dispatchEvent(){}
  click(){this.checked=true}
  focus(){document.activeElement=this}
 }
 const location=new URL(pageURL)
 const ctx=vm.createContext({document,window,location,HTMLInputElement:Control,HTMLSelectElement:Control,
  Event,getComputedStyle:()=>({visibility:'visible'}),setTimeout:f=>f()})
 const page={url:()=>location.href,isClosed:()=>false,evaluate:async(fn,arg)=>{
  calls.push(arg);ctx.args=arg;return vm.runInContext('('+fn.toString()+')(args)',ctx)
 }}
 return {Control,elements,calls,location,document,job:{page,trip,person,preview:false}}
}
async function privacyTest(){
 const {Control:C,job,document,calls}=fixture()
 const from=new C('selectStartStation','select',['臺北'])
 new C('selectDestinationStation','select',['左營'])
 const way=new C('BookingS1Form_tripCon_typesoftrip','select',['去回程','單程'])
 const cabin=new C('BookingS1Form_trainCon_trainRadioGroup','select',['商務車廂對號座','標準車廂對號座'])
 const time=new C('bookingMethod','radio')
 time.labels=[{innerText:' 時間 '}]
 const panel=new C('cookiePolicy','div')
 panel.innerText='台灣高鐵網路訂票系統 個人資料使用說明\n本網站使用 Cookie 分析和其他追蹤技術。'
 let presses=0
 const agree=new C('cookieAccpetBtn','button')
 agree.innerText='我同意'
 agree.click=()=>presses++
 panel.querySelector=s=>s==='button#cookieAccpetBtn'?agree:null
 document.getElementById=id=>id==='cookiePolicy'?panel:null
 assert.equal(await inspect(job),'privacy')
 assert.equal(from.value,'')
 assert.equal(presses,0)
 assert(calls.every(c=>!c.person))
 panel.hidden=true
 const result=await inspect(job)
 assert.equal(result.stage,'trip')
 assert.equal(from.value,'0')
 assert.equal(way.value,'1')
 assert.equal(cabin.value,'1')
 assert(time.checked)
 assert(!result.missing.includes('車廂')&&!result.missing.includes('單程'))
 assert.equal(await inspect(job),'done')
 panel.hidden=false
 job.acceptCookies=true
 agree.innerText='確認訂票'
 assert.equal(await inspect(job),'privacy')
 assert.equal(presses,0)
 agree.innerText='我同意'
 assert.equal(await inspect(job),'privacy')
 assert.equal(await inspect(job),'privacy')
 assert.equal(presses,1)
 panel.hidden=true
 assert.equal((await inspect(job)).stage,'trip')
 assert.equal(await inspect(job),'done')
 assert(!('acceptCookies' in model.profile({...trip,acceptCookies:true})))
 console.log('PASS notice pause, manual resume, dropdowns, exact opt-in once, no saved consent')
}
async function calendarTest(target,expected,shift=false){
 const {Control:C,job,document}=fixture()
 job.trip={...trip,date:target}
 new C('selectStartStation','select',['台北'])
 new C('selectDestinationStation','select',['左營'])
 const field=new C(''),code=new C('securityCode')
 field.readOnly=true
 field.value='12/19 (六)'
 field.parentElement={innerText:'today\n出發日期'}
 const calendar=new C('calendar','panel')
 calendar.hidden=true
 let selected='',page=shift?1:0
 function day(label,value,classes=''){
  const item=new C('day','span')
  item.classList={contains:name=>classes.split(' ').includes(name)}
  item.getAttribute=name=>name==='aria-label'?label:''
  item.click=()=>{selected=label;field.value=value;calendar.hidden=true}
  return item
 }
 const dec=day('十二月 20, 2026','12/20 (日)')
 const jan=day('一月 1, 2027','01/01 (五)')
 const blocked=day('一月 20, 2027','wrong','flatpickr-disabled')
 const duplicate=day('一月 1, 2027','wrong','nextMonthDay hidden')
 const prev=new C('prev','span')
 prev.click=()=>{page=0}
 prev.classList={contains:()=>false}
 calendar.querySelectorAll=sel=>{
  if(sel==='.flatpickr-day')return page?[jan,blocked]:[dec,duplicate,jan,blocked]
  if(sel==='.flatpickr-prev-month'&&page)return [prev]
  return []
 }
 field.click=()=>{field.focus();calendar.hidden=false}
 const query=document.querySelectorAll
 document.querySelectorAll=sel=>sel==='.flatpickr-calendar.open'?(calendar.hidden?[]:[calendar]):query(sel)
 const result=await inspect(job)
 assert.equal(selected,expected,'must click the exact enabled full date')
 assert.equal(result.missing.includes('日期'),!expected)
 if(expected)assert.equal(document.activeElement,code)
 assert.equal(code.value,'')
}
async function test(){
 await calendarTest('2026-12-20','十二月 20, 2026')
 await calendarTest('2026-12-20','十二月 20, 2026',true)
 await calendarTest('2027-01-01','一月 1, 2027')
 await calendarTest('2027-01-20','')
 console.log('PASS calendar dates, year boundary, previous month, hidden duplicates, disabled day and verification focus')
 await privacyTest()
 const now=Date.parse('2030-05-01T15:59:55Z')
 assert.equal(model.startAt({mode:'at',at:'2030-05-02T00:00'},now),now+5000)
 assert.equal(model.startAt({mode:'delay',delay:'60'},now),now+60000)
 assert.throws(()=>model.startAt({mode:'delay',delay:'-1'},now))
 assert.throws(()=>model.startAt({mode:'at',at:'2030-05-01T00:00'},now))
 const example={...trip,...person,id:'A000000000',mode:'now'}
 assert.equal(model.validate(example,now),now)
 assert.throws(()=>model.validate({...example,to:example.from},now))
 assert.throws(()=>model.validate({...example,date:'2020-01-01'},now))
 let ms=0,active=true
 assert(await until(1200,()=>active,()=>ms,n=>{ms+=n}))
 assert.equal(ms,1200)
 assert.equal(await until(2000,()=>active,()=>ms,()=>{active=false}),false)
 console.log('PASS Taiwan midnight, delay, invalid times, trip validation, timer and cancellation')
 const pass='test only long password'
 const encrypted=model.seal({...example,pass},pass)
 assert(!encrypted.includes(example.phone))
 assert.deepEqual(model.unlock(encrypted,pass),model.profile(example))
 assert.throws(()=>model.unlock(encrypted,'some other password'))
 encrypted[60]^=1
 assert.throws(()=>model.unlock(encrypted,pass))
 console.log('PASS encrypted profile, wrong password and tamper rejection')
 const {Control:C,elements,calls,location,document,job}=fixture()
 location.hostname='example.invalid'
 assert.equal(await inspect(job),'outside');assert.equal(calls.length,0)
 location.href=pageURL
 assert.equal(await inspect(job),'waiting')
 new C('oneway','radio');new C('standard','radio')
 const from=new C('selectStartStation','select',['台南','臺北'])
 new C('selectDestinationStation','select',['左營'])
 const d=new C('toTimeInputField')
 const time=new C('toTimeTable','select',['09:00'])
 new C('ticketPanel:rows:0:ticketAmount','select',['1 張','2 張'])
 const captcha=new C('homeCaptcha:securityCode')
 const result=await inspect(job)
 assert.equal(result.stage,'trip');assert.equal(result.missing.length,0)
 assert.equal(d.value,'2030/05/10');assert.equal(from.value,'1')
 assert.equal(document.activeElement,captcha);assert.equal(captcha.value,'')
 captcha.value='user input'
 const {snapshot}=require('../main.cjs')
 job.imageBuffer=null
 let ready=false,captures=0
 const sample=Buffer.from('sample')
 job.page.locator=()=>({isVisible:async()=>true,evaluate:async()=>ready,
  screenshot:async opts=>{assert.equal(opts.path,undefined);captures++;return sample}})
 assert.equal(await snapshot({...job,preview:true}),null)
 assert.equal(await inspect(job),'done')
 assert.equal(job.imageBuffer,null)
 assert.equal(captures,0)
 ready=true
 assert.equal(await inspect(job),'done')
 assert.equal(await inspect(job),'done')
 assert.equal(await snapshot(job),sample)
 assert.ok(Buffer.isBuffer(job.imageBuffer))
 assert.equal(captures,1)
 console.log('PASS delayed in-memory capture, preview skipped, no screenshot path, cached Buffer')
 assert.equal(await inspect(job),'done')
 time.options=[];job.retry=true
 assert.deepEqual(Array.from((await inspect(job)).missing),['出發時間'])
 assert.equal(captcha.value,'user input')
 assert(calls.every(c=>!c.person))
 console.log('PASS origin check, trip, unavailable time, focus only, user input retained')
 elements.length=0
 const id=new C('idNumber'),phone=new C('mobilePhone'),email=new C('email')
 const other=new C('idNumber')
 assert.equal(await inspect(job),'waiting')
 other.hidden=true;phone.value='preexisting'
 const res=await inspect(job)
 assert.equal(res.stage,'contact')
 assert.equal(id.value,person.id);assert.equal(email.value,person.email)
 assert.equal(phone.value,'preexisting');assert.deepEqual(Array.from(res.missing),['手機'])
 assert.equal(await inspect(job),'done')
 console.log('PASS contact handoff, duplicate and hidden fields, existing phone preserved')
}
test().catch(e=>{console.error(e);process.exitCode=1})
