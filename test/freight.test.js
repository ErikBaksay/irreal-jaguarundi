import {test} from 'node:test'
import assert from 'node:assert/strict'
import {start,acceptFreight,currentFreight,tick,loadSave,trade,balanceRoute} from '../src/sim.js'

function cycle(s) {
  for(let i=0;i<60;i++) tick(s)
}
test('contract takes priority, survives reload and pays on the last departure',()=>{
  let s=start()
  s.food=500
  s.blocks.find(b=>b.type==='dock').route=0
  assert.equal(acceptFreight(s,0),undefined)
  const order=currentFreight(s)
  cycle(s)
  assert.equal(s.freight.sent,1)
  assert.equal(s.traded,1)
  s=loadSave(JSON.stringify(s))
  assert.equal(currentFreight(s).name,order.name)
  cycle(s)
  cycle(s)
  assert.equal(s.freight,undefined)
  assert.equal(s.deliveries,1)
  assert.equal(s.science,order.science)
  assert.equal(s.traded,3)
})
test('missing ore leaves room for imports and partial orders expire without science',()=>{
  const s=start()
  s.blocks.find(b=>b.type==='dock').route=4
  acceptFreight(s,1)
  cycle(s)
  assert.equal(s.freight.sent,0)
  assert.equal(s.ore,40)
  cycle(s)
  assert.equal(s.freight.sent,1)
  cycle(s)
  assert.equal(s.freight,undefined)
  assert.equal(s.science,0)
  assert.equal(s.traded,3)
})
test('invalid freight progress cannot be imported',()=>{
  const s=start()
  acceptFreight(s,0)
  s.freight.sent=3
  assert.throws(()=>loadSave(JSON.stringify(s)),/Invalid freight/)
})

test('reserves protect freight inputs, fixed routes and cash but allow manual trades',()=>{
  const s=start()
  const dock=s.blocks.find(b=>b.type==='dock')
  dock.route=1
  s.reserves={food:1000,alloy:320,cash:10000}
  acceptFreight(s,0)
  cycle(s)
  assert.equal(s.freight.sent,0)
  assert.equal(s.traded,0)
  assert.equal(trade(s,1),undefined)
  assert.ok(s.alloy<320)
  dock.route=0
  cycle(s)
  assert.equal(s.traded,1)
  s.reserves.food=0
  s.reserves.alloy=0
  cycle(s)
  assert.equal(s.traded,2)
})

test('balance ports prioritize shortages and keep one spare lot after exports',()=>{
  const s=start()
  const dock=s.blocks.find(b=>b.type==='dock')
  dock.route='balance'
  dock.level=3
  s.reserves={food:120,ore:40,alloy:250}
  assert.equal(balanceRoute(s),4)
  assert.deepEqual(loadSave(JSON.stringify(s)),s)
  cycle(s)
  assert.equal(s.ore,40)
  assert.ok(s.food>=120)
  assert.equal(s.traded,3)
  s.food=120
  s.alloy=299
  assert.equal(balanceRoute(s),undefined)
  s.alloy=300
  assert.equal(balanceRoute(s),1)
  s.reserves.cash=s.cash
  s.food=0
  assert.equal(balanceRoute(s),1)
  s.reserves.food=-1
  assert.throws(()=>loadSave(JSON.stringify(s)),/reserves/)
})

test('express bonds respect reserves, pay on the second departure and reset on default',()=>{
  let s=start()
  s.food=500
  s.blocks.find(b=>b.type==='dock').level=2
  s.reserves={cash:s.cash}
  assert.match(acceptFreight(s,0,true),/bond/)
  assert.equal(s.freight,undefined)
  delete s.reserves
  const standard=structuredClone(s)
  acceptFreight(standard,0)
  assert.equal(acceptFreight(s,0,true),undefined)
  const {bond,premium}=currentFreight(s)
  assert.equal(s.cash,standard.cash-bond)
  cycle(s)
  s=loadSave(JSON.stringify(s))
  assert.equal(currentFreight(s).remaining,1)
  cycle(s)
  cycle(standard)
  cycle(standard)
  assert.ok(Math.abs(s.cash-standard.cash-premium)<1e-6)
  assert.equal(s.expressStreak,1)
  assert.equal(acceptFreight(s,0,true),undefined)
  const next=currentFreight(s)
  assert.equal(next.premium,Math.round(next.bond*1.2))
  s.blocks.find(b=>b.type==='dock').off=true
  cycle(s)
  cycle(s)
  assert.equal(s.freight,undefined)
  assert.equal(s.expressStreak,0)
})
