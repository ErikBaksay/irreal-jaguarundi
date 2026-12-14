import {dispatch,validateTransit} from './transit.js'
// Production rates are per cycle (one minute at normal speed).
export const modules = {
  core: {name:'Command', power:20, beds:8, alloy:12, food:12, cash:120, info:'Station command and emergency fabrication. Supplies power, income and basic materials.'},
  habitat: {name:'Habitat', cost:600, metal:40, power:-8, beds:16, info:'Homes for 16 residents. Link to a garden for extra space.', beside:'garden'},
  solar: {name:'Solar array', cost:450, metal:30, power:24, info:'Photovoltaic wings feed 24 MW into the station grid.'},
  garden: {name:'Biosphere', cost:550, metal:30, power:-6, food:32, info:'Grows 32 food per cycle. Link to a habitat for a larger harvest.', beside:'habitat'},
  mine: {name:'Extractor', cost:700, metal:35, power:-10, ore:36, info:'Collects 36 ore per cycle from passing debris. Link to a foundry for faster hauling.', beside:'forge'},
  forge: {name:'Foundry', cost:900, metal:50, power:-14, input:30, alloy:24, info:'Converts 30 ore into 24 alloy per cycle. Link to an extractor to boost throughput.', beside:'mine'},
  lab: {name:'Research', cost:1100, metal:60, power:-12, science:30, info:'Produces 30 science per cycle. Link to a biosphere for better research.', beside:'garden'},
  dock: {name:'Spaceport', cost:850, metal:50, power:-8, cash:200, info:'Opens trade, brings settlers and earns 200 credits per cycle. Link to a habitat for more income.', beside:'habitat'},
  link: {name:'Highway', cost:90, metal:5, power:0, info:'Build adjoining tiles along homes and workplaces. Roads join automatically. Upgrade to carry more commuters.'},
  reactor: {name:'Fusion', cost:1800, metal:100, power:90, tech:45, info:'A compact fusion plant providing 90 MW of continuous power.'},
  tower: {name:'Arcology', cost:2200, metal:120, power:-24, beds:64, tech:80, beside:'garden', info:'A vertical city for 64 residents. Link to a biosphere for additional homes.'},
  hotel: {name:'Resort', cost:3200, metal:160, power:-30, cash:1400, tech:125, beside:'dock', info:'Luxury orbital suites earn 1,400 credits per cycle. Link to a spaceport for a tourism bonus.'},
  beacon: {name:'Star gate', cost:6500, metal:360, power:-72, tech:200, cash:3200, info:'Opens an interstellar trade route worth 3,200 credits per cycle.'},
}
export const styles=['Orbit','Helix','Twins','Terrace']
export const canStyle=type=>['habitat','tower','hotel'].includes(type)
export const types = Object.keys(modules).slice(1)
export const key = (x,z) => x+','+z
export const dirs = [[1,0],[0,1],[-1,0],[0,-1]]
export function block(type,x,z,rot=0) {
  return {type,x,z,rot,level:1,off:false,priority:false}
}
export function start(sandbox=false) {
  return {version:1,sandbox,time:0, cash:5200,alloy:320,food:80,ore:0,science:0,crew:24,
    stage:0, tech:[], traded:0, blocks:[block('core',0,0),block('habitat',0,1),block('solar',-1,0),
      block('garden',0,-1),block('dock',1,0),block('solar',1,-1,1)]}
}
export function network(s) {
  const grid = new Map(s.blocks.map(b=>[key(b.x,b.z), b]))
  const near = b=>dirs.map(([x,z])=>grid.get(key(b.x+x,b.z+z))).filter(Boolean)
  const sites = new Map()
  for (const b of s.blocks) for (const [dx,dz] of dirs) {
    const x=b.x+dx,z=b.z+dz, k=key(x,z)
    if (!grid.has(k)) sites.set(k,{x,z})
  }
  return {grid,near,sites}
}
export function stats(s,net=network(s)) {
  const out = {power:0,load:0,demand:0,beds:0,food:-s.crew,ore:0,alloy:0,cash:s.crew*12,science:0,
    docks:0,input:0,product:0,active:new Map(),count:{},linked:0}
  for (const b of s.blocks) {
    if (b.off) continue
    const p=modules[b.type].power*b.level
    if(p>=0) out.power+=p
    else out.demand-=p
  }
  // Stable order keeps essential modules running through a brownout.
  for (const priority of [true,false]) for (const b of s.blocks) {
    const d=modules[b.type], load=Math.max(0,-d.power*b.level)
    if (b.off || b.priority!==priority || out.load+load>out.power) continue
    out.load+=load
    out.active.set(b,1)
  }
  out.transit=dispatch(s,net,out.active)
  for (const b of out.active.keys()) {
    const d=modules[b.type]
    const boosted=d.beside && net.near(b).some(n=>n.type===d.beside && out.active.has(n))
    if(boosted) out.linked++
    const freight=(out.transit.outbound.get(b)||0)+(b.type==='forge'?out.transit.inbound.get(b)||0:0)
    const f=freight*.25+b.level*(1+(boosted?.25:0)+(out.transit.access.has(b)?.15:0))+(out.transit.jobs.get(b)||0)/16
    out.active.set(b,f)
    out.count[b.type]=(out.count[b.type]||0)+1
    if(b.type==='dock') out.docks+=b.level
    for(const k of ['food','cash','beds','ore','input','science']) out[k]+=(d[k]||0)*f
    if(d.input) out.product+=d.alloy*f
    else out.alloy+=(d.alloy||0)*f
  }
  out.efficiency=out.input ? Math.min(1,(s.ore*60+out.ore)/out.input) : 1
  out.ore-=out.input*out.efficiency
  out.alloy+=out.product*out.efficiency
  return out
}
// Keep the service pairs intact so previews can match lines across rank changes.
export function rankService(s,from,to) {
  const services=s.services.slice()
  const [pair]=services.splice(from,1)
  services.splice(to,0,pair)
  return services
}

