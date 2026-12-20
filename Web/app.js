import {tabletop,balance} from './tabletop.js'
import {playedCards,restoreCards,homes,positionHomes,hand,menu,menuAction,offers,resetTurn,building,cue,feedback} from './turn.js'
import * as T from './three.module.js'
const $ = id=>document.getElementById(id)
import {createDiceTable} from './dice.js'
const renderer=new T.WebGLRenderer({canvas:document.querySelector('#board canvas'),alpha:true,antialias:true,powerPreference:'high-performance'})
const scene=new T.Scene(), camera=new T.PerspectiveCamera(43,1,.5,5000)
camera.up.set(0,0,1)
const sun=new T.DirectionalLight(0xffeed4,2.65)
sun.position.set(-300,300,500)
scene.add(sun,new T.HemisphereLight(0xe5f2ff,0xc7a376,1.34).translateZ(2))
const group=new T.Group()
scene.add(group)
const diceTable=createDiceTable($('dice'))
const palette=['#247ad5','#e03b31','#ff921d','#fff5e3']
const colors=palette.slice()
const colorNames=['Blue','Red','Orange','White']
const drawPieces=await tabletop()
let fast=false,confirmEnd=false
const declines=new Set()
function speedToggle(){
 return `<div class="row speed">AI speed ${btn(fast?'Fast':'Normal','speed')}</div>`
}
function swatches(seat){
 return `<div class="swatches">${palette.map((color,i)=>`<button data-cmd="color:${seat}:${i}" aria-pressed="${color===colors[seat]}" aria-label="Player ${seat+1} ${colorNames[i]}" title="${colorNames[i]}" style="background:${color}"></button>`).join('')}</div>`
}
const resources=['Brick','Lumber','Ore','Grain','Wool']
const offline=document.documentElement.hasAttribute('data-wasm') ? (await import('./offline.js')).play : null
// Keep Harbor's original ID so saved seats still select the same policy.
const types={0:'Human',1:'AI - Heuristic',4:'AI - Neural 13M (Harbor)'}

const paths=['Settlement','Road','City','Bank','End turn','Roll dice','Buy development','Play','Discard','Move robber','Steal','Take','Offer','Accept','Pass','Deal','Cancel']
// The terrain provides the lid. A second flat surface under it can fight for depth.
const hex=new T.CylinderGeometry(50,49.8,5,6,1,true).rotateX(Math.PI/2)
const block=new T.BoxGeometry()
const world=await landscape(scene,renderer,sun)
const board=$('board'), focus=new T.Vector3(),ray=new T.Raycaster()
let yaw=0,tilt=.52,zoom=1,drag,flat=true
world.setFlat(flat)
const viewButtons=$('viewMode').querySelectorAll('button')
viewButtons.forEach((button,index)=>{
 button.onclick=()=>{
  flat=index===0
  viewButtons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)))
  world.setFlat(flat)
  update()
 }
})
function project(e){
 const v=e.anchor.clone().project(camera)
 e.hidden=Math.abs(v.z)>1 || (zoom>4 && e.classList.contains("token"))
 e.style.left=(1+v.x)*50+'%'
 e.style.top=(1-v.y)*50+'%'
}
// Briefly frame a computer placement while the camera is at its home pose.
let highlight
function followMove(previous,next){
 if(!seats[previous.actor]||fast||zoom!==1||yaw!==0||drag||!seats[next.actor]||
    matchMedia('(prefers-reduced-motion: reduce)').matches)return
 const site=next.sites.find((v,i)=>v[3]!==previous.sites[i][3])
 const road=next.edges.find((v,i)=>v[2]!==previous.edges[i][2])
 const target=site||(road?[0,1].map(i=>(next.sites[road[0]][i]+next.sites[road[1]][i])/2):
   previous.robber!==next.robber?next.tiles[next.robber]:null)
 if(target)highlight={time:performance.now(),point:new T.Vector3(target[0],-target[1],0),weight:0}
}
function update(){
 if(!flat)world.detail(zoom,focus)
 const reserve=$('hand').hidden?0:$('hand').offsetHeight+14
 const height=board.clientHeight,width=board.clientWidth
 const free=Math.max(1,height-reserve)
 const distance=695*Math.max(height/free,1.125/camera.aspect)/zoom
 camera.position.set(Math.sin(yaw)*Math.sin(tilt),-Math.cos(yaw)*Math.sin(tilt),Math.cos(tilt)).multiplyScalar(distance).add(focus)
 if(!flat&&zoom>3){
  const lift=T.MathUtils.smoothstep(zoom,3,11)*(world.elevation(focus.x,focus.y)+2)
  camera.position.z=Math.max(camera.position.z+lift,world.elevation(camera.position.x,camera.position.y)+4)
  camera.lookAt(focus.x,focus.y,lift)
 }else camera.lookAt(focus)
 if(highlight){
  const k=highlight.weight
  const aim=highlight.point.clone().multiplyScalar(.42*k)
  camera.position.multiplyScalar(1-.27*k).add(aim)
  camera.lookAt(aim)
 }
 camera.setViewOffset(width,height,0,reserve/2,width,height)
 camera.near=Math.max(.45,(camera.position.z-55)*.1)
 camera.updateProjectionMatrix()
 camera.updateMatrixWorld()
 for(const e of $('labels').children)project(e)
 positionHomes(screenPoint,drawPieces.bases)
}
function groundPoint(e){
 const b=board.getBoundingClientRect()
 ray.setFromCamera(new T.Vector2(2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height),camera)
 return ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,0,1),0),new T.Vector3())
}
board.oncontextmenu=e=>e.preventDefault()
board.onpointerdown=e=>{
 if(e.button!==2)return
 highlight=null;update()
 board.setPointerCapture(e.pointerId)
 drag=[e.clientX,e.clientY,yaw,tilt]
}
board.onlostpointercapture=()=>drag=null
board.onpointermove=e=>{
 if(!drag)return
 yaw=drag[2]-(e.clientX-drag[0])*.007
 tilt=T.MathUtils.clamp(drag[3]+(e.clientY-drag[1])*.006,.01,1.28)
 update()
}
board.addEventListener('wheel',e=>{
 e.preventDefault()
 highlight=null;update()
 const before=groundPoint(e),old=zoom
 zoom=T.MathUtils.clamp(old*Math.exp(-e.deltaY*(e.deltaMode?.04:.0014)),1,22)
 update()
 const after=groundPoint(e)
 if(zoom>old&&before&&after)focus.add(before.sub(after)).clampLength(0,235)
 if(zoom<old)focus.multiplyScalar((1-1/zoom)/(1-1/old))
 update()
},{passive:false})
board.ondblclick=e=>{
 if(e.target.closest('button'))return
 highlight=null;zoom=1;yaw=0;tilt=.52;focus.set(0,0,0);update()
}
renderer.setAnimationLoop(t=>{
 if(highlight){
  const age=t-highlight.time
  if(age>=1160||paused||lobby)highlight=null
  else highlight.weight=T.MathUtils.smoothstep(age,0,320)*(1-T.MathUtils.smoothstep(age,800,1160))
  update()
 }
 world.time.value=t*.001
 renderer.render(scene,camera)
})
const materials=new Map()
const outline=new T.MeshBasicMaterial({color:0x211d20,side:T.BackSide})
function mesh(shape,color,x,y,z,w=1,d=1,h=1){
 const piece=colors.includes(color)
 if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({
  color,emissive:piece?color:0,emissiveIntensity:.22,roughness:piece?.52:.9
 }))
 const obj=new T.Mesh(shape,materials.get(color))
 obj.position.set(x,-y,z)
 obj.scale.set(w,d,h)
 if(piece){
  const rim=new T.Mesh(shape,outline)
  if(shape===block)rim.scale.set(1+1.5/w,1+1.5/d,1+1.5/h)
  else rim.scale.setScalar(1.12)
  obj.add(rim)
 }
 obj.castShadow=obj.receiveShadow=true
 group.add(obj)
 return obj
}
function label([x,y],css,text,z=6){

 const e=document.createElement(css==='hit'?'button':'span')
 e.className=css
 e.anchor=new T.Vector3(x,-y,z)
 project(e)
 e.textContent=text
 $('labels').append(e)
 return e
}
function draw(active){
 group.clear()
 $('labels').replaceChildren()
 const {sites,edges,tiles,ports}=state
 const mid=([a,b])=>[0,1].map(i=>(sites[a][i]+sites[b][i])/2)
 world.build(tiles)
 tiles.forEach(([x,y,r,n],i)=>{
  mesh(hex,0x675e54,x,y,0)

  if(n){
   const token=label([x,y],'token',n)
   if(i===state.robber)token.classList.add('blocked')
   else if(n===state.roll)token.classList.add('producing')
   token.dataset.pips='•'.repeat(6-Math.abs(7-n))
   if(n===6||n===8)token.style.color='#c12d19'
   token.title=resources[r]
  }
 })
 for(const port of ports){
  const [x,y]=mid(port),r=port[2]
  const [a,b]=port.map(i=>sites[i])
  const dx=b[1]-a[1],dy=a[0]-b[0],sign=Math.sign(dx*x+dy*y)
  const pos=[x+sign*dx*.52,y+sign*dy*.52]
  label(pos,'port',r<0?'3:1':resources[r]+' 2:1')
  for(const site of [a,b]){
   const u=pos[0]-site[0],v=pos[1]-site[1]
   mesh(block,0xc4a461,site[0]+u/2,site[1]+v/2,0,Math.hypot(u,v),2,1).rotation.z=Math.atan2(-v,u)
  }
 }
 drawPieces(group,state,seats,colors,!lobby&&state.winner<0)
 renderer.shadowMap.needsUpdate=true
 if(active)state.moves.forEach(([k,i],index)=>{
  if(![0,1,2,9].includes(k))return
  if(state.moves.some(([kind])=>kind===4)&&k!==building)return
  const pos=k===1?mid(edges[i]):k===9?tiles[i]:sites[i]
  const e=label(pos,'hit','',k===2?19:6)
  if(k===2||k===9)e.classList.add('ring')
  e.title=paths[k]+' '+(i+1)
  e.onclick=()=>request({index})
 })
 renderer.render(scene,camera)
}
new ResizeObserver(()=>{
 const width=$('board').clientWidth
 const pixels=Math.max(1,width*board.clientHeight)
 renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio,1.8),2.5,Math.sqrt(6500000/pixels)))
 renderer.setSize(width,board.clientHeight,false)
 camera.aspect=width/board.clientHeight
 camera.updateProjectionMatrix()
 update()
 renderer.render(scene,camera)
}).observe($('board'))

