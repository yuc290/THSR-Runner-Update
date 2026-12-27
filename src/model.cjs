const crypto=require('node:crypto')
const stations='南港 台北 板橋 桃園 新竹 苗栗 台中 彰化 雲林 嘉義 台南 左營'.split(' ')
const taipei=ms=>new Date(ms+28800000).toISOString().slice(0,19)
function startAt(p,now=Date.now()){
 if(p.mode==='now')return now
 if(p.mode==='delay'){
  if(!/^\d{1,6}$/.test(p.delay)||Number(p.delay)<1)throw Error('請填寫等候秒數（1 至 999999）')
  return now+Number(p.delay)*1000
 }
 const stamp=p.at?.length===16?p.at+':00':p.at
 const ms=Date.parse(stamp+'+08:00')
 if(p.mode!=='at'||!Number.isFinite(ms)||taipei(ms)!==stamp||ms<=now)throw Error('請選擇未來的台灣時間')
 return ms
}
function validate(p,now=Date.now()){
 const start=startAt(p,now)
 if(!stations.includes(p.from)||!stations.includes(p.to)||p.from===p.to)throw Error('請選擇兩個不同的車站')
 if(!/^(?:[01]\d|2[0-3]):(?:00|30)$/.test(p.time)||!/^([1-9]|10)$/.test(p.count)||!['標準車廂','商務車廂'].includes(p.car))throw Error('請檢查時間、票數與車廂')
 const dep=Date.parse(p.date+'T'+p.time+':00+08:00')
 if(!Number.isFinite(dep)||taipei(dep).slice(0,16)!==p.date+'T'+p.time||dep<=start)throw Error('乘車時間須晚於啟動時間')
 if(!/^[A-Z][0-9]{9}$/.test(p.id)||!/^09\d{8}$/.test(p.phone))throw Error('請檢查身分證字號及台灣手機號碼')
 if(p.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email))throw Error('請檢查電子郵件')
 return start
}
const keys=['from','to','date','time','count','car','id','phone','email']
function profile(data){
 const p=Object.fromEntries(keys.map(k=>[k,String(data[k]??'').trim()]))
 p.id=p.id.toUpperCase()
 return p
}
function derive(pass,salt){
 if(typeof pass!=='string'||pass.length<12)throw Error('密碼至少 12 個字元')
 return crypto.scryptSync(pass,salt,32,{N:65536,r:8,p:1,maxmem:128*1024*1024})
}
function seal(data,pass){
 const salt=crypto.randomBytes(16),iv=crypto.randomBytes(12)
 const c=crypto.createCipheriv('aes-256-gcm',derive(pass,salt),iv)
 const body=Buffer.concat([c.update(JSON.stringify(profile(data)),'utf8'),c.final()])
 return Buffer.concat([salt,iv,c.getAuthTag(),body])
}
function unlock(buf,pass){
 const d=crypto.createDecipheriv('aes-256-gcm',derive(pass,buf.subarray(0,16)),buf.subarray(16,28))
 d.setAuthTag(buf.subarray(28,44))
 return profile(JSON.parse(Buffer.concat([d.update(buf.subarray(44)),d.final()]).toString()))
}
module.exports={stations,taipei,validate,startAt,profile,seal,unlock}
