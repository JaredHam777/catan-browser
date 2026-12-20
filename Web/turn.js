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
export function hand(s){
 const p=s.players[s.actor]
 const rows=[p.stock,p.dev].map((counts,j)=>{
  const cards=counts.map((n,i)=>{
   if(!n&&!j)return `<span class="emptyCard" data-face="${i}">${goods[i]}<br>0</span>`
   if(!n)return ''
   const name=(j?development:goods)[i]
   const index=match(s,j?7:8,i)
   const reason=!j?'':i===4?'Automatic':index>=0?'Click to play':p.fresh?.[i]===n?'Ready next turn':s.played?'Already played a card this turn':s.current!==s.actor?'Play on your own turn':i===1&&s.edges.filter(e=>e[2]===s.actor).length>=15?'No road pieces left':i===2&&!s.bank.some(Boolean)?'Bank empty':'Finish the current action first'
   const help=j?effects[i]+' '+reason:''
   const action=index<0?'':j?'Play':'Discard'
   return `<button class="face" data-help="${help}" data-face="${i+j*5}" title="${name} × ${n}  ${help} ${action}" aria-label="${action} ${name} × ${n}" ${index<0?'disabled':'data-cmd="'+index+'"'}><span style="${faces(i+j*5)}"><strong>${n}</strong></span>${name}</button>`
  }).join('')
  return cards?`<div class="faces ${j?'dev':''}">${cards}</div>`:''
 })
 return `<div id="hand">${rows.join('')}<div id="cardHelp" aria-live="polite"></div></div>`
}
function cardHelp(event){
 const help=document.getElementById('cardHelp')
 if(help)help.textContent=event.target.closest?.('.face')?.dataset.help||''
}
document.addEventListener('pointerover',cardHelp)
document.addEventListener('focusin',cardHelp)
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
 return `<nav class="tabs">${['Build','Bank','Trade'].map((label,i)=>button(label,'tab:'+i,true,i===tab)).join('')}</nav>
 ${!ready?'<p>Roll to build or trade.</p>':''}
 ${[build,bankMenu,tradeMenu][tab](s,ready)}`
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
function syncMute(){
 mute.textContent=muted?'Sound off':'Sound on'
 mute.setAttribute('aria-pressed',String(!muted))
}
syncMute()
function unlock(){
 if(!window.AudioContext)return
 if(!context){
  context=new AudioContext()
  for(const name of ['build','click','deal','dice','harvest','turn','warning','win']){
   clips.set(name,fetch('./audio/'+name+'.wav').then(r=>r.arrayBuffer()).then(b=>context.decodeAudioData(b)).catch(console.error))
  }
 }
 if(context.state==='suspended')context.resume().catch(console.error)
}
export async function cue(name){
 if(muted||!context)return
 const buffer=await clips.get(name)
 if(!buffer||muted)return
 const src=context.createBufferSource()
 src.buffer=buffer
 src.connect(context.destination)
 src.start()
}
document.addEventListener('click',e=>{
 if(e.target.closest('button,.hit')){
  unlock()
  if(!e.target.closest('#sound'))cue('click')
 }
},true)
mute.onclick=()=>{
 muted=!muted
 localStorage.setItem('tideMuted',muted?'1':'0')
 syncMute()
 cue('click')
}

