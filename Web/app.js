import * as T from './three.module.js'
const $ = id=>document.getElementById(id)
const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),alpha:true,antialias:true})
const scene=new T.Scene(), camera=new T.OrthographicCamera(-265,265,265,-265,1,1200)
camera.position.set(0,-180,900)
camera.lookAt(0,0,0)
camera.updateMatrixWorld()
const sun=new T.DirectionalLight(0xffeed4,2)
sun.position.set(-300,300,500)
scene.add(sun,new T.AmbientLight(0xffffff,1.6))
const group=new T.Group()
scene.add(group)
const atlas=await new T.TextureLoader().loadAsync('./atlas.png')
atlas.colorSpace=T.SRGBColorSpace
const colors=['#f65d43','#53afff','#ffca3e','#e9e8dc']
const resources=['Brick','Lumber','Ore','Grain','Wool']
const cards=['Knight','Road Building','Year of Plenty','Monopoly','Victory Point']
const offline=document.documentElement.hasAttribute('data-wasm') ? (await import('./offline.js')).play : null
const types= ['Human','Heuristic','Neural · 1M','Neural · 10M','Harbor']
if(offline)types.length=2
const paths=['Settlement','Road','City','Bank','End turn','Roll dice','Buy development','Play','Discard','Move robber','Steal','Take','Offer','Accept','Pass','Deal','Cancel']
const hex=new T.CylinderGeometry(49.6,50,5,6).rotateX(Math.PI/2)
const block=new T.BoxGeometry()
const roofs=new T.ConeGeometry(10,9,4).rotateY(Math.PI/4).rotateX(Math.PI/2)
const pawn=new T.SphereGeometry(1,20,12)
const faces=Array.from({length:6},(_,i)=>{
 const geo=new T.CircleGeometry(48,6,Math.PI/2)
 const uv=geo.attributes.uv
 for(let j=0;j<uv.count;j++)uv.setXY(j,(i%4+uv.getX(j))/4,1-(Math.floor(i/4)+1-uv.getY(j))/4)
 return geo
})
const materials=new Map()
function mesh(shape,color,x,y,z,w=1,d=1,h=1){
 if(!materials.has(color))materials.set(color,color==='atlas'?new T.MeshBasicMaterial({map:atlas}):new T.MeshStandardMaterial({color}))
 const obj=new T.Mesh(shape,materials.get(color))
 obj.position.set(x,-y,z)
 obj.scale.set(w,d,h)
 group.add(obj)
 return obj
}
function label([x,y],css,text,z=6){
 const v=new T.Vector3(x,-y,z).project(camera)
 const e=document.createElement(css==='hit'?'button':'span')
 e.className=css
 e.style.left=(1+v.x)*50+'%'
 e.style.top=(1-v.y)*50+'%'
 e.textContent=text
 $('labels').append(e)
 return e
}
function draw(active){
 group.clear()
 $('labels').replaceChildren()
 const {sites,edges,tiles,ports,robber}=state
 const mid=([a,b])=>[0,1].map(i=>(sites[a][i]+sites[b][i])/2)
 tiles.forEach(([x,y,r,n],i)=>{
  mesh(hex,0xeab970,x,y,0)
  mesh(faces[r],'atlas',x,y,2.6)
  if(n){
   const token=label([x,y],'token',n)
   token.dataset.pips='•'.repeat(6-Math.abs(7-n))
   if(n===6||n===8)token.style.color='#c12d19'
   token.title=resources[r]
  }
  if(i===robber){
   const px=x+(n?21:0)
   mesh(pawn,0x251f25,px,y,12,8,8,13)
   mesh(pawn,0x352e36,px,y,26,6,6,6)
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
 for(const edge of edges){
  const [a,b,p]=edge
  if(p<0)continue
  mesh(block,colors[p],...mid(edge),6,39,7,6).rotation.z=Math.atan2(sites[a][1]-sites[b][1],sites[b][0]-sites[a][0])
 }
 for(const [x,y,p,l] of sites)if(p>=0){
  mesh(block,colors[p],x,y,9,l===2?22:14,14,12)
  mesh(roofs,colors[p],x,y,19)
  if(l===2)mesh(block,colors[p],x+7,y,18,9,13,13)
 }
 if(active)state.moves.forEach(([k,i],index)=>{
  if(![0,1,2,9].includes(k))return
  const pos=k===1?mid(edges[i]):k===9?tiles[i]:sites[i]
  const e=label(pos,'hit','')
  e.title=paths[k]+' '+(i+1)
  e.onclick=()=>request({index})
 })
 renderer.render(scene,camera)
}
new ResizeObserver(()=>{
 const width=$('board').clientWidth
 renderer.setSize(width* Math.min(devicePixelRatio,2),width*Math.min(devicePixelRatio,2),false)
 renderer.render(scene,camera)
}).observe($('board'))

let state, seats=[0,1,1], lobby=true, paused=false, busy=false, timer
const panel=$('panel')
const player=i=>`<i style="background:${colors[i]}"></i> P${i+1}`
const btn=(text,cmd,primary=false)=>`<button data-cmd="${cmd}" class="${primary?'primary':''}">${text}</button>`
const goods=(a,names=resources)=>a.map((n,i)=>n?n+' '+names[i]:'').filter(Boolean).join(' · ')||'None'
function hand(p){
 const faces=[...p.stock,...p.dev].map((n,i)=>{
  if(!n)return ''
  const name=[...resources,...cards][i]
  const playable=state.moves.findIndex(([k,x])=>k===7&&x===i-5)
  const command=playable<0?'disabled':`data-cmd="${playable}"`
  return `<button class="card" ${command} title="${name} × ${n}" style="background-position:${i%5*25}% ${i<5?0:100}%"><span>×${n}</span></button>`
 }).join('')
 return faces?`<div class="row">${faces}</div>${goods(p.stock)}<br>${goods(p.dev,cards)}`:'<p>No cards yet</p>'
}
async function request(payload){
 if(busy)return
 busy=true
 panel.inert=true
 clearTimeout(timer)
 $('notice').textContent='Thinking…'
 try{
  const response=offline?null:await fetch('/play',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,version:state?.version})})
  const data=offline?offline(payload):await response.json()
  if(data.error)throw Error(data.error)
  state=data
  $('notice').textContent=''
  render()
 }catch(error){
  $('notice').textContent=error.message
 }finally{busy=false;panel.inert=false}
}
function render(){
 clearTimeout(timer)
 const {actor,players,moves,winner,roll}=state
 const human=!seats[actor]
 const live=!lobby&&!paused&&winner<0
 draw(live&&human)
 $('round').textContent=lobby?'Local table':`Round ${state.round}  ·  Dice ${roll||'–'}`
 $('hint').textContent=lobby?'Choose your seats':paused?'Paused':winner>=0?'Match complete':`Player ${actor+1} · ${human?'Your move':types[seats[actor]]}`
 if(lobby){
  panel.innerHTML=`<small>Local game</small><h1>Set the table</h1><p>Play together on one screen or watch the AI compete.</p>
  <div class="row">${[2,3,4].map(n=>btn(n+' seats','n'+n,n===seats.length)).join('')}</div><hr>
  ${seats.map((id,i)=>`<div class="row">${player(i)} <select aria-label="Player ${i+1}" data-seat="${i}">${types.map((name,j)=>`<option value="${j}" ${id===j?'selected':''}>${name}</option>`).join('')}</select></div>`).join('')}
  <hr><div class="row">${btn('Shuffle map','shuffle')}${btn('Start game','start',true)}</div>
  <p>Highest opening roll goes first. Place a settlement and a road, then repeat in reverse order.</p>`
  return
 }
 const p=players[actor]
 let html=`<small>${winner>=0?'Final score':paused?'Paused':'At the table'}</small>
 <h2>${winner>=0?'Player '+(winner+1)+' wins':player(actor)+' · '+types[seats[actor]]}</h2>
 ${players.map((q,i)=>`<div class="row">${player(i)} <span style="flex:1">${q.road} road ${state.longest===i?'★':''} · ${q.army} knights ${state.army===i?'★':''}</span><strong>${q.points-(winner>=0||i===actor?q.dev[4]:0)} VP</strong></div>`).join('')}
 <hr><p>${state.event}</p>`
 if(live&&human){
  html+=`<small>Your hand</small><div>${hand(p)}</div>`
  if(state.poll)html+=`<p>P${state.current+1} offers ${goods(state.give)} for ${goods(state.take)}.</p>`
  if(state.owed)html+=`Discard ${state.owed}`
  const mapKinds=[...new Set(moves.map(m=>m[0]).filter(k=>[0,1,2,9].includes(k)))]
  if(mapKinds.length)html+='<h2>'+mapKinds.map(k=>paths[k]).join(' / ')+'</h2>Select a highlighted spot on the island.'
  let actions='',bank=''
  moves.forEach(([k,x,y],index)=>{
   if(mapKinds.includes(k))return
   if(k===3){
    bank+=btn(state.rates[x]+' '+resources[x]+' → '+resources[y],index)
    return
   }
   const target=x<0?'':k===7?cards[x]:[10,15].includes(k)?'P'+(x+1):resources[x]
   actions+=btn(paths[k]+' '+target,index,[4,5].includes(k))
  })
  html+=`<div class="row">${actions}</div>`
  if(bank)html+=`<details><summary>Bank exchange</summary><div class="row">${bank}</div></details>`
  if(state.canAsk)html+=`<details><summary>Trade with players</summary><p>Enter negative numbers to give and positive numbers to receive.</p>
  ${resources.map((r,i)=>`<label class="row"><input type="number" value="0" min="-${p.stock[i]}" max="19">${r}</label>`).join('')}
  ${btn('Ask table','offer')}</details>`
  html+=`<details><summary>Costs and supply</summary><p>Road · brick, lumber<br>Settlement · brick, lumber, grain, wool<br>City · 3 ore, 2 grain<br>Development · ore, grain, wool</p>Bank · ${goods(state.bank)}<p>${state.deck} cards left</p></details>`
 }else if(live){
  html+='<p>Choosing a move…</p>'
  timer=setTimeout(()=>request({}),400)
 }
 panel.innerHTML=html+'<hr><div class="row">'+(winner<0?btn(paused?'Resume':'Pause','pause'):'')+(!live?btn('New game','new'):'')+'</div>'
}
panel.onchange=e=>{
 if(e.target.matches('select')){
  seats[+e.target.dataset.seat]=+e.target.value
  request({seats})
 }
}
panel.onclick=e=>{
 const cmd=e.target.dataset.cmd
 if(cmd===undefined||busy)return
 if(/^n\d$/.test(cmd)){
  seats=Array.from({length:+cmd[1]},(_,i)=>seats[i]??1)
  request({seats})
 }else if(cmd==='shuffle'||cmd==='new'){
  paused=false;lobby=true;request({seats})
 }else if(cmd==='start'){
  lobby=false;render()
 }else if(cmd==='pause'){
  paused=!paused;render()
 }else if(cmd==='offer'){
  request({offer:Array.from(panel.querySelectorAll('input'),e=>Number(e.value))})
 }else request({index:+cmd})
}
document.onkeydown=e=>{
 if(e.key==='Escape'&&!lobby&&!busy&&state.winner<0){paused=!paused;render()}
}
request({seats})