let state, seats=[0,1,1], lobby=true, paused=false, busy=false, timer
const panel=$('panel')
const player=i=>`<i style="background:${colors[i]}"></i> P${i+1}`
const btn=(text,cmd,primary=false)=>`<button data-cmd="${cmd}" class="${primary?'primary':''}">${text}</button>`
function screenPoint(pos){
 if(!pos)return
 const v=new T.Vector3(pos[0],-pos[1],10).project(camera)
 if(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))>1)return
 const rect=board.getBoundingClientRect()
 return [rect.left+(1+v.x)*rect.width/2,rect.top+(1-v.y)*rect.height/2]
}
async function animateRoll(label,numbers,opening=false){
 const status=$('diceResult')
 status.textContent=label
 try{
  cue("dice")
  const quick=fast&&(opening||seats[state.actor])
  await diceTable.roll(numbers,opening,quick)
  status.textContent=opening?label+' · '+(numbers[0]+numbers[1]):''
  await new Promise(resolve=>setTimeout(resolve,quick?110:opening?550:850))
 }catch(error){
  console.error(error)
 }
}
async function startGame(){
 busy=true
 updateTray()
 panel.inert=true
 let previous=-1,round=0
 for(const [seat,a,b] of state.opening||[]){
  if(seat<=previous)round++
  previous=seat
  await animateRoll((round?'Tie-break':'Opening roll')+' · P'+(seat+1),[a,b],true)
 }
 busy=false
 panel.inert=false
 lobby=false
 render()
 if(settings.open)refreshSave()
}
const rollTray=$('rollTray')
function rollIndex(){
 if(!state||lobby||paused||busy||state.winner>=0||seats[state.actor])return -1
 return state.moves.findIndex(([kind])=>kind===5)
}
function updateTray(){
 rollTray.disabled=rollIndex()<0
 $('rollArea').hidden=lobby&&!busy
 $('diceResult').textContent=''
}
rollTray.onclick=()=>{
 const index=rollIndex()
 if(index>=0)request({index})
}
async function request(payload){
 if(busy)return
 busy=true
 updateTray()
 panel.inert=true
 clearTimeout(timer)
 $('notice').textContent=''
 try{
  const response=offline?null:await fetch('/play',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,version:state?.version})})
  const data=offline?await offline(payload,msg=>{($('aiStatus')||$('notice')).textContent=msg}):await response.json()
  if(data.error)throw Error(data.error)
  if(!payload.seats&&!state.roll&&data.roll&&data.die1){
   $('notice').textContent=''
   await animateRoll('Player '+(state.actor+1),[data.die1,data.die2])
   frequencies[data.roll-2]++
   if(settings.open)showDistribution()
  }
  if(payload.seats||state.current!==data.current)declines.clear()
  if(payload.seats){
   frequencies.fill(0)
   if(settings.open)showDistribution()
   homes(data,colors,true)
   diceTable.reset()
   $('diceResult').textContent='Ready to roll'
  }
  if(!payload.seats){
   followMove(state,data)
   try{await feedback(state,data,screenPoint,drawPieces.bases,fast&&seats[state.actor])}
   catch(error){console.error(error)}
  }
  resetTurn()
  confirmEnd=false
  $('controls').scrollTop=0
  if(!payload.seats&&state.choose<0&&data.choose===0){
   const result=$('monopolyResult')
   result.textContent='Monopoly · '+data.event
   result.getAnimations().forEach(animation=>animation.cancel())
   result.animate([{opacity:1},{opacity:1,offset:.85},{opacity:0}],3600)
  }
  if(payload.seats)actions=[]
  else actions.push(data.command)
  state=data
  $('notice').textContent=''
  if(payload.replay)await startGame()
  else render()
 }catch(error){
  $('notice').textContent=error.message
  if(!lobby&&seats[state.actor]){
   if($('aiStatus'))$('aiStatus').textContent='AI unavailable'
   $('notice').textContent=types[seats[state.actor]]+' could not move. '+error.message
   const retry=document.createElement('button')
   retry.textContent='Retry AI'
   retry.onclick=()=>request({})
   $('notice').append(' ',retry)
   $('controls').prepend($('notice'))
  }
 }finally{busy=false;panel.inert=false;updateTray();if(settings.open)refreshSave()}
}
function openingResults(){
 if(!state.opening)return ''
 const rounds=[]
 let previous=-1
 for(const [seat,a,b] of state.opening){
  if(seat<=previous||!rounds.length)rounds.push([])
  rounds.at(-1).push(`<span>${player(seat)} &nbsp;${a} + ${b} = <strong>${a+b}</strong></span>`)
  previous=seat
 }
 const rows=rounds.map((rolls,i)=>`<small>${i?'Tie-break '+i:'Opening rolls'}</small><div class="row">${rolls.join('')}</div>`).join('')
 return `<details id="opening" ${state.setup?'open':''}><summary>Player ${state.firstSeat+1} won the opening roll</summary>${rows}</details>`
}
function render(){
 updateTray()
 clearTimeout(timer)
 const {actor,players,moves,winner,roll}=state
 const human=!seats[actor]
 const live=!lobby&&!paused&&winner<0
 const local=seats.indexOf(0)
 const viewer=human?actor:local===seats.lastIndexOf(0)?local:-1
 hand(state,live?viewer:-1,request)
 update()
 draw(live&&human)
 homes(state,colors,lobby,screenPoint,drawPieces.bases)
 if(lobby){
  panel.innerHTML=`<small>Local game</small><h1>Set the table</h1><p>Right-drag to orbit. Scroll over a tile to zoom. Double-click open water or terrain to reset.</p>
  <div class="row">${[2,3,4].map(n=>btn(n+' seats','n'+n,n===seats.length)).join('')}</div><hr>
  ${seats.map((id,i)=>`<div class="row seatChoice">${player(i)} <select aria-label="Player ${i+1}" data-seat="${i}">${Object.entries(types).map(([j,name])=>`<option value="${j}" ${id===Number(j)?'selected':''}>${name}</option>`).join('')}</select>${swatches(i)}</div>`).join('')}
  <p class="balance" title="Best junction production per 36 rolls and the difference between the strongest and weakest simulated two-site drafts">${balance(state)}</p>
  ${speedToggle()}
  <div class="row">${btn('Shuffle map','shuffle')}${btn('Start game','start',true)}</div>
  ${offline&&seats.includes(4)?'<p>Harbor downloads on its first turn (36 MB).</p>':''}
  <p>Highest opening roll goes first. Place a settlement and a road, then repeat in reverse order.</p>`
  return
 }
 const scores=players.map((q,i)=>`<div data-seat-marker="${i}" class="score ${i===state.current?'owner':''}" title="${i===state.current?'Turn owner · ':''}${types[seats[i]]}">${player(i)} <span>${q.road} road ${state.longest===i?'★':''} · ${q.army} knights ${state.army===i?'★':''}</span><strong>${q.points-(winner>=0||live&&i===viewer?q.dev[4]:0)} VP</strong></div>`).join('')
 const active=winner>=0?'Player '+(winner+1)+' wins':paused?'Paused':player(actor)+' · '+types[seats[actor]]
 let html=`<div class="turnTitle"><h2>${active}</h2>${live?btn('Pause','pause'):''}</div>`
 if(live&&human){
  const regular=moves.some(([k])=>k===4||k===5)
  const forced=moves[0]?.[0]
  if(state.poll){
   html+=offers(state)
   if(actor!==state.current&&seats[state.current]&&moves.some(([k])=>k===14)){
    html+=btn('Pass on all offers this turn','passAll')
    if(!settings.open&&declines.has(actor))timer=setTimeout(()=>request({index:moves.findIndex(([k])=>k===14)}),50)
   }
  }
  else if(!regular){
   const prompt=['Place a settlement','Place a road','','','','','','','Discard '+state.owed+' more','Move the robber','Choose a victim',state.choose<0?'Monopoly · choose a resource':'Year of Plenty · choose a resource'][forced]
   html+=`<h2>${prompt}</h2>`
   if([0,1,9].includes(forced))html+='<p>Choose a highlighted spot on the island.</p>'
   if([8,10,11].includes(forced))html+='<div class="row">'+moves.map(([k,x],i)=>btn(k===10?'Player '+(x+1):resources[x],i)).join('')+'</div>'
  }
  if(regular){
   html+=menu(state)
   const end=moves.findIndex(([k])=>k===4||k===5)
   if(moves[end][0]===4)html+=`<div class="row">${btn("End turn",end,true)}</div>`
  }
 }else if(live){
  html+='<p id="aiStatus">Choosing a move…</p>'
  const firstPlacement=state.setup&&players.every(q=>q.points===0)
  if(!settings.open)timer=setTimeout(()=>request({}),fast?240:firstPlacement?2200:1650)
 }
 if(paused){
  html+=confirmEnd?`<p>End this match and lose its progress?</p><div class="row">${btn('Cancel','cancelEnd')}${btn('End match','new',true)}</div>`:
   speedToggle()+`<div class="row">${btn('Resume','pause',true)}${btn('End match','confirmEnd')}</div>`
 }else if(winner>=0)html+=`<div class="row">${btn('Play again','again',true)}${btn('New game','new')}</div>`
 panel.innerHTML=html+'<hr>'+scores+(state.setup?openingResults():'')
}
panel.onchange=e=>{
 if(e.target.matches('select')){
  seats[+e.target.dataset.seat]=+e.target.value
  request({seats,keepMap:true})
 }
}
panel.onclick=e=>{
 const cmd=e.target.closest('button')?.dataset.cmd
 if(cmd===undefined||busy)return
 if(/^n\d$/.test(cmd)){
  seats=Array.from({length:+cmd[1]},(_,i)=>seats[i]??1)
  request({seats,keepMap:true})
 }else if(cmd.startsWith('color:')){
  const [,seat,index]=cmd.split(':').map(Number)
  const other=colors.indexOf(palette[index])
  ;[colors[seat],colors[other]]=[colors[other],colors[seat]]
  render()
 }else if(cmd==='speed'){
  fast=!fast;render()
 }else if(cmd==='passAll'){
  declines.add(state.actor)
  request({index:state.moves.findIndex(([k])=>k===14)})
 }else if(cmd==='confirmEnd'||cmd==='cancelEnd'){
  confirmEnd=cmd==='confirmEnd';render()
 }else if(cmd==='again'){
  request({seats,replay:true})
 }else if(cmd==='shuffle'||cmd==='new'){
  paused=false;lobby=true;request({seats})
 }else if(cmd==='start'){
  startGame()
 }else if(cmd==='pause'){
  confirmEnd=false;paused=!paused;render()
 }else if(menuAction(cmd,request)){
  if(!busy){
   render()
   const focusButton=Array.from(panel.querySelectorAll('button')).find(b=>b.dataset.cmd===cmd)
   focusButton?.focus({preventScroll:true})
  }
 }else request({index:+cmd})
}
const settings=$('settings')
const frequencies=Array(11).fill(0)
function showDistribution(){
 const total=frequencies.reduce((sum,n)=>sum+n,0)
 $('rollTotal').textContent=total+' turn roll'+(total===1?'':'s')
 const actual=frequencies.map(n=>100*n/(total||1))
 const expected=frequencies.map((_,i)=>100*(6-Math.abs(i-5))/36)
 const max=Math.ceil(Math.max(20,...actual)/10)*10
 const x=i=>25+50*i,y=p=>188-168*p/max
 const line=values=>values.map((v,i)=>x(i)+','+y(v)).join(' ')
 $('distribution').innerHTML=`
  <svg viewBox="0 0 550 200" preserveAspectRatio="none" aria-hidden="true">
   ${[0,.25,.5,.75,1].map(k=>`<path d="M0 ${y(k*max)}h550" stroke="#416068"/>`).join('')}
   <polyline points="${line(expected)}" fill="none" stroke="#a2dcd9" stroke-width="2.5" stroke-dasharray="7 5"/>
   ${total?`<polygon points="25,188 ${line(actual)} 525,188" fill="#ffbd561f"/>
    <polyline points="${line(actual)}" fill="none" stroke="#ffc570" stroke-linejoin="round" stroke-width="3"/>
    ${actual.map((v,i)=>`<circle cx="${x(i)}" cy="${y(v)}" r="5" fill="#ffc570" stroke="#102c34" stroke-width="2"/>`).join('')}`:''}
  </svg>
  <table aria-label="Roll totals and counts"><thead><tr>${frequencies.map((_,i)=>`<th scope="col">${i+2}</th>`).join('')}</tr></thead>
  <tbody><tr>${frequencies.map((n,i)=>`<td title="${actual[i].toFixed(1)}% of rolls">${n}</td>`).join('')}</tr></tbody></table>`
 $('rollNote').textContent=total?'Counts appear below each total. Opening rolls are excluded.':'The match curve appears after the first turn roll.'
}
const saveKey='tide.match.v1'
let actions=[],loading=false
function validSave(s){
 const list=(a,n,test)=>Array.isArray(a)&&a.length===n&&a.every(test)
 const count=n=>Number.isSafeInteger(n)&&n>=0
 const seat=n=>count(n)&&n<s.players.length
 return s?.format===1&&s.engine===(offline?'wasm':'native')&&count(s.seed)&&s.seed<=4294967295&&
  Array.isArray(s.players)&&s.players.length>=2&&s.players.length<=4&&s.players.every(n=>count(n)&&n<5)&&
  list(s.colors,4,c=>palette.includes(c))&&new Set(s.colors).size===4&&
  list(s.frequencies,11,count)&&list(s.history,s.players.length,a=>Array.isArray(a)&&a.length<=25&&a.every(i=>count(i)&&i>=5&&i<=8))&&
  Array.isArray(s.declines)&&s.declines.every(seat)&&Array.isArray(s.actions)&&s.actions.length<=50000&&
  typeof s.expected==='string'&&count(s.savedAt)
}
function refreshSave(message){
 const save=$('saveMatch'),load=$('loadMatch'),info=$('saveInfo')
 save.disabled=busy||loading||lobby||!state||state.winner>=0
 load.disabled=true
 try{
  const raw=localStorage.getItem(saveKey)
  let slot
  try{slot=JSON.parse(raw)}catch{}
  const valid=validSave(slot)
  load.disabled=busy||loading||!valid
  info.textContent=message||(busy?'Finishing the current move…':valid?
   slot.players.length+' players · Saved '+new Date(slot.savedAt).toLocaleString():
   raw?'This save is damaged or incompatible.':'One save slot in this browser on this device.')
 }catch{
  save.disabled=true
  info.textContent='Browser storage is unavailable.'
 }
}
$('saveMatch').onclick=()=>{
 try{
  if(localStorage.getItem(saveKey)&&!confirm('Replace your saved game with this match?'))return
  const {version,seats:players,seed,command,...position}=state
  const slot={format:1,engine:offline?'wasm':'native',savedAt:Date.now(),seed,players,actions,
   expected:JSON.stringify(position),colors,fast,frequencies,history:playedCards(),declines:[...declines]}
  if(!validSave(slot))throw Error('This match cannot be saved. Reload the latest game version.')
  localStorage.setItem(saveKey,JSON.stringify(slot))
  refreshSave('Game saved in this browser · '+new Date(slot.savedAt).toLocaleTimeString())
 }catch(e){refreshSave('Save failed. '+e.message)}
}
$('loadMatch').onclick=async()=>{
 if(loading||busy)return
 if(!lobby&&state.winner<0&&!confirm('Load the saved match? Any unsaved progress in this match will be lost.'))return
 loading=true
 refreshSave('Restoring match…')
 try{
  const slot=JSON.parse(localStorage.getItem(saveKey))
  if(!validSave(slot))throw Error('Invalid or incompatible save.')
  if(slot.players.some(id=>!(id in types))){
   if(!confirm('This save uses a retired AI. Continue with Harbor for those seats?'))return
   slot.players=slot.players.map(id=>id in types?id:4)
  }
  const data=offline?await offline({restore:slot}):await (await fetch('/play',{method:'POST',
   headers:{'Content-Type':'application/json'},body:JSON.stringify({restore:slot,version:state.version})})).json()
  if(data.error)throw Error(data.error)
  state=data
  seats=slot.players
  actions=slot.actions
  colors.splice(0,4,...slot.colors)
  fast=Boolean(slot.fast)
  frequencies.splice(0,11,...slot.frequencies)
  declines.clear()
  slot.declines.forEach(i=>declines.add(i))
  restoreCards(slot.history)
  resetTurn()
  lobby=paused=confirmEnd=false
  highlight=null
  zoom=1
  yaw=0
  tilt=.52
  focus.set(0,0,0)
  diceTable.reset(state.roll?[state.die1,state.die2]:null)
  $('monopolyResult').getAnimations().forEach(a=>a.cancel())
  $('notice').textContent=''
  $('controls').scrollTop=0
  settings.close()
 }catch(e){refreshSave('Load failed. '+e.message)}
 finally{
  loading=false
  if(settings.open)refreshSave($('saveInfo').textContent==='Restoring match…'?'':$('saveInfo').textContent)
 }
}
settings.oncancel=e=>{if(loading)e.preventDefault()}
settings.onclose=()=>{if(state&&!busy)render()}
$('gear').onclick=()=>{
 clearTimeout(timer)
 refreshSave()
 showDistribution()
 settings.showModal()
}
$('closeSettings').onclick=()=>{if(!loading)settings.close()}
settings.onclick=e=>{
 if(!loading&&e.target===settings)settings.close()
}

