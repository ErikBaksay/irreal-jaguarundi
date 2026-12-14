import './style.css'
import {createElement,Coins,Layers,Users,Zap,Leaf,Atom,Box,Settings2,Volume2,VolumeX,CircleHelp,
  Crosshair,RotateCcw,RotateCw,Plus,Minus,ChartNoAxesCombined,ArrowLeftRight,Orbit,Pause,Play,
  X,ChevronRight,ChevronLeft,Lock,MoveUp,Flag,Check,Focus,Power,Trash2,ArrowRight,Download,Pin,
  Upload,Camera,TriangleAlert,Monitor,Clock3,FlaskConical,Star,Maximize2,Grid2X2} from 'lucide'
import * as sim from './sim.js'
import {createView} from './view.js'
import {createSoundscape} from './soundscape.js'
import {meridian} from './meridian.js'
import {transitMap} from './transit-map.js'
import {addService,capacity,connects,isHome,isJob,isProducer,pathsFrom,planService} from './transit.js'

const $=id=>document.getElementById(id)
const {modules,types}=sim
const icons=new Map()
function icon(i) {
  if(!icons.has(i)) icons.set(i,createElement(i,{'aria-hidden':'true'}).outerHTML)
  return icons.get(i)
}
const button=(act,content,cls='',label='')=>`<button data-act="${act}" class="${cls}" ${label?'title="'+label+'" aria-label="'+label+'"':''}>${content}</button>`
const tool=(act,i,title,extra='')=>button(act,icon(i),'icon '+extra,title)
const line=(a,b)=>'<div class="line"><span>'+a+'</span><span>'+b+'</span></div>'
const num=n=>Math.floor(n+1e-7).toLocaleString('en-US')
const compact=n=>n>=100000?(n/1000).toFixed(0)+'k':num(n)
const signed=n=>(n>0?'+':'')+Number(n.toFixed(1)).toLocaleString('en-US')
const resources={
  cash:[Coins,'Credits','#ffce71'],alloy:[Layers,'Alloy','#b4c7e4'],power:[Zap,'Power','#ffd872'],
  crew:[Users,'Residents','#8ad8ff'],food:[Leaf,'Food','#89eeb1'],science:[Atom,'Science','#c6a9ff'],ore:[Box,'Ore','#efaa7b'],
}
const value=(k,v)=>`<span class="value"><span style="display:inline-flex;color:${resources[k][2]}">${icon(resources[k][0])}</span>${v}</span>`
const cost=c=>'<span class="price">'+value('cash',num(c.cash))+value('alloy',num(c.alloy))+'</span>'
const heading=(title,act='close')=>'<div class="title"><h2>'+title+'</h2>'+tool(act,X,'Close')+'</div>'
const key='irreal-jaguarundi.'
function read(k) { try{return localStorage.getItem(key+k)}catch{return null} }
function store(k,v) {
  try{localStorage.setItem(key+k,v)}
  catch{notice('Storage unavailable. Export your station to keep it.')}
}
let timer
function notice(msg) {
  $('message').textContent=msg
  clearTimeout(timer)
  timer=setTimeout(()=>$('message').textContent='',2900)
}
let sound=read('sound')==='on',audio,ambience
function ping(high=false) {
  if(!sound||!window.AudioContext) return
  audio??=new AudioContext()
  if(audio.state==='suspended') audio.resume().catch(()=>{})
  ambience??=createSoundscape(audio)
  ambience(true)
  for(const [i,pitch] of (high?[523,784,1046]:[440]).entries()) {
    const tone=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime+i*.09
    tone.frequency.value=pitch
    gain.gain.setValueAtTime(.034,t)
    gain.gain.exponentialRampToValueAtTime(.0001,t+(high?.6:.18))
    tone.connect(gain).connect(audio.destination)
    tone.start(t)
    tone.stop(t+.7)
  }
}
let s,net,n,view,speed=1,page=0,choice=null,selected=null,rotation=0,preview=null,photo=false,pinned=false
let quality=read('quality')||'Auto',fraction=0,lastTime=0,broken=false
const slot=()=>s.sandbox?'sandbox':'campaign'
function save() { if(s&&!broken) store(slot(),JSON.stringify(s)) }
function begin(sandbox,station) {
  const name=sandbox?'sandbox':'campaign'
  broken=pinned=photo=false
  try {
    s=station||(read(name)?sim.loadSave(read(name)):sim.start(sandbox))
  } catch {
    broken=true
    s=sim.start(sandbox)
    notice('Unreadable save. Export this session or start a new station.')
  }
  store('mode',name)
  speed=1
  fraction=page=rotation=0
  choice=selected=preview=null
  $('modal').close()
  update(true)
  view.choose(null,null,0)
  tray()
  save()
}
function update(reset=false) {
  net=sim.network(s)
  n=sim.stats(s,net)
  view.rebuild(s,net,n,reset)
  hud()
  panel()
  hint()
}
function hud(controls=true) {
  $('stock').innerHTML=['cash','alloy','power','crew','food','science'].map(k=>{
    const [glyph,label,color]=resources[k]
    let main=compact(s[k]),small=signed(n[k]||0)+'/cy',cls=n[k]<0?'neg':''
    if(k==='power') {
      main=n.demand+'<b> / '+n.power+'</b>'
      small=signed(n.power-n.demand)+' MW'
      cls=n.power<n.demand?'neg':''
    }else if(k==='crew') {
      main=s.crew+'<b> / '+n.beds+'</b>'
      small='Residents'
      cls='neutral'
    }
    return `<button data-act="station" title="${label} · Station overview" aria-label="${label}" style="--color:${color}">${icon(glyph)}<strong class="${cls}">${main}</strong><small class="${cls}">${small}</small></button>`
  }).join('')
  if(controls) $('menu').innerHTML=tool('sound',sound?Volume2:VolumeX,'Sound')+tool('help',CircleHelp,'How to play')+tool('settings',Settings2,'Settings')
  const m=sim.mission(s,n), ready=m.done&&!s.sandbox
  $('objective').classList.toggle('ready',ready)
  $('objective').innerHTML=s.sandbox?`<span class="eyebrow">${icon(Orbit)}Sandbox</span><strong>Free construction</strong><span class="sub">Unlimited building materials</span>`:
    `<span class="eyebrow">${icon(ready?Check:Flag)}${ready?'Claim reward':'Objective '+String(s.stage+1).padStart(2,'0')}</span>
    <strong>${m.title}</strong><span class="sub">${ready?cost(m):m.desc+'<span>'+Math.min(m.value,m.target)+'/'+m.target+'</span>'}</span>
    <span class="progress"><i style="width:${Math.min(100,m.value*100/m.target)}%"></i></span>`
  const warn=(a,t)=>button(a,icon(TriangleAlert)+t)
  $('alerts').innerHTML=(n.power<n.demand?warn('station','Power deficit'):'')+
    (!s.sandbox&&n.food<0&&s.food<-n.food?warn('trade','Food running low'):'')+
    (s.freight?button('freight',icon(ArrowLeftRight)+' Freight '+s.freight.sent+'/'+sim.currentFreight(s).loads+' · '+sim.currentFreight(s).remaining+' cy'):'')+
    (n.efficiency<.999?warn('station','Foundry needs ore'):'')
  const date=`${icon(Clock3)} Cycle ${String(1+Math.floor(s.time/60)).padStart(3,'0')}<small>${String(s.time%60).padStart(2,'0')}s</small>`
  if(!controls) {
    $('clock').firstChild.innerHTML=date
    return
  }
  $('clock').innerHTML='<div class="sub">'+date+'</div>'+
    button('pause',icon(speed?Pause:Play),'speed '+(!speed?'on':''),speed?'Pause':'Resume')+
    [1,2,4].map(v=>button('speed:'+v,v+'×','speed '+(speed===v?'on':''))).join('')
}
function tray() {
  const entries=page?types.slice(8):types.slice(0,8)
  const more=button('more',icon(page?ChevronLeft:Grid2X2)+(page?'Back':'More'),'tile',page?'Basic modules':'More modules')
  $('bar').innerHTML=entries.map((t,i)=>{
    const d=modules[t],locked=sim.locked(s,t)
    return button('choose:'+t,`<em>${locked?icon(Lock):i+1}</em><img src="${view.images[t]}" alt="">${d.name}`,'tile '+(choice===t?'chosen':''),d.name)
  }).join('')+more
}
function hint() {
  document.body.classList.toggle('placing',!!choice)
  if(choice?.blocks) {
    $('hint').innerHTML='<div class="glass"><b>'+choice.blocks.length+' modules</b>'+(s.sandbox?'':cost(choice.cost))+
      'Tap + to copy'+tool('pin',Pin,'Keep building',pinned?'active':'')+tool('rotate',RotateCw,'Rotate district')+tool('cancel',X,'Cancel')+'</div>'
    return
  }
  const t=choice||preview, d=modules[t]
  if(!d) return $('hint').replaceChildren()
  const price=sim.locked(s,t)?value('science',d.tech):s.sandbox?'':cost(sim.price(t))
  $('hint').innerHTML='<div class="glass"><b>'+d.name+'</b>'+price+
    (d.power?value('power',signed(d.power)+' MW'):'')+
    (choice?'Tap + to build'+tool('pin',Pin,'Keep building',pinned?'active':'')+(choice==='link'?'':tool('rotate',RotateCw,'Rotate preview'))+tool('cancel',X,'Cancel'):'')+
    '<small>'+d.info+'</small></div>'
}
$('bar').addEventListener('pointerover',e=>{
  if(e.pointerType!=='mouse'||choice) return
  preview=e.target.closest('button')?.dataset.act.split(':')[1]
  hint()
})
$('bar').onpointerleave=()=>{preview=null;hint()}
function panel() {
  const b=selected
  $('panel').hidden=!b
  if(!b) return
  const d=modules[b.type],active=n.active.has(b),boost=n.active.get(b)>b.level
  const status=b.off?'Disabled':!active?'Needs power':b.type==='forge'&&n.efficiency<1?'Low ore':boost?'Linked · +'+Math.round((n.active.get(b)/b.level-1)*100)+'%':'Operational'
  const f=n.active.get(b)||0
  let body='<p>'+d.info+'</p>'+line('Status','<span class="'+(active?'positive':'neg')+'">'+status+'</span>')
  if(d.power) body+=line('Power',value('power',signed(d.power*b.level)+' MW'))
  for(const k of ['cash','beds','food','science','ore','alloy','input']) if(d[k]) {
    const r=k==='beds'?'crew':k==='input'?'ore':k
    const amount=d[k]*f*(d.input?n.efficiency:1)*(k==='input'?-1:1)
    body+=line(k==='beds'?'Housing':resources[r][1]+' / cycle',value(r,signed(amount)))
  }
  if(b.type==='dock') {
    body+=button('routes','Auto trade · '+(b.route===undefined?'Off':routeName(b.route)),'primary')
    body+=button('trade','Trade goods','rowBtn')
  }
  if(b.type==='lab') body+=button('tech','Research designs','primary')
  if(b.type!=='core'&&b.level<3) body+=button('upgrade',icon(MoveUp)+'Upgrade '+(s.sandbox?'':cost(sim.price(b.type,b.level))),'primary')
  if(b.type==='link') body+=line('Road use',(n.transit.loads.get(b)||0)+' / '+capacity(b))
  if(isJob(b)) body+=line('Workers by bus',(n.transit.jobs.get(b)||0)+' / '+8*b.level)
  if(isProducer(b)) body+=button('newLine:'+s.blocks.indexOf(b),'Start truck line · '+(n.transit.outbound.get(b)||0)+' / '+b.level,'primary')
  if(isHome(b)) body+=line('Residents commuting',n.transit.homes.get(b)||0)
  if(isHome(b)) body+=button('newLine:'+s.blocks.indexOf(b),'Start bus line','primary')
  if(isHome(b)||isJob(b)||b.type==='link') body+=button('traffic','Transport network '+icon(ChevronRight),'rowBtn')
  if(b.type!=='core') body+=button('copyDistrict','Copy district'+icon(ChevronRight),'rowBtn')
  if(sim.canStyle(b.type)) body+='<div class="actions" aria-label="Architecture">'+sim.styles.map((name,i)=>
    button('style:'+i,name,i===(b.style||0)?'soft active':'soft')).join('')+'</div>'
  body+='<div class="finish"><label>Hull color <input type="color" id="paint" value="'+(b.paint||'#ffffff')+'"></label>'+
    button('copyPaint','Match type','soft')+button('clearPaint','Reset','soft')+'</div>'
  body+='<div class="finish"><label>Lighting <input type="color" id="glow" value="'+(b.glow||'#82edff')+'"></label>'+
    button('copyGlow','Match type','soft')+button('clearGlow','Reset','soft')+'</div>'
  body+='<div class="actions">'+tool('focus',Focus,'Zoom to module')+(b.type==='link'?'':tool('rotate',RotateCw,'Rotate module'))
  if(b.type!=='core') body+=tool('toggle',Power,b.off?'Enable':'Disable',b.off?'neg':'')+
    (d.power<0?tool('priority',Star,b.priority?'Normal priority':'Prioritize power',b.priority?'active':''):'')+tool('remove',Trash2,'Recycle','neg')
  body+='</div>'
  $('panel').innerHTML=heading(d.name,'cancel')+'<div class="eyebrow" style="margin-top:7px">Level '+b.level+' · '+b.x+', '+b.z+'</div>'+body
}
const stopName=b=>modules[b.type].name+' ('+b.x+', '+b.z+')'
function trafficReport() {
  const {roads,lines,riders}=n.transit
  modal('Transport network',transitMap(s.blocks,net,n.transit,stopName)+line('Highway tiles',roads.length)+line('Commuters',riders+' / '+s.crew)+
    '<p>Place adjoining highway tiles beside housing and workplaces. Connected workplaces gain 15% output. Connect a farm, mine or foundry to a port for an extra shipment.</p>'+
    button('roads','Build highway','primary')+
    '<p>A worker uses one space and a truck uses six on each road tile. Upgrades add 12 spaces. Earlier lines take priority. Services take a detour if it lets them carry more.</p>'+
    lines.map((l,i)=>button('manage:'+i,'<span><b style="color:#'+l.color.toString(16).padStart(6,'0')+'">● '+(l.freight?'Truck ':'Bus ')+(i+1)+'</b> · '+
      (l.online?(l.freight?l.reason||'Hauling':l.riders+' riders'):l.path.length?'No power':'Road missing')+
      (l.detour?' · Detour':'')+'<br><small>'+stopName(l.a)+' → '+stopName(l.b)+'</small></span>'+icon(ChevronRight),'rowBtn')).join('')+
    '<p>Start a bus or truck line</p>'+s.blocks.map((b,i)=>isHome(b)||isProducer(b)?button('newLine:'+i,stopName(b)+icon(ChevronRight),'rowBtn'):'').join(''))
}
function priorityPlanner(from) {
  const lines=n.transit.lines,l=lines[from]
  modal('Dispatch priority','<p>'+stopName(l.a)+' → '+stopName(l.b)+'</p>'+
    '<label>New position · 1 goes first<select id="rank">'+lines.map((_,i)=>
      '<option value="'+i+'">'+(i+1)+(i===from?' · Current':'')+'</option>').join('')+'</select></label>'+
    '<div id="forecast" aria-live="polite"></div>'+
    button('manage:'+from,'Back to line','rowBtn'))
  const rank=$('rank')
  rank.value=String(from?0:lines.length-1)
  rank.onchange=()=>{
    const to=Number(rank.value)
    const services=sim.rankService(s,from,to)
    const next=sim.stats({...s,services},net)
    const after=new Map(services.map((pair,i)=>[pair,next.transit.lines[i]]))
    const status=r=>r.reason||(r.freight?'Hauling':r.riders+' riders')
    const changes=lines.map((r,i)=>{
      const result=after.get(s.services[i])
      if(status(r)===status(result)) return ''
      return line((r.freight?'Truck ':'Bus ')+(i+1),status(r)+' → '+status(result))
    }).join('')
    const output=['cash','food','ore','alloy','science'].map(k=>{
      const delta=Math.round((next[k]-n[k])*100)/100
      return delta?line(resources[k][1],value(k,(delta>0?'+':'')+delta+' / cycle')):''
    }).join('')
    $('forecast').innerHTML=line('Commuters',n.transit.riders+' → '+next.transit.riders)+
      line('Truck deliveries to ports',n.transit.shipments+' → '+next.transit.shipments)+output+
      (changes?'<p>Changes by current line number</p>'+changes:'<p>No change in loads at current demand.</p>')+
      (from===to?'':button('rank:'+from+','+to,'Move to position '+(to+1),'primary'))
  }
  rank.onchange()
}
function newLine(i) {
  const home=s.blocks[i],pathTo=pathsFrom(home,net),truck=isProducer(home)
  const list=s.blocks.map((job,j)=>{
    if(!connects(home,job)) return ''
    const path=pathTo(job)
    if(!path.length||n.transit.lines.some(l=>l.a===home&&l.b===job)) return ''
    const proposal=planService(net,n.active,n.transit,home,job,path)
    const benefit=proposal.reason||(truck?(job.type==='dock'?'+1 shipment / cycle':'+25% throughput'):proposal.riders+' riders')
    return button('run:'+i+','+j,'<span>'+stopName(job)+'<br><small>'+proposal.path.length+' road tiles · '+
      benefit+(proposal.detour?' · Detour':'')+'</small></span>'+icon(Plus),'rowBtn')
  }).join('')
  modal(truck?'Start truck line':'Start bus line','<p>From '+stopName(home)+'. '+(truck?
    'Each active truck adds 25% of base output at its origin. Deliver to a spaceport for one extra shipment or haul ore to a foundry to boost processing. Each endpoint allows one truck per level in each direction.':
    'Choose a workplace to launch a free service. Fully staffed workplaces gain another 50% output.')+'</p>'+
    (list||'<p>No new destinations. Run a continuous highway to '+(truck?(home.type==='mine'?'a foundry or spaceport':'a spaceport'):'a workplace')+'.</p>')+
    button('roads','Build highway','primary')+button('traffic','Transport network','rowBtn'))
}
function select(b,type=null) {
  if(!type||choice==='link') pinned=false
  if(type==='link') pinned=true
  choice=type
  selected=b
  rotation=0
  preview=null
  view.choose(choice,selected,rotation)
  tray()
  panel()
  hint()
}
function finish(msg,refresh=true) {
  if(refresh) update()
  save()
  if(msg) notice(msg)
}
function site(b) {
  if(!choice) return
  const error=choice.blocks?sim.placeDistrict(s,choice,b.x,b.z,rotation):sim.build(s,choice,b.x,b.z,rotation)
  if(error) return notice(error)
  const name=choice.blocks?'District':modules[choice].name
  if(!pinned&&!keys.has('shift')) select(null)
  ping(true)
  finish(name+' constructed')
  view.assemble(s.blocks.at(-1))
}
let flying=false,visiting=false,visitTime=0
function visit(enabled) {
  visiting=enabled
  view.stopTour()
  if(enabled) {
    const city=meridian()
    const roads=sim.network(city)
    visitTime=0
    view.rebuild(city,roads,sim.stats(city,roads),true)
  } else view.rebuild(s,net,n,true)
}
function cameraControls(enabled) {
  flying=enabled
  $('camera').classList.toggle('flying',enabled)
  $('camera').innerHTML=button('fly',icon(enabled?Pause:Orbit)+(enabled?'Pause tour':'Flyover'),enabled?'active':'')+
    button('visit',icon(Star)+(visiting?'My station':'Visit Meridian'))+
    button('capture',icon(Camera)+'Save PNG','shot')+button('photo',icon(X)+'Exit')
}
function modal(title,body) {
  const el=$('modal')
  el.innerHTML=heading(title)+body
  if(!el.open) el.showModal()
  el.scrollTop=0
  const map=el.querySelector('.railMap')
  if(map) {
    map.scrollLeft=Number(map.dataset.x)-map.clientWidth/2
    map.scrollTop=Number(map.dataset.y)-map.clientHeight/2
  }
}
function overview() {
  const stock=Object.entries(resources).map(([k,[,name]])=>{
    const rate=k==='crew'?n.beds+' homes':k==='power'?n.power+' MW':signed(n[k])+' / cy'
    const amount=k==='power'?n.demand+' MW needed':num(s[k])
    return line(value(k,name),amount+'　<small>'+rate+'</small>')
  }).join('')
  modal('Station overview','<div class="eyebrow">'+slot()+' · '+s.blocks.length+' modules</div>'+stock+
    '<p>'+n.active.size+' online · '+n.linked+' linked · '+n.docks+' arrival capacity</p>'+
    button('traffic','Transport network · '+n.transit.riders+' riders'+icon(ChevronRight),'rowBtn')+
    (n.demand>n.power?'<p class="neg">Add solar arrays or disable a consumer. The star on a module gives it first access to power.</p>':'')+
    (n.efficiency<1?'<p class="neg">Add extractors or import ore to supply your foundries.</p>':'')+
    '<div class="actions">'+button('trade','Trade','soft')+button('tech','Technology','soft')+button('help','Guide','soft')+'</div>')
}
function freight() {
  const capacity=n.docks+n.transit.ports.size+n.transit.shipments
  const offers=s.freight?[sim.currentFreight(s)]:[0,1,2].map(i=>sim.freightOffer(s,i))
  modal('Freight contracts','<p>Each cycle, powered ports load contracts before auto trades. You can ship up to '+capacity+' loads per cycle. Each load pays immediately. Finish on time for science.</p>'+
    (s.freight&&!s.freight.express?'':'<p>Express · 2 cycles. Finish to recover your bond plus a premium. Miss and lose the bond and streak. Each express win adds 20% to the next premium, up to 100%.</p>'+line('Express streak',s.expressStreak||0))+
    (s.freight?'':'<div class="eyebrow">New offers every cycle</div>')+
    offers.map(({name,cargo,loads,pay,science,remaining,bond,premium},i)=>
      line(name,(s.freight?s.freight.sent+'/':'')+loads+' loads · '+(remaining??3)+' cy')+
      line(Object.entries(cargo).map(([k,v])=>value(k,v+' '+resources[k][1])).join(' + '),value('cash',num(pay)+' / load'))+
      line('Completion bonus',value('science',science))+
      (s.freight?'':button('accept:'+i,loads>capacity*3?'Accept · expand capacity to finish':'Accept standard · 3 cycles','primary'))+
      (s.freight&&!s.freight.express?'':line(s.freight?'Bond held':'Express bond',value('cash',num(bond)))+
        line('On-time premium',value('cash','+'+num(premium)))+
        (s.freight?'':button('express:'+i,loads>capacity*2?'Express · expand capacity to finish':'Accept express · 2 cycles','rowBtn')))
    ).join('')+
    '<p>'+['food','ore','alloy'].map(k=>value(k,num(s[k])+' '+resources[k][1])).join(' · ')+'</p>'+
    (s.freight&&Object.entries(offers[0].cargo).some(([k,v])=>sim.available(s,k)<v)?
      '<p class="neg">Insufficient cargo above reserves for the next load.</p>':'')+
    button('reserves:freight','Trade reserves','rowBtn')+button('trade','Back to exchange','rowBtn'))
}
function trade() {
  modal('Spaceport exchange',(n.docks?'<p>Trade instantly at any powered spaceport.</p>':'<p class="neg">A powered spaceport is required to trade.</p>')+
    button('freight',s.freight?'Track freight':'Freight contracts','primary')+
    button('reserves:trade','Trade reserves'+icon(ChevronRight),'rowBtn')+
    sim.trades.map(({from,to,amount,gain},i)=>button('swap:'+i,value(from,amount+' '+resources[from][1])+icon(ArrowRight)+value(to,gain+' '+resources[to][1]),'rowBtn')).join('')+
    '<div class="eyebrow">In storage</div>'+line(value('cash',num(s.cash)),value('alloy',num(s.alloy)))+line(value('food',num(s.food)),value('ore',num(s.ore)))+'<p id="feedback">Select a spaceport on the station to automate a trade.</p>')
}
function reserves(back) {
  modal('Trade reserves','<p>Set aside stock across all ports. Contracts and automatic trades can only spend the excess. Manual trades, construction and local consumption can use reserves.</p>'+
    sim.stocks.map(k=>'<label class="line">'+value(k,resources[k][1])+'<small>'+num(s[k])+' stored</small>'+
      '<input class="reserve" id="reserve-'+k+'" type="number" inputmode="numeric" max="9007199254740991" min="0" step="1" required value="'+(s.reserves?.[k]||0)+'"></label>').join('')+
    '<p>Auto balance buys the largest percentage shortage first. It sells surplus in full lots and keeps one spare lot. A zero target excludes that good.</p>'+
    '<div class="actions">'+button(back,'Cancel','soft')+button('saveReserves:'+back,'Save reserves','primary')+'</div>')
}
function routeName(i) {
  if(i==='balance') return 'Auto balance'
  const {from,to}=sim.trades[i]
  return from==='cash'?'Buy '+resources[to][1]:'Sell '+resources[from][1]
}
function routes() {
  const next=sim.balanceRoute(s)
  modal('Auto trade','<p>Powered ports handle contracts first. Each level adds one shipment per cycle. A freight road connection adds one more.</p>'+
    button('reserves:routes','Trade reserves'+icon(ChevronRight),'rowBtn')+
    button('route:balance','<span>Auto balance<br><small>'+(next===undefined?'No trade at current targets':routeName(next)+' at current stock')+'</small></span>'+
      icon(selected.route==='balance'?Check:ChevronRight),'rowBtn')+
    sim.trades.map(({from,to,amount,gain},i)=>button('route:'+i,routeName(i)+value(from,amount)+icon(ArrowRight)+value(to,gain)+
      icon(selected.route===i?Check:ChevronRight),'rowBtn')).join('')+
    '<div class="actions">'+button('route:off','Stop auto trade','soft')+'</div>')
}
function tech() {
  modal('Technology','<p>Build research labs to unlock advanced designs. Once unlocked, designs appear under More.</p>'+
    line(value('science',num(s.science)+' science'),signed(n.science)+' / cycle')+
    types.filter(t=>modules[t].tech).map(t=>button('design:'+t,`<img src="${view.images[t]}" alt=""><span>${modules[t].name}</span>`+
      (sim.locked(s,t)?value('science',modules[t].tech):icon(Check))+icon(ChevronRight),'rowBtn')).join(''))
}
function design(t) {
  const d=modules[t], locked=sim.locked(s,t)
  modal(d.name,`<img src="${view.images[t]}" style="display:block;margin:auto;width:160px" alt=""><p>${d.info}</p>`+
    line('Build cost',cost(sim.price(t)))+line('Power',signed(d.power)+' MW')+
    (locked?line('Science',num(s.science)+' / '+d.tech):'')+
    '<div class="actions">'+button('tech','Technology','soft')+button(locked?'unlock:'+t:'choose:'+t,locked?'Unlock':'Build','primary')+'</div><p id="feedback"></p>')
}
function settings() {
  const row=(a,i,title,end=icon(ChevronRight))=>button(a,'<span class="value">'+icon(i)+title+'</span>'+end,'rowBtn')
  modal('Station settings',
    row('help',CircleHelp,'How to play')+row('quality',Monitor,'Graphics',quality)+row('sound',sound?Volume2:VolumeX,'Sound',sound?'On':'Off')+
    row('photo',Camera,'Photo mode')+(document.fullscreenEnabled?row('fullscreen',Maximize2,'Toggle fullscreen'):'')+
    '<div class="eyebrow">'+slot()+' · Autosave</div><p>Campaign and sandbox use separate local saves on this device.</p>'+
    row('switch',Orbit,s.sandbox?'Play campaign':'Open sandbox')+row('export',Download,'Export save')+row('import',Upload,'Import save')+
    button('restart','Restart '+slot(),'rowBtn neg')+'<p>Irreal Jaguarundi · <a href="./third-party.txt" target="_blank" rel="noopener">Open source notices</a></p>')
}
function guide() {
  modal('Flight manual',`<h3>Build an orbital city</h3>
    <p>Choose Highway and place tiles side by side. Connect a habitat to a workplace by running the road beside both. Select the habitat → Start bus line → choose the job. Upgrade crowded highway tiles or build shortcuts.</p>
    <p>Pick a design below, then a glowing + beside the station. Pin the design for repeated builds. Corridors form automatically. Select any building to inspect, rotate, upgrade or recycle it. Leave a path to Command.</p>
    <h3>Keep the station running</h3>
    <p>One cycle lasts 60 seconds at 1×. Each resident pays 12 credits and eats one food per cycle. Powered spaceports bring two people every five seconds when there are homes and food. Shortages drive people away.</p>
    <p>Power runs in build order, with starred modules first. Add solar arrays or disable a module to recover. Command always makes some credits and alloy.</p>
    <h3>Plan connections</h3>
    <p>Extractors collect ore. Foundries turn it into alloy. Put them side by side for 25% more throughput. Inspect modules for other pairing bonuses. Each upgrade adds one base level of capacity and power use.</p>
    <p>Claim objectives for rewards. Research unlocks designs under More. Once the star gate opens, population contracts continue indefinitely. Sandbox gives free construction and a fixed population.</p>
    <h3>Camera & controls</h3>
    <p>Drag to pan. Right-drag or Shift-drag to orbit. Scroll to zoom. On touchscreens, pinch, twist or slide two fingers vertically. Swipe the build tray for more designs.</p>
    <p>WASD to pan · Q/E to orbit · F to frame · R to rotate · Space to pause · 1–8 to build · Esc to cancel · H for photo mode. Select the camera for an automatic flyover and clean PNG captures.</p>`)
}
function objective() {
  if(s.sandbox) return guide()
  const m=sim.mission(s,n)
  modal(m.title,'<div class="eyebrow">Objective '+(s.stage+1)+'</div><p>'+m.desc+'. Counted modules must be online.</p>'+
    line('Progress',Math.min(m.value,m.target)+' / '+m.target)+line('Reward',cost(m))+
    '<div class="actions">'+button('help','Flight manual','soft')+(m.done?button('claim','Claim reward','primary'):button('close','Continue','primary'))+'</div>')
}
let pending
function act(action) {
  const [a,t]=action.split(':'), b=selected, dialog=$('modal')
  if(a==='close') dialog.close()
  if(a==='station') overview()
  if(a==='help') guide()
  if(a==='settings') settings()
  if(a==='missions') objective()
  if(a==='trade') trade()
  if(a==='freight') freight()
  if(a==='accept'||a==='express') {
    const err=sim.acceptFreight(s,Number(t),a==='express')
    dialog.close()
    finish(err||'Freight contract accepted')
  }
  if(a==='pin') {pinned=!pinned;hint()}
  if(a==='reserves') reserves(t)
  if(a==='saveReserves') {
    const values={}
    for(const k of sim.stocks) {
      const field=$('reserve-'+k)
      if(!field.reportValidity()) return
      values[k]=field.valueAsNumber
    }
    if(!sim.validReserves(values)) return $('reserve-cash').focus()
    s.reserves=values
    save()
    act(t)
  }
  if(a==='routes') routes()
  if(a==='route') {
    if(t==='off') delete b.route
    else b.route=t==='balance'?t:Number(t)
    dialog.close()
    finish('Trade route updated')
  }
  if(a==='tech') tech()
  if(a==='design') design(t)
  if(a==='swap') {
    const err=sim.trade(s,Number(t))
    if(!err) {finish();trade()}
    $('feedback').textContent=err||'Trade complete'
  }
  if(a==='unlock') {
    const err=sim.unlock(s,t)
    if(err) return $('feedback').textContent=err
    ping(true)
    tray()
    finish()
    design(t)
  }
  if(a==='claim') {
    const err=sim.claim(s)
    if(err) return
    dialog.close()
    ping(true)
    finish('Reward received')
    if(s.stage===sim.mission(s,n).total) modal('Beyond the horizon','<p>Your city has opened its first interstellar route. The campaign is complete. Keep building to welcome new settlers from across the stars.</p>'+button('close','Keep expanding','primary'))
  }
  if(a==='pause'||a==='speed') {
    speed=a==='pause'?(speed?0:1):Number(t)
    hud()
  }
  if(a==='sound') {
    sound=!sound
    if(!sound) ambience?.(false)
    store('sound',sound?'on':'off')
    if(dialog.open) settings()
    hud()
  }
  if(a==='quality') {
    quality=({Auto:'Eco',Eco:'Ultra',Ultra:'Auto'})[quality]
    store('quality',quality)
    view.setQuality(quality)
    settings()
  }
  if(a==='fullscreen') {
    dialog.close()
    const result=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
    result.catch(()=>notice('Fullscreen unavailable'))
  }
  if(a==='photo'||a==='tour') {
    dialog.close()
    if(visiting) visit(false)
    select(null)
    photo=!photo
    $('hud').hidden=$('labels').hidden=photo
    $('camera').hidden=!photo
    view.photograph(photo)
    cameraControls(photo&&a==='tour')
    view.fly(flying)
  }
  if(a==='visit') {
    visit(!visiting)
    cameraControls(true)
    view.fly(true)
  }
  if(a==='fly') {
    cameraControls(!flying)
    view.fly(flying)
  }
  if(a==='capture') {
    const link=document.createElement('a')
    link.href=view.capture()
    link.download='Irreal-Jaguarundi-'+s.time+'.png'
    link.click()
  }
  if(a==='switch') {save();begin(!s.sandbox)}
  if(a==='restart') modal('Restart '+slot()+'?','<p>This replaces your current '+slot()+' save. Export it first to keep a copy.</p><div class="actions">'+button('close','Cancel','soft')+button('reset','Restart','danger')+'</div>')
  if(a==='reset') begin(s.sandbox,sim.start(s.sandbox))
  if(a==='export') {
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([JSON.stringify(s)],{type:'application/json'}))
    link.download='irreal-jaguarundi-'+slot()+'.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),2000)
  }
  if(a==='import') $('import').click()
  if(a==='load') begin(pending.sandbox,pending)
  if(a==='choose') {
    if(sim.locked(s,t)) return design(t)
    dialog.close()
    page=Number(types.indexOf(t)>=8)
    select(null,choice===t?null:t)
  }
  if(a==='more') {
    page=1-page
    select(null)
    $('bar').scrollLeft=0
  }
  if(a==='cancel') select(null)
  if(a==='copyDistrict') {
    modal('Copy district','<p>Copy connected modules around '+stopName(b)+', including upgrades, colors, routes and internal transport lines. Command stays behind. Rotate to fit and pin to repeat.</p>'+
      [0,1,2].map(r=>{
        const template=sim.blueprint(s,b,r)
        return button('stamp:'+r,'<span>'+(r?(2*r+1)+' × '+(2*r+1):'Selected module')+
          '<br><small>'+template.blocks.length+' modules · '+template.lines.length+' lines</small></span>'+
          (s.sandbox?icon(ChevronRight):cost(template.cost)),'rowBtn')
      }).join(''))
  }
  if(a==='stamp') {
    dialog.close()
    select(null,sim.blueprint(s,b,Number(t)))
  }
  if(a==='traffic') trafficReport()
  if(a==='locate') {
    dialog.close()
    const stop=s.blocks[Number(t)]
    select(stop)
    view.focus(stop)
  }
  if(a==='roads') {
    dialog.close()
    page=0
    select(null,'link')
    pinned=true
    hint()
  }
  if(a==='newLine') newLine(Number(t))
  if(a==='run') {
    const [home,job]=t.split(',').map(i=>s.blocks[Number(i)])
    const err=addService(s,net,home,job)
    if(err) return notice(err)
    finish()
    trafficReport()
  }
  if(a==='manage') {
    const l=n.transit.lines[Number(t)]
    const ids=new Map(s.blocks.map((block,i)=>[block,i]))
    modal((l.freight?'Truck line ':'Bus line ')+(Number(t)+1),transitMap(s.blocks,net,n.transit,stopName,l)+'<p>'+stopName(l.a)+' → '+stopName(l.b)+'</p>'+
      (l.freight?line('Truck',l.reason||'Hauling'):line('Commuters',l.riders))+line('Highway tiles',l.path.length)+
      (n.transit.lines.length>1?button('priorityPlan:'+t,'Preview dispatch priority','primary'):'')+
      l.path.map(r=>button('locate:'+ids.get(r),stopName(r)+' · '+(n.transit.loads.get(r)||0)+' / '+capacity(r)+icon(ChevronRight),'rowBtn')).join('')+
      button('disband:'+t,'Stop service','danger')+button('traffic','Back to network','rowBtn'))
  }
  if(a==='priorityPlan') priorityPlanner(Number(t))
  if(a==='rank'||a==='disband') {
    if(a==='rank') s.services=sim.rankService(s,...t.split(',').map(Number))
    else s.services.splice(Number(t),1)
    finish()
    trafficReport()
  }
  if(a==='style'&&sim.canStyle(b.type)) {
    b.style=Number(t)
    finish()
  }
  if(['clearPaint','copyPaint','clearGlow','copyGlow'].includes(a)) {
    const key=a.endsWith('Glow')?'glow':'paint'
    const reset=a.startsWith('clear')
    if(reset) delete b[key]
    else for(const other of s.blocks) if(other.type===b.type) {
      if(b[key]) other[key]=b[key]
      else delete other[key]
    }
    finish(reset?'Factory setting restored':'Matching modules updated')
  }
  if(a==='rotate'&&choice!=='link'&&b?.type!=='link') {
    if(choice) {
      rotation=(rotation+1)%4
      view.choose(choice,null,rotation)
      notice('Orientation '+rotation*90+'°')
    } else if(b) {
      b.rot=(b.rot+1)%4
      finish()
    }
  }
  if(a==='focus'&&b) view.focus(b)
  if(a==='toggle'||a==='priority') {
    const prop=a==='toggle'?'off':'priority'
    b[prop]=!b[prop]
    finish()
  }
  if(a==='upgrade') {
    const err=sim.upgrade(s,b)
    if(err) return notice(err)
    ping(true)
    finish('Upgraded to level '+b.level)
    view.assemble(b)
  }
  if(a==='remove') modal('Recycle '+modules[b.type].name+'?',(s.sandbox?'':line('Recovered materials',cost(sim.salvage(b))))+
    '<div class="actions">'+button('close','Cancel','soft')+button('recycle','Recycle','danger')+'</div>')
  if(a==='recycle') {
    dialog.close()
    const err=sim.recycle(s,b)
    if(err) return notice(err)
    select(null)
    finish('Module recycled')
  }
  if(a==='left'||a==='right') view.orbit((a==='left'?-1:1)*Math.PI/4)
  if(a==='in'||a==='out') view.dolly(a==='in'?.8:1.25)
  if(a==='frame') view.frame()
  ping()
}
$('import').onchange=async e=>{
  const file=e.target.files[0]
  e.target.value=''
  if(!file) return
  try {
    if(file.size>5e6) throw Error()
    pending=sim.loadSave(await file.text())
    modal('Import station?','<p>Replace your '+(pending.sandbox?'sandbox':'campaign')+' save with this station of '+pending.blocks.length+' modules?</p><div class="actions">'+button('close','Cancel','soft')+button('load','Import','primary')+'</div>')
  }catch{modal('Invalid save','<p>Choose an Irreal Jaguarundi save exported from this game.</p>')}
}
$('panel').addEventListener('change',e=>{
  if(!['paint','glow'].includes(e.target.id)||!selected) return
  selected[e.target.id]=e.target.value
  finish()
})
document.addEventListener('click',e=>{
  const target=e.target.closest('[data-act]')
  if(target) act(target.dataset.act)
})
$('modal').addEventListener('click',e=>{
  if(e.target!==$('modal')) return
  const r=e.target.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) $('modal').close()
})
const keys=new Set()
addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||$('modal').open||!view) return
  const k=e.key.toLowerCase()
  if(e.repeat) return
  if(flying&&['w','a','s','d','q','e','f'].includes(k)) view.stopTour()
  if(k===' '&&document.activeElement?.matches('button:focus-visible')) return
  keys.add(k)
  const shortcut=({escape:photo?'photo':'cancel',' ':visiting?'fly':'pause',f:'frame',h:'photo',r:'rotate','+':'in','-':'out'})[k]
  if(shortcut) {e.preventDefault();act(shortcut)}
  if(!photo&&/^[1-8]$/.test(k)) $('bar').querySelectorAll('[data-act^="choose"]')[+k-1]?.click()
})
addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
addEventListener('blur',()=>keys.clear())
addEventListener('pagehide',save)
document.addEventListener('visibilitychange',()=>{
  if(document.hidden) save()
  ambience?.(sound&&!document.hidden)
  lastTime=0
})
function loop(now) {
  requestAnimationFrame(loop)
  const dt=lastTime?Math.min((now-lastTime)/1000,.5):0
  if(dt>0 && dt<.015) return
  lastTime=now
  if(document.hidden||$('modal').open) {keys.clear();return}
  const move=(a,b)=>Number(keys.has(a))-Number(keys.has(b))
  if(keys.size) {
    view.pan(move('a','d')*420*dt,move('w','s')*420*dt)
    view.orbit(move('e','q')*dt*1.6)
  }
  if(visiting) {
    visitTime+=dt
    view.animate(visitTime,dt)
    return
  }
  fraction+=dt*speed
  if(fraction>=1) {
    while(fraction>=1) {
      fraction--
      const order=s.freight,completed=s.deliveries
      sim.tick(s,net)
      if(order&&!s.freight) notice(completed!==s.deliveries?
        (order.express?'Express complete · Bond, premium and science paid':'Contract complete · Science awarded'):
        (order.express?'Express expired · Bond lost and streak reset':'Contract expired'))
      if(s.time%10===0) save()
    }
    const previous=n
    n=sim.stats(s,net)
    hud(false)
    view.commuters(n.transit)
    if(selected&&(selected.type==='forge'||previous.transit.riders!==n.transit.riders)&&!['paint','glow'].includes(document.activeElement?.id)) panel()
  }
  view.animate(s.time+fraction,dt)
}
$('tools').innerHTML='<div class="stack glass">'+tool('station',ChartNoAxesCombined,'Station overview')+tool('trade',ArrowLeftRight,'Spaceport exchange')+
  tool('tech',FlaskConical,'Technology')+tool('tour',Camera,'Cinematic flyover')+'</div><div class="stack glass">'+tool('in',Plus,'Zoom in','desktop')+tool('out',Minus,'Zoom out','desktop')+
  '<hr class="desktop">'+tool('left',RotateCcw,'Orbit left')+tool('right',RotateCw,'Orbit right')+tool('frame',Crosshair,'Frame station')+'</div>'
