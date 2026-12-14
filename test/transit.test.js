import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {start,stats,highway} from '../src/sim.js'
import {createHighways} from '../src/highways.js'

test('mixed traffic reroutes when a shortcut opens or loses power',()=>{
  const s=start(true)
  const [hub,home,solar,farm,port]=s.blocks
  home.level=port.level=solar.level=3
  for(const stop of [home,farm,port]) assert.equal(highway(s,hub,stop),undefined)
  const before=stats(s)
  const trunk=before.transit.lines[2]
  assert.equal(trunk.passenger,6)
  assert.equal(trunk.freight,3)
  assert.equal(before.transit.surcharge,120)
  assert.equal(highway(s,home,port),undefined)
  const after=stats(s)
  assert.deepEqual(after.transit.lines.map(l=>l.traffic),[0,3,3,6])
  assert.equal(after.cash-before.cash,120)
  s.blocks[5].off=true
  farm.level=3
  home.level=2
  // Leave enough power for the three hub links but not the shortcut.
  solar.level=2
  const outage=stats(s)
  assert.equal(outage.transit.lines[3].traffic,0)
  assert.equal(outage.transit.surcharge,80)
  const scene=new Scene(),roads=createHighways(scene)
  for(const low of [false,true]) {
    roads.rebuild(before.transit.lines,low)
    roads.update(37)
    const cars=scene.children.at(-1)
    assert.ok(cars.count>3*18)
    assert.equal(cars.count,cars.instanceMatrix.count)
    assert.ok(cars.instanceMatrix.array.every(Number.isFinite))
  }
  roads.rebuild([],false)
  assert.equal(scene.children.length,0)
})

test('highway preview matches construction without changing the saved city',()=>{
  const s=start(),before=structuredClone(s)
  const forecast=stats({...s,lines:[['0,1','1,0']]})
  const scene=new Scene(),roads=createHighways(scene)
  roads.preview(forecast.transit.lines[0])
  roads.update(1)
  const path=scene.children[0].geometry.parameters.path
  assert.deepEqual(path.getPoint(0).toArray(),[0,-1,7.6])
  assert.deepEqual(path.getPoint(1).toArray(),[7.6,-1,0])
  assert.deepEqual(s,before)
  roads.preview(null)
  assert.equal(scene.children.length,0)
  assert.equal(highway(s,s.blocks[1],s.blocks[4]),undefined)
  const actual=stats(s)
  assert.equal(actual.beds,forecast.beds)
  assert.equal(actual.cash,forecast.cash)
  assert.deepEqual(actual.transit.lines,forecast.transit.lines)
})
