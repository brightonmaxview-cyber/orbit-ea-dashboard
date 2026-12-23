const $=id=>document.getElementById(id),canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d')
const fmt=x=>x.toLocaleString('en-US',{maximumFractionDigits:2}),date=x=>new Date(x).toISOString().slice(0,16).replace('T',' ')
let worker,total=0,n,rows,curve,step,isEq=false,source
function view(len,from){
 if(!total)return
 n=Math.min(limit||total,Math.max(20,Math.round(len)))
 $('pan').max=(limit||total)-n
 $('pan').value=Math.min((limit||total)-n,Math.max(0,Math.round(from)))
 worker.postMessage({type:'view',from:+$('pan').value,n})
}
function run(){
 if(!total)return
 let data=Object.fromEntries(new FormData($('settings')))
 for(let k of ['size','capital','cost','fast','slow','look','rr'])data[k]=Number(data[k])
 if(data.model==='sweep'){data.fast=20;data.slow=50}
 $('summary').textContent='กำลังคำนวณ…'
 worker.postMessage({...data,limit})
}
function loadFile(file){
 stop();limit=0;art=[];worker?.terminate()
 worker=new Worker(URL.createObjectURL(new Blob(['('+engine.toString()+')()'],{type:'text/javascript'})))
 total=0;rows=curve=null;isEq=false
 $('name').textContent=file?.name||'EURUSD · จำลอง'
 $('total').textContent='กำลังอ่าน…'
 $('summary').textContent=$('legend').textContent=''
 for(let k of ['net','rate','count','dd'])$(k).textContent='—'
 document.querySelector('tbody').replaceChildren()
 ctx.clearRect(0,0,canvas.width,canvas.height)
 worker.onmessage=({data:r})=>{
   if(r.type==='error'){
     if(!total)$('total').textContent='อ่านไฟล์ไม่ได้'
     $('summary').textContent=r.message
     for(let k of ['net','rate','count','dd'])$(k).textContent='—'
     document.querySelector('tbody').replaceChildren()
     curve=null;isEq=false;draw();return
   }
   if(r.type==='loaded'){
     total=r.total;setupFrame(r)
     $('total').textContent=fmt(total)+' แท่ง'
     $('settings').elements.start.value=date(r.first).slice(0,10)
     $('settings').elements.end.value=date(r.last).slice(0,10)
     view(130,total-130);run()
   }else if(r.type==='view'){rows=r.rows;step=r.step;draw()}
   else{
     curve=r.curve;view(n||130,resetView?total-(n||130):+$('pan').value);resetView=false
     $('summary').textContent=fmt(r.bars)+' แท่ง'
     $('net').textContent=fmt(r.net);$('net').style.color=r.net<0?'#c94559':'#087968'
     $('dd').textContent=fmt(r.dd*100)+'%';$('rate').textContent=r.count?fmt(r.wins*100/r.count)+'%':'—'
     $('count').textContent=fmt(r.count)
     document.querySelector('tbody').innerHTML=r.trades.map(([a,b,d,p,q,x])=>'<tr>'+[date(a),date(b),d>0?'Buy':'Sell',+p.toPrecision(8),+q.toPrecision(8),fmt(x)].map(y=>'<td>'+y+'</td>').join('')+'</tr>').join('')
     draw()
   }
 }
 worker.onerror=()=>{$('summary').textContent='เกิดข้อผิดพลาดในการประมวลผล'}
 worker.postMessage({type:'load',file})
}
function draw(){
 let data=isEq?curve:rows
 if(!data)return
 $('zoom').style.display=isEq?'none':'flex'
 $('price').classList.toggle('active',!isEq);$('equity').classList.toggle('active',isEq)
 $('legend').textContent=date(data[0][0])+' — '+date(data.at(-1)[0])+(isEq?' • Equity':step>1?' • รวม '+step+' แท่ง':'')
 let w=canvas.clientWidth-82,h=canvas.clientHeight-42,k=devicePixelRatio
 canvas.width=canvas.clientWidth*k;canvas.height=canvas.clientHeight*k;ctx.scale(k,k)
 let max=Math.max(...data.map(r=>r[isEq?1:2])),min=Math.min(...data.map(r=>r[isEq?1:3]))
 let dx=w/data.length,y=p=>12+(max-p)/(max-min||1)*h
 ctx.font='11px monospace';ctx.fillStyle='#65768b'
 for(let i=0;i<=5;i++){
   let v=12+h*i/5
   ctx.strokeStyle='#e7edf3';ctx.beginPath();ctx.moveTo(0,v);ctx.lineTo(w,v);ctx.stroke()
   ctx.fillText(+(max-(max-min)*i/5).toPrecision(7),w+6,v+4)
 }
 for(let i=0;i<Math.max(1,Math.floor(w/110));i++){
   let a=Math.floor(i*data.length/Math.floor(w/110))
   if(data[a])ctx.fillText(date(data[a][0]).slice(5),dx*a,h+32)
 }
 ctx.beginPath()
 data.forEach((r,i)=>{
   let x=dx*(i+.5)
   if(isEq){ctx.lineTo(x,y(r[1]));return}
   let [,a,b,d,e]=r
   ctx.fillStyle=ctx.strokeStyle=e>=a?'#049782':'#e35669'
   ctx.beginPath();ctx.moveTo(x,y(b));ctx.lineTo(x,y(d));ctx.stroke()
   ctx.fillRect(x-dx*.34,y(Math.max(a,e)),dx*.68,Math.max(1,Math.abs(y(a)-y(e))))
 })
 if(!isEq)overlay(w,h,dx,y,min,max)
 if(isEq){ctx.strokeStyle='#087968';ctx.lineWidth=2;ctx.stroke()}
}
$('price').onclick=()=>{isEq=false;draw()}
$('equity').onclick=()=>{if(curve){isEq=true;draw()}}
$('pan').oninput=e=>view(n,+e.target.value)
$('all').onclick=()=>view(total,0)
$('plus').onclick=()=>view(n/2,+$('pan').value+n/2)
$('minus').onclick=()=>view(n*2,+$('pan').value-n)
$('import').onclick=()=>$('file').click()
$('file').onchange=e=>{if(e.target.files.length)loadFile(e.target.files[0]);e.target.value=''}
$('sample').onclick=()=>loadFile()
$('settings').onsubmit=e=>{e.preventDefault();run()}
new ResizeObserver(draw).observe(canvas)
