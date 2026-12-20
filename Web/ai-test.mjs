// node Web/ai-test.mjs <published URL> — use a fresh isolated browser context.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({reducedMotion:'reduce'})
 page.setDefaultTimeout(240000)
 page.on('pageerror',console.error)
 page.on('console',msg=>{if(msg.type()!=='warning')console.log(msg.text().slice(0,300))})
 page.on('response',r=>{if(r.url().includes('.onnx')||r.status()>=400)console.log(r.status(),r.url())})
 await page.goto(process.argv[2])
 await page.waitForSelector('[data-seat]')
 assert.deepEqual(await page.locator('select[data-seat="0"] option').allTextContents(),['Human','AI - Heuristic','AI - Neural 13M (Harbor v2)','AI - Neural 30M (Meridian)'])
 assert.equal(await page.getByRole('button',{name:'Player 1 Blue'}).getAttribute('aria-pressed'),'true')
 assert.equal(await page.locator('#viewMode [aria-pressed=true]').innerText(),'2D')
 for(const i of [0,1,2])await page.locator('select').nth(i).selectOption(['5','1','4'][i])
 await page.click('[data-cmd=speed]')
 await page.click('[data-cmd=start]')
 await page.waitForFunction(()=>document.querySelector('#notice button')||document.querySelectorAll('.score strong').length===3&&[...document.querySelectorAll('.score strong')].every(e=>parseInt(e.textContent)>=1))
 assert.equal(await page.locator('#notice button').count(),0,await page.locator('#notice').innerText())
 await page.waitForSelector('#panel:not([inert])')
 await page.getByText('Pause',{exact:true}).click()
 await page.getByText('Resume',{exact:true}).waitFor()
 console.log('Meridian, Harbor v2 and heuristic AI placed settlements')
 // Run the exact same engine and worker without timers or rendering.
 const result=await page.evaluate(async()=>{
  const url=performance.getEntriesByType('resource').find(e=>e.name.includes('/offline.js')).name
  const {play}=await import(url)
  let s=await play({seats:[5,1,4,1]})
  const decisions=[0,0,0,0]
  for(let i=0;i<2000&&s.winner<0;i++){
   decisions[s.actor]++
   try{s=await play({})}catch(e){throw Error('Move '+i+', seat '+s.actor+', '+s.event+' '+e.message)}
   if(i%100===0)console.log(i,s.event)
  }
  return {winner:s.winner,decisions}
 })
 console.log(result)
 assert(result.winner>=0&&result.decisions.every(n=>n>0))
}finally{await browser.close()}
