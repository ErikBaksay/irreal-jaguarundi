import test from 'node:test'
import assert from 'node:assert/strict'
import {model,pitch,hoverHeight} from '../src/models.js'
import {types,canStyle,styles,start,loadSave} from '../src/sim.js'

for(const type of types.filter(t=>t!=='link')) {
  const variants=canStyle(type)?styles:['Standard']
  for(const [style,name] of variants.entries()) test(type+' '+name+' upgrades grow within one tile at both detail settings',()=>{
    for(const low of [false,true]) {
      let count=0,height=0
      for(const level of [1,2,3]) {
        const g=model(type,low,level,style)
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

test('residential architecture survives saves and has distinct silhouettes',()=>{
  const city=start()
  const b=city.blocks.find(b=>b.type==='habitat')
  const silhouettes=new Set()
  for(const style of styles.keys()) {
    b.style=style
    const saved=loadSave(JSON.stringify(city)).blocks.find(block=>block.type===b.type)
    assert.equal(saved.style,style)
    const g=model(b.type,false,1,style)
    const pos=g.attributes.position
    let extent=0
    for(let i=0;i<pos.count;i++) {
      if(pos.getY(i)>1) extent=Math.max(extent,pos.getX(i))
    }
    silhouettes.add(extent.toFixed(2))
  }
  assert.equal(silhouettes.size,styles.length)
  b.style=styles.length
  assert.throws(()=>loadSave(JSON.stringify(city)),/Invalid module/)
})

test('bridge fleet floats above the raised couplers throughout its hover cycle',()=>{
  for(const low of [false,true]) {
    const bridge=model('bridge',low)
    bridge.computeBoundingBox()
    for(const kind of ['cart','van','truck']) {
      const g=model(kind,low)
      g.computeBoundingBox()
      const y=g.boundingBox.min.y+.07
      assert.ok(y+hoverHeight(0,.75)>bridge.boundingBox.max.y)
      assert.ok(hoverHeight(0,.25)>hoverHeight(0,.75))
    }
  }
})
