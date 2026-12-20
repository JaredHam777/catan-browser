import createGame from './engine.js'
let engine=await createGame()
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
 if(kind!==4&&kind!==5)throw Error('Unsupported AI model.')
 if(!loaded.has(kind))progress(kind===5?'Loading AI - Neural 30M (Meridian)...':'Loading AI - Neural 13M (Harbor v2)…')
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
// Record the policy outputs, since rerunning a sampled model can change the match.
function apply(target,move){
 if(Number.isInteger(move)&&move>=-1&&move<100000)return target._act(move)
 if(Array.isArray(move)&&move.length===7&&move.every(v=>Number.isInteger(v)&&Math.abs(v)<=1000))
  return target._decide(...move)
 return false
}
function snapshot(target){
 return JSON.parse(target.UTF8ToString(target._snapshot()))
}
export async function play(req,progress=()=>{}){
 let command
 if(req.restore){
  const {seed,players,actions,expected}=req.restore
  // Keep the current engine intact until the saved position has been verified.
  const next=await createGame()
  next._start(players.length,seed)
  for(const move of actions)if(!apply(next,move))throw Error('Saved move rejected.')
  if(JSON.stringify(snapshot(next))!==expected)throw Error('Saved game is incompatible with this version.')
  engine=next
  mapSeed=seed
  seats=players.slice()
 }else if(req.seats){
  seats=req.seats.slice()
  if(!req.keepMap||mapSeed===undefined)mapSeed=crypto.getRandomValues(new Uint32Array(1))[0]
  engine._start(seats.length,mapSeed)
 }else{
  const kind=seats[state.actor]
  if(req.offer){
   if(req.offer.length!==5||!req.offer.every(n=>Number.isInteger(n)&&Math.abs(n)<=19))
    throw Error('Check trade quantities and available resources.')
   command=[8,-1,...req.offer]
  }else command=kind>=2?await policy(kind,progress):kind?-1:req.index
  if(!apply(engine,command))throw Error(req.offer?'Check trade quantities and available resources.':'Move rejected by game rules.')
 }
 if(worker&&[...loaded].some(kind=>!seats.includes(kind))){
  worker.terminate()
  worker=null
  loaded.clear()
 }
 state=snapshot(engine)
 return {...state,seats,seed:mapSeed,command}
}
