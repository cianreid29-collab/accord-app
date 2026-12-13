// Adaptateur des ports CoreMIDI et Windows pour le lecteur commun.
window.accordInstalled=(()=>{
 const api=window.desktopMidi
 const access={inputs:new Map(),outputs:new Map(),onstatechange:null}
 let timer,busy=false
 async function scan(){
  if(busy)return
  busy=true
  try{
   const ports=await api.list()
   let changed=false
   for(const map of [access.inputs,access.outputs]){
    for(const [id,p] of map){
      if(ports.some(entry=>entry.id===id))continue
      p.state='disconnected';map.delete(id);changed=true
      await p.close()
    }
   }
   for(const entry of ports){
    const map=entry.type==='input'?access.inputs:access.outputs
    if(map.has(entry.id))continue
    changed=true
    const {id,type,name}=entry
    map.set(id,{id,name,type,state:'connected',open:()=>api.open(type,id),close:()=>api.close(type,id),send:data=>api.send(id,data)})
   }
   if(changed)access.onstatechange?.()
  } finally {busy=false}
 }
 api.listen((id,data)=>access.inputs.get(id)?.onmidimessage?.({data}))
 api.menu(action=>{
  if(document.querySelector('dialog').open)return
  if(action==='home'){if(!document.body.classList.contains('home'))document.getElementById('homeBrand').click();return}
  if(action==='stop'){window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));return}
  if(action==='help'){document.getElementById('info').click();return}
  if(action==='open')document.getElementById(document.body.classList.contains('home')?'openHome':'open').click()
 })
 return async()=>{
  await scan()
  if(!timer)timer=setInterval(()=>scan().catch(()=>{}),2200)
  return access
 }
})()