function center(el){
 if(!el)return
 const r=el.getBoundingClientRect()
 const clip=el.closest('#controls')?.getBoundingClientRect()
 if(clip&&(r.top<clip.top||r.bottom>clip.bottom))return
 return [r.x+r.width/2,r.y+r.height/2]
}
function drawFlight(i,amount,from,to,color,delay,speed){
 const card=document.createElement('div')
 card.className='flight'
 card.style.cssText=faces(i)+';border-color:'+color
 card.textContent=(amount>0?'+':'−')+Math.abs(amount)+' '+(goods[i]||development[i-5])
 document.body.append(card)
 const key=(x,y,scale,angle,opacity)=>({transform:`translate(${x}px,${y}px) rotate(${angle}deg) scale(${scale})`,opacity})
 const anim=card.animate([
  key(...from,.55,-12,0),
  key(from[0]*.8+to[0]*.2,from[1]*.8+to[1]*.2-30,1,-6,1),
  key((from[0]+to[0])/2,Math.max(50,(from[1]+to[1])/2-75),1.2,4,1),
  key(to[0]*.8+from[0]*.2,to[1]*.8+from[1]*.2-30,1,6,1),
  key(...to,.5,0,0)
 ],{duration:850/speed,delay:delay/speed,fill:'both',easing:'ease-in-out'})
 anim.finished.finally(()=>card.remove())
}
export function feedback(before,after,point,colors,bases,quick){
 const rolling=!before.roll&&after.roll
 const built=after.sites.find((s,i)=>s[3]!==before.sites[i][3])
 const road=after.edges.find((e,i)=>e[2]!==before.edges[i][2])
 const target=built||road&&[0,1].map(i=>(after.sites[road[0]][i]+after.sites[road[1]][i])/2)
 if(after.winner>=0)cue('win')
 else if(target)cue('build')
 else if(after.robber!==before.robber||before.owed||rolling&&after.roll===7)cue('warning')
 else if(before.current!==after.current)cue('turn')
 else if(!rolling)cue('deal')
 const hub=center(document.getElementById('board'))
 const bank=center(document.getElementById('dice'))
 const anchor=(seat,i)=>{
  if(seat===before.actor){
   const face=center(document.querySelector(`[data-face="${i}"]`))
   if(face)return face
  }
  const marker=point(bases?.[seat])||center(document.querySelector(`[data-seat-marker="${seat}"]`))
  return marker||[bank[0]+(seat-(before.players.length-1)/2)*42,bank[1]]
 }
 const changes=[]
 after.players.forEach((p,seat)=>p.stock.forEach((n,i)=>{
  const diff=n-before.players[seat].stock[i]
  if(diff)changes.push({seat,i,diff})
 }))
 if(changes.some(c=>c.diff>0)&&after.winner<0)cue('harvest')
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
 const speed=quick?4:1
 if(!before.setup&&before.actor===after.actor&&document.getElementById('hand')){
  after.players[before.actor].dev.forEach((n,i)=>{
   const delta=n-before.players[before.actor].dev[i]
   if(!delta)return
   const end=center(document.getElementById('hand'))||bank
   const deck=point([97.5,-273])||hub
   drawFlight(5+i,delta,delta>0?deck:end,delta>0?end:deck,colors[before.actor],delta>0?340:0,speed)
  })
 }
 let order=0
 for(const {seat,i,diff} of changes){
  const player=anchor(seat,i)
  const others=changes.filter(c=>c.seat!==seat&&c.i===i&&c.diff*diff<0)
  if(others.length){
   if(diff<0)for(const other of others){
    drawFlight(i,-diff,player,anchor(other.seat,i),colors[other.seat],order++*90,speed)
   }
   continue
  }
  const tiles=rolling||before.setup&&built?after.tiles.flatMap(tile=>{
   const [x,y,r,n]=tile
   if(r!==i||rolling&&n!==after.roll||tile===after.tiles[after.robber])return []
   return (before.setup?[built]:after.sites).flatMap(([sx,sy,o,level])=>o===seat&&Math.hypot(sx-x,sy-y)<51?Array(level).fill(tile):[])
  }):[]
  const origin=point(tiles[0]||target)||point([(i-2.5)*39,-273])||hub
  const count=Math.min(4,Math.abs(diff))
  for(let j=0;j<count;j++){
   const at=tiles.length?point(tiles[j%tiles.length])||hub:origin
   const amount=j===count-1?diff-j*Math.sign(diff):Math.sign(diff)
   drawFlight(i,amount,diff>0?at:player,diff>0?player:at,colors[seat],Math.min(10,order++)*70,speed)
  }
 }
}
