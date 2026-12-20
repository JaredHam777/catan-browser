import createGame from './engine.js'
const engine=await createGame()
let seats,state,worker,mapSeed
const loaded=new Set()

// Expand the packed training observation exactly as Training/gpu.py unpack does.
function features(){
 const ptr=engine._observation()
 const memory=engine.HEAPU8.buffer
 const obs=new Float32Array(4486)
 obs.set(new Float32Array(memory,ptr,1847))
 obs.set(new Int8Array(memory,ptr+1847*4,2368),1847)
 obs.set(new Int32Array(memory,ptr+2439*4,271),4215)
 return obs
}
async function policy(kind,progress){
 if(!loaded.has(kind))progress('Loading '+['','','1M','10M','Harbor'][kind]+' AI…')
 const obs=features()
 if(!worker){
  const url=new URL('./policy.js',import.meta.url)
  url.search=new URL(import.meta.url).search
  worker=new Worker(url,{type:'module'})
 }
 // The game awaits a single decision before advancing the table.
 try{
  const action=await new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>reject(Error('Model timed out')),120000)
   worker.onmessage=({data})=>{
    clearTimeout(timeout)
    if(data.error)reject(Error(data.error))
    else resolve(data.action)
   }
   worker.onerror=e=>{clearTimeout(timeout);reject(Error(e.message||'AI worker failed'))}
   worker.postMessage({kind,obs},[obs.buffer])
  })
  loaded.add(kind)
  return action
 }catch(error){
  worker.terminate()
  worker=null
  loaded.clear()
  throw error
 }
}
export async function play(req,progress=()=>{}){
 if(req.seats){
  seats=req.seats.slice()
  if(worker&&[...loaded].some(kind=>!seats.includes(kind))){
   worker.terminate()
   worker=null
   loaded.clear()
  }
  if(!req.keepMap||mapSeed===undefined)mapSeed=crypto.getRandomValues(new Uint32Array(1))[0]
  engine._start(seats.length,mapSeed)
 }else if(req.offer){
  if(!req.offer.every(n=>Number.isInteger(n)&&Math.abs(n)<=19)||!engine._propose(...req.offer))
   throw Error('Check trade quantities and available resources.')
 }else{
  const kind=seats[state.actor]
  const ok=kind>=2?engine._decide(...await policy(kind,progress)):engine._act(kind?-1:req.index)
  if(!ok)throw Error('Move rejected by game rules.')
 }
 state=JSON.parse(engine.UTF8ToString(engine._snapshot()))
 return {...state,seats}
}
