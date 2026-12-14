import * as T from 'three'
import {planet} from './orbit.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const pitch = 7.6
const white=0xe7eaed, pearl=0xacbbc7, silver=0x768296, steel=0x3e4859, black=0x121823
const glass=0x071626, gold=0xc48236, orange=0xe46d24, ice=0x76edff, warm=0xffca81
const pi=Math.PI, tau=2*pi, V=T.Vector3
const cache=new Map()
const unit=new T.BoxGeometry()
const cylinder=new T.CylinderGeometry(1,1,1,12)
const sphere=new T.SphereGeometry(1,16,10)

// Bake the differently finished parts of each design into one indexed mesh.
// The fourth attribute identifies luminous strips, photovoltaic cells and window bands.
class Hull {
  pos=[]; normals=[]; colors=[]; finish=[]; uv=[]; index=[]
  add(g,c,x,y,z,w=1,h=1,d=1,ry=0,rx=0,kind=0,orientation) {
    const q=orientation || new T.Quaternion().setFromEuler(new T.Euler(rx,ry,0,'YXZ'))
    const color=new T.Color(c), start=this.pos.length/3
    const {position,normal,uv}=g.attributes, v=new V(), scale=new V(w,h,d)
    for(let i=0;i<position.count;i++) {
      v.fromBufferAttribute(position,i).multiply(scale).applyQuaternion(q)
      this.pos.push(v.x+x,v.y+y,v.z+z)
      v.fromBufferAttribute(normal,i).divide(scale).normalize().applyQuaternion(q)
      this.normals.push(v.x,v.y,v.z)
      this.colors.push(color.r,color.g,color.b)
      this.uv.push(uv.getX(i),uv.getY(i))
      this.finish.push(kind)
    }
    if(g.index) for(const i of g.index.array) this.index.push(i+start)
    else for(let i=0;i<position.count;i++) this.index.push(start+i)
  }
  done() {
    const g=new T.BufferGeometry()
    for(const [k,a,n] of [['position',this.pos,3],['normal',this.normals,3],['color',this.colors,3],['uv',this.uv,2],['finish',this.finish,1]])
      g.setAttribute(k,new T.Float32BufferAttribute(a,n))
    g.setIndex(this.index)
    g.computeBoundingSphere()
    return g
  }
}
export function hullMaterial() {
  const m=new T.MeshPhongMaterial({vertexColors:true,shininess:48,specular:0x67696d})
  m.onBeforeCompile=shader=>{
    shader.vertexShader=`#ifdef USE_INSTANCING_COLOR
      attribute vec4 lighting;
      #endif
      varying vec4 vLighting;
      attribute float finish; varying vec3 surface, localPos;\n`+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      surface=vec3(uv,finish); localPos=position;
      #ifdef USE_INSTANCING_COLOR
        vLighting=lighting;
      #else
        vLighting=vec4(0.);
      #endif
      `)
    Object.assign(shader.uniforms,planet)
    shader.fragmentShader='varying vec4 vLighting; uniform vec3 nadir; uniform float horizon; varying vec3 surface, localPos;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 coord=surface.xy;
      float powerOn=step(0.,vLighting.w);
      float customGlow=max(0.,vLighting.w);
      if(surface.z>2.5) {
        float id=floor(coord.x*148.)+floor(localPos.y/.71)*163.;
        float lit=fract(sin(id*78.233)*4375.54);
        float pane=step(.2,fract(coord.x*148.))*step(.24,coord.y)*step(coord.y,.72);
        vec3 windowTint=mix(vec3(.28,.78,1.),vec3(1.,.64,.24),step(.42,fract(id*.218)));
        totalEmissiveRadiance+=pane*lit*lit*mix(windowTint,vLighting.rgb,customGlow)*1.48*powerOn;
      } else if(surface.z>1.5) {
        vec2 f=coord*vec2(7.,16.);
        vec2 a=abs(fract(f)-.5)/max(fwidth(f),vec2(.001));
        float lines=1.-smoothstep(.0,.77,min(a.x,a.y));
        vec3 blue=mix(vec3(.009,.012,.06),vec3(.012,.06,.22),coord.y);
        diffuseColor.rgb=blue+vec3(.055,.078,.115)*lines;
        totalEmissiveRadiance+=blue*.19;
      } else if(surface.z>.5) {
        diffuseColor.rgb=mix(diffuseColor.rgb,vLighting.rgb,customGlow);
        totalEmissiveRadiance+=diffuseColor.rgb*1.8*powerOn;
      } else {
        vec3 p=localPos*vec3(2.,3.6,2.);
        vec3 cell=floor(p+.5);
        vec3 seam=abs(fract(p+.5)-.5);
        vec3 width=fwidth(p);
        vec3 line=(1.-smoothstep(vec3(.004),max(width*.65,vec3(.006)),seam))*smoothstep(vec3(.001),vec3(.015),width);
        float grain=fract(dot(cell,vec3(.312,.219,.456)));
        diffuseColor.rgb*=(.88+.12*grain)*(1.-.24*max(max(line.x,line.y),line.z));
        diffuseColor.rgb*=mix(.56,1.,smoothstep(-1.,.25,localPos.y));
      }
    `).replace('#include <opaque_fragment>',`
      vec3 eye=normalize(vViewPosition);
      float edge=pow(max(0.,1.-abs(dot(normal,eye))),3.);
      vec3 reflected=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
      float altitude=horizon-dot(reflected,nadir);
      float gloss=surface.z>1.5 ? .68 : .16;
      if(surface.z>1.5 && surface.z<2.5) outgoingLight-=reflectedLight.directSpecular*.68;
      outgoingLight+=vec3(.04,.12,.22)*edge;
      outgoingLight+=vec3(.02,.21,.45)*(gloss+edge)*(
          .23*(1.-smoothstep(-.05,.05,altitude))+.6*exp(-abs(altitude)*32.));
      #include <opaque_fragment>
    `)
  }
  return m
}

