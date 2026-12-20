// One worker per table. The CPU backend also works without WebGPU or cross-origin isolation.
import * as ort from './ort.wasm.min.mjs'
ort.env.wasm.numThreads=1
ort.env.wasm.wasmPaths=new URL('./',import.meta.url).href
const sessions=new Map()
async function load(kind){
 if(!sessions.has(kind)){
  const res=await fetch(new URL('./models/'+kind+'.onnx'+location.search,import.meta.url))
  if(!res.ok)throw Error('Model download failed ('+res.status+')')
  const session=await ort.InferenceSession.create(await res.arrayBuffer(),{executionProviders:['wasm']})
  sessions.set(kind,session)
 }
 return sessions.get(kind)
}
self.onmessage=async({data:{kind,obs}})=>{
 try{
  const net=await load(kind)
  // Independent exponential samples for every categorical head, as in PyTorch pick().
  const noise=Float32Array.from({length:1024},()=>-Math.log(1-Math.random())||1e-12)
  const result=await net.run({obs:new ort.Tensor('float32',obs,[1,obs.length]),noise:new ort.Tensor('float32',noise,[1024])})
  self.postMessage({action:Array.from(result.action.data)})
 }catch(error){self.postMessage({error:String(error)})}
}
