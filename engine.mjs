import {randomUUID} from 'node:crypto'
export const initial=()=>({prices:[800,1200,1400,950,1600,1900],off:[],start:480,end:1320,blocked:[],orders:[],seq:0,rev:0})
export const day=t=>new Date(t+18000000).toISOString().slice(0,10)
const int=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max
function check(ok,msg='Проверьте данные заказа',status=400){if(!ok)throw Object.assign(new Error(msg),{status})}
const clean=o=>{let {secret,phone,...rest}=o;return rest}
export async function handle(req,store,env,now=Date.now()){
const reply=(obj,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'no-store'}})
try{
check(req.method==='POST'&&req.headers.get('content-type')?.startsWith('application/json'),'POST JSON',405)
const raw=await req.text();check(raw.length<9000)
const b=JSON.parse(raw),op=b.op
const valid=env.COFFEE_OWNER_KEY?.length>=16&&env.COFFEE_BARISTA_KEY?.length>=16&&env.COFFEE_OWNER_KEY!==env.COFFEE_BARISTA_KEY
const owner=valid&&b.key===env.COFFEE_OWNER_KEY,staff=owner||valid&&b.key===env.COFFEE_BARISTA_KEY
const publicOps=['menu','create','track','delay','near','cancel']
if(op!=='menu')check(valid,'Настройте два разных ключа в Netlify',503)
if(!publicOps.includes(op))check(staff,'Проверьте ключ',403)
for(let n=0;n<6;n++){
let old=await store.getWithMetadata('coffee-v1',{type:'json',consistency:'strong'}),d=old?.data||initial()
const minute=Math.floor((now+18000000)/60000)%1440,available=valid&&minute>=d.start&&minute<d.end
const settings={prices:d.prices,off:d.off,start:d.start,end:d.end,available:!!available,rev:d.rev}
if(op==='menu')return reply(settings)
d.orders=d.orders.filter(o=>now-o.created<32*86400000)
for(const o of d.orders){if(o.state<2&&now>o.expiry){o.state=5;o.reason='timeout'}if(o.state>=4&&now-o.created>86400000)o.phone=''}
if(op==='board'){
if(b.owner)check(owner,'Требуется ключ владельца',403)
return reply({...settings,owner:!!owner,today:day(now),blocked:owner?d.blocked:[],orders:d.orders.filter(o=>owner||o.state<4||day(o.created)===day(now)).map(({secret,...o})=>o)})}
let result={ok:true},o=d.orders.find(x=>x.id===b.id)
if(op==='settings'){
check(owner,'Только владелец',403);check(b.rev===d.rev,'Обновите настройки',409)
check(Array.isArray(b.prices)&&b.prices.length===6&&b.prices.every(p=>int(p,200,100000))&&Array.isArray(b.off)&&b.off.every(i=>int(i,0,5))&&int(b.start,0,1438)&&int(b.end,b.start+1,1439))
Object.assign(d,{prices:b.prices,off:b.off,start:b.start,end:b.end});d.rev++
}else if(op==='block'){
check(owner,'Только владелец',403);check(/^7[67]\d{9}$/.test(b.phone));d.blocked=d.blocked.filter(p=>p!==b.phone);if(b.on)d.blocked.push(b.phone)
}else if(op==='create'){
check(typeof b.secret==='string'&&/^[a-f0-9-]{36}$/.test(b.secret))
let dup=d.orders.find(x=>x.secret===b.secret);if(dup)return reply(clean(dup))
check(available,'Сейчас закрыто / Қазір жабық',409)
check(typeof b.name==='string'&&b.name.trim().length>0&&b.name.length<=40&&typeof b.phone==='string')
let phone=b.phone.replace(/[ +()\-]/g,'').replace(/^8/,'7');check(/^7[67]\d{9}$/.test(phone),'Телефон +7 7XX XXX XX XX')
check(!d.blocked.includes(phone)&&!d.orders.some(x=>x.phone===phone&&x.state<4),'Заказ недоступен или уже есть активный заказ',409)
check(int(b.table,0,30)&&[0,10,20,30,45,60].includes(b.wait)&&['cash','qr'].includes(b.pay))
let wait=b.table?0:b.wait
check(minute+wait<d.end,'Позже закрытия / Жабылу уақытынан кейін')
check(Array.isArray(b.bag)&&b.bag.length&&b.bag.length<=10)
let count=0,sum=0,bag=b.bag.map(({i,s,e,q})=>{
check(int(i,0,5)&&int(s,0,2)&&int(e,0,7)&&int(q,1,10)&&(i<3||s===1&&e===0))
check(!d.off.includes(i),'Нет в наличии / Таусылды',409)
count+=q;let unit=d.prices[i]+[-150,0,250][s]+[150,300,350].reduce((a,v,k)=>a+((e>>k)&1?v:0),0);sum+=unit*q;return {i,s,e,q,unit}})
check(count<=10,'Максимум 10 / Ең көбі 10');check(sum===b.sum,'Цены изменились, обновите меню / Мәзірді жаңартыңыз',409)
check(d.orders.length<4000,'Архив заполнен',503)
o={id:randomUUID(),secret:b.secret,num:++d.seq,created:now,eta:now+wait*60000,expiry:now+(wait+45)*60000,table:b.table,near:!!b.table,state:0,name:b.name.trim(),phone,pay:b.pay,bag,sum}
d.orders.unshift(o);result=clean(o)
}else{
check(o,'Заказ не найден',404)
if(publicOps.includes(op)){
check(o.secret===b.secret,'Нет доступа',403)
if(op==='track')return reply(clean(o))
check(o.state<2,'Статус изменился / Күй өзгерді',409)
if(op==='cancel')o.state=5
else{check(!o.table);if(op==='near'){o.near=true;o.eta=now;o.expiry=now+45*60000}
else{let eta=Math.max(now,o.eta)+15*60000;check(eta<=o.created+120*60000&&day(eta)===day(now)&&minute+(eta-now)/60000<d.end,'Перенос недоступен / Кейінге қалдыру мүмкін емес');o.eta=eta;o.expiry=eta+45*60000;o.near=false}}
result=clean(o)
}else{
check(op==='update'&&int(b.state,1,5));check(o.state===b.from&&o.state<4&&(b.state===o.state+1||b.state===5),'Заказ уже изменён',409)
if(b.state===2)check(o.near,'Дождитесь сигнала клиента',409)
if(b.state===4){check(b.paid===true,'Подтвердите оплату');o.paidAt=now}
o.state=b.state
}}
if(old&&!old.etag)throw Error()
let w=await store.setJSON('coffee-v1',d,old?{onlyIfMatch:old.etag}:{onlyIfNew:true})
if(w.modified)return reply(result)
}
return reply({error:'Повторите действие'},409)
}catch(e){return reply({error:e.status?e.message:'Сервис временно недоступен'},e.status||503)}
}
