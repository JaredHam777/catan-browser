const goods=['Brick','Lumber','Ore','Grain','Wool']
const development=['Knight','Road Building','Year of Plenty','Monopoly','Victory Point']
const pieces=['Settlement','Road','City']
const costs=[[1,1,0,1,1],[1,1,0,0,0],[0,0,3,2,0],[0,0,1,1,1]]
const effects=['Move the robber and steal from a neighbor.','Place up to two free roads.','Take two resources from the bank.','Collect one resource type from all other players.','Worth one point automatically.']
const faces=i=>`background-position:${i%5*25}% ${i<5?0:100}%`
const button=(name,cmd,enabled=true,active=false)=>`<button data-cmd="${cmd}" ${enabled?'':'disabled'} class="${active?'primary':''}">${name}</button>`
const list=amounts=>amounts.map((n,i)=>n?`${n} ${goods[i]}`:'').filter(Boolean).join(', ')
const match=(s,k,x,y)=>s.moves.findIndex(([a,b,c])=>a===k&&(x===undefined||b===x)&&(y===undefined||c===y))
let tab=0,bank=-1,review=-1,terms=Array(5).fill(0)
export let building=-1
export function resetTurn(){
 tab=0
 building=bank=review=-1
 terms.fill(0)
}
export function menuAction(cmd,send){
 const [action,x,y]=cmd.split(':')
 switch(action){
 case 'tab': tab=+x;building=-1;break
 case 'piece': building=building===+x?-1:+x;break
 case 'source': bank=+x;break
 case 'review': review=+x;break
 case 'adjust': terms[x]+=Number(y);break
 case 'offer': send({offer:terms.slice()});return true
 default:return false
 }
 return true
}
// A card keeps its DOM node across moves, including the flight into or out of the hand.
const rack=document.getElementById('hand')
const help=document.getElementById('cardHelp')
const names=[...goods,...development]
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let owner=-1,held=[],chosen
function cardNode(i){
 const el=document.createElement('button')
 el.type='button'
 el.className='playingCard'
 el.dataset.face=i
 el.dataset.count=''
 el.style.cssText=faces(i)
 const title=document.createElement('span')
 title.textContent=names[i]
 el.append(title)
 return el
}
function counts(s,seat){
 const p=s.players[seat]
 return [...p.stock,...p.dev]
}
function showInfo(e){
 const el=e.target.closest('.playingCard')
 help.textContent=el?.dataset.help||''
}
rack.addEventListener('pointerover',showInfo)
rack.addEventListener('focusin',showInfo)
for(const type of ['pointerleave','focusout'])rack.addEventListener(type,()=>help.textContent='')

