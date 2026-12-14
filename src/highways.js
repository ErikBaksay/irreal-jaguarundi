import * as T from 'three'
import {planet} from './orbit.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {pitch,canopyGeometry,hoverDrive,hoverHeight} from './models.js'

const lane=.74, paint=0xffffff, glass=0x10151c, graphite=0x0b111c, trim=0x919aa5
const colors=[0xfafafa,0xb7bdc4,0xe2e5e9,0x939ba6,0xf5f7fa]
const V=T.Vector3

// Keep the glass, lift pods and illuminated trim independent of fleet colors.
export function vehicleMaterial() {
  const mat=new T.MeshPhongMaterial({vertexColors:true,shininess:110,specular:0xbac3cb})
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,planet)
    shader.vertexShader='attribute float finish; varying float lit;\n'+shader.vertexShader.replace(
      '#include <color_vertex>',`#include <color_vertex>
      if(finish>0.5) vColor.rgb=color.rgb;
      lit=1.0-step(.5,abs(finish-1.0));`)
    shader.fragmentShader='uniform vec3 nadir; uniform float horizon; varying float lit;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      totalEmissiveRadiance+=diffuseColor.rgb*(lit*2.1+.06);`)
      .replace('#include <opaque_fragment>',`
        vec3 eye=normalize(vViewPosition);
        vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
        float sky=horizon-dot(ray,nadir);
        float rim=pow(1.-clamp(dot(eye,normal),0.,1.),3.);
        outgoingLight+=vec3(.75,.85,1.)*(.18*rim+.34*exp(-abs(sky)*24.)+.055*(1.-smoothstep(-.1,.1,sky)));
        #include <opaque_fragment>`)
  }
  return mat
}

function vehicleGeometry(kind,low) {
  const bus=kind==='bus',truck=kind==='truck',car=!truck&&!bus
  const length=bus?2.36:truck?1.98:1.22,w=bus?.68:truck?.64:.56
  const pos=[],norm=[],index=[],rgb=[],panel=[],color=new T.Color()
  function part(g,c,lit=false) {
    const start=pos.length/3,attrs=g.attributes
    pos.push(...attrs.position.array)
    norm.push(...attrs.normal.array)
    color.setHex(c)
    for(let i=0;i<attrs.position.count;i++) {
      rgb.push(color.r,color.g,color.b)
      panel.push(lit?1:c===paint?0:2)
    }
    if(g.index) for(const i of g.index.array) index.push(start+i)
    else for(let i=0;i<attrs.position.count;i++) index.push(start+i)
  }
  function box(c,x,y,z,l,h,d,r=0,lit=false) {
    const g=r&&!low?new RoundedBoxGeometry(l,h,d,1,r):new T.BoxGeometry(l,h,d)
    part(g.translate(x,y,z),c,lit)
  }
  box(graphite,0,.098,0,length*.96,.094,w*.95)
  box(paint,0,.204,0,length,.2,w,.066)
  if(car) {
    part(canopyGeometry(low,w),glass)
    box(graphite,length/2,.165,0,.01,.054,w*.55)
  } else if(bus) {
    box(glass,0,.424,0,length-.023,.31,w-.024,.08)
    box(paint,0,.594,0,length-.034,.085,w,.04)
    box(trim,-.31,.655,0,.64,.06,.42)
    box(0xf4fcff,length/2,.526,0,.013,.046,.33,0,true)
    for(const s of [-1,1]) for(let i=-2;i<=2;i++)
      box(trim,i*.412,.43,s*w/2,.024,.285,.022)
  } else {
    box(glass,.675,.408,0,.578,.264,w-.034,.062)
    box(paint,.66,.54,0,.58,.066,w,.033)
    box(0xd3d7dd,-.32,.497,0,1.30,.48,w,.045)
    for(const s of [-1,1]) {
      box(paint,-.32,.48,s*w/2,1.24,.148,.017)
      if(!low) for(const x of [-.88,.24]) box(trim,x,.49,s*w/2,.014,.394,.021)
    }
  }
  box(0xf4fcff,length/2,.236,0,.026,.026,w*.82,0,true)
  box(0xff2722,-length/2,.232,0,.026,.023,w*.84,0,true)
  hoverDrive(length,w,low,part)
  const g=new T.BufferGeometry()
  for(const [name,data,size] of [['position',pos,3],['normal',norm,3],['color',rgb,3],['finish',panel,1]])
    g.setAttribute(name,new T.Float32BufferAttribute(data,size))
  g.setIndex(index)
  return g
}

