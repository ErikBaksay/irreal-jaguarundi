const address=b=>b.x+','+b.z
export const isHome=b=>b?.type==='habitat'||b?.type==='tower'
export const isJob=b=>['dock','hotel','lab','mine','forge','garden','beacon'].includes(b?.type)
export const isProducer=b=>['mine','forge','garden'].includes(b?.type)
export const connects=(a,b)=>isHome(a)?isJob(b):isProducer(a)&&
  (b?.type==='dock'||(a.type==='mine'&&b?.type==='forge'))
export const truckLoad=6
export const capacity=b=>12*b.level
const colors=[0x4eedff,0xffbb4e,0xb998ff,0x63f9a4,0xff7492]

// Routes start at a curb beside the origin and use connected highway tiles.
export function pathsFrom(home,net) {
  const parent=new Map(),jobs=new Map()
  for(const b of net.near(home)) if(b.type==='link'&&!b.off) parent.set(b,null)
  for(const road of parent.keys()) for(const b of net.near(road)) {
    if(b.type==='link'&&!b.off&&!parent.has(b)) parent.set(b,road)
    if(isJob(b)&&!jobs.has(b)) jobs.set(b,road)
  }
  return job=>{
    const path=[]
    for(let b=jobs.get(job);b;b=parent.get(b)) path.push(b)
    return path.reverse()
  }
}

export function addService(s,net,home,job) {
  if(!connects(home,job)) return 'Incompatible stops'
  const a=address(home),b=address(job)
  if(s.services?.some(([x,y])=>x===a&&y===b)) return 'Line already running'
  if(!pathsFrom(home,net)(job).length) return 'Connect both stops with highway tiles'
  s.services??=[]
  s.services.push([a,b])
}

export function validateTransit(s,grid) {
  // Retire the old elevated spans, returning their full construction cost once.
  if(s.lines!==undefined) {
    if(!Array.isArray(s.lines)) throw Error('Invalid highways')
    const seen=new Set()
    for(const pair of s.lines) {
      if(!Array.isArray(pair)||pair.length!==2) throw Error('Invalid highway')
      const [a,b]=pair.map(k=>grid.get(k)),id=[...pair].sort().join('/')
      if(!a||!b||a===b||seen.has(id)) throw Error('Invalid highway')
      seen.add(id)
      if(!s.sandbox) {
        const span=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z))
        s.cash+=150+span*90
        s.alloy+=8+span*6
      }
    }
    delete s.lines
  }
  if(s.services===undefined) return
  const used=new Set()
  if(!Array.isArray(s.services)) throw Error('Invalid lines')
  for(const pair of s.services) {
    if(!Array.isArray(pair)||pair.length!==2||!connects(grid.get(pair[0]),grid.get(pair[1]))||used.has(pair.join('/'))) throw Error('Invalid transport line')
    used.add(pair.join('/'))
  }
}

export function dispatch(s,net,active) {
  const roads=[],ports=new Set(),loads=new Map(),jobs=new Map(),homes=new Map(),access=new Set()
  const visited=new Set()
  for(const root of active.keys()) {
    if(root.type!=='link'||visited.has(root)) continue
    const district=new Set([root]),stops=new Set()
    let freight=false
    for(const road of district) {
      roads.push(road)
      visited.add(road)
      for(const b of net.near(road)) {
        if(!active.has(b)) continue
        if(b.type==='link') district.add(b)
        if(isHome(b)||isJob(b)) stops.add(b)
        if(['mine','garden','forge'].includes(b.type)) freight=true
      }
    }
    for(const b of stops) {
      if(stops.size>1&&isJob(b)) access.add(b)
      if(freight&&b.type==='dock') ports.add(b)
    }
  }
  const outbound=new Map(),inbound=new Map()
  let available=s.crew,shipments=0
  const routes=new Map()
  const lines=(s.services||[]).map(([from,to],i)=>{
    const a=net.grid.get(from),b=net.grid.get(to)
    if(!routes.has(a)) routes.set(a,pathsFrom(a,net))
    const path=routes.get(a)(b)
    const online=path.length>0&&active.has(a)&&active.has(b)
    if(isProducer(a)) {
      const sent=outbound.get(a)||0,received=inbound.get(b)||0
      const reason=!online?'Offline':sent>=a.level?'Origin busy':received>=b.level?'Destination busy':
        path.some(r=>(loads.get(r)||0)+truckLoad>capacity(r))?'Road full':''
      if(!reason) {
        outbound.set(a,sent+1)
        inbound.set(b,received+1)
        if(b.type==='dock') shipments++
        for(const road of path) loads.set(road,(loads.get(road)||0)+truckLoad)
      }
      return {a,b,path,online,freight:true,reason,riders:0,color:0xff974e}
    }
    const residents=(a.type==='tower'?64:16)*a.level-(homes.get(a)||0)
    const openings=8*b.level-(jobs.get(b)||0)
    let riders=online?Math.min(available,residents,openings):0
    for(const road of path) riders=Math.min(riders,capacity(road)-(loads.get(road)||0))
    for(const road of path) loads.set(road,(loads.get(road)||0)+riders)
    jobs.set(b,(jobs.get(b)||0)+riders)
    homes.set(a,(homes.get(a)||0)+riders)
    available-=riders
    return {a,b,path,riders,online,color:colors[i%colors.length]}
  })
  return {roads,ports,access,lines,loads,jobs,homes,outbound,inbound,shipments,riders:s.crew-available}
}
