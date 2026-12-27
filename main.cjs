'use strict'
const fs=require('node:fs')
const path=require('node:path')
const model=require('./src/model.cjs')
const assist=require('./src/thsr.cjs')
const demo=require('./tests/demo.cjs')
const setupURL='https://setup.invalid/'
const bookingURL='https://irs.thsrc.com.tw/IMINT?locale=tw'
const demoURL='https://rehearsal.invalid/IMINT'
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const folder=path.join(process.env.LOCALAPPDATA||require('node:os').homedir(),'THSR-Runner')
const vault=path.join(folder,'profile.enc')
const view=fs.readFileSync(path.join(__dirname,'src/settings.html'),'utf8')
const { DdddOcr, MODEL_TYPE, CHARSET_RANGE } = require('ddddocr-node')
const ocr = new DdddOcr()
ocr.setOcrMode(MODEL_TYPE.OCR_BETA);
async function openBrowser(){
 let chromium
 try{chromium=require('playwright-core').chromium}catch{throw Error('Missing playwright-core. See README.md for the local setup.')}
 for(const channel of ['msedge','chrome']){
  try{
   return await chromium.launch({channel,headless:false,chromiumSandbox:true,args:['--disable-extensions','--no-first-run','--no-default-browser-check']})
  }catch(e){console.warn(channel,e.message.split('\n')[0])}
 }
 throw Error('Cannot open isolated Edge or Chrome. Run Start.cmd on your Windows desktop. No browser security settings were changed.')
}
function current(job){
 if(job.page?.isClosed()||!job.page)return false
 const url=new URL(job.page.url())
 return url.origin===(job.preview?'https://rehearsal.invalid':'https://irs.thsrc.com.tw')&&/^\/IMINT(?:\/|$)/i.test(url.pathname)
}
// Return an in-memory PNG or null. Keep the first capture until the run ends.
async function snapshot(job){
 if(job.preview||!current(job))return null
 if(job.imageBuffer)return job.imageBuffer
 try{
  const image=job.page.locator('img#BookingS1Form_homeCaptcha_passCode')
  if(!await image.isVisible())return null
  const ready=await image.evaluate(el=>el.complete&&el.naturalWidth>0&&
   !!el.closest('form')?.querySelector('input[name$="securityCode"],input#securityCode'),
   undefined,{timeout:1500})
  if(!ready)return null
  const png=await image.screenshot({type:'png',timeout:2000})
  if(!current(job))return null
  job.imageBuffer=png
  return png
 }catch(error){
  console.warn('CAPTCHA snapshot failed:',error.message)
  return null
 }
}
async function solveCaptcha(job) {
  const pngBuffer = await snapshot(job)
  if (!pngBuffer) return null

  try {
    const code = await ocr.classification(pngBuffer)
    return code
  } catch (error) {
    console.warn('CAPTCHA OCR failed:', error.message)
    return null
  }
}
async function inspect(job){
 if(!current(job))return 'outside'
 const args={trip:job.trip,preview:job.preview,retry:job.retry,acceptCookies:job.acceptCookies===true, captchaCode:job.captchaCode || null}
 let result=await job.page.evaluate(assist,args)
 if(job.imageBuffer===null&&(result?.stage==='trip'||result==='done')){
    const png = await snapshot(job);
    if (png && !job.captchaCode) {
      job.captchaCode = await ocr.classification(png);
      // Re-run assist immediately so it can populate the newly solved code
      if (job.captchaCode && current(job)) {
        result = await job.page.evaluate(assist, { ...args, captchaCode: job.captchaCode });
      }
    }
 }
 // Only pass contact details once the expected page and fields are present.
 if(result==='needsContact'&&current(job))result=await job.page.evaluate(assist,{...args,captchaCode:job.captchaCode,args,person:job.person})
 if(result!=='waiting'&&result!=='outside')job.retry=false
 return result
}
async function until(target,active,now=Date.now,wait=sleep){
 while(active()&&now()<target)await wait(Math.min(500,Math.max(1,target-now())))
 return active()
}
async function main(){
 const browser=await openBrowser()
 let job=null,closing=false
 try{
 const context=await browser.newContext({locale:'zh-TW',timezoneId:'Asia/Taipei',viewport:null,serviceWorkers:'block',acceptDownloads:false})
 if(process.argv.includes('--check'))await context.route('**/*',r=>r.abort())
 const ui=await context.newPage()
 const update=async data=>{
  if(!ui.isClosed()&&ui.url()===setupURL)await ui.evaluate(d=>window.update?.(d),data).catch(()=>{})
 }
 const end=async j=>{
  if(j!==job)return
  job=null
  j.imageBuffer=null
  if(j.page&&!j.page.isClosed())await j.page.close().catch(()=>{})
  if(!closing)await update({active:false,message:'已停止。請確認設定後再開始。'})
 }
 async function run(j){
  if(!await until(j.target,()=>job===j))return
  if(j!==job)return
  await update({active:true,message:j.preview?'開啟離線演練…':'正在開啟高鐵官網…'})
  const page=j.page=await context.newPage()
  if(job!==j){await page.close();return}
  page.on('close',()=>void end(j))
  if(j.preview)await page.route('**/*',r=>r.request().url()===demoURL?r.fulfill({contentType:'text/html; charset=utf-8',body:demo.html}):r.abort())
  try{await page.goto(j.preview?demoURL:bookingURL,{waitUntil:'domcontentloaded',timeout:30000})}
  catch{if(job===j)await update({message:'網頁未完成載入。請在訂票頁確認連線並手動重新載入。'})}
  if(!j.preview)j.imageBuffer=null
  let waitingSince=Date.now(),warned=false,waitingForPrivacy=false
  while(job===j&&!page.isClosed()){
   let result
   try {
    result = await inspect(j)
   } catch (error) {
    console.error('[Inspect Error]', error.message)
    result = 'waiting'
   }
   if(job!==j)return
   if(result==='privacy'){
    if(!waitingForPrivacy)await update({message:'正在等候高鐵個人資料使用說明關閉。若視窗仍在，請閱讀後自行決定是否同意。關閉後會自動繼續。'})
    waitingForPrivacy=true
    waitingSince=Date.now()
    warned=false
   }else if(result?.note){
    waitingForPrivacy=false
    await update({message:result.note})
    warned=false
    waitingSince=Date.now()
    if(result.stage==='trip')process.stdout.write('\x07')
   }else if(result==='done'){
    waitingSince=Date.now()
   }else if(!warned&&Date.now()-waitingSince>7000){
    warned=true
    await update({message:'尚未辨識表單。請手動處理網站提示或選擇車次。若欄位未填，請自行補填。'})
   }
   // Inspect the open page only. Never reload, submit, or poll the THSR server.
   await sleep(850)
  }
 }
 async function command(source,name,fields={},pass=''){
  if(source.page!==ui||source.frame!==ui.mainFrame()||ui.url()!==setupURL)return {}
  if(name==='stop'){if(job)await end(job);return {active:false,message:'已停止。'}}
  if(name==='retry'&&job){job.retry=true;job.imageBuffer=null;job.captchaCode=null;return {message:'重新辨識中。若未填入請確認頁面及欄位。'}}
  if(job)return {message:'已有執行中的行程'}
  if(name==='load'){
   if(!fs.existsSync(vault))return {message:'沒有本機存檔'}
   try{return {fields:model.unlock(fs.readFileSync(vault),pass),message:'已讀取行程與訂票人。請確認日期及啟動方式。'}}
   catch{return {message:'無法讀取，請檢查密碼或存檔。'}}
  }
  if(name==='forget'){
   try{fs.rmSync(vault,{force:true});return {message:'已刪除本機存檔。本次表單仍保留。'}}
   catch{return {message:'無法刪除存檔，請檢查權限。'}}
  }
  const p=model.profile(fields)
  if(name==='save'){
   if(pass.length<12)return {message:'密碼至少 12 個字元'}
   try{
    fs.mkdirSync(folder,{recursive:true})
    fs.writeFileSync(vault+'.tmp',model.seal(p,pass),{mode:0o600})
    fs.renameSync(vault+'.tmp',vault)
    return {message:'已加密儲存行程與聯絡人，啟動時間不會儲存。'}
   }catch{return {message:'寫入失敗，請檢查本機存檔權限。'}}
  }
  if(!['run','demo'].includes(name))return {}
  const preview=name==='demo'
  let target=Date.now()
  if(!preview){
   try{target=model.validate({...fields,...p})}catch(e){return {message:e.message}}
  }
  const {id,phone,email,...trip}=p
  const j=job={target,preview,trip:preview?demo.trip:trip,person:preview?demo.person:{id,phone,email},retry:false,
   acceptCookies:!preview&&fields.acceptCookies===true}
  setTimeout(()=>run(j).catch(async()=>{if(job===j){await end(j);await update({message:'開啟分頁失敗，請重新啟動。'})}}),50)
  return {active:true,waiting:true,target,message:'預計開啟時間（台灣） '+model.taipei(target).replace('T',' ')}
 }
 await ui.route('**/*',r=>r.request().url()===setupURL?r.fulfill({contentType:'text/html; charset=utf-8',body:view}):r.abort())
 await ui.exposeBinding('command',command)
 await ui.goto(setupURL)
 await ui.evaluate(stations=>window.init(stations),model.stations)
 if(process.argv.includes('--check')){
  await require('./tests/browser.cjs')(ui,context)
  return
 }
 const done=new Promise(resolve=>{
  ui.once('close',resolve)
  browser.once('disconnected',resolve)
 })
 ui.on('load',async()=>{
  if(ui.url()===setupURL){
   await ui.evaluate(s=>window.init(s),model.stations).catch(()=>{})
   if(job)await update({active:true,target:job.page?0:job.target,waiting:!job.page,message:'執行中。重新整理已清除畫面上的設定。'})
  }
 })
 console.log('Ready. Use the setup window. Keep this console open.')
 await done
 }finally{closing=true;job=null;await browser.close().catch(()=>{})}
}
if(require.main===module)main().catch(e=>{console.error(e.message.split('\n')[0]);process.exitCode=1})
module.exports={inspect,current,until,snapshot}



