import * as T from 'three'
import {pitch} from './models.js'

function horizon() {
  const material=new T.ShaderMaterial({
    uniforms:{time:{value:0}},
    side:T.DoubleSide, transparent:true, depthWrite:false, forceSinglePass:true,
    vertexShader:`
      varying vec2 p;
      void main(){
        p=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 p;
      uniform float time;
      float hash(vec2 v){
        vec3 h=fract(v.xyx*.1031);
        h+=dot(h,h.yzx+33.33);
        return fract((h.x+h.y)*h.z);
      }
      float noise(vec2 v){
        vec2 i=floor(v), f=fract(v);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      float band(float distanceToLine,float width){
        return width/(width+distanceToLine*distanceToLine);
      }
      void main(){
        float r=length(p);
        float a=atan(p.y,p.x+.00001);
        float t=time*.43;
        // Wind the cloud field more tightly towards the throat.
        float theta=a+3.4*log(.16+r)-t;
        vec2 q=vec2(cos(theta),sin(theta))*r;
        float mist=noise(q*4.+t*.21);
        float gas=mist*.56+noise(q*11.+mist)*.3+noise(q*27.-t)*.14;
        float curl=sin(5.*theta+gas*9.)*.5+.5;
        float wake=gas*gas*(.32+curl)*smoothstep(.09,.52,r);
        vec3 cyan=vec3(.09,.65,1.3), amber=vec3(1.6,.68,.16);
        vec3 light=vec3(.002,.006,.04)+vec3(.02,.24,1.)*wake;
        light+=mix(cyan,amber,smoothstep(.55,.78,gas))*wake*wake*2.;
        float rim=r-.967+.024*(gas-.5);
        light+=cyan*(band(rim,.00016)+band(rim,.004)*gas);
        light+=amber*band(r-.858,.000045)*smoothstep(.05,.88,sin(6.*a+time*1.6));
        light+=cyan*band(r-.22+.032*sin(3.*a+t),.00038)*(.35+gas);
        vec2 grid=q*18.;
        float seed=hash(floor(grid));
        float star=length(fract(grid)-.5);
        light+=mix(amber,cyan,seed)*step(.81,seed)*band(star,.004)
          *(.85+.75*sin(seed*123.+time*3.));
        gl_FragColor=vec4(light,.93);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
  return new T.Mesh(new T.CircleGeometry(2.36,80),material)
}

export function createGates(scene) {
  const gates=[]
  let surface
  function rebuild(blocks,active) {
    let count=0
    for(const b of blocks) {
      if(b.type!=='beacon'||!active.has(b)) continue
      if(count===gates.length) {
        surface??=horizon()
        const gate=surface.clone()
        scene.add(gate)
        gates.push(gate)
      }
      const gate=gates[count++]
      gate.position.set(b.x*pitch,(b.y||0)+2.61,b.z*pitch)
      gate.rotation.y=(b.rot||0)*Math.PI/2
    }
    while(gates.length>count) scene.remove(gates.pop())
  }
  function update(time) {
    if(gates.length) surface.material.uniforms.time.value=time
  }
  return {rebuild,update}
}
