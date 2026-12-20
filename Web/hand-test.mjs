// Exercise the actual hand module in Chrome, independent of a game's dice rolls.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
const browser=await chromium.launch({channel:'chrome'})
try{
 const p=await browser.newPage({viewport:{width:1180,height:740}})
 await p.route('**/*',route=>{
  const path=new URL(route.request().url()).pathname
  const file={'/':'index.html','/turn.js':'turn.js','/hand.png':'../Content/Hand.png'}[path]
  if(path==='/app.js')return route.fulfill({body:'',contentType:'text/javascript'})
  if(!file)return route.abort()
  return route.fulfill({path:fileURLToPath(new URL(file,import.meta.url))})
 })
 await p.goto('http://localhost/')
 await p.evaluate(async()=>{
  const {hand,feedback}=await import('./turn.js')
  const game=(stock,dev)=>({actor:0,current:0,winner:-1,sites:[],edges:[],tiles:[],bank:[19],moves:[[8,0],[7,0]],players:[{stock,dev,fresh:[1,0,0,0,0]}]})
  const send=({index})=>window.selection=index
  const a=game([3,1,0,0,0],[2,0,0,0,0])
  hand(a,0,send)
  window.original=[...document.querySelectorAll('[data-face="0"]')]
  window.transition=async()=>{
   const b=game([2,1,2,0,0],[2,0,0,0,0])
   await feedback(a,b,()=>[150,150],[],false)
   hand(b,0,send)
  }
  window.large=()=>hand({...a,actor:1,players:[...a.players,{...a.players[0],stock:[9,4,3,1,2],dev:[3,2,1,1,1]}]},1,send)
 })
 assert.equal(await p.locator('#hand button').count(),6)
 assert.equal(await p.locator('#panel .playingCard').count(),0)
 assert.equal(await p.locator('[data-face="5"][aria-disabled=false]').count(),1)
 await p.evaluate(()=>original[1].click())
 assert.equal(await p.evaluate(()=>selection),0)
 await p.evaluate(()=>{window.done=transition()})
 assert(await p.evaluate(()=>original[1].classList.contains('moving')&&original[0].getAnimations().length>0))
 await p.evaluate(()=>window.done)
 assert.deepEqual(await p.evaluate(()=>original.map(el=>el.isConnected)),[true,false,true])
 assert.equal(await p.locator('#hand button').count(),7)
 assert.equal(await p.locator('#hand .moving').count(),0)
 await p.evaluate(()=>large())
 for(const [width,height] of [[1180,740],[390,844],[844,390]]){
  await p.setViewportSize({width,height})
  await p.waitForTimeout(200)
  const metrics=await p.evaluate(()=>{
   const rect=document.querySelector('main').getBoundingClientRect()
   const cards=[...document.querySelectorAll('#hand button')].map(b=>b.getBoundingClientRect())
   return [cards.length,cards.every(r=>r.left>=rect.left&&r.right<=rect.right&&r.bottom<=rect.bottom),cards[1].x-cards[0].x<cards[9].x-cards[8].x]
  })
  assert.deepEqual(metrics,[27,true,true])
 }
 console.log('Hand passed duplicate selection, reflow, play eligibility and large hand resizing.')
 const setup=await p.evaluate(async()=>{
  const {hand,homes,feedback}=await import('./turn.js')
  const point=()=>[110,80]
  const game=(seat,n)=>({actor:seat,current:seat,winner:-1,sites:[],edges:[],tiles:[],bank:[19],moves:[[7,0]],
   players:[0,1].map(i=>({stock:[3,0,0,0,0],dev:[i===seat?n:1,0,0,0,0]}))})
  function render(s){
   hand(s,-1,()=>{})
   hand(s,0,()=>{})
   homes(s,['red','blue'],false,point,[])
  }
  window.playCard=seat=>{
   const a=game(seat,1),b=game(seat,0)
   render(a)
   window.done=feedback(a,b,point,[],true).then(()=>render(b))
  }
  render(game(1,1))
  return document.querySelectorAll('.home .back').length
 })
 assert.equal(setup,4)
 assert.equal(await p.locator('.home [data-face]').count(),0)
 for(const seat of [1,0]){
  await p.evaluate(i=>playCard(i),seat)
  await p.waitForSelector('#reveal')
  assert.match(await p.locator('#reveal').innerText(),/Knight/)
  await p.evaluate(()=>window.done)
  assert.equal(await p.locator('.home').nth(seat).locator('.history [data-face="5"]').count(),1)
 }
 console.log('Private hands and public development plays passed for both seats.')
 for(const n of [0,1,4]){
  const result=await p.evaluate(async n=>{
   const {hand,homes,feedback}=await import('./turn.js')
   const game=(taken)=>({actor:0,current:0,winner:-1,choose:taken?0:-1,sites:[],edges:[],tiles:[],bank:[19],moves:[],
    players:[taken?n:0,taken?0:n].map(ore=>({stock:[1,0,ore,0,0],dev:[0,0,0,0,0]}))})
   const a=game(false),b=game(true)
   hand(a,0,()=>{})
   homes(a,['red','blue'],false,()=>[160,130],[])
   await feedback(a,b,()=>[160,130],[],true)
   hand(b,0,()=>{})
   return document.querySelectorAll('#hand [data-face="2"]').length
  },n)
  assert.equal(result,n)
 }
 console.log('Monopoly hand counts passed for zero, one and four Ore.')
}finally{await browser.close()}
