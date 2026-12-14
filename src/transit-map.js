import {capacity,isHome,isJob} from './transit.js'

export function transitMap(blocks,net,transit,name,focus) {
  const {lines,loads}=transit
  const routes=focus?[focus]:lines
  const stops=focus?[focus.a,...focus.path,focus.b]:blocks
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
  for(const b of stops) {
    left=Math.min(left,b.x)
    right=Math.max(right,b.x)
    top=Math.min(top,b.z)
    bottom=Math.max(bottom,b.z)
  }
  const pitch=38,width=(right-left+1)*pitch,height=(bottom-top+1)*pitch
  const x=b=>(b.x-left+.5)*pitch,y=b=>(b.z-top+.5)*pitch
  const point=b=>x(b)+','+y(b)
  const broken=new Set(),tiles=[],roads=[],paths=[],buttons=[]
  for(const l of routes) {
    if(!l.online) {broken.add(l.a);broken.add(l.b)}
    if(!l.path.length) continue
    const points=[l.a,...l.path,l.b].map(point).join(' ')
    const color=l.online?'#'+l.color.toString(16).padStart(6,'0'):'#ff917e'
    paths.push(`<polyline points="${points}" stroke="${color}" stroke-width="4" ${l.riders||l.freight&&!l.reason?'':'stroke-dasharray="4 5"'}/>`)
  }
  blocks.forEach((b,i)=>{
    if(b.x<left||b.x>right||b.z<top||b.z>bottom) return
    const road=b.type==='link',cx=x(b),cy=y(b)
    if(road) {
      for(const next of net.near(b)) {
        if(next.type==='link'&&(next.x>b.x||next.z>b.z))
          roads.push(`<path d="M${point(b)} L${point(next)}"/>`)
      }
    } else tiles.push(`<rect x="${cx-15}" y="${cy-15}" width="30" height="30" rx="8"/>`)
    if(!road&&!isHome(b)&&!isJob(b)) return
    const riders=loads.get(b)||0
    const label=name(b)+(road?' · '+riders+' / '+capacity(b):'')
    const symbol=b.off||broken.has(b)?'!':road?riders>=capacity(b)?'Full':riders||'·':isHome(b)?'H':'W'
    const state=symbol==='!'||symbol==='Full'?'alert':road?'road':isHome(b)?'home':'job'
    buttons.push(`<button class="${state}" data-act="locate:${i}" title="${label}" aria-label="${label}"
      style="left:${cx-18}px;top:${cy-18}px"><span>${symbol}</span></button>`)
  })
  const center=focus?.path[Math.floor(focus.path.length/2)]||focus?.a||transit.roads[0]||blocks[0]
  return `<div class="railMap" data-x="${x(center)}" data-y="${y(center)}">
    <div style="width:${width}px;height:${height}px">
      <svg viewBox="0 0 ${width} ${height}" aria-hidden="true">
        <g fill="#20354b">${tiles.join('')}</g>
        <g fill="none" stroke="#435e76" stroke-width="12">${roads.join('')}</g>
        <g fill="none" stroke-linejoin="round">${paths.join('')}</g>
      </svg>${buttons.join('')}
    </div></div>
    <p class="mapKey">H · Home　 W · Work　 ! · Offline<br>Numbers show road use. Trucks take six spaces. Tap a stop or road to inspect it.</p>`
}