// Reserve a full face per group before spacing the duplicate copies.
function layout(){
 if(!held.length)return
 const w=held[0].offsetWidth
 const groups=new Set(held.map(el=>el.dataset.face)).size
 const extra=held.length-groups
 const room=Math.max(0,rack.clientWidth-w)
 const gap=Math.min(w+9,room/Math.max(1,groups-1+extra*.17))
 const step=Math.min(.26*w,(room-gap*(groups-1))/Math.max(1,extra))
 let x=0
 for(let j=held.length-1;j>=0;j--){
  const el=held[j]
  if(j<held.length-1)x+=el.dataset.face===held[j+1].dataset.face?step:gap
  el.style.right=Math.max(0,x)+'px'
  el.style.zIndex=j+1
 }
}
new ResizeObserver(layout).observe(rack)
function describe(s){
 const total=counts(s,owner)
 const seen=Array(10).fill(0)
 for(const el of held){
  const i=Number(el.dataset.face),n=++seen[i],dev=i>=5
  const fresh=dev&&n<=Number(s.players[owner].fresh?.[i-5]||0)
  const index=owner!==s.actor||fresh?-1:match(s,dev?7:8,i%5)
  const reason=i===9?'Automatic':fresh?'Ready next turn':index>=0?(dev?'Play':'Discard'):!dev?'':s.current!==owner?'Play on your turn':s.played?'Already played a card this turn':i===6&&s.edges.filter(e=>e[2]===owner).length>=15?'No roads left':i===7&&!s.bank.some(Boolean)?'Bank empty':'Finish the current action first'
  el.dataset.help=[names[i]+' · '+n+' of '+total[i],dev?effects[i-5]:'',reason].filter(Boolean).join(' — ')
  el.setAttribute('aria-label',el.dataset.help)
  el.setAttribute('aria-disabled',String(index<0))
  el.dataset.index=index
  el.dataset.count=n===total[i]&&n>1?n:''
 }
 rack.setAttribute('aria-label',`Player ${owner+1} hand, ${held.length} cards`)
}
export function hand(s,seat,send){
 // A missed or interrupted animation must never change the visible inventory.
 const inventory=seat>=0?counts(s,seat):[]
 const stale=inventory.some((n,i)=>held.filter(el=>el.isConnected&&Number(el.dataset.face)===i).length!==n)
 if(owner!==seat||stale){
  owner=seat
  rack.replaceChildren()
  held=[]
  help.textContent=''
  if(seat>=0)counts(s,seat).forEach((n,i)=>{
   for(let j=0;j<n;j++)held.push(cardNode(i))
  })
  rack.append(...held)
 }
 rack.hidden=seat<0
 if(seat<0)return
 describe(s)
 layout()
 rack.onclick=e=>{
  const el=e.target.closest('.playingCard')
  if(!el||Number(el.dataset.index)<0)return
  chosen=el
  send({index:Number(el.dataset.index)})
 }
}
// Public hands store only the two deck totals. Played cards are public by type.
const rows=[]
let historyBySeat=[]
export function playedCards(){return historyBySeat}
export function restoreCards(history){
 historyBySeat=history
 owner=-1
 held=[]
 rack.replaceChildren()
 chosen=null
 help.textContent=''
}
function stack(n,i){
 const box=document.createElement('div')
 box.className='stack'
 for(let j=0;j<n;j++){
  const el=i>=5?cardNode(i):document.createElement('div')
  if(i<5)el.className='playingCard back '+(i?'dev':'resource')
  el.dataset.count=j===n-1&&n>1?n:''
  el.style.left=(j*32/Math.max(n-1,4))+'%'
  el.tabIndex=-1
  box.append(el)
 }
 return box
}
function totals(player){
 return [player.stock,player.dev].map(a=>a.reduce((v,n)=>v+n,0))
}
export function homes(s,colors,lobby,point,bases){
 for(const row of rows)row.remove()
 rows.length=0
 if(lobby){historyBySeat=[];return}
 s.players.forEach((p,seat)=>{
  const row=document.createElement('div')
  row.className='home'
  row.style.setProperty('--seat',colors[seat])
  const played=historyBySeat[seat]??=[]
  if(seat!==owner||played.length)row.append('P'+(seat+1))
  if(seat!==owner)totals(p).forEach((n,i)=>{
   if(!n)return
   const box=stack(n,i)
   box.setAttribute('aria-label',n+(i?' development cards':' resources'))
   row.append(box)
  })
  const log=document.createElement('div')
  log.className='history'
  for(const i of new Set(played)){
   const n=played.filter(v=>v===i).length
   const box=stack(n,i)
   box.title='P'+(seat+1)+' played '+n+' Ã— '+names[i]
   log.append(box)
  }
  row.append(log)
  row.hidden=seat===owner&&!played.length
  rack.before(row)
  rows.push(row)
 })
 positionHomes(point,bases)
}
export function positionHomes(point,bases){
 if(!rows.length)return
 const w=rack.parentElement.clientWidth,h=rack.parentElement.clientHeight
 const free=h-(rack.hidden?0:rack.offsetHeight+14)
 const size=Math.min(w,h)
 rows.forEach((el,seat)=>{
  const pos=point(bases?.[seat])
  el.style.visibility=pos?'visible':'hidden'
  if(!pos)return
  const [x,y]=pos
  const dx=el.offsetWidth/2+6,dy=el.offsetHeight/2+5
  el.style.left=Math.max(dx,Math.min(w-dx,x))+'px'
  el.style.top=Math.max(dy,Math.min(free-dy,y+(y<free/2?-1:1)*size*.106))+'px'
 })
}
async function reveal({i,from,start,end},speed){
 const stage=document.createElement('div')
 stage.id='reveal'
 stage.setAttribute('role','status')
 const el=cardNode(i),detail=document.createElement('small')
 detail.textContent=effects[i-5]
 stage.append('Player '+(from+1)+' played',el,detail)
 document.body.append(stage)
 const [x,y]=center(el)
 const pose=([a,b])=>({transform:`translate(${a-x}px,${b-y}px) scale(.15)`,opacity:.25})
 const full={transform:'none',opacity:1}
 try{
  if(!reduced.matches)await animate(el,[pose(start),full],340/speed,0)
  await new Promise(resolve=>setTimeout(resolve,speed>1?850:1750))
  if(!reduced.matches)await animate(el,[full,pose(end)],370/speed,0)
 }finally{
  stage.remove()
  const log=historyBySeat[from]??=[]
  log.push(i)
 }
}
function publicChanges(paths){
 rows.forEach((row,seat)=>{
  if(seat===owner)return
  for(const k of [0,1]){
   const backs=[...row.querySelectorAll(k?'.back.dev':'.back.resource')]
   const leaving=paths.filter(p=>p.from===seat&&Number(p.i>=5)===k)
   for(const p of leaving){
    const el=backs.pop()
    if(el){
     if(row.style.visibility==='visible')p.start=center(el)
     el.style.visibility='hidden'
    }
   }
  }
 })
}

