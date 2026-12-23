let limit=0,art=[],anchor,drag,mouse,scale,timer,pen='hand',resetView=true,frame
const mode=document.querySelector('main'),model=$('model')
for(const btn of document.querySelectorAll('nav button'))btn.onclick=()=>{
 if(timer){stop();run()}
 mode.dataset.mode=btn.dataset.page
 for(const b of document.querySelectorAll('nav button'))b.classList.toggle('active',b===btn)
 const [tag,title]={chart:['MARKET REPLAY','กราฟย้อนหลัง'],back:['BACKTEST','ทดสอบกลยุทธ์'],desk:['EXECUTION • DEMO','ควบคุม EA']}[mode.dataset.mode]
 $('title').textContent=title;$('eyebrow').textContent=tag
 if(mode.dataset.mode==='chart')isEq=false
 draw()
}
function settings(){
 const sma=model.value==='sma'
 for(const k of ['fast','slow','rr','look']){
   const el=$('settings').elements[k]
   el.disabled=el.parentElement.hidden=(['fast','slow'].includes(k)!==sma)
 }
 $('smaHelp').hidden=!sma;$('rules').hidden=sma
}
model.onchange=settings;settings()
function setupFrame(r){
 stop();limit=0;resetView=true;art=[];mouse=anchor=null;frame=r.minutes
 $('frames').replaceChildren()
 for(let m of [...new Set([r.period,1,5,15,30,60,240,1440,10080])].sort((a,b)=>a-b)){
   if(m<r.period||m%r.period||!isFinite(m)||m===10080&&m!==r.period)continue
   let b=document.createElement('button')
   b.textContent=m===1440?'D1':m%60===0?'H'+m/60:'M'+m
   if(m===frame)b.className='active'
   b.onclick=()=>{if(m!==frame&&(!art.length||confirm('เปลี่ยนกรอบเวลาและล้างเส้นที่วาด?'))){stop();worker.postMessage({type:'frame',minutes:m})}}
   $('frames').append(b)
 }
 sync()
}
function tool(kind){
 if(timer){stop();run()}
 isEq=false;pen=kind;anchor=null
 for(const b of document.querySelectorAll('[data-pen]'))b.classList.toggle('active',b.dataset.pen===kind)
 $('pick').classList.toggle('active',kind==='pick');draw()
}
for(const b of document.querySelectorAll('[data-pen]'))b.onclick=()=>tool(b.dataset.pen)
$('undo').onclick=()=>{if(anchor)anchor=null;else art.pop();draw()}
$('erase').onclick=()=>{art=[];anchor=null;draw()}
function overlay(w,h,dx,y,min,max){
 const from=+$('pan').value
 scale={w,h,dx,from,min,max}
 const X=a=>((a-from)/step+.5)*dx
 const pt=p=>[X(p.i),y(p.p)]
 ctx.save();ctx.beginPath();ctx.rect(0,0,w,h+22);ctx.clip()
 function line(x,y,u,v){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke()}
 ctx.strokeStyle='#456ac6';ctx.lineWidth=1.4
 for(const [type,a,b] of anchor&&mouse?[...art,[pen,anchor,mouse]]:art){
   let [x1,y1]=pt(a),[x2,y2]=pt(b)
   if(type==='line')line(x1,y1,x2,y2)
   if(type==='level')line(0,y1,w,y1)
   if(type==='box'){ctx.fillStyle='#547ae322';ctx.fillRect(x1,y1,x2-x1,y2-y1);ctx.strokeRect(x1,y1,x2-x1,y2-y1)}
   if(type==='fib')for(let r of [0,.236,.382,.5,.618,.786,1]){
     const yy=y2+(y1-y2)*r;line(x1,yy,x2,yy);ctx.fillStyle='#33549a';ctx.fillText(r,Math.min(x1,x2)+2,yy-3)
   }
 }
 if(step===1)rows.forEach((r,i)=>{
   if(!r[5])return
   ctx.fillStyle=r[5]>0?'#008a70':'#cd3659'
   ctx.fillText(r[5]>0?'▲':'▼',X(from+i)-4,y(r[5]>0?r[3]:r[2])+(r[5]>0?12:-5))
 })
 ctx.restore()
 if(mouse){
   let x=X(mouse.i),v=y(mouse.p),row=rows[Math.floor((mouse.i-from)/step)]
   if(!row)return
   ctx.save();ctx.setLineDash([4,4]);ctx.strokeStyle='#7c8a9e'
   line(0,v,w,v);line(x,0,x,h+15);ctx.restore()
   ctx.fillStyle='#19334a';ctx.fillRect(w,v-9,81,18);ctx.fillStyle='#fff';ctx.fillText(+mouse.p.toPrecision(7),w+3,v+4)
   $('legend').textContent=date(row[0])+'   '+row.slice(1,5).map((x,i)=>'OHLC'[i]+' '+Number(x.toPrecision(7))).join('  ')
 }
}
function point(e){
 let {from,dx,w,min,max,h}=scale
 return {i:from+Math.max(0,Math.min(rows.length-1,Math.floor(e.offsetX/dx)))*step,p:max-(e.offsetY-12)*(max-min||1)/h}
}
canvas.onpointerdown=e=>{
 if(isEq||!scale||!rows)return
 canvas.setPointerCapture(e.pointerId)
 let p=point(e)
 if(pen==='pick'){limit=Math.min(total,p.i+1);tool('hand');replay();return}
 if(pen==='hand')drag={x:e.offsetX,from:scale.from}
 else if(anchor||pen==='level'){art.push([pen,anchor||p,p]);tool('hand')}
 else anchor=p
}
canvas.onpointermove=e=>{
 if(!scale||!rows||isEq)return
 mouse=point(e)
 if(drag)view(n,drag.from-(e.offsetX-drag.x)*n/scale.w)
 else draw()
}
canvas.onlostpointercapture=()=>drag=null
canvas.onpointerleave=()=>{mouse=null;draw()}
canvas.onwheel=e=>{
 if(!scale||isEq)return
 e.preventDefault()
 const next=Math.max(20,Math.min(limit||total,n*(e.deltaY>0?1.25:.8)))
 view(next,+$('pan').value+(n-next)*e.offsetX/scale.w)
}
function stop(){clearInterval(timer);timer=null;$('play').textContent='▶ เล่น'}
function sync(){
 $('clock').textContent=limit?fmt(limit)+' / '+fmt(total):''
 $('next').disabled=$('play').disabled=!limit||limit>=total
}
function replay(){
 mouse=null;isEq=false;sync()
 view(Math.min(n,limit||total),(limit||total)-n)
 if(limit>=total)stop()
 if(!timer)run()
}
$('pick').onclick=()=>{stop();tool('pick')}
$('next').onclick=()=>{stop();if(limit<total){limit++;replay()}}
$('play').onclick=()=>{
 if(timer){stop();run();return}
 $('play').textContent='Ⅱ หยุด'
 timer=setInterval(()=>{if(limit<total){limit++;replay()}},+$('speed').value)
}
$('speed').onchange=()=>{if(timer){stop();$('play').click()}}
$('latest').onclick=()=>{stop();limit=0;tool('hand');replay()}
loadFile()
