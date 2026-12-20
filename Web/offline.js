import createGame from './engine.js'
const engine=await createGame()
let seats, state
export function play(req){
 if(req.seats){
  seats=req.seats.slice()
  engine._start(seats.length,crypto.getRandomValues(new Uint32Array(1))[0])
 }else if(req.offer){
  if(!req.offer.every(n=>Number.isInteger(n)&&Math.abs(n)<=19)||!engine._propose(...req.offer))
   throw Error('Check trade quantities and available resources.')
 }else if(!engine._act(seats[state.actor]?-1:req.index)){
  throw Error('Move rejected.')
 }
 state=JSON.parse(engine.UTF8ToString(engine._snapshot()))
 return {...state,seats}
}