function center(el){
 const r=el.getBoundingClientRect()
 return [r.x+r.width/2,r.y+r.height/2]
}
function animate(el,frames,duration,delay){
 const motion=el.animate(frames,{duration,delay,easing:'cubic-bezier(.25,.65,.3,1)',fill:'both'})
 return motion.finished.catch(()=>{}).then(()=>motion.cancel())
}
function flight(el,at,enter,delay,speed){
 const [x,y]=center(el)
 const dx=at[0]-x,dy=at[1]-y
 const pose=(a,b,scale,angle,opacity=1)=>({transform:`translate(${a}px,${b}px) rotate(${angle}deg) scale(${scale})`,opacity})
 const frames=[pose(0,0,1,0),pose(dx*.24,dy*.24-48,1.1,-7),pose(dx*.65,dy*.65-66,.93,6),pose(dx,dy,.44,0,0)]
 el.classList.add('moving')
 return animate(el,enter?frames.reverse():frames,680/speed,delay/speed).finally(()=>{
  if(!enter)el.remove()
  el.classList.remove('moving')
 })
}
async function transfer(s,paths,speed){
 const old=new Map(held.map(el=>[el,el.offsetLeft]))
 const left=[],added=[],next=[]
 const previous=held
 if(owner>=0)counts(s,owner).forEach((n,i)=>{
  const group=previous.filter(el=>Number(el.dataset.face)===i)
  while(group.length>n){
   const at=group.includes(chosen)?group.indexOf(chosen):group.length-1
   left.push(group.splice(at,1)[0])
  }
  while(group.length<n){
   const el=cardNode(i)
   rack.append(el)
   added.push(el)
   if(i>=5)group.unshift(el)
   else group.push(el)
  }
  next.push(...group)
 })
 chosen=null
 held=next
 layout()
 const jobs=[]
 if(!reduced.matches){
  for(const el of held){
   if(!old.has(el))continue
   const shift=old.get(el)-el.offsetLeft
   if(shift)jobs.push(animate(el,[{transform:`translateX(${shift}px)`},{transform:'none'}],430/speed,(left.length?120:50)/speed))
  }
  let order=0
  for(const el of [...left,...added]){
   const i=Number(el.dataset.face),enter=added.includes(el)
   const path=paths.find(p=>p.i===i&&(enter?p.to:p.from)===owner)
   if(!path)continue
   paths.splice(paths.indexOf(path),1)
   jobs.push(flight(el,enter?path.start:path.end,enter,Math.min(order++,7)*55,speed))
  }
  // Transfers between other players keep using the tabletop trays.
  paths.forEach(({i,start,end},j)=>{
   const el=stack(1,Number(i>=5)).firstChild
   el.classList.add('passing')
   el.tabIndex=-1
   document.body.append(el)
   const key=(pos,k,opacity)=>({transform:`translate(${pos[0]}px,${pos[1]}px) scale(${k})`,opacity})
   const mid=[(start[0]+end[0])/2,(start[1]+end[1])/2-55]
   jobs.push(animate(el,[key(start,.6,0),key(mid,1.22,1),key(end,.65,.8)],680/speed,Math.min(j,7)*60/speed).finally(()=>el.remove()))
  })
 }
 await Promise.all(jobs)
 left.forEach(el=>el.remove())
}

