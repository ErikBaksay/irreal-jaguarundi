import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {block,start,stats,network,loadSave,recycle,upgrade} from '../src/sim.js'
import {addService} from '../src/transit.js'
import {createHighways} from '../src/highways.js'
import {meridian} from '../src/meridian.js'

test('roads serve workplaces, share capacity and restore service after reconnection',()=>{
  const s=start(true)
  const [,home,,,dock]=s.blocks
  const road=block('link',1,1),mine=block('mine',2,1)
  assert.match(addService(s,network(s),home,dock),/Connect/)
  s.blocks.push(road,mine)
  const net=network(s)
  assert.ok(stats(s).transit.ports.has(dock))
  assert.equal(addService(s,net,home,dock),undefined)
  assert.equal(addService(s,net,home,mine),undefined)
  assert.match(addService(s,net,home,dock),/already/)
  assert.match(recycle(s,home),/bus/)
  const n=stats(s)
  assert.deepEqual(n.transit.lines.map(l=>l.riders),[8,4])
  assert.equal(n.active.get(dock),1.65)
  assert.equal(n.active.get(mine),1.4)
  assert.equal(upgrade(s,road),undefined)
  assert.equal(stats(s).transit.riders,16)
  road.off=true
  assert.equal(stats(s).transit.riders,0)
  assert.equal(stats(s).active.get(mine),1)
  road.off=false
  s.crew=5
  assert.deepEqual(stats(s).transit.lines.map(l=>l.riders),[5,0])
  s.services.reverse()
  assert.equal(stats(s).transit.jobs.get(mine),5)
  assert.deepEqual(loadSave(JSON.stringify(s)),s)
  s.services.push(['1,1','1,0'])
  assert.throws(()=>loadSave(JSON.stringify(s)),/bus line/)
})

test('Meridian buses reroute around closures and all vehicle transforms stay finite',()=>{
  const city=meridian()
  const t=stats(city).transit
  assert.equal(t.riders,24)
  const route=t.lines[0]
  assert.equal(route.path.length,3)
  route.path[1].off=true
  assert.equal(stats(city).transit.lines[0].path.length,7)
  const scene=new Scene(),roads=createHighways(scene)
  for(const low of [false,true]) {
    roads.rebuild(t,low)
    assert.equal(scene.children.length,3)
    for(const time of [0,1,7,23,101]) {
      roads.update(time)
      for(const mesh of scene.children) assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
    }
    roads.update(105,[])
    assert.equal(scene.children.at(-1).count,0)
  }
  roads.rebuild({roads:[],lines:[]},false)
  assert.equal(scene.children.length,0)
})