export const gardenScale=level=>1+.19*(level-1)
// A continuous teardrop canopy with a swept windshield and recessed tail.
export function canopyGeometry(low,w) {
  const g=new T.SphereGeometry(1,low?10:20,low?6:10)
  const p=g.attributes.position
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i)
    p.setXYZ(i,x*.495-.025-y*.094,.257+y*.193,p.getZ(i)*(w*.49)*(1-.18*x))
  }
  g.computeVertexNormals()
  return g
}

// Longitudinal lift pods taper into the nose. Both fleets bake these parts
// into their existing instanced meshes, including the underside emitters.
export function hoverDrive(length,width,low,part) {
  const segments=low?6:12
  for(const side of [-1,1]) {
    const z=side*(width/2+.022)
    function pod(c,y,h,d,lit=false) {
      const g=new T.BoxGeometry(length*.9,h,d,2)
      const pos=g.attributes.position
      for(let i=0;i<pos.count;i++) {
        const t=pos.getX(i)/length
        const tip=Math.max(0,t/.45)
        pos.setXYZ(i,pos.getX(i)-length*.025,y+pos.getY(i)*(1-.55*tip)+.048*tip,
          z+pos.getZ(i)*(1-.56*tip)-side*.074*tip)
      }
      g.computeVertexNormals()
      part(g,c,lit)
    }
    pod(black,.114,.119,.149)
    pod(silver,.169,.034,.151)
    pod(0xe4f6ff,.112,.016,.153,true)
    for(const dir of [-1,1]) {
      const x=dir*length*.286,dz=z-side*(dir>0?.056:.014)
      if(!low) part(new T.CylinderGeometry(.102,.085,.068,segments).translate(x,.065,dz),steel)
      part(new T.CylinderGeometry(.076,.056,.038,segments).translate(x,.033,dz),0xd3edff,true)
    }
    part(new T.CylinderGeometry(.052,.038,.06,segments).rotateZ(pi/2).translate(-length*.48,.114,z),0xd3edff,true)
  }
}

export const hoverHeight=(time,phase)=>.23+.039*Math.sin(time*2.7+phase*tau)