function build(s,ready){
 const stock=s.players[s.actor].stock
 return costs.map((cost,i)=>{
  const kind=i===3?6:i,idx=match(s,kind)
  const price=cost.map((n,r)=>n?`<span class="${stock[r]<n?'short':''}">${n>1?n+' ':''}${goods[r]}</span>`:'').filter(Boolean).join(' · ')
  return `<div class="recipe">${button(i===3?'Buy card':pieces[i],i===3?idx:'piece:'+i,ready&&idx>=0,building===i)}<div>${price}</div></div>`
 }).join('')+(building>=0?`<p class="guide">Choose a highlighted ${building===1?'edge':'site'} on the board.</p>`:'')
}
function bankMenu(s,ready){
 const choices=goods.map((r,i)=>button(`${r}<br>${s.rates[i]}:1`,'source:'+i,ready&&match(s,3,i)>=0,bank===i)).join('')
 return `<p>You give</p><div class="exchange">${choices}</div>`+(bank<0?
 '<p>Choose a resource you can supply at the rate shown.</p>':
 `<p>Give ${s.rates[bank]} ${goods[bank]} for one of these</p><div class="exchange">${goods.map((r,i)=>{
  const idx=match(s,3,bank,i)
  return button(r,idx,idx>=0)
 }).join('')}</div>`)
}
function tradeMenu(s,ready){
 const stock=s.players[s.actor].stock
 const give=terms.map(n=>Math.max(0,-n)),take=terms.map(n=>Math.max(0,n))
 function step(i,sign){
  const n=terms[i]*sign
  const side=sign===1?'get':'give'
  const control=(d,enabled)=>`<button aria-label="${d>0?'Add':'Remove'} ${goods[i]} to ${side}" data-cmd="adjust:${i}:${sign*d}" ${enabled&&ready?'':'disabled'}>${d>0?'+':'−'}</button>`
  return `<div>${control(-1,n>0)}${Math.max(0,n)}${control(1,n>=0&&n<(sign===1?19:stock[i]))}</div>`
 }
 const complete=give.some(Boolean)&&take.some(Boolean)
 const funded=s.players.some((p,j)=>j!==s.actor&&take.every((n,i)=>n<=p.stock[i]))
 return `<div class="terms"><span>Resource</span><strong>You give</strong><strong>You get</strong>
 ${goods.map((r,i)=>`<span>${r}</span>${step(i,-1)}${step(i,1)}`).join('')}</div>
 ${complete&&!funded?'<p>No player can supply this request.</p>':''}
 <div class="row">${button('Ask everyone','offer',ready&&complete&&funded,true)}</div>`
}
export function menu(s){
 const ready=match(s,4)>=0
 return `<nav class="tabs">${['Build','Bank','Trade'].map((label,i)=>button(label,'tab:'+i,ready,ready&&i===tab)).join('')}</nav>
 ${ready?[build,bankMenu,tradeMenu][tab](s,ready):''}`
}
export function offers(s){
 const reply=s.actor!==s.current
 const terms=`<p>You give <strong>${list(reply?s.take:s.give)}</strong></p><p>You get <strong>${list(reply?s.give:s.take)}</strong></p>`
 if(reply){
  const accept=match(s,13)
  return `<h2>Player ${s.current+1} proposes</h2>${terms}<div class="row">${button('Accept',accept,accept>=0,true)}${button('Pass',match(s,14))}</div>`
 }
 if(review>=0)return `<h2>Trade with P${review+1}</h2>${terms}<div class="row">${button('Confirm exchange',match(s,15,review),true,true)}</div>${button('Back to offers','review:-1')}`
 return `<h2>Trade replies</h2>${terms}${s.players.map((p,i)=>{
  if(i===s.actor)return ''
  const yes=match(s,15,i)>=0
  return `<div class="row">P${i+1} · ${yes?'Accepted':'Passed'} ${yes?button('Review','review:'+i):''}</div>`
 }).join('')}${button('No trade',match(s,16))}`
}