const buyers=[
  ['Vesper colony','food',24,'alloy',6,360],
  ['Caldera yards','ore',30,'alloy',12,590],
  ['Lyra expedition','food',16,'ore',25,280],
]
export function freightOffer(s,i,cycle=Math.floor(s.time/60)) {
  const [name,a,x,b,y,rate]=buyers[(cycle+i)%buyers.length]
  const loads=[3,5,8][i]+Math.floor((s.deliveries||0)/5)*i
  const digits=cycle%5
  const cargo={[a]:x+digits*2,[b]:y+4-digits}
  const pay=rate+80*i,bond=Math.ceil(pay*loads/4)
  const premium=Math.round(bond*(1+.2*Math.min(5,s.expressStreak||0)))
  return {name,cargo,loads,pay,science:loads*(3+i*2),bond,premium}
}
export function acceptFreight(s,i,express=false) {
  if(s.freight||![0,1,2].includes(i)) return 'Unavailable contract'
  if(!stats(s).docks) return 'Power a spaceport first'
  const bond=express?freightOffer(s,i).bond:0
  if(available(s,'cash')<bond) return 'Insufficient cash above reserves for the bond'
  s.cash-=bond
  s.freight={i,start:Math.floor(s.time/60),sent:0}
  if(express) s.freight.express=true
}
export function currentFreight(s) {
  const f=s.freight
  return {...freightOffer(s,f.i,f.start),remaining:f.start+(f.express?2:3)-Math.floor(s.time/60)}
}
function shipFreight(s,order) {
  const cargo=Object.entries(order.cargo)
  if(cargo.some(([k,v])=>available(s,k)<v)) return false
  for(const [k,v] of cargo) s[k]-=v
  s.cash+=order.pay
  s.traded++
  if(++s.freight.sent===order.loads) {
    if(s.freight.express) {
      s.cash+=order.bond+order.premium
      s.expressStreak=(s.expressStreak||0)+1
    }
    s.science+=order.science
    s.deliveries=(s.deliveries||0)+1
    delete s.freight
  }
  return true
}
export function tick(s,net) {
  const n=stats(s,net)
  s.time++
  for(const k of ['food','cash','alloy','ore','science']) s[k]=Math.max(0,s[k]+n[k]/60)
  if(s.time%60===0) {
    const order=s.freight&&currentFreight(s)
    for(const b of n.active.keys()) {
      if(b.type!=='dock') continue
      const shipments=b.level+Number(n.transit.ports.has(b))+(n.transit.inbound.get(b)||0)
      for(let i=0;i<shipments;i++) {
        if(s.freight&&shipFreight(s,order)) continue
        const route=b.route==='balance'?balanceRoute(s):b.route
        if(route===undefined||exchange(s,route,true)) break
      }
    }
    if(order?.remaining===0&&s.freight) {
      if(s.freight.express) s.expressStreak=0
      delete s.freight
    }
  }
  if(s.time%5===0 && !s.sandbox) {
    if (s.crew>n.beds || (s.food<0.001 && n.food<0)) s.crew=Math.max(8,s.crew-2)
    else if(n.docks && s.food>=1) s.crew=Math.min(n.beds,s.crew+2*n.docks)
  }
}
export const locked=(s,t)=>!!(modules[t].tech&&!s.sandbox&&!s.tech.includes(t))
export function price(t,level=1) {
  const d=modules[t]
  return {cash:d.cost*level,alloy:d.metal*level}
}
export function afford(s,cost) {
  if(s.sandbox) return ''
  if(s.cash<cost.cash) return 'Need '+Math.ceil(cost.cash-s.cash)+' more credits'
  if(s.alloy<cost.alloy) return 'Need '+Math.ceil(cost.alloy-s.alloy)+' more alloy'
  return ''
}
function pay(s,cost,factor=1) {
  if(s.sandbox) return
  s.cash-=cost.cash*factor
  s.alloy-=cost.alloy*factor
}
export function build(s,type,x,z,rot) {
  if (!types.includes(type)||locked(s,type)) return 'Research required'
  if (!network(s).sites.has(key(x,z))) return 'Choose a free connection'
  const cost=price(type), error=afford(s,cost)
  if (error) return error
  pay(s,cost)
  s.blocks.push(block(type,x,z,rot))
}
export function blueprint(s,center,radius) {
  const net=network(s),selected=new Set([center])
  for(const b of selected) for(const next of net.near(b)) {
    if(next.type!=='core'&&Math.max(Math.abs(next.x-center.x),Math.abs(next.z-center.z))<=radius)
      selected.add(next)
  }
  // An edge anchor lets a solid district connect to an existing corridor.
  const source=s.blocks.filter(b=>selected.has(b)&&b.type!=='core')
  const anchor=source.reduce((a,b)=>a.x<=b.x?a:b)
  const cost={cash:0,alloy:0}
  function add(c) {cost.cash+=c.cash;cost.alloy+=c.alloy}
  const index=new Map()
  const blocks=source.map((b,i)=>{
    index.set(key(b.x,b.z),i)
    add(price(b.type))
    for(let level=1;level<b.level;level++) add(price(b.type,level))
    return {...b,x:b.x-anchor.x,z:b.z-anchor.z}
  })
  const lines=[]
  for(const [a,b] of s.services||[]) if(index.has(a)&&index.has(b)) {
    const pair=[index.get(a),index.get(b)]
    lines.push(pair)
  }
  return {blocks,lines,cost}
}
export function rotateDistrict(template,rot) {
  return template.blocks.map(b=>{
    let {x,z}=b
    for(let i=0;i<rot;i++) [x,z]=[z,-x]
    return {...b,x,z,rot:(b.rot+rot)%4}
  })
}
export function placeDistrict(s,template,x,z,rot) {
  const net=network(s)
  if(!net.sites.has(key(x,z))) return 'Choose a free connection'
  const blocks=rotateDistrict(template,rot)
  for(const b of blocks) {
    b.x+=x
    b.z+=z
    if(net.grid.has(key(b.x,b.z))) return 'District overlaps another module'
    if(locked(s,b.type)) return 'Research required'
  }
  const error=afford(s,template.cost)
  if(error) return error
  pay(s,template.cost)
  s.blocks.push(...blocks)
  for(const pair of template.lines) {
    s.services??=[]
    s.services.push(pair.map(i=>key(blocks[i].x,blocks[i].z)))
  }
}
export function upgrade(s,b) {
  if(b.level>=3||b.type==='core') return 'Maximum level'
  const cost=price(b.type,b.level), error=afford(s,cost)
  if(error) return error
  pay(s,cost)
  b.level++
}
export function salvage(b) {
  const c=price(b.type), f=[0,1,2,4][b.level]
  return {cash:Math.floor(c.cash*f*.75),alloy:Math.floor(c.alloy*f*.75)}
}
function connected(s) {
  const {near}=network(s), seen=new Set([s.blocks[0]])
  for(const b of seen) for(const n of near(b)) seen.add(n)
  return seen.size===s.blocks.length
}
export function recycle(s,b) {
  if(s.services?.some(pair=>pair.includes(key(b.x,b.z)))) return 'Remove attached transport lines first'
  if(b.type==='core') return 'Command must remain in place'
  const blocks=s.blocks.filter(n=>n!==b)
  if(!connected({blocks})) return 'Build another route before removing this link'
  s.blocks=blocks
  pay(s,salvage(b),-1)
}
export function unlock(s,t) {
  if(!locked(s,t)) return
  if(s.science<modules[t].tech) return 'Produce more science in Research'
  s.science-=modules[t].tech
  s.tech.push(t)
}
export const trades=[
  {from:'cash',amount:500,to:'alloy',gain:25},
  {from:'alloy',amount:25,to:'cash',gain:350},
  {from:'cash',amount:180,to:'food',gain:40},
  {from:'food',amount:40,to:'cash',gain:120},
  {from:'cash',amount:250,to:'ore',gain:40},
  {from:'ore',amount:40,to:'cash',gain:150},
]
export const stocks=['cash','food','ore','alloy']
export const available=(s,k)=>Math.max(0,s[k]-(s.reserves?.[k]||0))

