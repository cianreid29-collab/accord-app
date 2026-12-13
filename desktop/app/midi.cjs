'use strict'
// Les messages SysEx et de synchronisation ne sont pas transmis.
const valid=data=>data.length===3&&data.every(Number.isInteger)&&data[0]>=128&&data[0]<=191&&
 data.slice(1).every(v=>v>=0&&v<128)&&([8,9].includes(data[0]>>4)||(data[0]>>4===11&&[64,120,123].includes(data[1])))
function routing(lib,platform,receive){
 let source=null, target=null, virtual=null, selectedInput=null, selectedOutput=null
 const channels=new Set()
 if(platform==='darwin'){
  try{virtual=new lib.Output();virtual.openVirtualPort('Accord')}catch{virtual=null}
 }
 function list(type){
  let names=type==='input'?lib.getInputPortNames():lib.getOutputPortNames()
  let items=names.map((name,index)=>({id:JSON.stringify([type,index,name]),name,type,index}))
  if(virtual&&type==='input')items=items.filter(x=>!/(^|\s)Accord$/i.test(x.name))
  if(virtual&&type==='output')items.unshift({id:'accord-virtual',name:'Accord',type})
  return items
 }
 function close(type,id){
  if(type==='input'){
   if(id&&selectedInput!==id)return
   selectedInput=null
   try{source?.closePort()}catch{}
   source=null
  }else if(type==='output'){
   if(id&&selectedOutput!==id)return
   selectedOutput=null
   for(const c of channels)for(const cc of [64,123]){
     try{target?.sendMessage(Buffer.from([176|c,cc,0]))}catch{}
   }
   channels.clear()
   if(target!==virtual)try{target?.closePort()}catch{}
   target=null
  }
 }
 function open(type,id){
  if(!['input','output'].includes(type))throw Error('Port inconnu')
  const item=list(type).find(p=>p.id===id)
  if(!item)throw Error('Périphérique débranché')
  if(type==='input'){
    if(selectedInput===id)return
    const input=new lib.Input((delta,bytes)=>{
     const data=Array.from(bytes)
     if(selectedInput===id&&valid(data))receive(id,data)
    })
    input.ignoreTypes(true,true,true)
    input.openPort(item.index)
    close(type)
    source=input;selectedInput=id
  }else{
    if(selectedOutput===id)return
    let out=virtual
    if(id!=='accord-virtual'){
      out=new lib.Output();out.openPort(item.index)
    }
    close(type);target=out;selectedOutput=id
  }
 }
 return {
  list:()=>[...list('input'),...list('output')],open,close,
  send(id,data){
   if(id!==selectedOutput||!target||!Array.isArray(data)||!valid(data))return
   channels.add(data[0]&15);target.sendMessage(Buffer.from(data))
  },
  reset(){close('input');close('output')},
  quit(){this.reset();try{virtual?.destroy()}catch{}}
 }
}
module.exports=routing