// Pair incoming lanes with outgoing lanes to cover every directed road once.
// Straight through at crossings, clockwise at T junctions, U-turn at dead ends.
function circuits(roads) {
  const grid=new Map(roads.map(b=>[b.x+','+b.z,b]))
  const next=new Map()
  for(const b of roads) {
    const near=[[1,0],[0,1],[-1,0],[0,-1]].map(([x,z])=>grid.get((b.x+x)+','+(b.z+z))).filter(Boolean)
    const turns=new Map()
    near.forEach((a,i)=>turns.set(a,near[(i+(near.length===4?2:1))%near.length]))
    next.set(b,turns)
  }
  const paths=[]
  for(const [b,turns] of next) while(turns.size) {
    let a=turns.keys().next().value,current=b
    const path=[]
    while(next.get(current).has(a)) {
      const exits=next.get(current),to=exits.get(a)
      exits.delete(a)
      path.push(current)
      a=current
      current=to
    }
    paths.push(path)
  }
  return paths
}

// A movement starts and ends at the midpoint between two tiles. A queue
// waits here until both the intersection and its outgoing lane are clear.
function track(path) {
  const p=path.map(b=>new V(b.x*pitch,.20,b.z*pitch))
  const right=v=>new V(-v.z,0,v.x)
  return p.map((center,i)=>{
    const points=[]
    const incoming=center.clone().sub(p[(i+p.length-1)%p.length]).normalize()
    const outgoing=p[(i+1)%p.length].clone().sub(center).normalize()
    const offset=right(incoming)
    points.push(center.clone().addScaledVector(incoming,-pitch/2).addScaledVector(offset,lane))
    if(incoming.dot(outgoing)<0) {
      for(let j=0;j<=16;j++) {
        const a=Math.PI*j/16
        points.push(center.clone().addScaledVector(offset,Math.cos(a)*lane).addScaledVector(incoming,Math.sin(a)*lane))
      }
    } else if(!incoming.equals(outgoing)) {
      const a=center.clone().addScaledVector(incoming,-2.16).addScaledVector(offset,lane)
      const b=center.clone().addScaledVector(outgoing,2.16).addScaledVector(right(outgoing),lane)
      const corner=center.clone().addScaledVector(offset,lane).addScaledVector(right(outgoing),lane)
      points.push(...new T.QuadraticBezierCurve3(a,corner,b).getPoints(12))
    }
    points.push(center.clone().addScaledVector(outgoing,pitch/2).addScaledVector(right(outgoing),lane))
    const distance=[0]
    for(let j=1;j<points.length;j++) distance.push(distance[j-1]+points[j].distanceTo(points[j-1]))
    const tile=path[i],prev=path[(i+path.length-1)%path.length]
    return {points,distance,length:distance.at(-1),tile,entry:prev.x+','+prev.z+'>'+tile.x+','+tile.z}
  })
}

