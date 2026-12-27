const trip={from:'台北',to:'左營',time:'09:00',date:'2026-12-20',count:'2',car:'標準車廂'}
const person={id:'DEMO000000',phone:'0900000000',email:'demo@example.invalid'}
const html=`<!doctype html><meta charset="utf-8"><title>高鐵快填 · 離線演練</title>
<style>body{max-width:640px;margin:8vh auto;background:#eef2ed;font:17px/1.65 system-ui;color:#163a36}form{background:white;padding:24px;border-radius:14px}input,select,button{padding:9px;font:inherit;margin:8px}button{background:#163a36;color:white;border:0;border-radius:8px;cursor:pointer}label{display:block}</style>
<h1>離線演練 · 範例資料</h1><p>不會送出資料。請確認台北至左營、09:00、全票 2 張，並在模擬驗證欄輸入任意文字再按下一步。</p>
<section id="cookiePolicy" style="padding:20px;background:#fff3d4">
<b>模擬個人資料使用說明</b>　此演練無 Cookie 分析和其他追蹤技術。請按下方按鈕模擬關閉提示並開始填寫。
<button type="button" id="cookieAccpetBtn" onclick="this.parentElement.hidden=true">我同意</button></section>
<form id="route" onsubmit="return false">
<select id="BookingS1Form_tripCon_typesoftrip"><option>去回程</option><option>單程</option></select>
<select id="BookingS1Form_trainCon_trainRadioGroup"><option>商務車廂對號座</option><option>標準車廂對號座</option></select>
<select name="selectStartStation"><option>南港</option><option>臺北</option></select> →
<select name="selectDestinationStation"><option>板橋</option><option>左營</option></select>
<label>出發日期<input id="demoDate" type="text" readonly value="12/19 (六)"></label>
<section class="flatpickr-calendar" hidden>
<b>十二月 2026</b>
<button type="button" class="flatpickr-day" aria-label="十二月 20, 2026">20</button>
<b>一月 2027</b>
<button type="button" class="flatpickr-day flatpickr-disabled" aria-label="一月 20, 2027" disabled>20</button>
</section>
<select name="toTimeTable"><option>08:30</option><option>09:00</option></select>
<select name="ticketPanel:rows:0:ticketAmount"><option>1 張</option><option>2 張</option></select>
<label>模擬驗證欄<input type="text" id="captcha"></label>
<button type="button" id="next">下一步</button></form>
<form id="contact" hidden onsubmit="return false"><label>證號<input id="idNumber"></label>
<label>手機<input type="tel" id="mobilePhone"></label>
<label>電子郵件<input name="email" type="email"></label>
<p>若三個範例欄位均已填入，即可關閉本分頁返回設定。</p></form>
<script>
const field=document.getElementById('demoDate'),calendar=document.querySelector('.flatpickr-calendar')
field.onclick=()=>{field.focus();calendar.hidden=false;calendar.classList.add('open')}
calendar.querySelector('.flatpickr-day').onclick=()=>{
 field.value='12/20 (日)'
 calendar.classList.remove('open')
 calendar.hidden=true
}
document.getElementById('next').onclick=()=>{if(document.getElementById('captcha').value){document.getElementById('route').hidden=true;document.getElementById('contact').hidden=false}}</script>`
module.exports={html,trip,person}