// Reassess after every shipment, including loads handled by another port.
// Keep one lot above target when selling so a small dip won't trigger a buy.
export function balanceRoute(s) {
  let best,score=0
  trades.forEach(({from,to,amount},i)=>{
    const buy=from==='cash',k=buy?to:from
    const target=s.reserves?.[k]
    if(!target||available(s,from)<amount) return
    const priority=buy?(s[k]<target?2-s[k]/target:0):
      (available(s,k)>=2*amount?1-target/s[k]:0)
    if(priority>score) {best=i;score=priority}
  })
  return best
}
export function validReserves(values) {
  return !!values&&typeof values==='object'&&!Array.isArray(values)&&
    Object.entries(values).every(([k,v])=>stocks.includes(k)&&Number.isSafeInteger(v)&&v>=0)
}
export function trade(s,i) {
  if(!stats(s).docks) return 'Power a spaceport to trade'
  return exchange(s,i)
}
function exchange(s,i,automatic=false) {
  const {from,amount,to,gain}=trades[i]
  if((automatic?available(s,from):s[from])<amount) return 'Insufficient stock'
  s[from]-=amount
  s[to]+=gain
  s.traded++
}
export function mission(s,n) {
  const count=t=>n.count[t]||0
  const goals=[
    ['Room to grow','Build a second habitat',count('habitat'),2],
    ['Raw materials','Operate an extractor',count('mine'),1],
    ['Closed loop','Link a foundry to an extractor',s.blocks.filter(b=>b.type==='forge'&&n.active.get(b)>b.level).length,1],
    ['New arrivals','Grow to 40 residents',s.crew,40],
    ['First contact','Trade at the spaceport',s.traded,1],
    ['Discovery','Operate a research lab',count('lab'),1],
    ['Vertical growth','Upgrade any module',s.blocks.filter(b=>b.level>1).length,1],
    ['Clean energy','Research and run a fusion plant',count('reactor'),1],
    ['Skyline','Open an arcology',count('tower'),1],
    ['Garden city','Produce 100 food per cycle',n.food+s.crew,100],
    ['Destination','Open an orbital resort',count('hotel'),1],
    ['Metropolis','Grow to 120 residents',s.crew,120],
    ['Beyond the horizon','Open a star gate',count('beacon'),1],
  ]
  const extra=s.stage-goals.length+1
  const [title,desc,value,target]=goals[s.stage]||['New frontier '+extra,'Reach '+(120+80*extra)+' residents',s.crew,120+80*extra]
  return {title,desc,value,target,done:value>=target,cash:450+150*s.stage,alloy:25+10*s.stage,total:goals.length}
}
export function claim(s) {
  const m=mission(s,stats(s))
  if(!m.done) return 'Objective incomplete'
  s.cash+=m.cash
  s.alloy+=m.alloy
  s.stage++
}
export function loadSave(raw) {
  const s=JSON.parse(raw)
  if(s?.version!==1||typeof s.sandbox!=='boolean'||
    !Array.isArray(s.tech)||!s.tech.every(t=>types.includes(t)&&modules[t].tech)||
    !Array.isArray(s.blocks)||s.blocks[0]?.type!=='core'||s.blocks[0].x||s.blocks[0].z) throw Error('Invalid station')
  for(const k of ['time','cash','alloy','food','ore','science','crew','stage','traded']) {
    if(!Number.isFinite(s[k])||s[k]<0||s[k]>Number.MAX_SAFE_INTEGER) throw Error('Invalid stock')
  }
  for(const k of ['time','crew','stage','traded']) if(!Number.isInteger(s[k])) throw Error('Invalid count')
  if(s.reserves!==undefined&&!validReserves(s.reserves)) throw Error('Invalid trade reserves')
  if(s.deliveries!==undefined&&(!Number.isSafeInteger(s.deliveries)||s.deliveries<0||s.deliveries>s.traded))
    throw Error('Invalid deliveries')
  if(s.expressStreak!==undefined&&(!Number.isSafeInteger(s.expressStreak)||s.expressStreak<0||s.expressStreak>(s.deliveries||0)))
    throw Error('Invalid express streak')
  if(s.freight!==undefined) {
    const f=s.freight,cycle=Math.floor(s.time/60)
    if(![0,1,2].includes(f?.i)||!Number.isSafeInteger(f.start)||f.start<0||f.start>cycle||(f.express!==undefined&&f.express!==true)||
      cycle-f.start>=(f.express?2:3)||
      !Number.isSafeInteger(f.sent)||f.sent<0||f.sent>=currentFreight(s).loads) throw Error('Invalid freight')
  }
  s.blocks.forEach((b,i)=>{
    if((i?!types.includes(b.type):b.off)||![1,2,3].includes(b.level)||![0,1,2,3].includes(b.rot)||
      (b.style!==undefined&&(!canStyle(b.type)||!Number.isInteger(b.style)||!styles[b.style]))||
      (b.paint!==undefined&&(typeof b.paint!=='string'||!/^#[0-9a-f]{6}$/i.test(b.paint)))||
      (b.glow!==undefined&&(typeof b.glow!=='string'||!/^#[0-9a-f]{6}$/i.test(b.glow)))||
      (b.route!==undefined&&(b.type!=='dock'||(b.route!=='balance'&&(!Number.isInteger(b.route)||!trades[b.route]))))||
      !Number.isSafeInteger(b.x)||!Number.isSafeInteger(b.z)||typeof b.priority!=='boolean'||typeof b.off!=='boolean')
      throw Error('Invalid module')
  })
  if(network(s).grid.size!==s.blocks.length||!connected(s)) throw Error('Invalid layout')
  validateTransit(s,network(s).grid)
  return s
}
