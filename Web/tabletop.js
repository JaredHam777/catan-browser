import * as T from './three.module.js'

// Source meshes store one colored triangle per line. Magenta denotes the player's paint.
async function read(name){
 const response=await fetch('./pieces/'+name+'.mesh')
 if(!response.ok)throw Error('Missing '+name+' model')
 return (await response.text()).trim().split(/\r?\n/).map(row=>row.trim().split(/\s+/).map(Number))
}
export async function tabletop(){
 const model=await architecture()
 const names=['hut','road','tower','tray','robber']
 const files=Object.fromEntries(await Promise.all(names.map(async n=>[n,await read(n)])))
 const cache=new Map()
 const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.58,side:T.DoubleSide})
 function piece(parent,name,tint,x,y,z,angle=0){
  const key=name+tint
  if(!cache.has(key)){
   const g=new T.BufferGeometry(),vertices=[],rgb=[]
   for(const [r,b,c,...coords] of files[name]){
    const color=new T.Color(r===255&&b===0&&c===255?tint:(r<<16)|(b<<8)|c)
    vertices.push(...coords)
    for(let i=0;i<3;i++)rgb.push(color.r,color.g,color.b)
   }
   g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
   g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
   g.computeVertexNormals()
   cache.set(key,g)
  }
  const obj=new T.Mesh(cache.get(key),paint)
  obj.position.set(x,y,z)
  obj.rotation.z=angle
  obj.castShadow=obj.receiveShadow=true
  parent.add(obj)
  return obj
 }
 // Cut both road ends along the angle bisector. A three-way junction
 // uses two bisectors per arm, retaining each owner's original brickwork.
 const cuts=new WeakMap()
 function miter(road,left,right){
  if(!left&&!right)return
  const source=road.geometry
  if(!cuts.has(source))cuts.set(source,new Map())
  const variants=cuts.get(source)
  const key=[left,right,road.scale.x.toFixed(3)].join(',')
  if(!variants.has(key)){
   const geo=new T.BufferGeometry()
   for(const [name,attr] of Object.entries(source.attributes))
    geo.setAttribute(name,name==='position'?attr.clone():attr)
   geo.userData=source.userData
   const pos=geo.attributes.position
   for(let j=0;j<pos.count;j++){
    const x=pos.getX(j),y=pos.getY(j),sign=x<0?1:-1
    const cut=x<0?left:right
    if(!cut)continue
    const shift=cut===2?Math.abs(y):cut*y
    const weight=T.MathUtils.smoothstep(Math.abs(x),18,25)
    pos.setX(j,x+sign*weight*shift/(Math.sqrt(3)*road.scale.x))
   }
   variants.set(key,geo)
  }
  road.geometry=variants.get(key)
 }
 const ring=new T.RingGeometry(86,93,64)
 const bronze=new T.MeshBasicMaterial({color:0xffce69})
 function draw(parent,state,seats,colors,live,relief=false){
  const {sites,edges,players}=state
  draw.structures=new Map()
  if(relief){
   for(const [i,[x,y,p,l]] of sites.entries())if(p>=0){
    const home=new T.Group()
    const coast=state.tiles.filter(([u,v])=>Math.hypot(x-u,y-v)<51).length<3
    home.position.set(x,-y,coast?2.94:2.48)
    if(coast)home.add(model(l===1?'quay':'city-quay',null))
    home.add(model(l===1?'cottage':'borough',colors[p]))
    const port=state.ports.find(([a,b])=>a===i||b===i)
    if(port){
     home.add(model('wharf',colors[p]))
     const [u,v]=sites[port[0]===i?port[1]:port[0]]
     const dx=u-x,dy=y-v,sign=Math.sign(dx*y+dy*x)
     home.rotation.z=Math.atan2(-sign*dx,sign*dy)+Math.PI/2
    }
    if(!coast){
     // Favor a south-facing approach when several roads meet at one door.
     let best=-Infinity
     for(const [a,b,owner] of edges){
      if(owner!==p||(i!==a&&i!==b))continue
      const [u,v]=sites[i===a?b:a]
      if(v-y>best){
       best=v-y
       home.rotation.z=Math.atan2(u-x,v-y)
      }
     }
    }
    parent.add(home)
    draw.structures.set('site'+i,home)
   }
   function cutAt(i,j,side){
    if(sites[i][2]>=0)return 0
    const [x,y]=sites[i],[u,v]=sites[j]
    let cut=0
    for(const [a,b,p] of edges){
     if(p<0||(a!==i&&b!==i))continue
     const other=a===i?b:a
     if(other===j)continue
     if(cut)return 2
     const [m,n]=sites[other]
     cut=side*Math.sign((u-x)*(y-n)-(y-v)*(m-x))
    }
    return cut
   }
   for(const [i,[a,b,p]] of edges.entries())if(p>=0){
    const [x,y]=sites[a],[u,v]=sites[b]
    // Sign of the adjacent tile relative to the directed edge.
    const shores=state.tiles.filter(([cx,cy])=>Math.hypot(cx-(x+u)/2,cy-(y+v)/2)<45)
    const shore=shores.length===1?Math.sign((u-x)*(y-shores[0][1])-(y-v)*(shores[0][0]-x)):0
    const road=model('causeway',colors[p],shore)
    // End the paving at the yard instead of passing through the doorstep.
    const length=Math.hypot(u-x,v-y)
    const setback=i=>{
     if(sites[i][2]<0)return 0
     const city=sites[i][3]===2
     const home=draw.structures.get('site'+i)
     if(home.position.z>2.5)return city?9.72:7.58
     const direction=Math.atan2((i===a?1:-1)*(u-x),(i===a?1:-1)*(v-y))
     return Math.cos(home.rotation.z-direction)>.99?(city?7.33:6.72):(city?9.67:7.61)
    }
    const left=setback(a),right=setback(b)
    const mid=.5+(left-right)/(2*length)
    road.position.set(x+(u-x)*mid,-y+(y-v)*mid,2.495)
    road.rotation.z=Math.atan2(y-v,u-x)
    road.scale.x=(length-left-right)/50
    miter(road,cutAt(a,b,1),cutAt(b,a,-1))
    parent.add(road)
    draw.structures.set('edge'+i,road)
   }
  }else{
   for(const [x,y,p,l] of sites)if(p>=0)piece(parent,l===1?'hut':'tower',colors[p],x,-y,3.7)
   for(const [a,b,p] of edges)if(p>=0){
    const [x,y]=sites[a],[u,v]=sites[b]
    piece(parent,'road',colors[p],(x+u)/2,-(y+v)/2,3.7,Math.atan2(y-v,u-x))
   }
  }
  const robber=state.tiles[state.robber]
  if(robber)piece(parent,'robber',null,robber[0]+(robber[3]?21:0),-robber[1],4)
  if(!players)return
  draw.bases=[]
  const first=Math.max(0,seats.indexOf(0))
  for(let i=0;i<players.length;i++){
   const corner=(i-first+players.length)%players.length*(players.length===2?2:1)
   const base=new T.Group(),color=colors[i]
   const upper=corner===1||corner===2
   base.position.set((corner<2?-1:1)*(upper?251:204),upper?202:-188,0)
   base.scale.setScalar(upper?.72:.49)
   draw.bases.push([base.position.x,-base.position.y])
   parent.add(base)
   piece(base,'tray',color,0,0,0)
   const counts=remaining(state,i)
   for(let j=0;j<counts[0];j++)piece(base,'hut',color,-48+j*24,37,3)
   for(let j=0;j<counts[1];j++)piece(base,'road',color,-56+j*8,-26,3,Math.PI/2)
   for(let j=0;j<counts[2];j++)piece(base,'tower',color,-42+j*28,11,3)
   if(live&&state.current===i)base.add(new T.Mesh(ring,bronze))
  }
 }
 draw.ship=color=>model("coaster",color)
 return draw
}
export function remaining(s,i){
 return [5-s.sites.filter(v=>v[2]===i&&v[3]===1).length,15-s.edges.filter(e=>e[2]===i).length,4-s.sites.filter(v=>v[2]===i&&v[3]===2).length]
}
// Same greedy snake draft and index tie-break as BoardBalance.h.
export function balance(s){
 const values=s.sites.map(([x,y])=>s.tiles.reduce((sum,[u,v,,n])=>sum+(n&&Math.hypot(x-u,y-v)<51?6-Math.abs(7-n):0),0))
 const n=s.players.length,picks=[]
 for(let k=0;k<2*n;k++){
  const best=Math.max(...values),i=values.indexOf(best)
  picks.push(best)
  values[i]=-1
  for(const [a,b] of s.edges){
   if(i===a)values[b]=-1
   if(i===b)values[a]=-1
  }
 }
 const pairs=picks.slice(0,n).map((v,i)=>v+picks[2*n-i-1])
 return `Peak ${picks[0]} pips · Draft gap ${Math.max(...pairs)-Math.min(...pairs)} ${Math.max(...pairs)-Math.min(...pairs)===1?'pip':'pips'}`
}
// Blender export: RGB, construction phase, nine signed 1/512-unit coordinates and three occlusion bytes per triangle.
async function architecture(){
 const assets={}
 await Promise.all(['cottage','borough','causeway','wharf','coaster'].map(async name=>{
  const response=await fetch('./nature/'+name+'.bin')
  if(!response.ok)throw Error('Missing model: '+name)
  const data=new DataView(await response.arrayBuffer())
  if(data.byteLength%25)throw Error('Invalid Blender export: '+name)
  // The first section of each house is its detachable quay.
  let start=0
  while(start<data.byteLength&&data.getUint8(start+3)===255)start+=25
  if(start)assets[name==='borough'?'city-quay':'quay']=new DataView(data.buffer,0,start)
  assets[name]=new DataView(data.buffer,start)
 }))
 const cache=new Map()
 // Project the island limestone onto each face. Separate frequencies keep
 // chipped mortar, pigment mottling and small pores visible at different zooms.
 const stone=await new T.TextureLoader().loadAsync('./nature/2.webp')
 stone.wrapS=stone.wrapT=T.RepeatWrapping
 stone.anisotropy=8
 const material=new T.MeshStandardMaterial({bumpMap:stone,bumpScale:.095,vertexColors:true,side:T.DoubleSide})
 material.onBeforeCompile=s=>{
  s.vertexShader='attribute vec2 finish; varying vec2 surfaceType; varying float altitude;\n'+
   s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    surfaceType=finish;
    altitude=position.z;
   `)
  s.fragmentShader='varying vec2 surfaceType; varying float altitude;\n'+s.fragmentShader
   .replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 q=vBumpMapUv;
    float crag=texture2D(bumpMap,q).r-.515;
    float pore=texture2D(bumpMap,q*3.9).r-.515;
    float stain=texture2D(bumpMap,q*.37).r-.515;
    float relief=clamp(1.+crag*1.13+pore*.62+stain*.74,.46,1.48);
    float timber=surfaceType.x;
    if(timber>.5){
     float grain=sin(q.x*285.+7.*stain+2.*sin(q.y*8.));
     relief*=.93+.12*grain+.17*sin(q.x*126.+stain*9.);
    }
    float soot=(1.-smoothstep(-.2,1.38,altitude+crag*.6))*surfaceType.y;
    diffuseColor.rgb*=relief*mix(vec3(1.),vec3(.58,.49,.39),soot);
   `).replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    roughnessFactor=clamp(.82+crag*.35-.24*(1.-surfaceType.y),.39,.96);
   `)
 }
 return (name,tint,shore=0)=>{
  const key=name+tint+shore
  if(!cache.has(key)){
   const data=assets[name],xyz=[],rgb=[],uv=[],phase=[],finish=[],support=[]
   const geo=new T.BufferGeometry()
   for(let i=0;i<data.byteLength;i+=25){
    const code=data.getUint8(i)*65536+data.getUint8(i+1)*256+data.getUint8(i+2)
    const painted=code===0xff00ff
    const color=new T.Color(painted?tint:code)
    const wood=[0x744127,0x39251d,0x945a31,0x794626].includes(code)
    const road=name==='causeway'
    if(painted){
     color.lerp(new T.Color(road?0x937656:0x975638),road ? .31 : .115)
     if(road)color.multiplyScalar(.78)
    }
    const stage=data.getUint8(i+3)
    if(shore&&stage===247&&data.getInt16(i+6,true)*shore<0)continue
    let x=0,z=0
    for(let j=i+4;j<i+22;j+=6){
     const a=data.getInt16(j,true)/512,b=data.getInt16(j+2,true)/512,c=data.getInt16(j+4,true)/512
     xyz.push(a,b,c)
     finish.push(wood?1:0,painted||road||name==="coaster"?0:1)
     x+=a/3;z+=c/3
    }
    const i0=xyz.length-9
    const u=new T.Vector3().fromArray(xyz,i0)
    const normal=new T.Vector3().fromArray(xyz,i0+3).sub(u)
     .cross(new T.Vector3().fromArray(xyz,i0+6).sub(u))
    const top=Math.abs(normal.z)>Math.max(Math.abs(normal.x),Math.abs(normal.y))
    const side=Math.abs(normal.x)>Math.abs(normal.y)
    const shade=.99+(painted ? .153 : .08)*Math.sin(Math.floor(x*1.36)*32+Math.floor(z*1.6)*4+stage)
    for(let k=0;k<3;k++){
     const j=i0+3*k
     uv.push((!top&&side?xyz[j+1]:xyz[j])/5.4,xyz[j+(top?1:2)]/5.4)
     const light=shade*data.getUint8(i+22+k)/255
     rgb.push(color.r*light,color.g*light,color.b*light)
    }
    // Roof decking rises with the walls before tiles drop onto it.
    const decking=!road&&code===0x39251d&&stage>=115
    support.push(road&&code===0x92694a)
    phase.push(decking ? .35 : stage===255 ? 0 : stage===247 ? .76 : stage/255)
   }
   geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
   geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
   geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   geo.setAttribute('finish',new T.Float32BufferAttribute(finish,2))
   geo.computeVertexNormals()
   geo.userData.phase=phase
   geo.userData.support=support
   cache.set(key,geo)
  }
  const mesh=new T.Mesh(cache.get(key),material)
  mesh.castShadow=mesh.receiveShadow=true
  return mesh
 }
}

// Only the active construction uses mutable geometry. Stationary pieces share buffers.
export function assembly(root,road){
 const jobs=[]
 root.traverse(mesh=>{
  if(!mesh.isMesh)return
  const source=mesh.geometry
  // Bound the full assembled mesh even when the first frame has no visible faces.
  if(!source.boundingSphere)source.computeBoundingSphere()
  mesh.geometry=source.clone()
  mesh.geometry.boundingSphere.radius+=4
  const pos=mesh.geometry.attributes.position
  const original=source.attributes.position.array
  jobs.push({mesh,source,pos,original})
 })
 return {
  step(t){
   for(const {source,pos,original} of jobs){
    const a=pos.array
    source.userData.phase.forEach((delay,i)=>{
     const k=T.MathUtils.smoothstep(t,delay,delay+.21)
     const dropping=road||delay>=.45
     // Keep the buried roadbed below the moving pavers.
     const lift=source.userData.support[i]?-.4*(1-k):dropping?(road?1.6:4)*(1-k):0
     for(let j=9*i;j<9*i+9;j+=3){
      // Collapse unstarted triangles to a point so they cannot show through water.
      a[j]=k===0?0:original[j]
      a[j+1]=k===0?0:original[j+1]
      a[j+2]=k===0?0:original[j+2]*(dropping?1:k)+lift
     }
    })
    pos.needsUpdate=true
   }
  },
  finish(){
   for(const {mesh,source} of jobs){
    mesh.geometry.dispose()
    mesh.geometry=source
   }
  }
 }
}