export function createHighways(scene) {
  const material=vehicleMaterial(),geometries=new Map(),pose=new T.Object3D()
  const batches=[],paintColor=new T.Color()
  const junctions=new Set(),lanes=new Set()
  let vehiclesInOrder=[],lastTime
  function rebuild(transit,low) {
    lastTime=undefined
    junctions.clear()
    lanes.clear()
    for(const {mesh} of batches) {
      scene.remove(mesh)
      mesh.dispose()
    }
    batches.length=0
    const fleet={car:[],truck:[],bus:[]}
    let id=0
    for(const path of circuits(transit.roads)) {
      const road=track(path)
      const count=Math.max(1,Math.floor(road.length/(low?3:2)))
      for(let i=0;i<count;i++,id++) {
        const kind=id%5===3?'truck':'car'
        fleet[kind].push({road,offset:i/count,speed:3.85,color:colors[id%colors.length]})
      }
    }
    for(const [route,line] of transit.lines.entries()) {
      if(!line.path.length) continue
      const path=line.path
      const road=path.length===1?[]:track(path.concat(path.slice(1,-1).reverse()))
      fleet[line.freight?'truck':'bus'].push({road,stop:path[0],offset:(.34+route*.618)%1,speed:2.86,color:colors[route%colors.length],route})
    }
    for(const [kind,vehicles] of Object.entries(fleet)) {
      if(!vehicles.length) continue
      const key=kind+low
      if(!geometries.has(key)) geometries.set(key,vehicleGeometry(kind,low))
      const mesh=new T.InstancedMesh(geometries.get(key),material,vehicles.length)
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.frustumCulled=false
      scene.add(mesh)
      batches.push({mesh,vehicles})
    }
    vehiclesInOrder=[...fleet.bus,...fleet.truck,...fleet.car]
    update(0,transit.lines)
  }
  function advance(v,dt,lines) {
    const {road,route}=v
    const line=lines[route]
    const enabled=route===undefined||line?.riders||(line?.freight&&!line.reason)
    if(!road.length) {
      // A shared curb stop needs only a short boarding interval.
      v.wait=(v.wait||0)-dt
      if(v.visible&&(!enabled||v.wait<=0)) {
        junctions.delete(v.stop)
        v.visible=false
        v.wait=6
      } else if(enabled&&!v.visible&&v.wait<=0&&!junctions.has(v.stop)) {
        junctions.add(v.stop)
        v.visible=true
        v.wait=2
      }
      return
    }
    if(!v.visible) {
      if(!enabled) return
      if(v.retry>0) {v.retry-=dt;return}
      const start=Math.floor(v.offset*road.length)
      for(let i=0;i<road.length;i++) {
        const index=(start+i)%road.length
        const {entry}=road[index]
        if(lanes.has(entry)||lanes.has(road[(index+1)%road.length].entry)||junctions.has(road[index].tile)) continue
        lanes.add(entry)
        v.index=index
        v.d=0
        v.wait=0
        v.visible=true
        break
      }
      if(!v.visible) {v.retry=.5;return}
    }
    const segment=road[v.index],next=(v.index+1)%road.length
    const exit=road[next].entry
    if(!enabled) {
      if(v.moving) {
        junctions.delete(segment.tile)
        lanes.delete(exit)
      }
      lanes.delete(segment.entry)
      v.visible=v.moving=false
      return
    }
    if(!v.moving) {
      if(junctions.has(segment.tile)||lanes.has(exit)) {
        v.wait+=dt
        // Break a circular queue on very short, shared routes by letting
        // one vehicle leave service and rejoin at an open stop later.
        if(v.wait>10) {
          lanes.delete(segment.entry)
          v.visible=false
          v.retry=2
        }
        return
      }
      junctions.add(segment.tile)
      lanes.add(exit)
      v.moving=true
      v.wait=0
    }
    v.d+=dt*v.speed
    if(v.d>=segment.length) {
      junctions.delete(segment.tile)
      lanes.delete(segment.entry)
      v.moving=false
      v.index=next
      v.d=0
    }
  }
  let latestLines
  function update(time,lines=latestLines) {
    latestLines=lines
    const dt=Math.max(0,Math.min(.5,time-(lastTime??time)))
    lastTime=time
    for(const v of vehiclesInOrder) advance(v,dt,lines)
    for(const {mesh,vehicles} of batches) {
      let slot=0
      for(const v of vehicles) {
        if(!v.visible) {v.slot=-1;continue}
        if(v.slot!==slot) {
          v.slot=slot
          mesh.setColorAt(slot,paintColor.setHex(v.color))
          mesh.instanceColor.needsUpdate=true
        }
        if(!v.road.length) {
          pose.position.set(v.stop.x*pitch,.20+hoverHeight(time,v.offset),v.stop.z*pitch)
          pose.rotation.y=0
          pose.updateMatrix()
          mesh.setMatrixAt(slot++,pose.matrix)
          continue
        }
        const {points,distance}=v.road[v.index],d=v.d
        let lo=0,hi=distance.length-1
        while(hi-lo>1) {
          const mid=(lo+hi)>>1
          if(distance[mid]<=d) lo=mid
          else hi=mid
        }
        const a=points[lo],b=points[hi]
        pose.position.lerpVectors(a,b,(d-distance[lo])/(distance[hi]-distance[lo]))
        pose.position.y+=hoverHeight(time,v.offset)
        pose.rotation.y=Math.atan2(a.z-b.z,b.x-a.x)
        pose.updateMatrix()
        mesh.setMatrixAt(slot++,pose.matrix)
      }
      mesh.count=slot
      mesh.instanceMatrix.needsUpdate=true
    }
  }
  return {rebuild,update}
}
