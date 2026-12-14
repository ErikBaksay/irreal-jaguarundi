import * as T from 'three'

// All bearings are world-space unit vectors. Translation and dolly are negligible
// at orbital distances, so only the lens and camera orientation affect the sky.
export const sunlight = new T.Vector3(-.712,-.505,-.488).normalize()
export const planet = {
  nadir:{value:new T.Vector3(-.229,-.968,.107).normalize()},
  horizon:{value:.605},
}

function starMap() {
  const tile=document.createElement('canvas')
  tile.width=tile.height=1024
  const ctx=tile.getContext('2d')
  ctx.fillStyle='black'
  ctx.fillRect(0,0,1024,1024)
  const random=T.MathUtils.seededRandom
  random(193)
  for(let i=0;i<4600;i++) {
    const x=5+1014*random(), y=5+1014*random()
    const intensity=random()**5
    const radius=.52+intensity*.78
    ctx.fillStyle=['#a5cbff','#ffdbb3','#e5f2ff','#ffffff'][i%4]
    ctx.globalAlpha=.22+intensity*.78
    ctx.beginPath()
    ctx.arc(x,y,radius,0,Math.PI*2)
    ctx.fill()
    if(intensity>.85) {
      ctx.globalAlpha=.064
      ctx.beginPath()
      ctx.arc(x,y,radius*2.7,0,Math.PI*2)
      ctx.fill()
    }
  }
  return new T.CanvasTexture(tile)
}

// Bake clustered lights once so mipmaps merge distant streets into a glow.
function cityMap() {
  const tile=document.createElement('canvas')
  tile.width=tile.height=512
  const ctx=tile.getContext('2d')
  const random=T.MathUtils.seededRandom
  random(372)
  ctx.fillRect(0,0,512,512)
  ctx.globalCompositeOperation='lighter'
  ctx.fillStyle='white'
  for(let i=0;i<120;i++) {
    const x=512*random(), y=512*random(), size=4+random()**3*16
    for(let arm=0;arm<5;arm++) {
      let a=random()*Math.PI*2, u=x, v=y
      for(let j=0;j<size;j++) {
        a+=(random()-.5)*.8
        u+=1.25*Math.cos(a)
        v+=1.25*Math.sin(a)
        ctx.globalAlpha=.025
        ctx.fillRect(u-2,v-2,4,4)
        ctx.globalAlpha=.25+.75*random()
        ctx.fillRect(u+random()*3-2,v+random()*3-2,1.3,1.3)
      }
    }
  }
  return new T.CanvasTexture(tile)
}

export function createOrbit(renderer,scene,camera) {
  const loader=new T.TextureLoader()
  const stars=starMap()
  function prepare(map) {
    map.wrapS=map.wrapT=map===stars?T.RepeatWrapping:T.MirroredRepeatWrapping
    map.anisotropy=4
    return map
  }
  const surfaceMap={value:null}, dustMap={value:null}
  const ready=Promise.all([['orbit',surfaceMap],['dust',dustMap]].map(async ([name,uniform])=>{
    uniform.value=prepare(await loader.loadAsync('./'+name+'.png'))
  }))
  const clock={value:0}
  const material=new T.ShaderMaterial({
    uniforms:{
      surfaceMap,dustMap,stars:{value:prepare(stars)},cities:{value:prepare(cityMap())},clock,
      ...planet,lightDir:{value:sunlight},lens:{value:camera.projectionMatrixInverse},pose:{value:camera.matrixWorld},
    },
    depthWrite:false,
    vertexShader:`
      uniform mat4 lens,pose;
      varying vec3 direction;
      void main(){
        vec4 eye=lens*vec4(position.xy,1.,1.);
        direction=mat3(pose)*eye.xyz;
        gl_Position=vec4(position.xy,1.,1.);
      }
    `,
    fragmentShader,
  })
  // The sky only needs a new sample when the sightline changes or the
  // aurora advances. Keep the station, glass and traffic at full resolution.
  const backdrop=new T.Scene()
  const target=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
  const quad=new T.PlaneGeometry(2,2)
  const sky=new T.Mesh(quad,material)
  sky.frustumCulled=false
  backdrop.add(sky)
  const display=new T.Mesh(quad,new T.ShaderMaterial({
    depthWrite:false,
    uniforms:{image:{value:target.texture}},
    vertexShader:`
      varying vec2 coord;
      void main(){coord=uv; gl_Position=vec4(position.xy,1.,1.);}
    `,
    fragmentShader:`
      uniform sampler2D image;
      varying vec2 coord;
      void main(){gl_FragColor=texture2D(image,coord);}
    `,
  }))
  display.frustumCulled=false
  display.renderOrder=10
  scene.add(display)
  const pose=new T.Quaternion()
  let dirty=true
  renderer.domElement.addEventListener('webglcontextrestored',()=>{dirty=true})
  function resize(w,h,quality) {
    const scale=quality==='Ultra'?renderer.getPixelRatio():quality==='Eco'?.72:Math.min(1.25,devicePixelRatio)
    target.setSize(Math.ceil(w*scale),Math.ceil(h*scale))
    dirty=true
  }
  function update(time) {
    if(!dirty && Math.abs(clock.value-time)<.22 && pose.angleTo(camera.quaternion)<.00001) return
    dirty=false
    pose.copy(camera.quaternion)
    clock.value=time
    renderer.setRenderTarget(target)
    renderer.render(backdrop,camera)
    renderer.setRenderTarget(null)
  }
  return {ready,resize,update}
}

