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
export function pathsFrom(home,net,loads,minimum=0,target) {
  const usable=b=>b.type==='link'&&!b.off&&(!minimum||capacity(b)-(loads.get(b)||0)>=minimum)
  const parent=new Map(),jobs=new Map()
  for(const b of net.near(home)) if(usable(b)) parent.set(b,null)
  search: for(const road of parent.keys()) for(const b of net.near(road)) {
    if(usable(b)&&!parent.has(b)) parent.set(b,road)
    if(isJob(b)&&!jobs.has(b)) jobs.set(b,road)
    if(b===target) break search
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

// Keep the shortest route when it meets demand. Otherwise find the shortest
// path at the largest feasible passenger count. Trucks need all six spaces.
export function planService(net,active,t,a,b,direct) {
  let path=direct
  const online=path.length>0&&active.has(a)&&active.has(b)
  const freight=isProducer(a)
  const sent=t.outbound.get(a)||0,received=t.inbound.get(b)||0
  const residents=(a.type==='tower'?64:16)*a.level-(t.homes.get(a)||0)
  const openings=8*b.level-(t.jobs.get(b)||0)
  const reason=!online?'Offline':freight&&sent>=a.level?'Origin busy':
    freight&&received>=b.level?'Destination busy':''
  const demand=reason?0:freight?truckLoad:Math.min(t.available,residents,openings)
  let load=demand
  for(const road of direct) load=Math.min(load,capacity(road)-(t.loads.get(road)||0))
  let high=demand
  while(load<high) {
    const minimum=freight?truckLoad:Math.ceil((load+high)/2)
    const alternate=pathsFrom(a,net,t.loads,minimum,b)(b)
    if(alternate.length) {
      path=alternate
      load=minimum
    } else if(freight) break
    else high=minimum-1
  }
  return {a,b,path,online,freight,detour:path!==direct,riders:freight?0:load,
    reason:reason||(freight&&load<truckLoad?'Road full':'')}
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
  const t={roads,ports,access,lines:[],loads,jobs,homes,outbound,inbound,available:s.crew,shipments:0}
  const routes=new Map()
  for(const [from,to] of s.services||[]) {
    const a=net.grid.get(from),b=net.grid.get(to)
    if(!routes.has(a)) routes.set(a,pathsFrom(a,net))
    const line=planService(net,active,t,a,b,routes.get(a)(b))
    line.color=line.freight?0xff974e:colors[t.lines.length%colors.length]
    t.lines.push(line)
    if(line.reason) continue
    for(const road of line.path) loads.set(road,(loads.get(road)||0)+(line.freight?truckLoad:line.riders))
    if(line.freight) {
      outbound.set(a,(outbound.get(a)||0)+1)
      inbound.set(b,(inbound.get(b)||0)+1)
      if(b.type==='dock') t.shipments++
    } else {
      jobs.set(b,(jobs.get(b)||0)+line.riders)
      homes.set(a,(homes.get(a)||0)+line.riders)
      t.available-=line.riders
    }
  }
  t.riders=s.crew-t.available
  return t
}
