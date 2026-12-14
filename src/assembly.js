import * as T from 'three'
import {pitch} from './models.js'

// One pooled hologram for placement and one short scan over a completed hull.
function hologram(preview) {
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    uniforms:{height:{value:0},fade:{value:1},preview:{value:preview}},
    vertexShader:`
      varying vec3 local;
      varying float rim;
      void main(){
        local=position;
        vec4 eye=modelViewMatrix*vec4(position,1.);
        rim=1.-abs(dot(normalize(normalMatrix*normal),normalize(eye.xyz)));
        gl_Position=projectionMatrix*eye;
      }
    `,
    fragmentShader:`
      uniform float height,fade;
      uniform bool preview;
      varying vec3 local;
      varying float rim;
      void main(){
        float line=exp(-abs(local.y-height)*5.);
        float wave=.5+.5*cos(local.y*43.-height*5.);
        float light=preview ? .12+.36*rim+.08*wave : .0;
        gl_FragColor=vec4(mix(vec3(.08,.69,1.),vec3(.67,1.,1.),line),
          fade*(light+line*.68));
      }
    `,
  })
}
export function createAssembly(scene,glow) {
  const preview=hologram(true)
  const scan=new T.Mesh(new T.BufferGeometry(),hologram(false))
  const ring=new T.Mesh(new T.RingGeometry(.978,1,80).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0x73ecff,transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending}))
  const sparks=new T.BufferGeometry()
  const positions=new Float32Array(96*3)
  for(let i=0;i<positions.length;i+=3) {
    const radius=1.5+Math.random()*1.65
    positions[i]=radius*Math.sin(i)
    positions[i+1]=Math.random()*1.8
    positions[i+2]=radius*Math.cos(i)
  }
  sparks.setAttribute('position',new T.BufferAttribute(positions,3))
  const particles=new T.Points(sparks,new T.PointsMaterial({color:0xb1faff,size:.32,map:glow,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
  const pulse=new T.Group()
  pulse.add(scan,ring,particles)
  scene.add(pulse)
  pulse.visible=false
  let age=0,phase=0
  function start(block,geometry) {
    age=0
    pulse.position.set(block.x*pitch,0,block.z*pitch)
    pulse.rotation.y=block.rot*Math.PI/2
    scan.geometry=geometry
    if(!geometry.boundingBox) geometry.computeBoundingBox()
    pulse.visible=true
    update(0)
  }
  function update(dt) {
    phase=(phase+dt*.56)%1
    preview.uniforms.height.value=phase*8-2
    if(!pulse.visible) return
    age+=dt/1.5
    if(age>=1) { pulse.visible=false;return }
    const {min,max}=scan.geometry.boundingBox
    const elevation=T.MathUtils.lerp(min.y,max.y+.5,age)
    scan.material.uniforms.height.value=elevation
    scan.material.uniforms.fade.value=1-age*age
    ring.scale.setScalar(2.4+age*1.1)
    ring.position.y=elevation
    particles.position.y=elevation-.85
    ring.material.opacity=particles.material.opacity=Math.sin(age*Math.PI)*.82
  }
  return {start,update,preview,reset(){pulse.visible=false}}
}
