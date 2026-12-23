const {apiKey,databaseURL}=firebaseConfig
const field=document.querySelector('fieldset')
let token='',state=null,pending='',busy=false
async function request(url,method='GET',body){
 const res=await fetch(url,{method,cache:'no-store',signal:AbortSignal.timeout(8000),body:JSON.stringify(body),headers:{'Content-Type':'application/json'}})
 if(!res.ok)throw Error('เชื่อมต่อไม่ได้ ('+res.status+') ตรวจสอบสิทธิ์หรือเข้าสู่ระบบใหม่')
 return res.json()
}
function db(path,method,body){
 return request(databaseURL.replace(/\/$/,'')+'/desk/'+path+'.json?auth='+encodeURIComponent(token),method,body)
}
function ready(){
 return token&&state&&Math.abs(Date.now()-state.ts)<15000&&state.ready
}
function render(){
 const online=token&&state&&Math.abs(Date.now()-state.ts)<15000
 $('badge').textContent=online?'MT5 Demo • ออนไลน์':'MT5 ออฟไลน์'
 $('auto').textContent=online?(state.auto?'เปิด':'ปิด'):'—'
 $('info').textContent=online?state.symbol+' · M15 · '+state.lot+' lot · '+state.position+' · '+state.profit+(state.ready?'':' • ตรวจสอบ Algo Trading'):'ไม่มีสถานะล่าสุดจาก MT5'
 $('toggle').textContent=state?.auto?'ปิด Auto EA':'เปิด Auto EA'
 field.disabled=!ready()||!!pending
 $('buy').disabled=$('sell').disabled=!!state?.auto||state?.position!=='FLAT'
 $('close').disabled=state?.auto||!['BUY','SELL'].includes(state?.position)
 $('login').hidden=!!token;$('logout').hidden=!token
}
async function poll(){
 if(!token||busy)return
 busy=true
 const key=token
 try{
   let s=await db('status')
   if(key!==token)return
   state=s
   if(pending&&s&&s.nonce!==pending){
     $('reply').textContent=s.ack===pending?s.result:'ไม่พบการยืนยัน ตรวจสอบ MT5'
     pending=''
   }else if(!pending)$('reply').textContent=s?.result||''
   $('connection').textContent=''
 }catch(e){state=null;$('connection').textContent=e.message}
 finally{busy=false;render()}
}
$('login').onsubmit=async e=>{
 e.preventDefault()
 if(!apiKey||!databaseURL){$('connection').textContent='ตั้งค่า docs/config.js ตาม README ก่อนเข้าสู่ระบบ';return}
 const [email,password]=e.target.elements
 try{
   const res=await request('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+apiKey,'POST',{email:email.value,password:password.value,returnSecureToken:true})
   token=res.idToken;password.value='';render();poll()
 }catch(e){$('connection').textContent=e.message}
}
$('logout').onclick=()=>{token=pending='';state=null;$('reply').textContent=$('connection').textContent='';render()}
for(let id of ['toggle','buy','sell','close'])$(id).onclick=async()=>{
 const action=id==='toggle'?(state?.auto?'OFF':'ON'):id.toUpperCase()
 if(!ready()||pending||!confirm('ยืนยัน '+action+' บัญชี Demo '+state.symbol+' '+state.lot+' lot?')||!ready())return
 const nonce=state.nonce
 pending=nonce;render();$('reply').textContent='รอ MT5 ยืนยัน…'
 try{await db('command','PUT',{nonce,action,ts:Date.now()})}
 catch(e){$('reply').textContent='ยังไม่ยืนยันคำสั่ง ตรวจสอบ MT5 ก่อนส่งอีกครั้ง'}
 setTimeout(()=>{if(pending===nonce){pending='';$('reply').textContent='หมดเวลารอ ตรวจสอบ MT5';render()}},22000)
}
setInterval(poll,4000);setInterval(render,2000);render()
