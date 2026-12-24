import {createIcons,PanelsTopLeft,Check,Dices,Undo2,RotateCcw,RotateCw,Scan,X,Bookmark,UserRoundPlus,Play,Shuffle,Box,Smile,Headphones,Footprints,Crown} from 'lucide'
import {studio,model,colors} from './model'
const $=s=>document.querySelector(s)
const icons=()=>createIcons({icons:{PanelsTopLeft,Check,Dices,Undo2,RotateCcw,RotateCw,Scan,X,Bookmark,UserRoundPlus,Play,Shuffle,Box,Smile,Headphones,Footprints,Crown}})
const tabs={
 shape:['Body','box','Body shape','Cube,Orb,Bean,Mochi,Bloom,Pip'],
 face:['Face','smile','Expression','Sunny,Joy,Wink,Sleepy,Dizzy,Surprise'],
 hat:['Head','crown','Headwear','None,Sprout,Cap,Beanie,Crown,Halo'],
 gear:['Gear','headphones','Accessories','None,Headset,Specs,Shades,Bow tie,Wings'],
 motion:['Moves','footprints','Idle animation','Float,Bounce,Sway,Spin,Wiggle,Still']
}
const themes={Sherbet:'#ff785c',Orbit:'#8a69ee',Lagoon:'#36dabe'}
const pick=n=>Math.floor(Math.random()*n)
const roll=()=>({shape:pick(6),face:pick(6),hat:pick(6),gear:pick(6),motion:pick(5),skin:pick(16),tint:pick(16)})
const key='jamful-studio-v1'
const saved=JSON.parse(localStorage.getItem(key)||'null')
let avatar=saved?.avatar||{...roll(),hat:1,gear:1,face:0,motion:0,skin:pick(10),tint:5}
let theme=saved?.theme||'Sherbet',tab='shape',history=[],person
if(!saved)localStorage.setItem(key,JSON.stringify({avatar,theme}))
const view=studio()
$('#viewport').append(view.canvas)
let angle=-.29,zoom=1,lift=0,target=1,offset=0,drag=null
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
function frame(ms){
 const t=ms*.0026,m=avatar.motion,b=person.userData.body
 zoom+=(target-zoom)*(reduced.matches?1:.12)
 lift+=(offset-lift)*(reduced.matches?1:.12)
 person.rotation.y=angle;person.position.y=lift
 b.position.y=0;b.rotation.set(0,0,0)
 if(!reduced.matches&&drag===null&&target===1){
  if(m===0)b.position.y=.073*Math.sin(t)
  if(m===1)b.position.y=.26*Math.abs(Math.sin(t*1.5))
  if(m===2)b.rotation.z=.16*Math.sin(t)
  if(m===3)b.rotation.y=t
  if(m===4)b.rotation.y=.32*Math.sin(t*4)
 }
 const {clientWidth:w,clientHeight:h}=view.canvas
 view.draw(person,w*2,h*2,zoom*Math.min(1,w/h*1.1))
 requestAnimationFrame(frame)
}
function photo(a){
 const obj=model(a);obj.rotation.y=-.24;obj.position.y=-.12
 view.draw(obj,200,200,1.25)
 return view.canvas.toDataURL()
}
function focusTab(){
 angle=tab==='face'?0:-.29
 target=({face:1.76,hat:1.34,gear:1.21})[tab]||1
 offset=tab==='hat'?-.67:0
}
function change(a){
 history.push(avatar);avatar=a;render()
}
function render(){
 person=model(avatar)
 $('#undo').disabled=!history.length
 $('#save').innerHTML='<i data-lucide="check"></i> Save avatar'
 document.body.dataset.theme=theme
 $('.themes').innerHTML=Object.entries(themes).map(([name,color])=>`<button class="${theme===name?'active':''}" aria-pressed="${theme===name}"><span class="dot" style="--color:${color}"></span>${name}</button>`).join('')
 $('nav').innerHTML=Object.entries(tabs).map(([id,[name,icon]])=>`<button data-tab="${id}" class="${tab===id?'active':''}" aria-pressed="${tab===id}"><i data-lucide="${icon}"></i>${name}</button>`).join('')
 const [,,title,list]=tabs[tab]
 const color=(tab==="hat"||tab==="gear")?'tint':'skin'
 const grid=list.split(',').map((name,i)=>{
  const a={...avatar,[tab]:i}
  if(tab==='shape'){a.hat=0;a.gear=0}
  if(tab==='face'||tab==='hat')a.gear=0
  const img=tab==='motion'?['☁','↟','↶','⟳','〰','Ⅱ'][i]:`<img alt="" src="${photo(a)}">`
  return `<button data-index="${i}" class="${avatar[tab]===i?'active':''}" aria-pressed="${avatar[tab]===i}">${tab==='motion'?'<span aria-hidden="true" style="font-size:48px;line-height:87px">'+img+'</span>':img}${name}</button>`
 }).join('')
 $('article').innerHTML=`<h2>${title}</h2><div class="grid">${grid}</div><h2>${color==='skin'?'Body color':'Accessory color'}</h2><div class="colors">${colors.map((c,i)=>`<button data-color="${i}" aria-label="${c}" style="--color:${c}" class="${avatar[color]===i?'active':''}" aria-pressed="${avatar[color]===i}">${avatar[color]===i?'✓':''}</button>`).join('')}</div>`
 $('.grid').onclick=e=>{const btn=e.target.closest('button');if(btn)change({...avatar,[tab]:+btn.dataset.index})}
 $('.colors').onclick=e=>{if(e.target.matches('button'))change({...avatar,[color]:+e.target.dataset.color})}
 icons()
}
$('.themes').onclick=e=>{const btn=e.target.closest('button');if(btn){theme=btn.textContent;render()}}
$('nav').onclick=e=>{const btn=e.target.closest('button');if(btn){tab=btn.dataset.tab;focusTab();render()}}
$('#random').onclick=()=>{tab='shape';focusTab();change(roll())}
$('#undo').onclick=()=>{avatar=history.pop();render()}
$('#save').onclick=e=>{localStorage.setItem(key,JSON.stringify({avatar,theme}));e.currentTarget.textContent='✓ Saved'}
$('#left').onclick=()=>angle-=Math.PI/4
$('#right').onclick=()=>angle+=Math.PI/4
$('#reset').onclick=()=>{angle=-.29;target=1;offset=0}
view.canvas.onpointerdown=e=>{drag=e.clientX;view.canvas.setPointerCapture(e.pointerId)}
view.canvas.onpointermove=e=>{if(drag!==null){angle+=(e.clientX-drag)*.015;drag=e.clientX}}
view.canvas.onlostpointercapture=()=>drag=null
$('#preview').onclick=()=>{
 $("#edit img").dataset.motion=avatar.motion
 const friends=[avatar,{shape:4,skin:3,face:1,gear:0,hat:0,tint:9},{shape:2,skin:8,face:2,gear:0,hat:2,tint:0}]
 document.querySelectorAll('.squad img').forEach((el,i)=>el.src=photo(friends[i]))
 $('dialog').showModal()
}
$('#edit').onclick=$('#close').onclick=()=>$('dialog').close()
render();requestAnimationFrame(frame)