export function model(type,low=false,level=1,style=0) {
  const extra=level-1
  const id=type+low+level+':'+style
  if(cache.has(id)) return cache.get(id)
  const mesh=new Hull()
  const box=(c,x,y,z,w,h,d,angle=0,rx=0,k=0)=>mesh.add(unit,c,x,y,z,w,h,d,angle,rx,k)
  function rounded(c,x,y,z,w,h,d,r,angle=0) {
    if(low) return box(c,x,y,z,w,h,d,angle)
    mesh.add(new RoundedBoxGeometry(w,h,d,1,r),c,x,y,z,1,1,1,angle)
  }
  function disk(c,r,y,h,top=r,x=0,z=0,n=48,k=0) {
    mesh.add(new T.CylinderGeometry(top,r,h,low?Math.max(8,n/2):n),c,x,y,z,1,1,1,0,0,k)
  }
  function ring(c,r,y,width,h,k=0,n=80,start=0,arc=tau) {
    const a=r-width/2,b=r+width/2, lo=y-h/2,hi=y+h/2,t=Math.min(h*.21,width*.21,.07)
    const pts=[[a,lo+t],[a+t,lo],[b-t,lo],[b,lo+t],[b,hi-t],[b-t,hi],[a+t,hi],[a,hi-t],[a,lo+t]]
    const geo=new T.LatheGeometry(pts.map(p=>new T.Vector2(...p)),low?Math.max(2,n/2):n,start,arc)
    mesh.add(geo,c,0,0,0,1,1,1,0,0,k)
  }
  function beam(c,a,b,r,k=0) {
    const v=new V(...a), to=new V(...b), delta=to.clone().sub(v)
    v.lerp(to,.5)
    const q=new T.Quaternion().setFromUnitVectors(new V(0,1,0),delta.clone().normalize())
    mesh.add(low?unit:cylinder,c,v.x,v.y,v.z,r,delta.length(),r,0,0,k,q)
  }
  function radial(n,fn,offset=0) {
    for(let i=0;i<n;i++) {
      const a=i*tau/n+offset
      fn(a,Math.sin(a),Math.cos(a),i)
    }
  }
  function plates(r,y,width,h,n,c=white) {
    if(low) return ring(c,r,y,width,h)
    ring(steel,r,y-h*.24,width*.95,h*.85)
    radial(n,(a,s,t,i)=>ring(i%4===0?pearl:c,r,y,width,h,0,Math.max(3,96/n|0),a+.006,tau/n-.012))
  }
  function aerial(x,y,z,h) {
    disk(steel,.11,y+.16,.32,.085,x,z,12)
    beam(pearl,[x,y,z],[x,y+h,z],.029)
    beam(0xff512a,[x,y+h-.07,z],[x,y+h+.018,z],.044,1)
  }
  function base(r) {
    disk(black,r*.58,-.94,.36,r*.82)
    disk(silver,r*.8,-.72,.11)
    disk(steel,r*.88,-.55,.27,r)
    disk(black,r,-.28,.32)
    ring(ice,r,-.31,.024,.039,1)
    disk(pearl,r,-.02,.2,r*.94)
    if(!low) radial(24,(a,s,t,i)=>{
      box(i%6?steel:gold,s*r*.95,-.49,t*r*.95,.17,.31,.24,a)
      box(silver,s*r*.87,-.78,t*r*.87,.12,.24,.12,a)
    })
  }
  function deck(r,y,h) {
    disk(steel,r*.94,y,h,r*.94,0,0,64)
    disk(glass,r,y+h*.06,h*.6,r,0,0,80,3)
    disk(pearl,r*1.06,y-h*.42,h*.17,r*1.07)
    disk(white,r*1.08,y+h*.46,h*.26,r*1.02)
    if(!low) {
      ring(silver,r*1.073,y+h*.415,.033,.037)
      ring(black,r*1.061,y-h*.39,.036,.05)
      radial(24,(a,s,t,i)=>{
        box(i%6?steel:pearl,r*s,y,r*t,i%6?.034:.105,h,.089,a)
        if(i%3===0) box(ice,r*1.075*s,y-h*.36,r*1.075*t,.18,.022,.038,a,0,1)
      })
    }
  }
  function trees(r,y,n) {
    disk(0x284439,r,y,.09)
    radial(n,(a,s,t,i)=>{
      const d=r*(.33+.54*Math.abs(Math.sin(i*102.4))),h=.13+.072*(i%5)
      mesh.add(new T.DodecahedronGeometry(1,0),[0x5e9148,0x2d6839,0x99b957,0x397144][i%4],s*d,y+h*.45,t*d,.14,h*.57,.15,a)
    })
  }
  function hub() {
    base(1.84)
    disk(steel,1.28,-1.31,.52,1.52)
    disk(pearl,.83,-1.7,.33,1.22)
    ring(ice,.81,-1.88,.09,.07,1)
    disk(black,1.53,.4,1.05,1.24)
    radial(8,(a,s,t,i)=>{
      box(steel,2.04*s,.24,2.04*t,.52,.41,2.33,a)
      box(pearl,2.05*s,.47,2.05*t,.46,.17,2.33,a)
      box(i%2?gold:white,2.29*s,.585,2.29*t,.24,.07,.92,a)
      beam(silver,[s*1.03,-1.5,t*1.03],[s*3.2,.32,t*3.2],.085)
      if(!low) {
        beam(pearl,[s*1.7,-.98,t*1.7],[s*1.94,.18,t*1.94],.046)
        beam(steel,[s*1.94,.18,t*1.94],[s*2.39,-.35,t*2.39],.046)
        box(steel,s*2.93,.58,t*2.93,.38,.12,.32,a)
        box(ice,s*2.93,.65,t*2.93,.24,.028,.09,a,0,1)
        box(black,s*2.29,.625,t*2.29,.11,.015,.68,a)
        box(warm,s*2.29,.64,t*2.29,.045,.02,.56,a,0,1)
      }
    })
    deck(1.34,1.05,.74)
    disk(pearl,1.41,1.61,.41,1.16)
    ring(steel,1.14,1.79,.27,.13)
    disk(black,1.04,1.89,.24,.97)
    ring(ice,.97,1.97,.072,.075,1)
    deck(.87,2.29,.54)
    disk(white,.91,2.69,.28,.65)
    ring(gold,.55,2.84,.13,.08)
    disk(steel,.43,2.91,.18,.38)
    disk(white,.31,3.1,.37,.23)
    if(!low) radial(32,(a,s,t,i)=>{
      box(i%8===0?gold:pearl,s*1.36,1.58,t*1.36,.055,.26,.08,a,.48)
      if(i%2===0) {
        box(black,s*1.15,1.87,t*1.15,.29,.03,.19,a)
        box(silver,s*1.15,1.898,t*1.15,.19,.03,.14,a)
      }
    })
    if(!low) {
      ring(ice,.315,3.02,.026,.04,1,32)
      radial(8,(a,s,t,i)=>{
        box(i%2?pearl:gold,s*.284,3.14,t*.284,.07,.29,.062,a,.22)
        if(i%2) beam(silver,[s*.25,3.24,t*.25],[0,3.96,0],.022)
      })
      disk(gold,.11,3.97,.086,.11,0,0,12)
      disk(ice,.062,4.36,.1,.062,0,0,12,1)
    }
    aerial(0,3.2,0,1.56)
    for(const a of [1,2,4.6]) aerial(Math.sin(a)*.7,2.73,Math.cos(a)*.7,a===1?.64:1.09)
  }
  function halo() {
    ring(black,3.13,.29,.71,.6)
    ring(glass,3.46,.36,.08,.32,3,96)
    ring(ice,3.51,.205,.042,.042,1)
    plates(3.17,.65,.91,.26,28)
    plates(3.12,.01,.86,.17,28,pearl)
    ring(silver,3.12,.79,.109,.025)
    ring(gold,2.81,.78,.04,.037)
    if(!low) {
      ring(glass,2.78,.34,.075,.36,3,96)
      ring(warm,2.74,.51,.025,.026,1)
      radial(28,(a,s,t,i)=>{
        box(silver,s*2.735,.325,t*2.735,.085,.52,.11,a)
        box(steel,s*3.55,.8,t*3.55,.42,.055,.092,a)
        box(i%7?ice:orange,s*3.55,.837,t*3.55,.24,.025,.043,a,0,1)
      },pi/28)
    }
    if(!low) radial(56,(a,s,t,i)=>{
      box(steel,s*3.35,.786,t*3.35,.19,.023,.121,a)
      box(i%4?pearl:gold,s*3.35,.804,t*3.35,.14,.023,.086,a)
      if(i%2) {
        box(silver,s*3.53,.39,t*3.53,.061,.41,.091,a)
        box(white,s*2.99,.81,t*2.99,.127,.056,.127,a)
      }
    },.055)
    radial(12,(a,s,t,i)=>{
      box(i%3===0?gold:pearl,s*3.18,.46,t*3.18,.19,.85,.96,a)
      if(!low) {
        box(black,s*3.15,.904,t*3.15,.10,.02,.62,a)
        box(ice,s*3.15,.927,t*3.15,.055,.02,.39,a,0,1)
      }
    })
  }
  function solar() {
    base(.94)
    disk(white,.91,.16,.49,.66)
    disk(steel,.59,.47,.17)
    disk(gold,.41,.59,.14)
    disk(steel,.34,.68,.052)
    disk(pearl,.235,.73,.079)
    ring(ice,.35,.69,.021,.027,1)
    for(const side of [-1,1]) {
      beam(silver,[0,.2,0],[3.53*side,.2,0],.145)
      for(let i=0;i<3;i++) {
        const x=(1.23+i*.98)*side
        box(i===0?gold:pearl,x,.2,0,.32,.34,.56)
        for(const end of [-1,1]) {
          const a=-.14*end, z=1.69*end
          box(silver,x,.40,z,.94,.099,2.94,0,a)
          box(0x193e7c,x,.466,z,.874,.052,2.83,0,a,2)
          if(!low) {
            for(const j of [-1,0,1]) box(pearl,x,.5+.125*j,z+end*.9*j,.916,.019,.032,0,a)
            box(gold,x,.595,z+1.46*end,.86,.08,.053)
            for(const edge of [-1,1]) {
              box(steel,x+edge*.445,.478,z,.036,.048,2.92,0,a)
              box(gold,x+edge*.22,.499,z,.012,.014,2.83,0,a)
              beam(silver,[x,.075,end*.24],[x+edge*.4,.335,z],.032)
            }
            box(steel,x,.22,end*.306,.62,.18,.18,0,a)
            box(ice,x,.323,end*.306,.22,.031,.065,0,a,1)
          }
        }
      }
    }
  }
  function residence(n,tower) {
    const twin=style===2
    const roof=n*.71+.02
    if(!twin) disk(steel,.72,roof/2,roof)
    for(let i=0;i<n;i++) {
      const y=.36+i*.71,angle=twin?0:i*.29
      const w=twin?1.64:4.08-i*.045,d=twin?2.78:2.55
      for(const x of twin?[-1.16,1.16]:[0]) {
        rounded(steel,x,y,0,w-.32,.73,d-.32,.14,angle)
        box(glass,x,y,0,w-.18,.44,d-.18,angle,0,3)
        rounded(pearl,x,y-.27,0,w,.13,d,.06,angle)
        rounded(white,x,y+.27,0,w+.12,.15,d+.12,.07,angle)
        for(const sign of [-1,1]) {
          const z=sign*(d/2-.084)
          box(i%3?ice:warm,x+Math.sin(angle)*z,y-.16,Math.cos(angle)*z,w-.26,.036,.025,angle,0,1)
          if(!low) for(let j=-2;j<=2;j++) {
            const u=j*(w-.24)/5
            box(silver,x+Math.cos(angle)*u+Math.sin(angle)*z,y,Math.cos(angle)*z-Math.sin(angle)*u,.044,.44,.048,angle)
          }
        }
      }
      if(twin&&(i===0||i===n-1||i%4===0)) {
        rounded(gold,0,y,0,1.13,.46,1.05,.09)
        box(glass,0,y,0,.98,.29,1.07,0,0,3)
      }
    }
    for(const x of twin?[-1.16,1.16]:[0]) {
      disk(gold,.69,roof,.13,.61,x)
      disk(glass,.56,roof+.18,.25,.44,x)
      disk(white,.47,roof+.33,.09,.38,x)
    }
    if(tower) aerial(twin?1.16:0,roof+.36,0,1.5)
  }
  function terraces(n,tower) {
    // Shift each pair of floors to expose a garden on the slab below.
    const tree=new T.DodecahedronGeometry(1,0)
    for(let i=0;i<n;i++) {
      const side=i%4<2?1:-1,x=side*.44,y=.36+i*.71
      rounded(white,x,y-.285,0,3.54,.15,2.44,.075)
      box(glass,x,y,0,3.16,.5,2.08,0,0,3)
      rounded(pearl,x,y+.287,0,3.52,.135,2.42,.067)
      for(const sign of [-1,1]) {
        box(i%2?warm:ice,x,y+.199,sign*1.053,3.12,.025,.03,0,0,1)
        if(!low) for(let j=-3;j<=3;j++)
          box(gold,x+j*.46,y,sign*1.056,.033,.43,.042)
      }
      if(i%2===0&&i>0) {
        const edge=-side*1.79
        rounded(steel,edge,y-.272,0,.61,.16,2.17,.06)
        box(0x356459,edge,y-.182,0,.54,.04,2.04)
        for(let j=-2;j<=2;j++) {
          const h=j%2?.18:.29
          mesh.add(tree,j%2?0x9db958:0x398669,edge,y-.12+h*.58,j*.39,.18,h,.21,j)
        }
        box(ice,edge-side*.314,y-.242,0,.019,.027,2,0,0,1)
      }
    }
    const y=n*.71,x=(n-1)%4<2?.44:-.44
    rounded(gold,x,y+.05,0,3.42,.1,2.32,.05)
    rounded(white,x,y+.13,0,3.31,.1,2.23,.05)
    if(!extra) trees(.86,y+.18,low?8:28)
    else {
      // A luminous infinity pool, then a cantilevered observation suite.
      rounded(0x116c85,x,y+.18,.4,2.94,.07,1.08,.035)
      box(0x22bddd,x,y+.22,.4,2.8,.015,.96,0,0,1)
      rounded(steel,x,y+.28,-.62,2.9,.26,.66,.09)
      if(extra===2) {
        box(glass,x,y+.71,-.62,2.78,.65,.63,0,0,3)
        rounded(white,x,y+1.07,-.24,3.54,.15,1.84,.075)
        box(warm,x,y+.982,.57,3.16,.03,.046,0,0,1)
      }
    }
    if(tower) aerial(x-1.23,y+[.18,.41,1.145][extra],-.62,1.34)
  }
  function habitat(tower=false) {
    base(2.18)
    const n=(tower?7:3)+extra*(tower?3:2)
    if(style===3) return terraces(n,tower)
    if(style) return residence(n,tower)
    const taper=(tower?.81:.5)/(n-1)
    for(let i=0;i<n;i++) deck(1.95-i*taper,.36+i*.71,.65)
    const y=n*.71+.09,r=tower?1.06:1.43
    plates(r,y,.29,.18,12)
    trees(r-.15,y-.03,low?12:65)
    ring(silver,r-.1,y+.14,.023,.027)
    disk(white,.36,y+.2,.22,.23)
    if(!low) {
      radial(12,(a,s,t,i)=>{
        box(steel,s*r,y+.094,t*r,.33,.041,.19,a)
        box(i%3?pearl:gold,s*r,y+.13,t*r,.26,.047,.145,a)
        box(warm,s*(r-.11),y+.12,t*(r-.11),.18,.065,.033,a,0,1)
      },pi/12)
      radial(4,(a,s,t)=>{
        for(let i=1;i<n;i++) {
          const d=1.95-i*taper, h=.36+i*.71
          box(steel,s*d,h,t*d,.28,.69,.32,a)
          box(white,s*(d+.167),h,t*(d+.167),.21,.64,.084,a)
          box(gold,s*(d+.217),h-.18,t*(d+.217),.22,.085,.034,a)
        }
      },pi/4)
    }
    if(tower) aerial(0,y,0,1.5)
    radial(4,(a,s,t,i)=>{
      const r=2.12
      rounded(i%2?white:pearl,s*r,.36,t*r,.53,1.04,.46,.11,a)
      box(ice,s*2.36,.42,t*2.36,.1,.56,.03,a,0,1)
    },pi/4)
  }
  function garden() {
    base(2.21)
    plates(2.05,.18,.46,.3,16)
    trees(1.86,.34,low?12:64)
    for(let i=0;i<18;i++) {
      const a=i*2.4
      mesh.add(new T.DodecahedronGeometry(1,0),i%2?0x67b966:0x9aca65,Math.sin(a)*.82,.74,Math.cos(a)*.82,.31,.32+.1*(i%5),.31,a)
    }
    radial(12,(a,s,t,i)=>{
      const pts=[]
      for(let j=0;j<=9;j++) {
        const f=pi*j/18
        pts.push(new V(s*1.98*Math.cos(f),.29+1.76*Math.sin(f),t*1.98*Math.cos(f)))
      }
      mesh.add(new T.TubeGeometry(new T.CatmullRomCurve3(pts),10,i%3?.018:.043,5),pearl,0,0,0)
    })
    for(const f of [.47,.94]) ring(pearl,1.976*Math.cos(f),.29+1.76*Math.sin(f),.032,.037)
    disk(white,.38,2.05,.13,.32)
    disk(ice,.22,2.13,.04,.22,0,0,24,1)
  }
  function dock() {
    base(2.06)
    for(let i=0;i<extra;i++) {
      const z=i?2.45:-2.45
      rounded(steel,0,.08,z,4.52,.38,1.31,.14)
      for(let j=-2;j<=2;j++) {
        const x=j*.84
        rounded(j%2?orange:pearl,x,.55,z,.76,.58,1.03,.075)
        box(steel,x,.86,z,.55,.045,.81)
        box(ice,x,.898,z,.38,.025,.065,0,0,1)
      }
    }
    rounded(steel,0,.01,0,4.89,.54,3.32,.21)
    rounded(pearl,0,.29,0,4.78,.22,3.29,.1)
    box(black,0,.412,0,4.34,.04,2.69)
    ring(white,1.04,.45,.06,.02)
    if(!low) {
      radial(16,(a,s,t,i)=>box(i%4?pearl:orange,s*.91,.445,t*.91,.052,.018,i%4?.09:.18,a))
      for(const x of [-.25,.25]) box(white,x,.45,0,.112,.02,.79)
      box(white,0,.45,0,.4,.02,.12)
    }
    for(const s of [-1,1]) {
      box(gold,0,.45,1.19*s,4.1,.02,.072)
      for(let i=-2;i<=2;i++) {
        const x=i*.91
        rounded(i===0?gold:white,x,.42,1.59*s,.85,.62,.59,.105)
        box(steel,x,.46,1.89*s,.61,.24,.025)
        box(ice,x,.51,1.914*s,.43,.046,.022,0,0,1)
        box(silver,x,.74,1.61*s,.43,.015,.29)
        if(!low) {
          for(let j=-1;j<=1;j++) box(black,x+j*.122,.755,1.61*s,.062,.024,.22)
          box(steel,x,.446,1.08*s,.68,.025,.085)
          box(i===0?warm:ice,x,.468,1.08*s,.44,.023,.042,0,0,1)
          box(gold,x,.24,1.88*s,.28,.072,.041)
        }
      }
      aerial(-1.89,.7,1.69*s,.83)
      for(let i=0;i<4;i++) box(white,(1.37+i*.18)*s,.45,0,.07,.02,1.52)
    }
  }
  function ship() {
    rounded(pearl,0,0,0,2.08,.48,.65,.21)
    mesh.add(sphere,white,.54,.029,0,.97,.229,.332)
    mesh.add(sphere,glass,.65,.174,0,.54,.16,.282)
    for(const s of [-1,1]) {
      box(pearl,-.22,0,s*.55,.49,.095,.94,-s*.72)
      rounded(steel,-.68,.08,.39*s,.9,.31,.26,.08)
      box(silver,-.36,.08,.39*s,.13,.32,.27)
      beam(white,[-.6,.1,.26*s],[-.89,.5,.35*s],.067)
      box(ice,-1.15,.077,.39*s,.064,.19,.172,0,0,1)
    }
  }
  function factory(mine) {
    base(1.95)
    const radius=1.53+.31*extra
    if(extra) disk(pearl,radius+.38,.03,.24,radius+.47)
    radial(6+extra*2,(a,s,t,i)=>{
      const x=s*radius,z=t*radius,h=1+(i%2)*.48+extra*.27
      disk(steel,.48,h/2,h,.48,x,z,16)
      disk(i%2?gold:pearl,.5,h*.54,h*.58,.5,x,z,16)
      disk(silver,.51,h,.13,.43,x,z,16)
      disk(black,.32,h+.09,.08,.32,x,z,16)
      disk(mine?ice:warm,.25,h+.143,.025,.25,x,z,16,1)
    })
    disk(black,1,.92,1.98,.89)
    for(let i=0;i<5;i++) ring(i%2?orange:pearl,.95,.59+i*.31,.12,.15)
    if(mine) {
      for(const s of [-1,1]){
        beam(gold,[.42*s,1,0],[1.7*s,3.23,0],.17)
        beam(pearl,[1.7*s,3.23,0],[.92*s,3.68,0],.094)
      }
      mesh.add(new T.DodecahedronGeometry(.67,0),0x836455,0,3,0)
    }else{
      disk(silver,1.08,2,.21,1.11)
      disk(warm,.78,2.15,.08,.72,0,0,32,1)
      ring(black,.86,2.23,.26,.26)
    }
  }
  function lab() {
    base(1.91)
    deck(1.71,.45,.8)
    disk(white,1.55,1.09,.52,1.07)
    disk(black,.9,1.46,.29,.69)
    mesh.add(new T.SphereGeometry(1.44,40,12,0,tau,pi*.63,pi*.37),pearl,0,3.09,0,1,1,1,0,-.5)
    for(const z of [-1,1]) beam(silver,[0,2,z],[0,3.3,-.2],.04)
    mesh.add(sphere,ice,0,3.31,-.2,.16,.16,.16,0,0,1)
    aerial(1.4,.82,0,1.61)
    for(let i=0;i<extra;i++) {
      const z=i?-2.28:2.28
      beam(steel,[0,.36,0],[0,.36,z],.26)
      disk(pearl,.71,.52,.45,.52,0,z)
      disk(steel,.27,.97,.45,.21,0,z)
      mesh.add(new T.SphereGeometry(.83,24,8,0,tau,pi*.65,pi*.35),white,0,1.97,z,1,1,1,0,i?.4:-.4)
      beam(ice,[0,1.14,z],[0,1.94,z],.04,1)
    }
  }
  function gateway(reactor) {
    base(2)
    if(reactor) {
      const rise=.99*extra
      disk(steel,1.45,1.04+rise/2,2.2+rise,1.22)
      for(let i=0;i<6+3*extra;i++) ring(i%2?ice:pearl,1.42,.38+i*.33,.33,.19,i%2)
      disk(white,1.62,2.24+rise,.4,.94)
      ring(ice,.68,2.46+rise,.18,.09,1)
    } else {
      for(let i=0;i<extra;i++) {
        const z=i?.79:-.79
        mesh.add(new T.TorusGeometry(2.48,.21,8,64),gold,0,2.61,z)
        mesh.add(new T.TorusGeometry(2.48,.09,8,64),ice,0,2.61,z*1.28,1,1,1,0,0,1)
      }
      for(const z of [-.31,0,.31]) {
        mesh.add(new T.TorusGeometry(2.48,z?.195:.16,10,64),z?white:ice,0,2.61,z,1,1,1,0,0,z?0:1)
      }
      radial(16,(a,s,t)=>beam(gold,[s*2.48,t*2.48+2.61,extra?-.79:-.48],[s*2.48,t*2.48+2.61,extra===2?.79:.48],.09))
    }
  }
  function bridge() {
    box(steel,0,-.33,0,pitch,.52,.79)
    box(black,0,-.52,0,pitch,.59,.61)
    box(pearl,0,-.095,0,pitch,.18,.63)
    box(glass,0,.014,0,pitch,.055,.59)
    for(const side of [-1,1]) box(ice,0,.045,side*.206,pitch,.014,.026,0,0,1)
    if(!low) for(let i=-6;i<=6;i++) {
      const x=i*.58
      box(steel,x,.044,0,.42,.009,.316)
      box(silver,x,.05,0,.32,.009,.22)
      box(i%3?ice:white,x,.058,0,.2,.01,.046,0,0,1)
    }
    for(const s of [-1,1]) {
      box(silver,0,-.56,s*.42,pitch,.085,.085)
      box(ice,0,-.18,s*.404,pitch,.042,.023,0,0,1)
      box(gold,0,.012,s*.259,pitch,.03,.023)
      if(!low) for(let i=-5;i<5;i++) {
        const x=i*.58
        box(gold,x,-.56,s*.431,.11,.14,.118)
        beam(pearl,[x,-.57,s*.424],[x+.29,-.19,s*.424],.035)
        beam(pearl,[x+.29,-.19,s*.424],[x+.58,-.57,s*.424],.035)
      }
    }
    for(const x of [-2.42,-1.76,1.76,2.42]) {
      box(pearl,x,-.34,0,.33,.89,1.16)
      box(steel,x,-.34,0,.18,.915,1.18)
    }
  }
  function highway() {
    // The mask follows grid order (+X, +Z, -X, -Z). Each arm ends exactly
    // halfway to its neighbor, including the induction strips and rails.
    const edge=pitch/4,deckColor=0x121f32,accent=[warm,ice,0x94ffce][extra]
    const straight=style===5||style===10
    base(1.84)
    box(steel,0,-.17,0,edge*2,.53,edge*2)
    box(deckColor,0,.15,0,edge*2,.1,edge*2)
    for(let i=0;i<4;i++) {
      const a=(1-i)*pi/2,s=Math.sin(a),t=Math.cos(a)
      const part=(c,x,y,z,w,h,d,k=0)=>box(c,x*t+z*s,y,z*t-x*s,w,h,d,a,0,k)
      if(!(style&(1<<i))) {
        // Keep the central pedestrian entrance open to the corridor.
        part(pearl,0,.101,2.14,1.12,.18,.48)
        for(const sign of [-1,1]) {
          part(pearl,sign*1.225,.285,1.8,1.31,.19,.16)
          part(accent,sign*1.225,.39,1.8,1.18,.03,.046,1)
          if(extra) {
            part(steel,sign*1.24,.05,2.13,1.25,.25,.52)
            part(glass,sign*1.24,.38,2.15,1.13,.45,.36,3)
            part(white,sign*1.24,.64,2.15,1.22,.1,.54)
            if(extra===2) part(accent,sign*1.24,.7,2.15,1,.04,.16,1)
          }
        }
        continue
      }
      const middle=edge*1.5
      part(steel,0,-.17,middle,edge*2,.53,edge)
      part(deckColor,0,.15,middle,edge*2,.1,edge)
      for(const sign of [-1,1]) {
        part(pearl,sign*1.79,.265,middle,.22,.23,edge)
        part(accent,sign*1.79,.39,middle,.06,.025,edge,1)
        // Extend the field through straight tiles, leaving junctions open.
        const span=straight?edge*2:edge,center=straight?edge:middle
        part(glass,sign*.74,.207,center,.68,.014,span)
        for(const rail of [-1,1])
          part(accent,sign*.74+rail*.275,.219,center,.031,.012,span,1)
        if(!low) for(let j=0;j<(straight?8:4);j++)
          part(silver,sign*.74,.218,center-span/2+(j+.5)*edge/4,.34,.008,.052)
        if(extra) {
          part(silver,sign*1.78,-.31,middle,.28,.34,edge)
          part(accent,sign*1.88,-.08,middle,.065,.09,edge,1)
          part(accent,sign*1.39,.208,middle,.038,.016,edge,1)
        }
        if(!low) for(let j=0;j<3;j++)
          part(steel,sign*1.79,.3,edge+(j+.5)*edge/3,.225,.26,.115)
      }
      if(!straight) part(accent,0,.21,1.68,.22,.02,.05,1)
      if(extra===2) {
        for(const sign of [-1,1]) {
          part(silver,sign*1.79,1.03,2.52,.115,1.52,.16)
          part(glass,sign*.77,1.87,2.52,1.29,.21,.23)
          part(accent,sign*.77,1.87,2.52,.95,.08,.24,1)
        }
        part(pearl,0,1.99,2.52,3.8,.09,.29)
      }
    }
    if(!straight) {
      ring(silver,1.18,.21,.05,.016)
      ring(accent,.91,.21,.08,.016,1)
    }
  }
  function vehicle(kind) {
    const truck=kind==='truck',van=kind==='van'
    const length=truck?1.58:van?1.43:1.16,w=truck?.586:van?.56:.51
    const end=length/2,paint=truck?0xa9b0ba:van?0xe1e4e9:0xfafafa
    rounded(black,0,.135,0,length,.14,w,.05)
    rounded(paint,0,.206,0,length-.018,.155,w,.062)
    if(truck) {
      rounded(0x10151c,.48,.352,0,.49,.204,.54,.07)
      rounded(pearl,.46,.467,0,.46,.068,.56,.028)
      rounded(0xd3d7dd,-.283,.385,0,.947,.343,.575,.038)
      if(!low) for(const x of [-.68,.11]) box(silver,x,.383,0,.014,.35,.582)
    } else if(van) {
      rounded(0x10151c,-.055,.365,0,1.24,.24,w-.048,.074)
      rounded(pearl,-.093,.484,0,1.1,.06,w-.084,.026)
      for(const x of [-.38,-.04,.3]) box(steel,x,.378,0,.038,.203,w-.034)
    } else mesh.add(canopyGeometry(low,w),0x10151c,0,0,0)
    box(0xf4fcff,end-.005,.202,0,.019,.024,w*.8,0,0,1)
    box(0xff3022,-end+.005,.206,0,.019,.022,w*.82,0,0,1)
    hoverDrive(length,w,low,(g,c,lit)=>mesh.add(g,c,0,0,0,1,1,1,0,0,lit?1:0))
  }
  function collector() {
    for(const s of [-1,1]) {
      beam(silver,[0,.4,0],[0,.91,s*3.13],.094)
      box(pearl,0,.91,s*2,.99,.14,2.38)
      box(black,0,1,s*2,.92,.05,2.26,0,0,2)
    }
    if(level===3) {
      disk(steel,.32,1.39,1.65,.18)
      ring(gold,1.18,2.16,.19,.14)
      ring(ice,1.29,2.16,.04,.06,1)
      radial(6,(a,x,z)=>beam(pearl,[0,1.62,0],[x*1.17,2.16,z*1.17],.048))
      aerial(0,2.1,0,1.02)
    }
  }
  const shapes={core:hub,halo,habitat,solar,garden,mine:()=>factory(true),forge:()=>factory(false),lab,dock,ship,bridge,
    tower:()=>habitat(true),link:highway,
    hotel:()=>{habitat();ring(gold,2.59,1.75,.36,.21);ring(warm,2.59,1.74,.38,.045,1)
      radial(6,(a,s,t)=>beam(pearl,[s*1.4,1,t*1.4],[s*2.57,1.76,t*2.57],.065))},
    reactor:()=>gateway(true),beacon:()=>gateway(false),
    cart:()=>vehicle('cart'),van:()=>vehicle('van'),truck:()=>vehicle('truck'),
  }
  shapes[type]()
  if(type==='solar'&&extra) collector()
  const g=mesh.done()
  if(type==='garden') {
    const scale=gardenScale(level)
    g.scale(scale,scale,scale)
  }
  cache.set(id,g)
  return g
}
