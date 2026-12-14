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
    if(out.active.has(a)&&out.active.has(b)) {
      out.demand+=line.power
      if(out.load+line.power<=out.power) {
        line.online=true
        out.load+=line.power
        for(const [x,y] of [[a,b],[b,a]]) {
          if(!adj.has(x)) adj.set(x,[])
          adj.get(x).push(y)
        }
      }
    }
    return line
  })
  const seen=new Set()
  for(const root of adj.keys()) {
    if(seen.has(root)) continue
    const district=new Set([root]),types=new Set()
    for(const b of district) {
      seen.add(b)
      types.add(b.type)
      for(const stop of adj.get(b)) district.add(stop)
    }
    for(const b of district) {
      if(b.type==='dock'&&(types.has('forge')||types.has('mine')||types.has('garden'))) ports.add(b)
      const partner=({habitat:'dock',tower:'dock',hotel:'dock',dock:'habitat',mine:'forge',forge:'mine',lab:'garden',garden:'lab'})[b.type]
      if(types.has(partner)) served.add(b)
    }
  }
  return {lines,served,ports}
}