const fragmentShader=`
  varying vec3 direction;
  uniform vec3 lightDir;
  uniform sampler2D surfaceMap,dustMap,stars,cities;
  uniform float clock;
  uniform vec3 nadir;
  uniform float horizon;
  const vec3 gold=vec3(1.,.61,.26);
  const vec3 cyan=vec3(.11,.68,1.);

  // A triplanar field avoids the pinching and longitude seam of a panorama.
  vec3 starField(vec3 d){
    vec3 w=d*d;
    w*=w; w*=w;
    w/=dot(w,vec3(1.));
    vec3 p=d*1.82;
    return texture2D(stars,p.yz).rgb*w.x+
           texture2D(stars,p.xz+.35).rgb*w.y+
           texture2D(stars,p.xy-.22).rgb*w.z;
  }

  vec3 deepSpace(vec3 d){
    vec3 p=vec3(.73*d.x+.68*d.z,d.y,-.68*d.x+.73*d.z);
    // Two crossing dust lanes on the celestial sphere. Each projection
    // fades before its tangent, where the texture would flatten out.
    vec2 a=vec2(p.x,p.y-.48*p.x+.38);
    vec2 b=vec2(p.z,p.y+.35*p.z+.28);
    vec3 cloud=texture2D(dustMap,a*vec2(.73,1.38)+vec2(.14,.55)).rgb;
    vec3 veil=texture2D(dustMap,b*vec2(.67,1.23)+vec2(.52,.46)).rgb;
    cloud*=smoothstep(.15,.83,abs(p.z));
    veil*=smoothstep(.12,.95,abs(p.x));
    vec3 gas=cloud*vec3(.61,.71,.86)+veil*vec3(.72,.74,.92);
    vec3 sky=vec3(.009,.021,.047)+gas;
    return sky+starField(d)*(.68+gas*2.);
  }

  // Solve the near ray/sphere intersection, with the distant body one
  // unit away. Its apparent radius is sin(angular radius).
  float intersectBody(vec3 ray,vec3 center,float radius){
    float b=dot(ray,center);
    float h=b*b+radius*radius-1.;
    return b>0. && h>=0. ? b-sqrt(max(0.,h)) : -1.;
  }

  vec3 gasGiant(vec3 sky,vec3 d){
    vec3 body=normalize(vec3(-.227,-.411,-.883));
    if(dot(d,body)<.971) return sky;
    vec3 pole=normalize(vec3(-.52,.68,-.32));
    float r=.061;
    float t=intersectBody(d,body,r);
    if(t>0.){
      vec3 n=normalize(d*t-body);
      float y=dot(n,pole);
      float swirl=texture2D(dustMap,n.xy*.33+.5).g;
      float v=y+swirl*.055;
      float band=.76+.12*sin(32.*v)+.05*sin(106.*v)+.027*sin(270.*v);
      float day=dot(n,lightDir);
      float rim=pow(1.-clamp(dot(-d,n),0.,1.),2.);
      vec3 albedo=mix(vec3(.58,.42,.37),vec3(1.,.79,.58),band);
      vec3 lit=albedo*band*pow(max(day,0.),.57);
      sky=vec3(.022,.044,.09)*band+lit+rim*(.06+smoothstep(-.4,.4,day)*.8)*vec3(1.,.64,.42);
      sky+=rim*rim*mix(vec3(.05,.12,.19),vec3(.62,.42,.23),smoothstep(-.48,.1,day));
    }
    // Intersect an inclined annulus. Back arcs disappear behind the globe.
    float plane=dot(body,pole)/dot(d,pole);
    vec3 local=(d*plane-body)/r;
    float dist=length(local);
    float pixel=fwidth(dist);
    if(plane>0. && (t<0.||plane<t) && dist>1.24 && dist<2.66){
      float shadow=dot(local,lightDir)<0.?smoothstep(.96,1.12,length(cross(local,lightDir))):1.;
      float stripes=.64+.11*sin(dist*23.)*(1.-smoothstep(.06,.17,pixel))
                       +.14*sin(dist*84.)*(1.-smoothstep(.01,.05,pixel));
      float ice=smoothstep(1.24,1.62,dist)*(1.-smoothstep(2.28,2.66,dist));
      stripes+=.24*(1.-smoothstep(.0,.07+pixel,abs(dist-2.02)));
      ice*=smoothstep(.022,.048,abs(dist-2.11))*(1.-.6*smoothstep(2.22,2.25,dist));
      sky=mix(sky,vec3(.97,.79,.63)*stripes*(.08+.92*shadow),ice*.76);
    }
    return sky;
  }

  vec3 moon(vec3 sky,vec3 d){
    vec3 body=normalize(vec3(.65,-.44,.76));
    float t=intersectBody(d,body,.043);
    if(t<0.) return sky;
    vec3 n=normalize(d*t-body);
    vec2 uv=vec2(n.x-n.z,n.y)*.32+.5;
    float terrain=texture2D(surfaceMap,uv).g;
    float dust=texture2D(dustMap,uv).r;
    float day=pow(max(0.,dot(n,lightDir)),.68);
    return vec3(.025,.037,.06)+vec3(.83,.78,.74)*day*(.54+.5*terrain-.3*dust);
  }

  vec3 world(vec3 ray,vec3 center,float projection,float sunDistance){
    float t=projection-sqrt(max(0.,projection*projection-horizon*horizon));
    vec3 n=normalize(t*ray-center);
    float rim=1.-clamp(dot(n,-ray),0.,1.);
    float day=smoothstep(-.76,.12,dot(n,lightDir));
    // Project the visible cap along two orthogonal tangent axes. Break up
    // repeated coastlines with broad low-frequency warping and cloud cover.
    vec3 east=normalize(cross(center,vec3(0.,0.,1.)));
    vec2 pos=vec2(dot(east,n),dot(cross(east,center),n));
    vec2 uv=pos*2.32+.55;
    uv+=.068*sin(uv.yx*6.+1.4)+.039*sin(uv.xy*9.);
    vec3 land=texture2D(surfaceMap,uv).rgb;
    // Green coastal shallows and lowlands, excluding the deep blue and cloud tops.
    float coast=smoothstep(-.08,.015,land.g-land.b)*smoothstep(.01,.08,land.g-land.r);
    float streets=texture2D(cities,pos*2.7+.13).r;
    vec2 storm=mat2(.83,.56,-.56,.83)*uv*1.8;
    float cloud=texture2D(surfaceMap,storm+.21).r;
    land=mix(land,vec3(.79,.88,1.),cloud*cloud*.42);
    vec3 ocean=land*mix(vec3(.18,.27,.46),vec3(.82,.93,1.),day);
    ocean+=vec3(.016,.051,.098)*(.5+day);
    vec3 air=mix(vec3(.048,.22,.52),vec3(.31,.77,1.),day);
    float light=exp(-sunDistance*6.);
    ocean+=gold*light*(.09+land.r*.55);
    float dusk=1.-smoothstep(-.62,-.06,dot(n,lightDir));
    ocean+=vec3(1.,.55,.18)*streets*coast*dusk*(1.-cloud*.8)*1.8;
    return mix(ocean*.86,air+vec3(.72,.36,.15)*light,pow(rim,2.7)*.85);
  }

  void main(){
    vec3 d=normalize(direction);
    vec3 center=nadir;
    float projection=dot(d,center);
    float altitude=horizon-projection;
    float sep=distance(d,lightDir);
    vec3 col;
    if(altitude<0.){
      col=world(d,center,projection,sep);
    }else{
      col=gasGiant(moon(deepSpace(d),d),d);
      float flow=clock*.025+atan(d.z,d.x)*8.;
      float height=altitude-.008*sin(flow)-.004*sin(3.*flow)-.022;
      float curtain=texture2D(dustMap,vec2(d.z*2.+d.x+clock*.003,.44+height*1.5)).g;
      float aurora=exp(-abs(height)*43.)*smoothstep(.001,.022,altitude);
      col+=vec3(.02,.85,.61)*aurora*(.08+curtain*1.4);
      float fold=height-.003*sin(flow*7.+curtain*3.);
      float threads=.5+.5*sin(flow*36.+sin(flow*13.)*3.+height*28.);
      col+=vec3(.06,.94,.68)*curtain*aurora*(.58*exp(-abs(fold)*310.)+.23*threads);
      col+=vec3(.03,.24,.68)*exp(-altitude*45.);
    }
    float light=exp(-sep*6.);
    col+=mix(cyan,vec3(1.,.75,.48),light)*exp(-abs(altitude)*255.)*.46;
    // Sun disk, corona and narrow optical streak. Both the source and the
    // planetary horizon are world-locked during a full camera turn.
    float streak=abs(dot(d-lightDir,normalize(cross(lightDir,vec3(0.,1.,0.)))));
    float vertical=abs(dot(d-lightDir,normalize(cross(lightDir,cross(lightDir,vec3(0.,1.,0.))))));
    col=mix(col,col*vec3(1.,.76,.54),light);
    col+=gold*(light*.17+exp(-sep*38.)*.7);
    col+=vec3(1.,.91,.73)*(exp(-sep*118.)*1.65+1.-smoothstep(.005,.007,sep));
    col+=gold*exp(-vertical*720.-streak*10.)*.62;
    gl_FragColor=vec4(col,1.);
  }
`
