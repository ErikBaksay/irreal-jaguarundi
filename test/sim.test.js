import assert from 'node:assert/strict'
import { test } from 'node:test'
import {meridian} from '../src/meridian.js'
import {
  afford, build, claim, loadSave, locked, mission, modules, price, recycle,
  start, stats, tick, trade, unlock, upgrade,
} from '../src/sim.js'

test('the Meridian tour has a connected, powered city and a working star gate', () => {
  const city = loadSave(JSON.stringify(meridian()))
  const production = stats(city)
  assert.equal(production.active.size,city.blocks.length)
  assert.equal(production.count.beacon,1)
})

test('a station can complete the authored missions and open a star gate', () => {
  const station = start()
  const waitFor = (ready, goal) => {
    for (let second = 0; second < 3600 && !ready(); second++) tick(station)
    assert.ok(ready(), goal)
  }
  const add = (type, x, z) => {
    waitFor(() => !afford(station, price(type)), 'Afford ' + type)
    assert.equal(build(station, type, x, z), undefined)
    return station.blocks.at(-1)
  }
  const research = type => {
    waitFor(() => station.science >= modules[type].tech, 'Discover ' + type)
    assert.equal(unlock(station, type), undefined)
    assert.equal(locked(station, type), false)
  }
  const claimMission = title => {
    const objective = mission(station, stats(station))
    assert.equal(objective.title, title)
    assert.ok(objective.done, title)
    assert.equal(claim(station), undefined)
  }

  assert.equal(claim(station), 'Objective incomplete')
  assert.equal(station.stage, 0)
  assert.equal(build(station, 'beacon', 2, 0), 'Research required')
  add('habitat', 1, 1)
  claimMission('Room to grow')
  add('mine', -1, 1)
  claimMission('Raw materials')
  add('forge', -2, 1)
  claimMission('Closed loop')
  waitFor(() => station.crew >= 40, 'Grow to 40 residents')
  claimMission('New arrivals')
  assert.equal(trade(station, 2), undefined)
  claimMission('First contact')
  add('lab', -1, -1)
  claimMission('Discovery')
  const solar = station.blocks.find(block => block.type === 'solar')
  waitFor(() => !afford(station, price('solar', solar.level)), 'Afford a solar upgrade')
  assert.equal(upgrade(station, solar), undefined)
  claimMission('Vertical growth')
  research('reactor')
  const reactor = add('reactor', -2, 0)
  claimMission('Clean energy')
  research('tower')
  add('tower', 0, -2)
  claimMission('Skyline')
  add('garden', 0, 2)
  add('garden', 1, 2)
  claimMission('Garden city')
  research('hotel')
  add('hotel', 2, 0)
  claimMission('Destination')
  waitFor(() => station.crew >= 120, 'Grow to 120 residents')
  claimMission('Metropolis')
  research('beacon')
  waitFor(() => !afford(station, price('reactor', reactor.level)), 'Afford a fusion upgrade')
  assert.equal(upgrade(station, reactor), undefined)
  add('beacon', -3, 0)
  claimMission('Beyond the horizon')
  assert.equal(station.stage, mission(station, stats(station)).total)
})

test('recycling requires a route to the core and pays out only on success', () => {
  const station = start()
  assert.equal(build(station, 'link', 2, 0), undefined)
  assert.equal(build(station, 'link', 3, 0), undefined)
  const endpoint = station.blocks.at(-1)
  const bridge = station.blocks.at(-2)
  const before = structuredClone(station)
  assert.match(recycle(station, bridge), /another route/)
  assert.deepEqual(station, before)
  assert.equal(recycle(station, endpoint), undefined)
  assert.equal(recycle(station, bridge), undefined)
  assert.ok(station.cash > before.cash)
  assert.ok(station.alloy > before.alloy)
})

test('brownouts prioritize marked loads and suppress unpowered production', () => {
  const station = start()
  const dock = station.blocks.find(block => block.type === 'dock')
  assert.equal(build(station, 'lab', -1, -1), undefined)
  const lab = station.blocks.at(-1)
  for (const block of station.blocks) {
    if (block.type === 'solar') block.off = true
  }
  const brownout = stats(station)
  assert.ok(brownout.demand > brownout.power)
  assert.ok(brownout.load <= brownout.power)
  assert.equal(brownout.active.has(lab), false)
  assert.equal(brownout.science, 0)

  lab.priority = true
  const prioritized = stats(station)
  assert.ok(prioritized.active.has(lab))
  assert.ok(prioritized.science > 0)
  assert.equal(prioritized.active.has(dock), false)
  assert.match(trade(station, 2), /Power a spaceport/)
})

test('a save round-trips and rejects invalid stock, modules and layouts', () => {
  const station = start()
  const raw = JSON.stringify(station)
  assert.deepEqual(loadSave(raw), station)
  for (const [corrupt, error] of [
    [save => { save.cash = -1 }, /Invalid stock/],
    [save => { save.stage = 0.5 }, /Invalid count/],
    [save => { save.blocks[1].level = 4 }, /Invalid module/],
    [save => { save.blocks[1].z = 0 }, /Invalid layout/],
    [save => { save.blocks[1].z = 99 }, /Invalid layout/],
  ]) {
    const save = JSON.parse(raw)
    corrupt(save)
    assert.throws(() => loadSave(JSON.stringify(save)), error)
  }
})

test('auto trades settle once per powered port level without overdrawing stock', () => {
  const station = start()
  const dock = station.blocks.find(b => b.type === 'dock')
  dock.route = 0
  dock.level = 2
  station.time = 58
  station.cash = 550
  tick(station)
  assert.equal(station.traded, 0)
  tick(station)
  assert.equal(station.traded, 1)
  assert.ok(station.cash > 0 && station.cash < 100)
  assert.equal(Math.floor(station.alloy), 345)
  dock.off = true
  station.cash = 5000
  station.time = 119
  tick(station)
  assert.equal(station.traded, 1)
  dock.route = 999
  assert.throws(() => loadSave(JSON.stringify(station)), /Invalid module/)
})

test('powered highways transfer services and survive saving', async () => {
  const { highway, removeLine } = await import('../src/sim.js')
  const s=start()
  const [core,home,,garden,port]=s.blocks
  assert.equal(highway(s,home,core),undefined)
  assert.equal(highway(s,core,port),undefined)
  assert.equal(stats(s).beds,32)
  assert.match(highway(s,port,core),/Already/)
  assert.match(recycle(s,home),/highways/)
  assert.equal(highway(s,garden,core),undefined)
  assert.ok(stats(s).transit.ports.has(port))
  assert.deepEqual(loadSave(JSON.stringify(s)),s)
  s.blocks.filter(b=>b.type==='solar').forEach(b=>b.off=true)
  assert.deepEqual(stats(s).transit.lines.map(l=>!!l.online),[true,false,true])
  assert.equal(stats(s).beds,24)
  removeLine(s,1)
  s.blocks.forEach(b=>b.off=false)
  assert.equal(stats(s).beds,24)
  s.lines.push(['0,0','99,99'])
  assert.throws(()=>loadSave(JSON.stringify(s)),/highway/)
})
