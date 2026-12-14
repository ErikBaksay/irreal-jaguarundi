import * as T from 'three'

// Local +X is forward. Each section can narrow and sweep toward its bow.
function hull(kind,material) {
  const positions=[], colors=[]
  const white=0xe1e8ed, steel=0x718496, dark=0x203047, glass=0x17648b, stripe=0xef672a
  const box=new T.BoxGeometry().toNonIndexed()
  function section(color,x,y,z,length,height,width,taper=1,sweep=0) {
    const p=box.attributes.position, tint=new T.Color(color)
    for(let i=0;i<p.count;i++) {
      const front=p.getX(i)>0
      const k=front?taper:1
      positions.push(x+p.getX(i)*length,y+p.getY(i)*height*k,z+p.getZ(i)*width*k+(front?sweep:0))
      colors.push(tint.r,tint.g,tint.b)
    }
  }
  const escort=kind==='escort'
  section(dark,0,0,0,4,.54,.74,.5)
  section(white,1.3,.09,0,2.4,.53,.88,.18)
  section(steel,-1.15,0,0,1.68,.74,1.04,.84)
  section(white,-.72,.38,0,1.52,.25,.84,.72)
  section(glass,.1,.36,0,1,.34,.52,.16)
  section(stripe,-1.14,.52,0,.22,.036,.79)
  for(const s of [-1,1]) {
    const spread=escort?1.38:.82
    section(steel,-.94,0,s*spread,1.85,.19,.68,1,-s*spread)
    section(dark,-1.62,0,s*spread,1,.49,.5)
    section(white,-.82,0,s*spread,1.94,.56,.58,.45)
    section(stripe,-1.52,0,s*spread,.17,.55,.57)
    section(steel,-1.97,0,s*spread,.09,.52,.53)
    section(white,-1.48,.36,s*spread,.63,escort?.8:.41,.1,.26)
    if(kind==='cargo') {
      for(let i=0;i<5;i++) {
        const x=.28+i*.63
        section(i===3?stripe:white,x,-.06,s*.53,.57,.91,.85)
        section(steel,x,.408,s*.53,.39,.04,.68)
        section(dark,x,-.11,s*.962,.35,.28,.03)
      }
    } else if(!escort) {
      section(white,.65,-.04,s*.49,2.74,.44,.47,.35,s*.14)
      section(dark,.73,.02,s*.67,1.53,.1,.14)
      for(let i=0;i<6;i++) section(steel,-1.26+i*.12,.51,s*.24,.06,.065,.19)
    }
  }
  if(kind==='cargo') {
    section(dark,1.69,0,0,3.8,.59,.63)
    section(white,3.67,.07,0,1,.92,1.58,.63)
    section(glass,3.67,.33,0,1.02,.16,1.61,.62)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  return new T.Mesh(geometry,material)
}

// In a circular orbit the wake is stationary in the ship's reference frame.
function wake(radius,direction,spread,material) {
  const positions=[],colors=[],indices=[]
  for(const side of [-1,1]) {
    const r=radius+direction*side*spread
    for(let i=0;i<=20;i++) {
      const t=i/20, a=t*7/r, c=Math.cos(a), s=Math.sin(a)
      const x=-2.12*c-r*s, z=direction*(r*c-2.12*s-radius)
      const base=positions.length/3
      for(const edge of [-1,1]) {
        positions.push(x,0,z+edge*(.11-.08*t))
        colors.push(.23,.72,1,(1-t)**4*.62)
      }
      if(i) indices.push(base-2,base-1,base,base,base-1,base+1)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  geometry.setIndex(indices)
  return new T.Mesh(geometry,material)
}

export function createFleet(scene,glow) {
  const paint=new T.MeshStandardMaterial({vertexColors:true,metalness:.34,roughness:.48})
  const additive={blending:T.AdditiveBlending,transparent:true,depthWrite:false}
  const ion=new T.MeshBasicMaterial({...additive,vertexColors:true,side:T.DoubleSide})
  ion.forceSinglePass=true
  const flare=new T.SpriteMaterial({...additive,map:glow,color:0x58dfff})
  const ships=[]
  const escort=hull('escort',paint)
  function launch(kind,radius,height,phase,speed,scale) {
    const ship=kind==='escort'?escort.clone():hull(kind,paint)
    const spread=kind==='escort'?1.38:.82
    const trail=wake(radius/scale,Math.sign(speed),spread,ion)
    ship.add(trail)
    for(const s of [-1,1]) {
      const jet=new T.Sprite(flare)
      jet.position.set(-2.24,0,s*spread)
      jet.scale.setScalar(1.46)
      ship.add(jet)
    }
    ship.scale.setScalar(scale)
    scene.add(ship)
    ships.push({ship,trail,radius,height,phase,speed})
  }
  launch('frigate',25,-8,2.89,.034,.93)
  launch('escort',22,-8.7,2.74,.034,.44)
  launch('escort',28,-7.3,2.74,.034,.44)
  launch('cargo',34,-26,4.52,-.023,1.12)
  return (time,quality)=>{
    for(const {ship,trail,radius,height,phase,speed} of ships) {
      const a=phase+time*speed
      ship.position.set(radius*Math.sin(a),height,radius*Math.cos(a))
      ship.rotation.y=a+(speed<0?Math.PI:0)
      trail.visible=quality!=='Eco'
    }
  }
}
