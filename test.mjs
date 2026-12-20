import {handle} from './engine.mjs'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
const key=randomUUID(),bar=randomUUID(),env={COFFEE_OWNER_KEY:key,COFFEE_BARISTA_KEY:bar}
let blob,t=Date.parse('2026-12-20T07:00Z'),checks=0
const store={async getWithMetadata(){return structuredClone(blob)},async setJSON(k,data,opt){let modified=blob?blob.etag===opt.onlyIfMatch:opt.onlyIfNew;if(modified)blob={etag:randomUUID(),data:structuredClone(data)};return {modified}}}
async function api(op,x={},code=200){let r=await handle(new Request('https://example.org',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,...x})}),store,env,t);let j=await r.json();assert.equal(r.status,code,op+JSON.stringify(j));checks++;return j}
let secret=randomUUID(),body={secret,name:'Test',phone:'77000000000',table:0,wait:10,pay:'qr',bag:[{i:1,s:2,e:7,q:1}],sum:2250}
await api('board',{},403);await api('board',{key:bar,owner:true},403);await api('settings',{key:bar},403)
await api('create',{...body,sum:0},409)
let [a,b]=await Promise.all([api('create',body),api('create',body)]);assert.equal(a.id,b.id)
let id=a.id,ref={id,secret},step=(from,state,code=200,paid=false)=>api('update',{key:bar,id,from,state,paid},code)
await api('track',{id},403);await api('create',{...body,secret:randomUUID()},409)
await step(0,1);await step(1,2,409)
let delayed=await api('delay',ref);assert.equal(delayed.eta,a.eta+900000)
await api('near',ref);await api('delay',ref);await step(1,2,409);await api('near',ref);await step(1,2);await api('cancel',ref,409);await api('delay',ref,409);await step(2,3);await step(3,4,400);await step(3,4,200,true);await step(3,4,409,true)
let board=await api('board',{key});assert.equal(board.orders.length,1);assert.equal(board.orders[0].paidAt,t)
let table=await api('create',{...body,secret:randomUUID(),table:7});assert(table.near);id=table.id;await step(0,1);await step(1,2);await step(2,5)
secret=randomUUID();id=(await api('create',{...body,secret})).id;t+=56*60000;assert.equal((await api('track',{id,secret})).state,5)
await api('settings',{key,prices:board.prices,off:[1],start:400,end:1200,rev:0});await api('create',{...body,secret:randomUUID()},409)
await api('block',{key,phone:body.phone,on:true});await api('create',{...body,secret:randomUUID(),bag:[{i:0,s:1,e:0,q:1}],sum:800},409)
console.log('Passed',checks)
