import * as T from 'three'
import {pitch} from './models.js'

const colors={freight:0xffae42,passenger:0x50edff,express:0xe697ff}
const speed={freight:1.55,passenger:2.4,express:4.1}
const up=new T.Vector3(0,1,0)

function alignment(a,b) {
  const start=new T.Vector3(a.x*pitch,-1,a.z*pitch)
  const end=new T.Vector3(b.x*pitch,-1,b.z*pitch)
  const length=start.distanceTo(end)
  const normal=end.clone().sub(start).cross(up).normalize()
  const control=start.clone().lerp(end,.5)
  // Prefer the outside of the station, independent of travel direction.
  if(control.dot(normal)<0) normal.negate()
  control.addScaledVector(normal,2*Math.min(12,2+length*.22))
  control.y-=2*Math.min(4.5,1.15+length*.055)
  return new T.QuadraticBezierCurve3(start,control,end)
}

function route({a,b,kind,online,passenger,freight,traffic,excess},low) {
  const curve=alignment(a,b)
  const distance=curve.getLength()
  const steps=Math.min(96,Math.ceil(distance/(low?4:2.5))*2)
  const trains=Math.min(Math.max(passenger&&freight?2:1,Math.ceil(traffic/2)),Math.floor(distance/3.6),low?3:5)
  const service=Array.from({length:trains},(_,i)=>traffic===0?'express':
    i*traffic<trains*passenger&&(!freight||i<trains-1)?'passenger':'freight')
  const color=excess?0xff4933:colors[traffic?service[0]:kind]
  return {curve,distance,steps,service,online,pace:6/(6+excess),color:online?color:0x475465}
}

export function createHighways(scene) {
  const cube=new T.BoxGeometry()
  const metal=new T.MeshStandardMaterial({roughness:.43,metalness:.32})
  const light=new T.MeshBasicMaterial({toneMapped:false})
  const batches=[]
  const pose=new T.Object3D(), tint=new T.Color()
  const position=new T.Vector3(), tangent=new T.Vector3(), side=new T.Vector3()
  const offset=new T.Vector3(), basis=new T.Matrix4(), vertical=new T.Vector3()
  let active=[],cars

  const guide=new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({
    transparent:true,opacity:.73,depthTest:false,depthWrite:false,toneMapped:false
  }))
  guide.renderOrder=10
  function preview(line,valid=true) {
    scene.remove(guide)
    guide.geometry.dispose()
    if(!line) return
    guide.geometry=new T.TubeGeometry(alignment(line.a,line.b),64,.24,6,false)
    guide.material.color.setHex(valid?colors[line.kind]:0xff4933)
    scene.add(guide)
  }

  function batch(material,count) {
    const mesh=new T.InstancedMesh(cube,material,count)
    mesh.count=0
    scene.add(mesh)
    batches.push(mesh)
    return mesh
  }
  function frame(curve,t) {
    curve.getPointAt(t,position)
    curve.getTangentAt(t,tangent)
    side.crossVectors(tangent,up).normalize()
    vertical.crossVectors(side,tangent)
    pose.quaternion.setFromRotationMatrix(basis.makeBasis(tangent,vertical,side))
  }
  function box(mesh,color,x,y,z,w,h,d) {
    offset.set(x,y,z).applyQuaternion(pose.quaternion)
    pose.position.copy(position).add(offset)
    pose.scale.set(w,h,d)
    pose.updateMatrix()
    mesh.setMatrixAt(mesh.count,pose.matrix)
    mesh.setColorAt(mesh.count++,tint.setHex(color))
  }

  function rebuild(lines,low) {
    for(const mesh of batches) {
      scene.remove(mesh)
      mesh.dispose()
    }
    batches.length=0
    const routes=lines.filter(({a,b})=>a.x!==b.x||a.z!==b.z).map(line=>route(line,low))
    active=routes.filter(r=>r.online)
    if(!routes.length) return
    const segments=routes.reduce((sum,r)=>sum+r.steps,0)
    const deck=batch(metal,segments*5)
    const lights=batch(light,segments*3)
    for(const {curve,distance,steps,color,online} of routes) {
      const length=distance/steps
      for(let i=0;i<steps;i++) {
        frame(curve,(i+.5)/steps)
        box(deck,online?0x394659:0x222a37,0,0,0,length+.055,.16,1.17)
        for(const s of [-1,1]) {
          box(deck,online?0x91a3b6:0x424957,0,.07,s*.56,length+.11,.17,.085)
          box(lights,color,0,.16,s*.56,length+.11,.032,.072)
        }
        box(lights,color,0,.087,0,length*.53,.018,.036)
        if(i%4===2) {
          frame(curve,i/steps)
          box(deck,0x687789,0,-.17,0,.34,.23,1.53)
          box(deck,0x303d50,0,-.56,0,.25,.62,.49)
        }
      }
    }
    if(!active.length) return
    cars=batch(light,active.reduce((count,r)=>count+r.service.length*18,0))
    cars.frustumCulled=false
    cars.instanceMatrix.setUsage(T.DynamicDrawUsage)
    update(0)
  }

  function update(time) {
    if(guide.parent) guide.material.opacity=.68+.16*Math.sin(time*4)
    if(!active.length) return
    cars.count=0
    for(const {curve,distance,service,pace} of active) {
      const velocity=speed[service.includes('freight')?'freight':service[0]]*pace
      for(let j=0;j<service.length;j++) for(const s of [-1,1]) {
        const kind=service[j],color=colors[kind]
        const phase=time*velocity/distance+(s===1?.26:.64)+j/service.length
        for(let i=0;i<3;i++) {
          const u=(phase+1-i*.84/distance)%1
          frame(curve,s===1?u:1-u)
          const z=s*.285
          box(cars,0x344354,0,.22,z,.79,.24,.39)
          box(cars,color,0,.29,z,.72,.095,.406)
          box(cars,kind==='freight'&&i?color:0xe6f4ff,0,.37,z,.68,.09,.38)
        }
      }
    }
    cars.instanceMatrix.needsUpdate=true
    cars.instanceColor.needsUpdate=true
  }
  return {rebuild,update,preview}
}
