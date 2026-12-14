import test from 'node:test'
import assert from 'node:assert/strict'
import {start,blueprint,placeDistrict,loadSave,block,network} from '../src/sim.js'

test('rotated districts keep internal bus lines, upgrades and operating settings',()=>{
  const s=start(true)
  const [core,home,,garden,port]=s.blocks
  Object.assign(port,{level:3,paint:'#ff9900',glow:'#82edff',route:2,priority:true})
  s.blocks.push(block('link',1,1))
  s.services=[['0,1','1,0']]
  const copy=blueprint(s,port,1)
  assert.equal(copy.blocks.length,5)
  assert.equal(copy.lines.length,1)
  assert.deepEqual(blueprint(s,home,0).blocks,[{...home,x:0,z:0}])
  for(let rot=0;rot<4;rot++) {
    const city=structuredClone(s)
    const site=[...network(city).sites.values()].find(({x,z})=>!placeDistrict(city,copy,x,z,rot))
    assert.ok(site)
    const dock=city.blocks.slice(-5).find(b=>b.type==='dock')
    assert.deepEqual(dock,{...port,x:dock.x,z:dock.z,rot})
    assert.equal(city.services.length,2)
    assert.deepEqual(loadSave(JSON.stringify(city)),city)
  }
})
test('district purchase is atomic and charges the full upgrade price',()=>{
  const s=start(),home=s.blocks[1]
  home.level=3
  const copy=blueprint(s,home,0)
  assert.deepEqual(copy.cost,{cash:2400,alloy:160})
  const group=blueprint(s,s.blocks[4],1)
  const before=structuredClone(s)
  assert.match(placeDistrict(s,group,-2,0,0),/overlap/)
  assert.deepEqual(s,before)
  s.cash=2399
  assert.match(placeDistrict(s,copy,-2,0,0),/credits/)
  assert.equal(s.blocks.length,6)
  s.cash=2400
  assert.equal(placeDistrict(s,copy,-2,0,0),undefined)
  assert.equal(s.cash,0)
  assert.equal(s.alloy,160)
})
