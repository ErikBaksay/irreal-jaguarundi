import test from 'node:test'
import assert from 'node:assert/strict'
import {model,pitch} from '../src/models.js'
import {types} from '../src/sim.js'

for(const type of types.filter(t=>t!=='link')) {
  test(type+' upgrades grow within one tile at both detail settings',()=>{
    for(const low of [false,true]) {
      let count=0,height=0
      for(const level of [1,2,3]) {
        const g=model(type,low,level)
        g.computeBoundingBox()
        const {min,max}=g.boundingBox
        assert.ok(g.attributes.position.array.every(Number.isFinite))
        assert.ok(Math.max(-min.x,-min.z,max.x,max.z)<pitch/2)
        assert.ok(g.attributes.position.count>count || max.y>height)
        count=g.attributes.position.count
        height=max.y
      }
    }
  })
}
