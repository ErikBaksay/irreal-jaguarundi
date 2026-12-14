import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {block,start,stats,network,loadSave,recycle,upgrade,tick,rankService} from '../src/sim.js'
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
  assert.match(recycle(s,home),/transport/)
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
  assert.throws(()=>loadSave(JSON.stringify(s)),/transport line/)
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
      for(const mesh of scene.children) {
        assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
        mesh.geometry.computeBoundingBox()
        const {min,max}=mesh.geometry.boundingBox
        for(let i=0;i<mesh.count;i++) {
          const y=mesh.instanceMatrix.array[i*16+13]
          assert.ok(y+min.y>.225 && y+max.y<1.765)
        }
      }
    }
    roads.update(105,[])
    assert.equal(scene.children.at(-1).count,0)
  }
  roads.rebuild({roads:[],lines:[]},false)
  assert.equal(scene.children.length,0)
})

test('crossing traffic takes turns and both axes keep moving',()=>{
  const roads=[[0,0],[1,0],[-1,0],[0,1],[0,-1]].map(([x,z])=>block('link',x,z))
  const scene=new Scene(),traffic=createHighways(scene)
  traffic.rebuild({roads,lines:[{path:[roads[1],roads[0],roads[2]],riders:8,color:0xffffff}]},false)
  let horizontal=0,vertical=0
  for(let i=0;i<600;i++) {
    traffic.update(i/10)
    let crossing=0
    for(const mesh of scene.children) for(let j=0;j<mesh.count;j++) {
      const matrix=mesh.instanceMatrix.array
      const x=Math.abs(matrix[16*j+12]),z=Math.abs(matrix[16*j+14])
      if(Math.max(x,z)<2) {
        crossing++
        if(Math.abs(matrix[16*j])>.9) horizontal++
        else vertical++
      }
    }
    assert.ok(crossing<=1)
  }
  assert.ok(horizontal>20&&vertical>20)
})

test('two-tile shuttle does not gridlock with local cars',()=>{
  const roads=[block('link',0,0),block('link',1,0)]
  const scene=new Scene(),traffic=createHighways(scene)
  traffic.rebuild({roads,lines:[{path:roads,riders:6,color:0xffffff}]},false)
  const bus=scene.children.at(-1)
  for(let cycle=0;cycle<4;cycle++) {
    const positions=[]
    for(let i=0;i<100;i++) {
      traffic.update(cycle*10+i/10)
      assert.equal(bus.count,1)
      positions.push(bus.instanceMatrix.array[12])
    }
    assert.ok(Math.max(...positions)-Math.min(...positions)>7)
  }
})

test('truck priority shares capacity with buses and increases port departures',()=>{
  const s=start(true),home=s.blocks[1],dock=s.blocks[4]
  const road=block('link',1,1),mine=block('mine',2,1)
  s.blocks.push(road,mine)
  dock.route=0
  const net=network(s)
  assert.equal(addService(s,net,home,dock),undefined)
  assert.equal(addService(s,net,mine,dock),undefined)
  assert.equal(stats(s).transit.lines[1].reason,'Road full')
  const services=rankService(s,1,0)
  const preview=stats({...s,services},net).transit
  assert.equal(preview.shipments,1)
  assert.equal(preview.riders,6)
  assert.equal(stats(s).transit.shipments,0)
  assert.deepEqual(rankService({services},0,1),s.services)
  s.services=services
  const t=stats(s).transit
  assert.equal(t.riders,6)
  assert.equal(t.loads.get(road),12)
  assert.equal(t.shipments,1)
  assert.deepEqual(loadSave(JSON.stringify(s)),s)
  s.time=59
  tick(s,net)
  assert.equal(s.traded,3)
  upgrade(s,road)
  assert.equal(stats(s).transit.riders,8)
})

test('ore trucks boost extraction and processing within endpoint limits',()=>{
  const s=start(true),dock=s.blocks[4]
  const road=block('link',1,1),mine=block('mine',2,1),forge=block('forge',1,2)
  s.blocks.push(road,mine,forge)
  const net=network(s),base=stats(s)
  assert.match(addService(s,net,forge,mine),/Incompatible/)
  addService(s,net,mine,forge)
  addService(s,net,mine,dock)
  const n=stats(s)
  assert.equal(n.transit.lines[1].reason,'Origin busy')
  assert.equal(n.active.get(forge),base.active.get(forge)+.25)
  assert.equal(n.active.get(mine),base.active.get(mine)+.25)
  assert.equal(n.product,base.product+6)
  assert.equal(n.input,base.input+7.5)
  road.off=true
  assert.equal(stats(s).transit.outbound.size,0)
})

test('trucks divert around a busy shortcut and return after a road upgrade',()=>{
  const s=start(true),home=s.blocks[1],dock=s.blocks[4]
  const shortcut=block('link',1,1),mine=block('mine',1,2)
  const bypass=[2,1,0].map(z=>block('link',2,z))
  s.blocks.push(shortcut,mine,...bypass)
  const net=network(s)
  addService(s,net,home,dock)
  addService(s,net,mine,dock)
  const t=stats(s).transit
  assert.deepEqual(t.lines[1].path,bypass)
  assert.equal(t.lines[1].detour,true)
  assert.equal(t.shipments,1)
  assert.equal(t.loads.get(shortcut),8)
  bypass[1].off=true
  assert.equal(stats(s).transit.lines[1].reason,'Road full')
  bypass[1].off=false
  upgrade(s,shortcut)
  assert.deepEqual(stats(s).transit.lines[1].path,[shortcut])
})

test('buses take a longer route only when it increases ridership',()=>{
  const s=start(true),home=s.blocks[1],dock=s.blocks[4]
  const shortcut=block('link',1,1),mine=block('mine',2,1)
  const bypass=[0,1,2].map(x=>block('link',x,2))
  s.blocks.push(shortcut,mine,...bypass)
  const net=network(s)
  addService(s,net,home,dock)
  addService(s,net,home,mine)
  s.crew=12
  assert.deepEqual(stats(s).transit.lines[1].path,[shortcut])
  s.crew=16
  const t=stats(s).transit
  assert.deepEqual(t.lines[1].path,bypass)
  assert.equal(t.riders,16)
  assert.equal(t.loads.get(shortcut),8)
})
