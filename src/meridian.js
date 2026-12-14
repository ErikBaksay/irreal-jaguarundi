import {block,start} from './sim.js'

// A read-only orbital city for the camera tour. The pilot's own save never
// changes hands when visiting or leaving.
export function meridian() {
  const layouts=[
    '..S.S..',
    '.STMFRS',
    '.D===G.',
    'SL=C=LS',
    '.G===D.',
    'SRBGTGS',
    '..S.D..',
  ]
  const legend={'=':'link',S:'solar',R:'reactor',M:'mine',F:'forge',D:'dock',T:'tower',
    L:'lab',G:'garden',H:'hotel',B:'beacon'}
  const city=start(true)
  city.blocks=[block('core',0,0)]
  layouts.forEach((row,z)=>[...row].forEach((letter,x)=>{
    if(!legend[letter]) return
    const b=block(legend[letter],x-3,z-3,letter==='S'?Number(x>3):0)
    if(letter==='T'&&x>3) b.style=3
    if(letter==='R') b.level=3
    if(letter==='=') b.level=2
    city.blocks.push(b)
  }))
  city.services=[['-1,-2','2,-1'],['1,2','-2,1'],['-1,-2','2,1']]
  return city
}
