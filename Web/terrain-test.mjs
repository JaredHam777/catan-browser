// Run with node Web/terrain-test.mjs. No match server or network needed.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'

const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({hasTouch:true,viewport:{width:985,height:640}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 const source=await readFile(new URL('app.js',import.meta.url),'utf8')
 const fixture=source.replace(/\nrequest\(\{seats\}\)/,'').replace('Math.floor(Math.random()*6)','0')+`
  state={tiles:[[0,0,2,6],[86.60254,0,4,8],[43.30127,75,3,4]],sites:[[-43.30127,-25],[-43.30127,25]],edges:[],ports:[[0,1,3]],robber:-1}
  draw(false)
  renderer.setAnimationLoop(null)
  window.captureOre=()=>{
   if(!hex.parameters.openEnded)throw Error('A tile cap overlaps the terrain at z=2.5')
   const out=document.createElement('canvas')
   out.width=out.height=480
   const ctx=out.getContext('2d',{willReadFrequently:true})
   const c=renderer.domElement
   zoom=5
   tilt=.4
   let last,largest=0
   for(let i=0;i<6;i++){
    yaw=i*.0001
    update()
    renderer.render(scene,camera)
    ctx.drawImage(c,(c.width-c.height*.75)/2,c.height*.125,c.height*.75,c.height*.75,0,0,480,480)
    const frame=ctx.getImageData(0,0,480,480).data
    let changes=0
    if(last)for(let j=0;j<frame.length;j+=4){
     if(Math.max(...[0,1,2].map(k=>Math.abs(frame[j+k]-last[j+k])))>75)changes++
    }
    last=frame
    largest=Math.max(largest,changes)
   }
   return largest
  }`
 const files={'/luck.js':'luck.js','/':'index.html','/three.module.js':'node_modules/three/build/three.module.js',
  '/three.core.js':'node_modules/three/build/three.core.js','/cannon-es.js':'node_modules/cannon-es/dist/cannon-es.js',
  '/atlas.png':'../Content/Atlas.png','/hand.png':'../Content/Hand.png','/dice.js':'dice.js','/turn.js':'turn.js','/tabletop.js':'tabletop.js'}
 for(const name of ['hut','road','tower','tray','robber'])files['/pieces/'+name+'.mesh']='../Content/Models/'+name+'.mesh'
 for(const name of ['build','click','deal','dice','harvest','turn','warning','win','timber','paving','masonry','departure'])
  files['/audio/'+name+'.wav']='../Content/Audio/'+name+'.wav'
 await page.route('**/*',route=>{
  const path=new URL(route.request().url()).pathname
  if(path==='/app.js')return route.fulfill({body:fixture,contentType:'text/javascript'})
  const file=files[path]??(path.startsWith('/nature/')?path.slice(1):null)
  if(!file)return route.abort()
  return route.fulfill({path:fileURLToPath(new URL(file,import.meta.url))})
 })
 await page.goto('http://localhost/')
 await page.waitForFunction(()=>window.captureOre!==undefined)
 await page.waitForLoadState('networkidle')
 assert.equal(await page.locator('.port').innerText(),'Grain 2:1')
 const mode=page.getByRole('group',{name:'Board view'})
 const flat=mode.getByRole('button',{name:'2D'})
 const relief=mode.getByRole('button',{name:'3D'})
 const anchors=()=>page.locator('#labels .token').evaluateAll(items=>items.map(e=>e.style.cssText))
 await flat.click()
 const home=await anchors()
 assert.equal(home.length,3)
 await page.mouse.move(300,300)
 await page.mouse.wheel(0,-300)
 await page.waitForFunction(initial=>document.querySelector('.token').style.cssText!==initial,home[0])
 const zoomed=await anchors()
 await page.mouse.move(300,300)
 await page.mouse.down({button:'right'})
 await page.mouse.move(400,330)
 await page.mouse.up({button:'right'})
 const rotated=await anchors()
 assert.notDeepEqual(rotated,zoomed)
 assert.equal(await flat.getAttribute('aria-pressed'),'true')
 await relief.click()
 assert.equal(await relief.getAttribute('aria-pressed'),'true')
 assert.deepEqual(await anchors(),rotated)
 await page.locator('#board').dblclick({position:{x:100,y:100}})
 const largest=await page.evaluate(()=>window.captureOre())
 await page.locator('#resetView').click()
 const session=await page.context().newCDPSession(page)
 const touch=(type,...points)=>session.send('Input.dispatchTouchEvent',{
  type:'touch'+type,touchPoints:points.map(([x,y,id],index)=>({x,y,id:id??index}))
 })
 for(const [width,height] of [[390,844],[844,390]]){
  const previous=await anchors()
  await page.setViewportSize({width,height})
  await page.waitForFunction(old=>document.querySelector('.token').style.cssText!==old,previous[0])
  const initial=await anchors()
  await page.evaluate(()=>{
   const hit=document.createElement('button')
   hit.className='hit'
   hit.style.cssText='position:absolute;left:80px;top:130px;width:40px;height:40px'
   hit.onclick=()=>window.taps++
   window.taps=0
   document.querySelector('#board').append(hit)
  })
  const hit=await page.locator('.hit').boundingBox()
  const x=hit.x+hit.width/2,y=hit.y+hit.height/2
  await page.touchscreen.tap(x,y)
  await touch('Start',[x,y])
  await touch('Move',[x+80,y+25])
  await touch('End')
  assert.equal(await page.evaluate(()=>window.taps),1)
  const turned=await anchors()
  assert.notDeepEqual(turned,initial)
  await touch('Start',[140,180],[240,180])
  await touch('Move',[90,180],[290,180])
  const pinched=await anchors()
  assert.notDeepEqual(pinched,turned)
  await touch('End',[290,180,1])
  await touch('Move',[130,180])
  await touch('End')
  assert.notDeepEqual(await anchors(),pinched)
  await page.locator('#resetView').tap()
  assert.deepEqual(await anchors(),initial)
  await page.locator('.hit').evaluate(e=>e.remove())
 }
 assert.deepEqual(errors,[])
 // Allow sparse silhouette changes, but reject bands of alternating fragments.
 assert.ok(largest<240,`Ore flicker: ${largest} abrupt changes in one step`)
 console.log('Largest abrupt pixel count per step:',largest)
}finally{await browser.close()}