// Unlock Web Audio from a user gesture and reuse the original tabletop cues.
const mute=document.getElementById('sound')
let muted=localStorage.getItem('tideMuted')==='1',context
const clips=new Map()
const activeSounds=new Set()
function syncMute(){
 mute.textContent=muted?'Sound off':'Sound on'
 mute.setAttribute('aria-pressed',String(!muted))
}
syncMute()
function unlock(){
 if(!window.AudioContext)return
 if(!context){
  context=new AudioContext()
  for(const name of ['build','click','deal','dice','harvest','turn','warning','win','timber','paving','masonry','departure']){
   clips.set(name,fetch('./audio/'+name+'.wav').then(r=>r.ok?r.arrayBuffer():null).then(b=>b&&context.decodeAudioData(b)).catch(console.error))
  }
 }
 if(context.state==='suspended')context.resume().catch(console.error)
}
export async function cue(name,delay=0,signal){
 if(muted||!context)return
 const buffer=await clips.get(name)
 if(!buffer||muted||signal?.aborted)return
 const src=context.createBufferSource()
 src.buffer=buffer
 src.connect(context.destination)
 activeSounds.add(src)
 const cancel=()=>src.stop()
 signal?.addEventListener('abort',cancel)
 src.onended=()=>{
  activeSounds.delete(src)
  signal?.removeEventListener('abort',cancel)
 }
 src.start(context.currentTime+delay)
}
document.addEventListener('click',e=>{
 if(e.target.closest('button,.hit')){
  unlock()
  if(!e.target.closest('#sound'))cue('click')
 }
},true)
mute.onclick=()=>{
 muted=!muted
 if(muted)for(const src of activeSounds)src.stop()
 localStorage.setItem('tideMuted',muted?'1':'0')
 syncMute()
 cue('click')
}

export async function feedback(before,after,point,bases,quick,cinematic=false){
 const rolling=!before.roll&&after.roll
 const built=after.sites.find((s,i)=>s[3]!==before.sites[i][3])
 const road=after.edges.find((e,i)=>e[2]!==before.edges[i][2])
 const target=built||road&&[0,1].map(i=>(after.sites[road[0]][i]+after.sites[road[1]][i])/2)
 if(after.winner>=0)cue('win')
 else if(target){if(!cinematic)cue('build')}
 else if(after.robber!==before.robber||before.owed||rolling&&after.roll===7)cue('warning')
 else if(before.current!==after.current)cue('turn')
 else if(!rolling)cue('deal')
 const hub=center(document.getElementById('board'))
 const tray=seat=>rows[seat]&&!rows[seat].hidden&&rows[seat].style.visibility==='visible'
  ?center(rows[seat]):point(bases?.[seat])||hub
 const paths=[]
 after.players.forEach((p,seat)=>p.dev.forEach((n,j)=>{
  const delta=n-before.players[seat].dev[j]
  if(delta)paths.push({i:j+5,from:delta<0?seat:-1,to:delta>0?seat:-1,
   start:delta<0?tray(seat):hub,end:delta>0?tray(seat):hub})
 }))
 // Pair each unit transferred between seats once, then route the rest to the bank or board.
 for(let i=0;i<5;i++){
  const give=[],take=[]
  after.players.forEach((p,seat)=>{
   const diff=p.stock[i]-before.players[seat].stock[i]
   for(let n=0;n<Math.abs(diff);n++)(diff<0?give:take).push(seat)
  })
  const production=after.players.map((_,seat)=>{
   if(!(rolling||before.setup&&built))return []
   return after.tiles.flatMap((tile,j)=>{
    const [x,y,r,n]=tile
    if(r!==i||rolling&&n!==after.roll||j===after.robber)return []
    return (before.setup?[built]:after.sites).flatMap(([sx,sy,o,level])=>o===seat&&Math.hypot(sx-x,sy-y)<51?Array(level).fill(tile):[])
   })
  })
  const bank=point([(i-2.5)*39,-273])||hub
  while(give.length||take.length){
   const from=give.shift()??-1,to=take.shift()??-1
   const start=from>=0?tray(from):point(production[to]?.shift())||bank
   const end=to>=0?tray(to):point(target)||bank
   paths.push({i,from,to,start,end})
  }
 }
 if(paths.some(p=>p.to>=0&&p.i<5)&&after.winner<0)cue('harvest')
 rack.inert=true
 help.textContent=''
 try{
  publicChanges(paths)
  const play=paths.find(p=>p.i>=5&&p.from>=0)
  if(play){
   paths.splice(paths.indexOf(play),1)
   play.end=tray(play.from)
   if(play.from===owner){
    const el=chosen||held.find(el=>Number(el.dataset.face)===play.i)
    if(el){play.start=center(el);el.style.visibility='hidden'}
   }
   await reveal(play,quick?3:1)
  }
  await transfer(after,paths,quick?3:1)
 }
 finally{rack.inert=false}
}