document.onkeydown=e=>{
 if(settings.open)return
 if(e.key==='Escape'&&!lobby&&!busy&&state.winner<0){if(confirmEnd)confirmEnd=false;else paused=!paused;render()}
}
request({seats})


async function landscape(scene,renderer,sun){
 const time={value:0}, centers={value:Array.from({length:19},()=>new T.Vector2())}
 renderer.shadowMap.enabled=true
 renderer.shadowMap.autoUpdate=false
 sun.castShadow=true
 sun.shadow.mapSize.set(4096,4096)
 Object.assign(sun.shadow.camera,{left:-260,right:260,top:260,bottom:-260,far:1100})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.normalBias=.105
 sun.shadow.bias=-.000055
 const textures=new T.TextureLoader()
 const pending=[]
 let loaded=0
 function loadMap(url){
  let map
  pending.push(new Promise((resolve,reject)=>{
   map=textures.load(url,()=>{
    $('panel').textContent='Loading board artwork… '+(++loaded)+' / '+pending.length
    resolve()
   },undefined,()=>reject(new Error('Could not load '+url)))
  }))
  return map
 }
 function texture(name,linear=false,repeat=false){
  const map=loadMap('./nature/'+name+'.webp')
  if(!linear)map.colorSpace=T.SRGBColorSpace
  map.flipY=repeat
  map.anisotropy=name==='waves'?4:Math.min(16,renderer.capabilities.getMaxAnisotropy())
  if(repeat)map.wrapS=map.wrapT=T.RepeatWrapping
  return map
 }
 const sea=new T.Mesh(new T.PlaneGeometry(2,2,224,224),new T.ShaderMaterial({
 uniforms:{time,centers,waves:{value:texture('waves',true,true)}},
 vertexShader:`
 varying vec3 p;
 uniform float time;
 void main(){
  vec2 q=position.xy*(580.+4200.*pow(abs(position.xy),vec2(12.)));
  p=vec3(q,-2.+.51*sin(dot(q,vec2(.09,.22))-time*1.5)+.24*sin(dot(q,vec2(-.25,.17))-time*1.7));
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`,
 fragmentShader:`
 varying vec3 p;
 uniform float time;
 uniform sampler2D waves;
 uniform vec2 centers[19];
 float hash(vec2 q){vec3 a=fract(q.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 float noise(vec2 q){
 vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 void main(){
 vec2 q=p.xy;
 float d=1000.;
 for(int i=0;i<19;i++){
 vec2 a=abs(q-centers[i]);
 d=min(d,max(a.x,dot(a,vec2(.5,.8660254)))-43.3);}
 float t=time*.65;
 float h=0.,amp=1.;
 vec2 u=q*vec2(.057,.12);
 for(int i=0;i<5;i++){
 h+=amp*noise(u+vec2(t,-.55*t));
 u=mat2(1.78,1.03,-1.03,1.78)*u;
 amp*=.51;t*=-1.24;}
 vec3 v=normalize(cameraPosition-p);
 vec2 drift=vec2(.017,.031)*time;
 vec2 ripple=texture2D(waves,q/124.-drift).rg-.5;
 ripple+=.72*(texture2D(waves,q.yx/49.+drift*.83).gr-.5);
 ripple+=.42*(texture2D(waves,q/15.-drift*1.33).rg-.5);
 vec2 swell=vec2(.09,.22)*.51*cos(dot(q,vec2(.09,.22))-time*1.5)
           +vec2(-.25,.17)*.24*cos(dot(q,vec2(-.25,.17))-time*1.7);
 vec3 n=normalize(vec3(ripple-swell,1.));
 vec3 refl=reflect(-v,n);
 float f=.025+.975*pow(1.-clamp(dot(v,n),0.,1.),5.);
 float glint=max(0.,dot(refl,normalize(vec3(-.5,.6,.84))));
 float beach=max(0.,d+6.*(h-1.)+p.z+2.);
 vec3 water=mix(vec3(.034,.46,.39),vec3(.001,.048,.102),1.-exp(-beach*.054));
 water*=.46+.45*h+.21*n.y;
 vec3 sky=mix(vec3(.46,.62,.75),vec3(.14,.35,.61),smoothstep(.0,.86,refl.z));
 vec3 c=mix(water,sky,f*.76);
 c+=vec3(1.,.9,.71)*(pow(glint,410.)*1.85+pow(glint,38.)*.11);
 float lace=noise(q*1.15+ripple*3.+time*.39);
 float wash=sin(1.08*beach+time*1.8+4.*h);
 float froth=exp(-beach*.24)*(.95+.43*wash)+.42*lace;
 c=mix(c,vec3(.82,.97,1.),smoothstep(.65,1.41,froth));
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`
 }))
 sea.frustumCulled=false
 sea.material.onBeforeCompile=shader=>muteLandscape(shader,.68,.97)
 scene.add(sea)
 const land=new T.Group()
 const terrain=[],clusters=[]
 function elevation(x,y){
  let z=0
  for(const tile of terrain){
   const dx=x-tile.x,dy=y-tile.y
   const u=dx*tile.cos+dy*tile.sin,v=dy*tile.cos-dx*tile.sin
   if(Math.abs(u)>48||Math.abs(v)>53)continue
   for(const [dx,dy] of [[0,0],[2,0],[-2,0],[0,2],[0,-2]]){
    const e=tile.edge(u+dx,v+dy)
    if(e>0)z=Math.max(z,tile.height(u+dx,v+dy,true)*T.MathUtils.smoothstep(e,0,2))
   }
  }
  return z
 }
 // Changing yaw alone must never swap a mesh under the camera.
 function detail(zoom,focus){
  for(const c of clusters){
   const near=zoom>(c.high?3.4:4)&&Math.hypot(c.x-focus.x,c.y-focus.y)<(c.high?165:145)
   if(near===c.high)continue
   c.high=near
   for(const [base,high] of c.pairs){
    base.visible=!near
    high.visible=near
   }
   renderer.shadowMap.needsUpdate=true
  }
 }
 scene.add(land)
 // The original 4x4 illustration atlas shares the same hex grid and pieces.
 const print=new T.Group()
 scene.add(print)
 print.visible=false
 const atlas=loadMap('./atlas.png')
 atlas.colorSpace=T.SRGBColorSpace
 atlas.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy())
 const ink=new T.MeshBasicMaterial({map:atlas})
 const faces=Array.from({length:6},(_,r)=>{
  const face=new T.CircleGeometry(50,6,Math.PI/2)
  const uv=face.attributes.uv
  for(let i=0;i<uv.count;i++){
   uv.setXY(i,(r%4+.005+.99*uv.getX(i))/4,1-(Math.floor(r/4)+.995-.99*uv.getY(i))/4)
  }
  return face
 })
 function setFlat(enabled){
  print.visible=enabled
  land.visible=sea.visible=!enabled
  renderer.shadowMap.needsUpdate=true
 }
 // Compress chroma around perceived brightness in display space. Leave player
 // materials and UI outside this pass so all four seat colors stay distinct.
 function muteLandscape(shader,cap=.50,gain=.76){
  shader.fragmentShader=shader.fragmentShader.replace('#include <colorspace_fragment>',`
   #include <colorspace_fragment>
   vec3 displayRGB=clamp(gl_FragColor.rgb,0.,1.);
   float hi=max(displayRGB.r,max(displayRGB.g,displayRGB.b));
   float lo=min(displayRGB.r,min(displayRGB.g,displayRGB.b));
   float gray=dot(displayRGB,vec3(.2126,.7152,.0722));
   float limit=${cap.toFixed(3)};
   float strength=min(${gain.toFixed(3)},limit*gray/max(.0001,hi-lo-limit*(hi-gray)));
   gl_FragColor.rgb=mix(vec3(gray),displayRGB,mix(strength,1.,.5));
  `)
 }
 const ground=Array.from({length:6},(_,i)=>{
  const mat=new T.MeshStandardMaterial({vertexColors:true,map:texture(i,false,true),
   normalMap:texture(i+'N',true,true),roughness:.91})
  mat.normalScale.setScalar(.88)
  mat.onBeforeCompile=shader=>{
   muteLandscape(shader)
   if(i===2){
    // Blend three projections on cliffs instead of deriving a tangent frame
    // from UVs that reverse direction on steep faces.
    shader.vertexShader='varying vec3 rockPos,rockNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     rockPos=position/19.;
     rockNormal=normal;
    `)
    shader.fragmentShader='varying vec3 rockPos,rockNormal;\n'+shader.fragmentShader
     .replace('#include <map_fragment>',`
      vec3 rn=normalize(rockNormal);
      vec3 weights=pow(abs(rn),vec3(4.));
      weights/=max(dot(weights,vec3(1.)),.0001);
      vec3 stone=texture2D(map,rockPos.yz).rgb*weights.x
                +texture2D(map,rockPos.xz).rgb*weights.y
                +texture2D(map,rockPos.xy).rgb*weights.z;
      diffuseColor.rgb*=stone;
     `)
     .replace('#include <normal_fragment_maps>',`
      vec2 nx=texture2D(normalMap,rockPos.yz).xy*2.-1.;
      vec2 ny=texture2D(normalMap,rockPos.xz).xy*2.-1.;
      vec2 nz=texture2D(normalMap,rockPos.xy).xy*2.-1.;
      vec3 slope=vec3(0.,nx)*weights.x+vec3(ny.x,0.,ny.y)*weights.y+vec3(nz,0.)*weights.z;
      normal=normalize(mat3(viewMatrix)*(rn+.48*(slope-rn*dot(rn,slope))));
     `)
    return
   }
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
    #include <map_fragment>
    vec3 fine=texture2D(map,mat2(2.9,2.1,-2.1,2.9)*vMapUv).rgb;
    diffuseColor.rgb*=clamp((fine+.09)/(sampledDiffuseColor.rgb+.09),.45,1.7)*.32+.68;
   `)
  }
  mat.customProgramCacheKey=()=>i===2?'cliff':i===0?'quarry':'soil'
  return mat
 })
 // Use elevation rather than UVs so the sediment runs across vertical faces.
 const soilShader=ground[0].onBeforeCompile
 ground[0].onBeforeCompile=s=>{
  soilShader(s)
  s.vertexShader='varying vec3 quarry;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   quarry=position;
  `)
  s.fragmentShader='varying vec3 quarry;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   float bed=quarry.z+.16*sin(quarry.x*.20)+.12*sin(quarry.y*.32);
   float clay=smoothstep(-.75,.7,sin(bed*1.51+.25*sin(bed*3.4)));
   float sandstone=smoothstep(.56,.96,sin(bed*3.68+.54*cos(bed*1.3)));
   vec3 strata=mix(vec3(.73,.55,.65),vec3(1.19,1.28,.98),clay);
   diffuseColor.rgb*=mix(strata,vec3(1.43,1.94,1.58),sandstone*.82);
  `)
 }
 // Evaluate the same rolling ground under each stalk, not just at patch centers.
 function fieldHeight(x,y,margin){
  return 2.5+T.MathUtils.clamp((margin-2)/10,0,1)*(1.6+1.2*Math.sin(x*.13)*Math.sin(y*.12))
 }
 // Clip patches and their shadows to the same hex in tile coordinates.
 function fieldShader(s){
  s.vertexShader='varying vec2 fieldXY;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vec2 p=(instanceMatrix*vec4(position,1.)).xy;
   vec2 drift=.34*vec2(sin(.43*p.y+.17*p.x),cos(.37*p.x-.14*p.y));
   fieldXY=p+drift;
   vec2 a=abs(fieldXY);
   float margin=43.30127-max(a.x,dot(a,vec2(.5,.8660254)));
   float wave=sin(.38*p.x+.24*p.y)+.55*cos(.73*p.y-.29*p.x);
   float rise=clamp((margin-2.)/10.,0.,1.)*(1.6+1.2*sin(fieldXY.x*.13)*sin(fieldXY.y*.12));
   float stature=(.96+.14*wave)*mix(.65,1.,smoothstep(.2,3.4,margin));
   drift+=position.z*vec2(.22*wave,.15*cos(.48*p.x));
   transformed.xy+=transpose(mat2(instanceMatrix))*drift/dot(instanceMatrix[0].xy,instanceMatrix[0].xy);
   transformed.z=position.z*stature+(2.5+rise-.18-instanceMatrix[3].z)/instanceMatrix[2].z;
  `)
  s.fragmentShader='varying vec2 fieldXY;\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>',`
   #include <clipping_planes_fragment>
   vec2 fieldAbs=abs(fieldXY);
   if(max(fieldAbs.x,dot(fieldAbs,vec2(.5,.8660254)))>43.30127)discard;
  `).replace('#include <color_fragment>',`
   #include <color_fragment>
   float ripe=.5+.25*sin(dot(fieldXY,vec2(.19,.32)))+.25*cos(dot(fieldXY,vec2(.43,-.17)));
   diffuseColor.rgb*=mix(vec3(.75,.94,.62),vec3(1.17,1.05,1.25),ripe);
  `)
 }
 const models=await (await fetch('./nature/models.json')).json()
 const detailResponse=await fetch('./nature/detail.json')
 if(detailResponse.ok)Object.assign(models,await detailResponse.json())
 await Promise.all(Object.entries(models).map(async ([asset,model])=>{
  const name=asset.replace(/^hd-/,'')
  const data=await (await fetch('./nature/'+asset+'.bin')).arrayBuffer()
  const geo=model.geo=new T.BufferGeometry()
  const vertices=new T.InterleavedBuffer(new Float32Array(data,0,model.count*11),11)
  for(const [attr,size,offset] of [['position',3,0],['normal',3,3],['uv',2,6],['color',3,8]])
   geo.setAttribute(attr,new T.InterleavedBufferAttribute(vertices,size,offset))
  geo.setIndex(new T.BufferAttribute(new Uint16Array(data,model.count*44),1))
  if(name==='grain'){
   // Both wheat assets start with the same 216 clusters. Keep matching
   // clusters at both distances and preserve the HD individual stalks.
   const stride=asset==='grain'?6:24
   const src=geo.index.array,kept=[]
   let seed=761
   for(let i=0;i<216;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    if(seed/4294967296>.42)kept.push(...src.subarray(i*stride,(i+1)*stride))
   }
   geo.setIndex(new T.BufferAttribute(new Uint16Array([...kept,...src.subarray(216*stride)]),1))
  }
  const leaf=['grass','grain','spruce'].includes(name)
  const mat=model.mat=new T.MeshStandardMaterial({map:texture(asset),normalMap:texture(asset+'N',true),
    vertexColors:true,roughness:.87,side:leaf?T.DoubleSide:T.FrontSide,alphaTest:leaf?.38:0})
  if(leaf){
   mat.alphaToCoverage=true
   mat.alphaTest=.29
   mat.color.multiplyScalar(name==='spruce'?3.8:name==='grass'?1.85:1.4)
   mat.emissiveMap=mat.map
   mat.emissive.setScalar(name==='spruce'?.32:.12)
  }
  mat.onBeforeCompile=s=>{
   muteLandscape(s)
   if(name==='grain')fieldShader(s)
   if(!leaf&&name!=='trunk')return
   if(leaf)s.fragmentShader=s.fragmentShader.replace('#include <alphatest_fragment>',`
    #ifdef ALPHA_TO_COVERAGE
     float spread=clamp(fwidth(diffuseColor.a)*.65,.13,.34);
     diffuseColor.a=smoothstep(.31-spread,.31+spread,diffuseColor.a);
     if(diffuseColor.a<=0.)discard;
    #else
     if(diffuseColor.a<.31)discard;
    #endif
   `)
   s.uniforms.clockTime=time
   s.vertexShader='uniform float clockTime;\n'+s.vertexShader.replace('#include <project_vertex>',`
    vec3 w=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
    float t=clockTime-w.x*.031-w.y*.013;
    float gust=smoothstep(.22,.94,sin(t*.84));
    vec3 bend=vec3(position.z*(.015+gust*(.11+.045*sin(t*4.+w.y))),0.,0.);
    transformed+=transpose(mat3(instanceMatrix))*bend/length(instanceMatrix[0].xyz);
    #include <project_vertex>
   `)
  }
  mat.customProgramCacheKey=()=>name==='grain'?'field':leaf?'foliage':name==='trunk'?'trunk':'wildlife'
 }))
 const dummy=new T.Object3D()
 let key
 function build(tiles){
  renderer.shadowMap.needsUpdate=true
  const next=JSON.stringify(tiles.map(a=>a.slice(0,3)))
  if(key===next)return
  key=next
  for(const o of land.children)if(o.isInstancedMesh){o.customDepthMaterial?.dispose();o.dispose()}else o.geometry.dispose()
  land.clear()
  print.clear()
  terrain.length=clusters.length=0
  let seed=42
  const rand=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  const ranges=[],pos=[],uv=[],rgb=[],indices=[]
  tiles.forEach(([cx,cy,r],id)=>{
   const batches={}
   const startIndex=indices.length
   cy=-cy
   // Only roll an orientation when building a new layout. Board coordinates
   // and legal move targets stay fixed throughout the match.
   const turn=Math.floor(Math.random()*6)*Math.PI/3
   const cos=Math.cos(turn),sin=Math.sin(turn)
   const unit=25*Math.sqrt(3)
   cx=Math.round(cx/unit)*unit
   cy=Math.round(cy/75)*75
   const illustration=new T.Mesh(faces[r],ink)
   illustration.position.set(cx,cy,2.5)
   print.add(illustration)
   centers.value[id].set(cx,cy)
   const edge=(x,y)=>43.3-Math.max(Math.abs(x),.5*Math.abs(x)+.8660254*Math.abs(y))
   const clamp=a=>Math.max(0,Math.min(1,a))
   function height(x,y,clearance=false){
    const e=edge(x,y),a=x+Math.sin(y*.24+id)*1.4,b=y+Math.cos(x*.35)*1.2
    if(r===3)return fieldHeight(x,y,e)
    const rough=Math.sin(x*.79+y*.42)*Math.cos(y*.81)+.45*Math.sin(x*2.1-y)
    let h=1.6+Math.sin(x*.13+id)*Math.sin(y*.12)*1.4+.24*rough
    if(r===2){
     h=Math.max(0,34-1.21*Math.hypot(a+7,b-6),25-1.08*Math.hypot(a-15,b+6),19-Math.hypot(a+17,b+14))
     const ridge=Math.abs(Math.sin(a*.31+b*.22+Math.sin(b*.27)))
     h+=Math.min(1,h*.2)*(rough*1.25+2.8-4.5*ridge)
    }
    if(r===0){
     const level=Math.min(4,Math.max(0,(Math.hypot(a,b)-6)/6))
     h=.3+3.25*(clearance?level:Math.floor(level))*clamp((b+24)/13)+rough*.42
    }
    if(r===5)h=3+2.7*Math.sin(x*.21+Math.sin(y*.13)+y*.1)
    return 2.5+clamp((e-2)/10)*Math.max(0,h)
   }
   const palette=[0xffb295,0xb8f19b,0xc8d3ef,0xffdf8c,0xcaff97,0xffdeab]
   terrain.push({x:cx,y:cy,height,edge,cos,sin})
   // Match the subdivision count on both sides of each shared edge.
   const N=72
   // Share the six radial seams so lighting is continuous across a summit.
   const spokes=Array.from({length:6},()=>[])
   const shared=new Map()
   const center=pos.length/3
   for(let side=0;side<6;side++){
    const theta=side*Math.PI/3
    let last
    for(let i=0;i<=N;i++){
     const start=pos.length/3
     for(let j=0;j<=i;j++){
      const x=50*((i-j)*Math.sin(theta)+j*Math.sin(theta+Math.PI/3))/N
      const y=50*((i-j)*Math.cos(theta)+j*Math.cos(theta+Math.PI/3))/N
      const z=height(x,y)
      const index=pos.length/3
      if(!i)shared.set(index,center)
      else if(!j||j===i){
       const spoke=spokes[(side+(j===i?1:0))%6]
       spoke[i]??=index
       shared.set(index,spoke[i])
      }
      pos.push(cx+x*cos-y*sin,cy+x*sin+y*cos,z)
      const scale=[16,18,25,15,14,20][r]
      uv.push((x+z*.37)/scale,(y+z*.49)/scale)
      const c=new T.Color(palette[r]).multiplyScalar(r===4?2.1:r===1?.92:1.48)
      if(r===3)c.multiplyScalar(.58)
      if(r===2){
       c.multiply(new T.Color(.67,.85,1.23))
       const snow=T.MathUtils.smoothstep(z+1.8*Math.sin(x*.9)+1.4*Math.cos(y),20,29)
       c.lerp(new T.Color(5.2,7.1,9),snow)
      }
      rgb.push(...c.multiplyScalar(.92+rand()*.16).toArray())
      if(j){
       indices.push(last+j-1,start+j,start+j-1)
       if(j<i)indices.push(last+j-1,last+j,start+j)
      }
     }
     last=start
    }
   }
   for(let i=startIndex;i<indices.length;i++)indices[i]=shared.get(indices[i])??indices[i]
   clusters.push({x:cx,y:cy,turn,batches,pairs:[],high:false})
   ranges.push([startIndex,indices.length-startIndex,r])
   function put(type,color,x,y,z,w,d,h,angle=0){
    dummy.position.set(cx+x*cos-y*sin,cy+x*sin+y*cos,z)
    dummy.rotation.set(0,0,angle+turn)
    dummy.scale.set(w,d,h)
    dummy.updateMatrix()
    ;(batches[type]??=[]).push([dummy.matrix.clone(),new T.Color(color).multiplyScalar(.84+.28*rand())])
   }
   if(r===3){
    // 6,495 square units / 8.1² gives ~99 patches after clipping, down from 131.
    const spacing=8.1
    batches.grain=[]
    for(let row=-6;row<=6;row++)for(let col=-6;col<=6;col++){
     const x=(col+(row&1)*.5)*spacing
     const y=row*spacing
     if(edge(x,y)<-6)continue
     dummy.position.set(x,y,height(x,y))
     dummy.rotation.set(0,0,Math.floor(rand()*2)*Math.PI)
     dummy.scale.set(2.04,2.04,4.25)
     dummy.updateMatrix()
     batches.grain.push([dummy.matrix.clone(),new T.Color(0xffda89)])
    }
   }
   for(let i=0;i<[115,110,100,0,620,28][r];i++){
    const x=rand()*86-43,y=rand()*100-50
    if(edge(x,y)<5||Math.hypot(x-21*cos,y+21*sin)<6)continue
    const z=height(x,y),s=rand(),a=rand()*6.28
    if(r===1){
     if(i%3===0)put('grass',0xbdce9b,x+2,y,z-.35,4,4,2.6,a)
     const h=.45+s*.72
     for(const k of ['spruce','trunk'])put(k,0xffffff,x,y,z-.55,h,h,h,a)
    }else if(r===4){
     const w=3.1+s*1.8
     put('grass',0xf6ffcf,x,y,z-.25,w,w,1.5+s,a)
    }else{
     const w=2+s**3*10
     const slope=Math.hypot(height(x+1,y)-height(x-1,y),height(x,y+1)-height(x,y-1))*.5
     if(slope>1.15||z>19)continue
     put('rock',r===2?0xccccdc:r===0?0xe08552:0xe5b577,x,y,z-w*(.09+.08*slope),w,w,w,a)
    }
   }
   if(r===4)for(let i=0;i<9;i++){
    const a=i*.698+id,radius=16+rand()*13,x=Math.cos(a)*radius,y=Math.sin(a)*radius
    const size=4.4+rand()
    put('sheep',0xffffff,x,y,height(x,y)-.12,size,size,size,rand()*6.28)
   }
  })
  const geo=new T.BufferGeometry()
  for(const [name,data,size] of [['position',pos,3],['uv',uv,2],['color',rgb,3]])geo.setAttribute(name,new T.Float32BufferAttribute(data,size))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  for(const range of ranges)geo.addGroup(...range)
  land.add(new T.Mesh(geo,ground))
  function instances({geo,mat},list,field){
   const obj=new T.InstancedMesh(geo,mat,list.length)
   if(mat.alphaTest)obj.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:mat.map,alphaTest:mat.alphaTest,side:T.DoubleSide})
   if(field){
    obj.position.set(field.x,field.y,0)
    obj.rotation.z=field.turn
    obj.customDepthMaterial.onBeforeCompile=fieldShader
   }
   list.forEach(([m,c],i)=>{obj.setMatrixAt(i,m);obj.setColorAt(i,c)})
   obj.computeBoundingSphere()
   obj.boundingSphere.radius+=6
   land.add(obj)
   return obj
  }
  for(const cluster of clusters){
   for(const [type,list] of Object.entries(cluster.batches)){
    const field=type==='grain'?cluster:null
    const base=instances(models[type],list,field)
    if(models['hd-'+type]){
     const high=instances(models['hd-'+type],list,field)
     high.visible=false
     cluster.pairs.push([base,high])
    }
   }
   delete cluster.batches
  }
  detail(zoom,focus)
  for(const o of land.children)o.castShadow=o.receiveShadow=true
 }
 // Avoid rendering empty black texture slots during a cold Pages load.
 try{
  await Promise.all(pending)
 }catch(error){
  $('panel').textContent=error.message+'. Reload to retry.'
  throw error
 }
 return {build,time,elevation,detail,setFlat}
}
