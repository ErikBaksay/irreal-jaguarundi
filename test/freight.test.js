import {test} from 'node:test'
import assert from 'node:assert/strict'
import {start,acceptFreight,currentFreight,tick,loadSave} from '../src/sim.js'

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
