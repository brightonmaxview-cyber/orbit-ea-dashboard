function engine(){
 let t=[],o=[],c=[],h=[],l=[],sample=false
 function add(time,a,b,d,e){
   if(![time,a,b,d,e].every(Number.isFinite)||!(d>0)||b<Math.max(a,e)||d>Math.min(a,e)||time<=t.at(-1))throw Error('ตรวจสอบ OHLC และเรียงเวลาเก่าไปใหม่ ห้ามซ้ำ')
   t.push(time);o.push(a);h.push(b);l.push(d);c.push(e)
 }
 function generate(){
   let seed=43,p=1.09,dt=Date.UTC(2022,0,3)
   const rand=()=> (seed=seed*16807%2147483647)/2147483647
   for(let i=0;i<100000;i++,dt+=900000){
     if(new Date(dt).getUTCDay()===6)dt+=172800000
     let a=p;p+=(rand()-.5)*.001+Math.sin(i/65)*.000025
     add(dt,a,Math.max(a,p)+rand()*.0003,Math.min(a,p)-rand()*.0003,p)
   }
 }
 async function parse(file){
   let rest='',sep,cols,n=0
   function row(s){
     n++
     if(!s.trim())return
     sep??=s.includes('\t')?'\t':s.includes(';')?';':','
     let v=s.replace(/["<>]/g,'').trim().toLowerCase().split(sep).map(x=>x.trim())
     if(!cols){
       cols=['date','time','open','high','low','close'].map(k=>v.indexOf(k))
       if(cols[0]<0&&cols[1]<0)cols[1]=v.indexOf('datetime')
       if(cols.slice(2).includes(-1)||Math.max(...cols.slice(0,2))<0)throw Error('ต้องมีหัวตาราง Date หรือ Time และ Open High Low Close')
       return
     }
     let [date,time,...prices]=cols.map(i=>v[i])
     let stamp=[date,time].filter(Boolean).join('T').replace(/^(\d{4})[./](\d\d)[./](\d\d)/,'$1-$2-$3').replace(' ','T').toUpperCase()
     if(stamp.length===10)stamp+='T00:00'
     if(!/(Z|[+-]\d\d:\d\d)$/.test(stamp))stamp+='Z'
     try{add(Date.parse(stamp),...prices.map(x=>x?Number(x):NaN))}catch(e){throw Error('แถว '+n+' '+e.message)}
   }
   let stream=file.stream().pipeThrough(new TextDecoderStream()).getReader()
   for(;;){
     let {done,value}=await stream.read()
     if(done)break
     let lines=(rest+value).split('\n');rest=lines.pop();lines.forEach(row)
   }
   row(rest)
 }
 let base,period,marks=[]
 function timeframe(minutes){
   ;[t,o,h,l,c]=base
   if(minutes&&minutes!==period){
     const [T,O,H,L,C]=base
     t=[];o=[];h=[];l=[];c=[]
     let unit=minutes*60000
     for(let i=0;i<T.length;i++){
       let time=Math.floor(T[i]/unit)*unit,j=t.length-1
       if(t[j]!==time)add(time,O[i],H[i],L[i],C[i])
       else{h[j]=Math.max(h[j],H[i]);l[j]=Math.min(l[j],L[i]);c[j]=C[i]}
     }
   }
   marks=[]
   postMessage({type:'loaded',total:t.length,first:t[0],last:t.at(-1),sample,period,minutes:minutes||period})
 }
 function run({fast,slow,size,cost,start,end,capital,model,rr=2,look=20,limit}){
   if(!Number.isInteger(fast)||!Number.isInteger(slow)||fast<1||fast>=slow||size<=0||cost<0||capital<=0||![size,cost,capital].every(Number.isFinite))throw Error('ตรวจสอบค่า SMA เร็ว < SMA ช้า และเงินทุน / จำนวนหน่วย')
   let a=start?t.findIndex(x=>x>=Date.parse(start)):0,b=end?t.findLastIndex(x=>x<Date.parse(end)+86400000):t.length-1
   const sweep=model==='sweep'
   if(limit)b=Math.min(limit-1,b)
   if(sweep&&(!Number.isInteger(look)||look<2||look>500||!(rr>0)))throw Error('ตรวจสอบช่วงย้อนหลังและ R')
   if(a<0||b-a+1<(sweep?look:slow)+2)throw Error('ข้อมูลในช่วงนี้ไม่พอสำหรับ SMA')
   let cash=capital,peak=cash,dd=0,f=0,s=0,prev,signal=0,pos=0,entry,at,wins=0,count=0,trades=[],curve=[]
   marks=[]
   let sl,tp
   function close(i,p){
     let net=(pos*(p-entry)-cost)*size
     cash+=net;wins+=+(net>0);count++
     trades.push([t[at],t[i],pos,entry,p,net])
     if(trades.length>200)trades.splice(0,100)
     pos=0
   }
   for(let i=a;i<=b;i++){
     if(sweep){
       if(!pos&&i>=a+look+2){
         const j=i-2,k=i-1
         let lo=Infinity,hi=-Infinity
         for(let u=j-look;u<j;u++){lo=Math.min(lo,l[u]);hi=Math.max(hi,h[u])}
         let buy=l[j]<lo&&c[j]>lo&&c[k]>h[j]&&c[k]>o[k]
         let sell=h[j]>hi&&c[j]<hi&&c[k]<l[j]&&c[k]<o[k]
         let side=buy?1:sell?-1:0
         sl=buy?Math.min(l[j],l[k]):Math.max(h[j],h[k])
         if(side*(o[i]-sl)>cost){
           pos=side;entry=o[i];at=i;tp=entry+(entry-sl)*rr
           marks[i]=pos
         }
       }
       if(pos){
         let low=pos>0?l[i]:h[i],high=pos>0?h[i]:l[i]
         if(pos*(o[i]-sl)<=0)close(i,o[i])
         else if(pos*(o[i]-tp)>=0)close(i,tp)
         else if(pos*(low-sl)<=0)close(i,sl)
         else if(pos*(high-tp)>=0)close(i,tp)
       }
     }else{
     if(signal&&signal!==pos){
       if(pos)close(i,o[i])
       marks[i]=signal;pos=signal;entry=o[i];at=i
     }
     f+=c[i]-(i-a>=fast?c[i-fast]:0)
     s+=c[i]-(i-a>=slow?c[i-slow]:0)
     signal=0
     if(i-a>=slow-1){
       let diff=f/fast-s/slow
       if(Math.abs(diff)<1e-12)diff=0
       signal=prev<=0&&diff>0?1:prev>=0&&diff<0?-1:0
       prev=diff
     }
     }
     if(i===b&&pos)close(i,c[i])
     let eq=cash+(pos?(pos*(c[i]-entry)-cost)*size:0)
     peak=Math.max(peak,eq);dd=Math.max(dd,1-eq/peak)
     if((i-a)%Math.ceil((b-a+1)/1600)===0||i===b)curve.push([t[i],eq])
   }
   postMessage({type:'result',net:cash-capital,dd,count,wins,trades:trades.slice(-100).reverse(),curve,bars:b-a+1})
 }
 onmessage=async({data:m})=>{
   try{
     if(m.type==='load'){
       t=[];o=[];h=[];l=[];c=[];sample=!m.file
       if(sample)generate();else await parse(m.file)
       if(!t.length)throw Error('ไม่พบข้อมูล')
       base=[t,o,h,l,c]
       let min=Infinity
       for(let i=1;i<t.length;i++)min=Math.min(min,t[i]-t[i-1])
       period=min/60000
       timeframe(0)
     }else if(m.type==='frame')timeframe(m.minutes)
   else if(m.type==='view'){
       let rows=[],step=Math.ceil(m.n/600)
       for(let i=m.from;i<m.from+m.n;i+=step){
         let j=Math.min(i+step,m.from+m.n),hi=h[i],lo=l[i]
         for(let k=i+1;k<j;k++){hi=Math.max(hi,h[k]);lo=Math.min(lo,l[k])}
         rows.push([t[i],o[i],hi,lo,c[j-1],step===1?marks[i]:0])
       }
       postMessage({type:'view',rows,step})
     }else run(m)
   }catch(e){postMessage({type:'error',message:e.message})}
 }
}
