import * as T from 'three'
import {model, pitch, hullMaterial, gardenScale, hoverHeight} from './models.js'
import {key, types, dirs, rotateDistrict} from './sim.js'
import {createOrbit,sunlight} from './orbit.js'
import {createFleet} from './fleet.js'
import {createHighways,vehicleMaterial} from './highways.js'
import {createAssembly} from './assembly.js'
import {createGates} from './gate.js'
import {createMeteors} from './meteor.js'

const V=T.Vector3, pi=Math.PI, axis=new V(0,1,0)
const clamp=T.MathUtils.clamp
function lighting(scene) {
  const sun=new T.DirectionalLight(0xffdfb8,4.35)
  sun.position.set(-36,28,5)
  const rim=new T.DirectionalLight(0x87ceff,2.35)
  rim.position.set(2,4,-18)
  scene.add(sun,sun.target,rim,new T.HemisphereLight(0xc6ddff,0x4485d8,.92))
  return sun
}
function flareTexture() {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  const ctx=canvas.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64)
  for(const [at,a] of [[0,1],[.06,.85],[.16,.37],[.4,.1],[1,0]]) g.addColorStop(at,'rgba(255,255,255,'+a+')')
  ctx.fillStyle=g
  ctx.fillRect(0,0,128,128)
  return new T.CanvasTexture(canvas)
}
const canopy=new T.SphereGeometry(1.97,32,16,0,pi*2,0,pi/2)
canopy.scale(1,.89,1).translate(0,.29,0)
const glass=new T.MeshPhongMaterial({color:0x33a3be,transparent:true,opacity:.52,shininess:32,specular:0xffffff})
const hull=hullMaterial(),vehicleFinish=vehicleMaterial()
function thumbnails(renderer) {
  const scene=new T.Scene()
  lighting(scene)
  renderer.setSize(192,128,false)
  const images={}
  for(const t of types) {
    const mesh=new T.Mesh(t==='link'?model(t,false,3,5):model(t),hull)
    if(t==='garden') mesh.add(new T.Mesh(canopy,glass))
    if(t==='dock') {
      const ship=new T.Mesh(model('ship'),hull)
      ship.position.y=.74
      mesh.add(ship)
    }
    scene.add(mesh)
    const b=new T.Box3().setFromObject(mesh),c=b.getCenter(new V())
    const r=({solar:3.72,link:3.47,tower:3.76,beacon:3.72,dock:2.55,mine:2.98})[t]||2.49
    const cam=new T.OrthographicCamera(-1.5*r,1.5*r,r,-r,.1,100)
    cam.position.set(6,t==='solar'?7:5,9).add(c)
    cam.lookAt(c)
    renderer.render(scene,cam)
    images[t]=renderer.domElement.toDataURL()
    scene.remove(mesh)
  }
  return images
}
export function createView(canvas,actions) {
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'})
  const images=thumbnails(renderer)
  const camera=new T.PerspectiveCamera(31,1,.2,3000), scene=new T.Scene(), sun=lighting(scene)
  const orbitSky=createOrbit(renderer,scene,camera)
  const bounce=new T.DirectionalLight(0xfff0de,2.95)
  bounce.position.set(-1,.92,.17)
  scene.add(bounce)
  renderer.shadowMap.type=T.PCFSoftShadowMap
  renderer.shadowMap.enabled=true
  renderer.shadowMap.autoUpdate=false
  sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.bias=-.00022
  sun.shadow.normalBias=.021
  sun.shadow.camera.near=.1
  sun.shadow.camera.far=260
  const ray=new T.Raycaster(), plane=new T.Plane(axis,0)
  const aim=new V(), center=new V(), tmp=new V()
  let net,state,production,low=false,quality='Auto',pixelRatio,build,selected,hover
  let azimuth=.57,tilt=.57,theta=azimuth,angle=tilt,distance=40,zoom=40,limit=200
  const aspect=()=>innerWidth/innerHeight
  function size() {
    pixelRatio=Math.min(devicePixelRatio,quality==='Eco'?1:quality==='Ultra'?2:1.55)
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(innerWidth,innerHeight,false)
    orbitSky.resize(innerWidth,innerHeight,quality)
    camera.aspect=aspect()
    camera.setViewOffset(innerWidth,innerHeight,0,innerHeight*.038,innerWidth,innerHeight)
  }
  function frame(initial=false) {
    const xs=state.blocks.map(b=>b.x), zs=state.blocks.map(b=>b.z)
    const x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs)
    aim.set((x0+x1)*pitch*.5,0,(z0+z1)*pitch*.5)
    const extent=Math.max(3,x1-x0+1,z1-z0+1)
    zoom=Math.max(initial?38.5:53,54/aspect())*(extent/3)
    limit=Math.max(zoom*1.6,160)
    camera.far=Math.max(3000,limit*2)
    camera.updateProjectionMatrix()
    if(initial) {
      azimuth=theta=.57
      angle=tilt=.57
      distance=zoom
      center.copy(aim)
    }
  }
  function resize() {
    const old=camera.aspect
    size()
    if(Math.abs(old-aspect())>.2) frame()
  }
  addEventListener('resize',resize)
  size()
  const glow=flareTexture(), blue=new T.SpriteMaterial({map:glow,color:0x36cfff,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
  const fleet=createFleet(scene,glow)
  const highways=createHighways(scene)
  const assembly=createAssembly(scene,glow)
  const meteors=createMeteors(scene,glow)
  const gates=createGates(scene)
  const red=blue.clone()
  red.color.set(0xff512a)
  const sprite=(color,parent,x,y,z,scale)=>{
    const point=new T.Sprite(color)
    point.position.set(x,y,z)
    point.scale.setScalar(scale)
    parent.add(point)
    return point
  }
  const beacon=sprite(red,scene,0,4.76,0,.85)
  const lamp=blue.clone()
  lamp.color.set(0xffaf53)
  for(let i=0;i<8;i++){
    const a=pi*i/4
    sprite(i%2?lamp:blue,scene,Math.sin(a)*1.59,1.17,Math.cos(a)*1.59,.78)
  }
  const halo=new T.Mesh(model('halo'),hull)
  halo.receiveShadow=halo.castShadow=true
  scene.add(halo)
  for(let i=0;i<12;i++){
    const a=pi*i/6
    sprite(blue,halo,Math.sin(a)*3.49,.89,Math.cos(a)*3.49,.72)
  }
  const ghost=new T.Group()
  let footprint=[]
  const fits=site=>footprint.every(b=>!net.grid.has(key(site.x+b.x,site.z+b.z)))
  ghost.visible=false
  scene.add(ghost)
  const selection=new T.Mesh(new T.RingGeometry(2.83,2.89,96).rotateX(-pi/2),
    new T.MeshBasicMaterial({color:0x79dfff,transparent:true,opacity:.92,side:T.DoubleSide}))
  scene.add(selection)
  const batches=[], targets=[], ships=[], routes=[], labels=document.querySelector('#labels')
  const dummy=new T.Object3D()
  let carts,anchors=[],lastShadow=''
  function clear() {
    for(const batch of batches) {
      scene.remove(batch)
      batch.dispose()
    }
    batches.length=targets.length=routes.length=0
    for(const ship of ships) scene.remove(ship)
    ships.length=0
  }
  function batch(geometry,material,count,shadow=true) {
    const m=new T.InstancedMesh(geometry,material,count)
    m.castShadow=m.receiveShadow=shadow
    scene.add(m)
    batches.push(m)
    return m
  }
  function instance(m,i,x,y,z,rot) {
    dummy.position.set(x,y,z)
    dummy.rotation.y=rot
    dummy.updateMatrix()
    m.setMatrixAt(i,dummy.matrix)
  }
  function roadMask(b) {
    return dirs.reduce((mask,[dx,dz],i)=>net.grid.get(key(b.x+dx,b.z+dz))?.type==='link'?mask|(1<<i):mask,0)
  }
  function rebuild(s,n,p,reset=false) {
    state=s
    net=n
    production=p
    gates.rebuild(s.blocks,p.active)
    clear()
    if(reset) {
      frame(true)
      assembly.reset()
    }
    low=quality==='Eco'||s.blocks.length>44
    highways.rebuild(p.transit,low)
    renderer.shadowMap.enabled=quality!=='Eco'
    renderer.shadowMap.needsUpdate=true
    const groups=new Map()
    function add(type,b) {
      if(!groups.has(type)) groups.set(type,[])
      groups.get(type).push(b)
    }
    for(const b of state.blocks) {
      add(b.type+':'+b.level+':'+(b.type==='link'?roadMask(b):b.style||0),b)
      if(b.type==='garden') add('glass:'+b.level,b)
      if(b.type==='dock' && ships.length<10) {
        const ship=new T.Mesh(model('ship',low),hull)
        ship.userData.block=b
        for(const sign of [-1,1]) sprite(blue,ship,-1.22,.08,sign*.39,.69)
        ships.push(ship)
        scene.add(ship)
      }
      for(const other of net.near(b)) {
        if(other.x<b.x||other.z<b.z||(other.type==='link'&&b.type==='link')) continue
        const route={x:(b.x+other.x)/2,z:(b.z+other.z)/2,rot:other.z===b.z?0:1,a:b,b:other}
        add('bridge',route)
        if(p.active.has(b)&&p.active.has(other)) routes.push(route)
      }
    }
    for(const [design,blocks] of groups) {
      const [type,tier,style]=design.split(':'),level=Number(tier)||1
      const dome=type==='glass'
      const m=batch(dome?canopy:model(type,low,level,Number(style)||0),dome?glass:hull,blocks.length,!dome)
      // Each cached design has one batch. Grow its lighting buffer geometrically.
      let lights
      if(!dome&&type!=='bridge') {
        lights=m.geometry.getAttribute('lighting')
        if(!lights||lights.count<blocks.length) {
          if(lights) m.geometry.dispose()
          lights=new T.InstancedBufferAttribute(new Float32Array(4*T.MathUtils.ceilPowerOfTwo(blocks.length)),4)
          m.geometry.setAttribute('lighting',lights)
        }
        lights.needsUpdate=true
      }
      m.userData.blocks=blocks
      blocks.forEach((b,i)=>{
        dummy.scale.setScalar(dome?gardenScale(level):1)
        instance(m,i,b.x*pitch,b.y||0,b.z*pitch,b.type==='link'?0:b.rot*pi/2)
        if(b.type) {
          const tint=new T.Color(b.paint??0xffffff)
          if(!p.active.has(b)) tint.multiplyScalar(.16)
          m.setColorAt(i,tint)
          if(lights) {
            tint.set(b.glow??0)
            lights.setXYZW(i,tint.r,tint.g,tint.b,p.active.has(b)?(b.glow?1:0):-1)
          }
        }
      })
      if(type!=='bridge') targets.push(m)
    }
    dummy.scale.setScalar(1)
    const traffic={cart:[],van:[],truck:[]}
    routes.slice(0,low?100:160).forEach((r,i)=>{
      const cargo=[r.a,r.b].some(b=>['mine','forge','dock'].includes(b.type))
      traffic[cargo?'truck':i%3?'cart':'van'].push({...r,phase:i*.354})
    })
    carts=Object.entries(traffic).filter(([,list])=>list.length).map(([type,list])=>{
      const mesh=batch(model(type,low),vehicleFinish,list.length,false)
      mesh.frustumCulled=false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      return {mesh,list,speed:type==='truck'?.14:type==='van'?.17:.21}
    })
    markers()
  }
  function markers() {
    hover=null
    labels.replaceChildren()
    anchors=[]
    function point(b,cls,txt,title) {
      const el=document.createElement('button')
      el.className=cls
      el.textContent=txt
      el.title=title
      el.setAttribute('aria-label',title)
      el.onclick=()=>cls==='site'?actions.site(b):actions.select(b)
      if(cls==='site') {
        el.onpointerenter=()=>{hover=b}
        el.onpointerleave=()=>{hover=null}
      }
      labels.append(el)
      anchors.push({el,b})
    }
    if(build) for(const b of net.sites.values()) if(fits(b)) point(b,'site','+','Build here ('+b.x+', '+b.z+')')
    for(const b of state.blocks) if(!production.active.has(b)) point(b,'fault',b.off?'Ⅱ':'ϟ',b.off?'Disabled':'Power deficit')
  }
  function picking(x,y) {
    ray.setFromCamera({x:x/innerWidth*2-1,y:1-y/innerHeight*2},camera)
    if(build && ray.ray.intersectPlane(plane,tmp)) {
      const site=net.sites.get(key(Math.round(tmp.x/pitch),Math.round(tmp.z/pitch)))
      if(site&&fits(site)) return site
    }
    const hit=ray.intersectObjects(targets,false)[0]
    return hit?.object.userData.blocks[hit.instanceId]
  }
  const pointers=new Map()
  let photoOrigin=null,tour=null
  function stopTour() {
    if(!tour) return
    tour=null
    actions.manual()
  }
  function photograph(enabled) {
    if(enabled) {
      photoOrigin={aim:aim.clone(),zoom,azimuth,tilt}
    }else if(photoOrigin) {
      stopTour()
      aim.copy(photoOrigin.aim)
      zoom=photoOrigin.zoom
      tilt=photoOrigin.tilt
      azimuth=theta+Math.atan2(Math.sin(photoOrigin.azimuth-theta),Math.cos(photoOrigin.azimuth-theta))
      photoOrigin=null
    }
    hover=null
  }
  function fly(enabled) {
    if(!enabled) return stopTour()
    const bounds=new T.Box3()
    for(const b of state.blocks) bounds.expandByPoint(tmp.set(b.x*pitch,0,b.z*pitch))
    const target=bounds.getCenter(new V())
    const span=Math.max(15,bounds.getSize(tmp).length())
    tour={seconds:0,origin:aim.clone(),target,tilt,zoom,span,heading:azimuth}
  }
  function flyby(dt) {
    const t=tour.seconds+=Math.min(dt,.1)
    const ease=T.MathUtils.smootherstep(t,0,3.8)
    const sweep=t*.085
    const push=.5-.5*Math.cos(t*.184)
    const wide=tour.span*Math.max(1.95,2.38/aspect())
    const close=Math.max(18,19/aspect(),tour.span*.57)
    azimuth=tour.heading+sweep
    tilt=T.MathUtils.lerp(tour.tilt,.59-.34*Math.sin(t*.148),ease)
    zoom=T.MathUtils.lerp(tour.zoom,T.MathUtils.lerp(wide,close,push),ease)
    aim.lerpVectors(tour.origin,tour.target,ease)
    aim.multiplyScalar(1-ease*push)
    aim.y=1.35*push*ease
  }
  let gesture=false,startX,startY
  canvas.oncontextmenu=e=>e.preventDefault()
  canvas.onpointerdown=e=>{
    stopTour()
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,e)
    startX=e.clientX
    startY=e.clientY
    gesture=pointers.size>1
  }
  function pan(dx,dy) {
    const unit=distance*.555/innerHeight
    const a=dx*unit,b=dy*unit/Math.sin(angle)
    aim.x-=a*Math.cos(theta)+b*Math.sin(theta)
    aim.z-=b*Math.cos(theta)-a*Math.sin(theta)
  }
  const dolly=f=>{stopTour();zoom=clamp(zoom*f,10,limit)}
  function orbit(a,t=0) {
    azimuth+=a
    tilt=clamp(tilt+t,.23,1.49)
  }
  canvas.onpointermove=e=>{
    const old=pointers.get(e.pointerId)
    const x=e.clientX,y=e.clientY
    if(!old) {
      if(photoOrigin) return
      if(e.pointerType==='mouse') hover=picking(x,y)
      canvas.style.cursor=hover?'pointer':'grab'
      return
    }
    if(!gesture && Math.hypot(startX-x,startY-y)<5) return
    gesture=true
    hover=null
    pointers.set(e.pointerId,e)
    const dx=x-old.clientX,dy=y-old.clientY
    if(pointers.size===2) {
      const other=[...pointers.values()].find(p=>p!==e)
      const vector=p=>new T.Vector2(p.clientX-other.clientX,p.clientY-other.clientY)
      const v=vector(e),u=vector(old)
      dolly(Math.max(1,u.length())/Math.max(1,v.length()))
      orbit(Math.atan2(u.cross(v),u.dot(v)),dy*.002)
    } else if(e.buttons===2||e.shiftKey) orbit(-dx*.007,dy*.007)
    else pan(dx,dy)
    canvas.style.cursor='grabbing'
  }
  canvas.onpointerleave=()=>{hover=null}
  canvas.onpointercancel=e=>{pointers.delete(e.pointerId);gesture=true}
  canvas.onpointerup=e=>{
    pointers.delete(e.pointerId)
    if(gesture||photoOrigin) return
    if(e.button===2) return actions.select(null)
    const b=picking(e.clientX,e.clientY)
    if(b&&!b.type) actions.site(b)
    else if(!build || !b) actions.select(b||null)
  }
  canvas.addEventListener('wheel',e=>{
    e.preventDefault()
    dolly(Math.exp(clamp(e.deltaY*.0013,-.45,.45)))
  },{passive:false})
  function animate(time,dt) {
    if(tour) flyby(dt)
    const f=1-Math.exp(-dt*11)
    theta+=(azimuth-theta)*f
    angle+=(tilt-angle)*f
    const placementScale=build?(aspect()<.8?1.32:1.28):1
    distance+=(zoom*placementScale-distance)*f
    center.lerp(aim,f)
    camera.position.setFromSphericalCoords(distance,pi/2-angle,theta).add(center)
    camera.lookAt(center)
    camera.updateMatrixWorld()
    const span=clamp(Math.ceil(distance*.62/6)*6,18,78)
    const tx=Math.round(center.x/6)*6,tz=Math.round(center.z/6)*6
    const id=[span,tx,tz].join()
    if(lastShadow!==id) {
      sun.target.position.set(tx,0,tz)
      sun.position.copy(sunlight).multiplyScalar(100).add(sun.target.position)
      Object.assign(sun.shadow.camera,{left:-span,right:span,bottom:-span,top:span})
      sun.shadow.camera.updateProjectionMatrix()
      renderer.shadowMap.needsUpdate=true
      lastShadow=id
    }
    orbitSky.update(time)
    fleet(time,quality)
    highways.update(time,production.transit.lines)
    meteors(time,quality)
    gates.update(time)
    assembly.update(dt)
    halo.rotation.y=time*.048
    beacon.visible=time%2<.48
    for(const {mesh,list,speed} of carts) {
      for(let i=0;i<list.length;i++) {
        const r=list[i],u=(time*speed+r.phase)%2
        const d=(.5-Math.abs(1-u))*.86
        instance(mesh,i,(r.x+(r.rot?0:d))*pitch,.07+hoverHeight(time,r.phase),(r.z+(r.rot?d:0))*pitch,(u>1?pi:0)-r.rot*pi/2)
      }
      mesh.instanceMatrix.needsUpdate=true
    }
    ships.forEach((m,i)=>{
      const b=m.userData.block,u=production.active.has(b)?(time+i*11+2)%26:0
      const t=Math.max(0,1-Math.abs(u-16)/10), dir=u>16?-1:1
      const a=-b.rot*pi/2
      m.position.set(45*t*t*dir, .74+Math.min(1,t*4)*4.5+t*6, -18*t*t).applyAxisAngle(axis,a)
      m.position.x+=b.x*pitch
      m.position.z+=b.z*pitch
      m.rotation.y=a+dir*t*.42
      m.rotation.z=dir*Math.sin(t*pi)*.17
      m.visible=t<.97
    })
    const mark=selected||(hover?.type&&!build?hover:null)
    selection.visible=!!mark
    if(mark) {
      selection.position.set(mark.x*pitch,.085,mark.z*pitch)
      selection.scale.setScalar(({core:1.35,solar:1.48,link:1})[mark.type]||1)
      selection.material.opacity=selected?.96:.51
    }
    ghost.visible=!!(build&&hover&&!hover.type)
    if(ghost.visible) {
      ghost.position.set(hover.x*pitch,0,hover.z*pitch)
      if(build==='link') ghost.children[0].geometry=model('link',low,1,roadMask(hover))
    }
    for(const {el,b} of anchors) {
      tmp.set(b.x*pitch,b.type?2:0,b.z*pitch).project(camera)
      const visible=Math.abs(tmp.x)<1&&Math.abs(tmp.y)<1&&Math.abs(tmp.z)<1
      el.hidden=!visible
      if(visible) el.style.transform='translate('+Math.round((tmp.x+1)*innerWidth/2)+'px,'+Math.round((1-tmp.y)*innerHeight/2)+'px) translate(-50%,-50%)'
    }
    renderer.render(scene,camera)
  }
  return {images,rebuild,animate,dolly,orbit,pan,frame,ready:orbitSky.ready,
    photograph,fly,stopTour,
    commuters(transit) {
      const previous=production.transit.lines
      if(transit.lines.some(({path},i)=>path.length!==previous[i].path.length||
        path.some((road,j)=>road!==previous[i].path[j]))) highways.rebuild(transit,low)
      production.transit=transit
    },
    assemble(b) {
      assembly.start(b.type==='link'?{...b,rot:0}:b,model(b.type,low,b.level,b.type==='link'?roadMask(b):b.style))
    },
    capture() {
      renderer.render(scene,camera)
      return canvas.toDataURL('image/png')
    },
    choose(type,b,rot) {
      build=type
      selected=b
      hover=null
      ghost.clear()
      footprint=type?.blocks?rotateDistrict(type,rot):[]
      if(type) for(const part of footprint.length?footprint:[{type,x:0,z:0,rot}]) {
        const mesh=new T.Mesh(model(part.type,low,part.level,part.style),assembly.preview)
        mesh.position.set(part.x*pitch,0,part.z*pitch)
        mesh.rotation.y=part.type==='link'?0:part.rot*pi/2
        ghost.add(mesh)
      }
      markers()
    },
    focus(b) {
      aim.set(b.x*pitch,0,b.z*pitch)
      zoom=Math.min(zoom,32)
    },
    setQuality(q) {
      quality=q
      size()
      if(state) rebuild(state,net,production)
    },
  }
}
