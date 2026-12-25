import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
export const colors=['#ffcb42','#ff8955','#ff5664','#ff9ac5','#c09aff','#8061ed','#578aff','#6dd9ff','#43d7bf','#98dc55','#d0f54b','#fff1cf','#d59a71','#9c6359','#646784','#343041']
const ink='#321d36',white='#fff8ee',pink='#ff716b'
const geometries=new Map(),materials=new Map()
function cached(map,key,make){
 if(!map.has(key)) map.set(key,make())
 return map.get(key)
}
export function model({shape,skin,face,hat,gear,tint,motion}){
 const root=new T.Group(),body=new T.Group()
 root.add(body)
 const coat=colors[skin],trim=colors[tint]
 function part(geo,color,x,y,z,w,h,d){
  const mat=cached(materials,color,()=>new T.MeshStandardMaterial({color,roughness:.54}))
  const obj=new T.Mesh(geo,mat)
  obj.position.set(x,y,z);obj.scale.set(w,h,d);body.add(obj);return obj
 }
 const ball=(...args)=>part(cached(geometries,'ball',()=>new T.SphereGeometry(1,48,32)),...args)
 const box=(r,...args)=>part(cached(geometries,r,()=>new RoundedBoxGeometry(1,1,1,8,r)),...args)
 const arc=(c,x,y,z,r,t,start,len)=>part(cached(geometries,[r,t,start,len].join(),()=>new T.TorusGeometry(r,t,14,48,len)),c,x,y,z,1,1,1).rotateZ(start)
 if(shape===0) box(.33,coat,0,0,0,2,1.8,1.68)
 if(shape===1) ball(coat,0,0,0,1,.98,.95)
 if(shape===2) box(.49,coat,0,0,0,1.7,2.12,1.78)
 if(shape===3) ball(coat,0,-.1,0,1.17,.82,.97)
 if(shape===4){ball(coat,0,0,0,.93,.93,.93);for(let i=0;i<8;i++)ball(coat,.76*Math.sin(i*Math.PI/4),.76*Math.cos(i*Math.PI/4),0,.4,.4,.55)}
 if(shape===5){box(.4,coat,0,0,0,2,1.8,1.7);for(const s of [-1,1])ball(coat,s*.7,.7,0,.32,.45,.35).rotateZ(-s*.45)}
 const z=[.84,.94,.89,.97,.93,.85][shape],y=[.88,.95,1.05,.7,1.08,.9][shape],x=[1,1,.85,1.15,1.13,1][shape]
 for(const s of [-1,1]){
  ball(ink,s*.46,-1,0,.31,.24,.42)
  ball(coat,s*x,-.38,.03,.2,.33,.26).rotateZ(s*.52)
  const eye=s*.36,depth=z-(shape===0||shape===5?.01:.066)
  if(face===1||face===2&&s===1)arc(ink,eye,.05,depth+.034,.105,.037,0,Math.PI)
  else if(face===3)box(.48,ink,eye,.07,depth+.04,.23,.07,.06)
  else if(face===4){for(const a of [-1,1])box(.45,ink,eye,.09,depth+.05,.067,.29,.07).rotateZ(a*.78)}
  else {ball(ink,eye,.09,depth,.094,.156,.085);ball(white,eye-.022,.155,depth+.075,.027,.035,.018)}
  ball(pink,s*.56,-.12,z-(shape===0||shape===5?.05:.18),.138,.066,.055).rotateY(s*.65)
 }
 if(face===5)ball(ink,0,-.12,z,.077,.1,.05)
 else arc(ink,0,-.066,z+.008,.116,.033,Math.PI,Math.PI)
 if(hat===1){
  ball('#459447',0,y+.12,0,.045,.23,.045)
  for(const s of [-1,1])ball(s===1?'#97db3c':'#5cba42',s*.21,y+.34,0,.285,.132,.15).rotateZ(s*.53)
 }
 if(hat===2){ball(trim,0,y-.03,0,.77,.45,.73);ball(trim,0,y,.63,.76,.075,.55);ball(ink,0,y+.42,0,.075,.055,.075)}
 if(hat===3){ball(trim,0,y,0,.77,.51,.74);ball(white,0,y+.53,0,.2,.2,.2);box(.45,trim,0,y+.02,0,1.62,.29,1.52)}
 if(hat===4){box(.15,trim,0,y+.12,0,.97,.28,.72);for(const i of [-1,0,1]){box(.1,trim,i*.34,y+.29,0,.31,.31,.3).rotateZ(.785);ball(white,i*.34,y+.52,0,.07,.07,.07)}}
 if(hat===5)arc(trim,0,y+.38,0,.56,.065,0,Math.PI*2).rotateX(1.43)
 if(gear===1){
  arc(ink,0,0,0,1,.071,0,Math.PI).scale.set(x+.04,y+.08,1)
  for(const s of [-1,1]){ball(ink,s*x,0,0,.21,.44,.42);ball(trim,s*(x+.14),0,0,.18,.37,.36);ball(white,s*(x+.3),0,0,.026,.15,.15)}
 }
 if(gear===2||gear===3){
  for(const s of [-1,1]){
   arc(trim,s*.36,.09,z+.09,.284,.043,0,Math.PI*2)
   if(gear===3)ball(ink,s*.36,.09,z+.1,.28,.28,.045)
   box(.4,trim,s*.7,.13,z*.51,.056,.065,z*1.15).rotateY(s*-.15)
  }
  box(.4,trim,0,.105,z+.09,.16,.06,.06)
 }
 if(gear===4){for(const s of [-1,1])ball(trim,s*.17,-.53,z-.04,.17,.14,.1).rotateZ(s*.25);ball(white,0,-.53,z+.04,.088,.088,.088)}
 if(gear===5)for(const s of [-1,1])for(let i=0;i<3;i++)ball(trim,s*(x+.17),.32-i*.23,-.34,.21,.53-i*.065,.17).rotateZ(-s*(.74+i*.4))
 root.userData={body,motion}
 return root
}
export function studio(){
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-2,2,2,-2,.1,50)
 camera.position.set(0,1.15,9);camera.lookAt(0,0,0)
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
 scene.add(new T.HemisphereLight(0xfffaff,0xffd4df,1.64))
 for(const [x,y,z,p] of [[-4,6,4,2.15],[3,4,-4,3.4],[4,2,3,.55]]){
  const light=new T.DirectionalLight(0xffffff,p);light.position.set(x,y,z);scene.add(light)
 }
 let current
 return {canvas:renderer.domElement,draw(obj,w,h,zoom=1){
  if(current!==obj){if(current)scene.remove(current);scene.add(obj);current=obj}
  if(renderer.domElement.width!==w||renderer.domElement.height!==h)renderer.setSize(w,h,false)
  camera.left=-2*w/h;camera.right=-camera.left;camera.zoom=zoom;camera.updateProjectionMatrix()
  renderer.render(scene,camera)
 }}
}
