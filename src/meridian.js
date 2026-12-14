import {block,start} from './sim.js'

// A read-only orbital city for the camera tour. The pilot's own save never
// changes hands when visiting or leaving.
export function meridian() {
  const layouts=[
    '..S.S..',
    '.SRMFRS',
    '.DTGTG.',
    'SLHCHLS',
    '.GTRTD.',
    'SRBGHGS',
    '..S.D..',
  ]
  const legend={S:'solar',R:'reactor',M:'mine',F:'forge',D:'dock',T:'tower',
    L:'lab',G:'garden',H:'hotel',B:'beacon'}
  const city=start(true)
  city.blocks=[block('core',0,0)]
  layouts.forEach((row,z)=>[...row].forEach((letter,x)=>{
    if(!legend[letter]) return
    const b=block(legend[letter],x-3,z-3,letter==='S'?Number(x>3):0)
    if(letter==='R') b.level=3
    city.blocks.push(b)
  }))
  city.lines=[['-2,-1','-3,0'],['-3,0','-2,2'],['-2,2','1,3'],['1,3','3,2'],['3,2','2,1'],['2,1','3,-2'],['3,-2','0,-2']]
  return city
}
