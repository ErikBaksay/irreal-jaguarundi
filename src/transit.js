const address=b=>b.x+','+b.z
export function plan(a,b) {
  const span=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z))
  const types=[a.type,b.type]
  const kind=types.some(t=>['mine','forge','garden','lab'].includes(t))?'freight':
    types.some(t=>['tower','hotel','habitat'].includes(t))?'passenger':'express'
  return {a,b,kind,power:2+span,cash:150+span*90,alloy:8+span*6}
}
export function lineError(s,a,b) {
  if(a===b) return 'Choose another module'
  const from=address(a),to=address(b), lines=s.lines||[]
  for(const endpoint of [from,to]) {
    const connections=lines.filter(pair=>pair.includes(endpoint))
    if(connections.some(pair=>pair.includes(from)&&pair.includes(to))) return 'Already connected'
    if(connections.length>=4) return 'All four highway ports are in use'
  }
  return ''
}
export function validateLines(s,grid) {
  if(s.lines===undefined) return
  const used=new Set(),degree=new Map()
  if(!Array.isArray(s.lines)) throw Error('Invalid highways')
  for(const pair of s.lines) {
    if(!Array.isArray(pair)||pair.length!==2||pair[0]===pair[1]) throw Error('Invalid highway')
    const id=[...pair].sort().join('/')
    if(used.has(id)) throw Error('Duplicate highway')
    used.add(id)
    for(const k of pair) {
      degree.set(k,(degree.get(k)||0)+1)
      if(!grid.has(k)||degree.get(k)>4) throw Error('Invalid highway port')
    }
  }
}

// Only powered track carries traffic. Every linked district shares its
// destinations, including through intermediate transfer stations.
export function dispatch(s,grid,out) {
  const adj=new Map(),served=new Set(),ports=new Set()
  const lines=(s.lines||[]).map(([from,to])=>{
    const a=grid.get(from),b=grid.get(to),line=plan(a,b)
    line.passenger=line.freight=0
    if(out.active.has(a)&&out.active.has(b)) {
      out.demand+=line.power
      if(out.load+line.power<=out.power) {
        line.online=true
        out.load+=line.power
        for(const [x,y] of [[a,b],[b,a]]) {
          if(!adj.has(x)) adj.set(x,[])
          adj.get(x).push({stop:y,line})
        }
      }
    }
    return line
  })
  // Multi-source BFS finds the fewest transfers. Accumulate demand backwards
  // so even a long chain only needs one pass per destination class.
  function route(origins,targets,kind,beneficiaries=served) {
    const queue=[],paths=new Map()
    for(const b of adj.keys()) if(targets.includes(b.type)) {
      paths.set(b,{load:0})
      queue.push(b)
    }
    for(const b of queue) {
      for(const {stop,line} of adj.get(b)) {
        if(paths.has(stop)) continue
        const load=origins.includes(stop.type)?stop.level:0
        if(load) beneficiaries.add(stop)
        paths.set(stop,{load,line,parent:paths.get(b)})
        queue.push(stop)
      }
    }
    for(let i=queue.length-1;i>=0;i--) {
      const {load,line,parent}=paths.get(queue[i])
      if(!line) continue
      line[kind]+=load
      parent.load+=load
    }
  }
  if(adj.size) {
    route(['habitat','tower','hotel'],['dock'],'passenger')
    route(['dock'],['habitat'],'passenger')
    route(['mine'],['forge'],'freight')
    route(['forge'],['mine'],'freight')
    route(['garden'],['lab'],'freight')
    route(['lab'],['garden'],'freight')
    route(['dock'],['mine','forge','garden'],'freight',ports)
  }
  let surcharge=0
  for(const line of lines) {
    line.traffic=line.passenger+line.freight
    line.excess=Math.max(0,line.traffic-6)
    surcharge+=line.excess*40
  }
  return {lines,served,ports,surcharge}
}