try {
  view=createView($('space'),{site,select,manual:()=>cameraControls(false)})
  view.setQuality(quality)
  begin(read('mode')==='sandbox')
  $('hud').hidden=true
  await Promise.all([document.fonts.ready,view.ready])
  view.animate(s.time,0)
  $('splash').remove()
  $('hud').hidden=false
  requestAnimationFrame(loop)
} catch(err) {
  $('splash').textContent='Unable to start. Enable WebGL 2 and hardware acceleration, then reload.'
  console.error(err)
}

// Vite preview serves static builds. Only watch the local preview, never Pages.
if(import.meta.env.PROD && ['localhost','127.0.0.1','[::1]'].includes(location.hostname)) {
  const bundle=doc=>{
    const script=doc.querySelector('script[type="module"][src]')?.getAttribute('src')
    const css=doc.querySelector('link[rel="stylesheet"]')?.getAttribute('href')
    return script&&css&&script+'|'+css
  }
  const current=bundle(document)
  async function checkBuild() {
    try {
      if(document.hidden||broken||!s) return
      const response=await fetch('./index.html',{cache:'no-store'})
      if(!response.ok) return
      const next=bundle(new DOMParser().parseFromString(await response.text(),'text/html'))
      if(!next||next===current||document.hidden) return
      save()
      if(read(slot())===JSON.stringify(s)&&read('mode')===slot()) location.reload()
    } catch {
      // The preview may briefly disappear while Vite replaces dist.
    } finally {
      setTimeout(checkBuild,3000)
    }
  }
  setTimeout(checkBuild,3000)
}
