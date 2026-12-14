import * as T from 'three'

// One shared tapered ribbon with a narrow white core and a diffuse teal edge.
function streak() {
  const positions=[],colors=[],indices=[]
  for(let i=0;i<=12;i++) {
    const t=i/12
    for(const y of [-1,-.19,0,.19,1]) {
      positions.push(t-1,y*(.15+.85*t),0)
      const core=y===0
      colors.push(core?.88:.26,.96,1,t*t*(core?1:Math.abs(y)===1?0:.18))
      const n=positions.length/3-1
      if(i && y!==-1) indices.push(n-6,n-1,n,n-6,n,n-5)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  geo.setIndex(indices)
  return geo
}

export function createMeteors(scene,glow) {
  // Align a fixed world plane with the opening view. Camera orbits leave it behind.
  const sky=new T.Group()
  sky.rotation.set(-.57,.57,0,'YXZ')
  sky.translateZ(-500)
  scene.add(sky)
  const geometry=streak()
  const additive={transparent:true,depthWrite:false,blending:T.AdditiveBlending}
  const sparks=Array.from({length:4},()=>{
    const tail=new T.Mesh(geometry,new T.MeshBasicMaterial({...additive,vertexColors:true}))
    const head=new T.Sprite(new T.SpriteMaterial({...additive,map:glow,color:0xbbfffc}))
    sky.add(tail,head)
    return {tail,head}
  })
  let last=-1
  return (time,quality)=>{
    const cycle=Math.floor(time/32)
    const elapsed=time-cycle*32-4
    sky.visible=elapsed>=0 && elapsed<5
    if(!sky.visible) return
    if(cycle!==last) {
      last=cycle
      let seed=cycle+17
      const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
      const direction=cycle%2?-1:1, slope=.18+random()*.13
      const offset=cycle?(random()-.5)*140:0
      sparks.forEach((s,i)=>{
        s.delay=i*.57+random()*.33
        s.duration=1.6+random()*1.3
        s.size=i?.49+random()*.4:1
        s.x=offset-direction*(62+random()*48)
        s.y=78+random()*22
        s.dx=direction*(125+random()*54)
        s.dy=-Math.abs(s.dx)*slope
        s.tail.rotation.z=Math.atan2(s.dy,s.dx)
        s.head.scale.setScalar(5*s.size)
      })
    }
    const count=quality==='Eco'?2:3+cycle%2
    for(let i=0;i<sparks.length;i++) {
      const {tail,head,delay,duration,size,x,y,dx,dy}=sparks[i]
      const t=(elapsed-delay)/duration
      head.visible=tail.visible=i<count && t>0 && t<1
      if(!head.visible) continue
      const light=Math.sin(Math.PI*t)*size
      head.material.opacity=tail.material.opacity=light
      tail.position.set(x+dx*t,y+dy*t,0)
      head.position.copy(tail.position)
      tail.scale.set(43*light,1.35*size,1)
    }
  }
}
