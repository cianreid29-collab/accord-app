'use strict'
const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('desktopMidi',{
 list:()=>ipcRenderer.invoke('midi-list'),
 open:(type,id)=>ipcRenderer.invoke('midi-open',type,id),
 close:(type,id)=>ipcRenderer.invoke('midi-close',type,id),
 send:(id,data)=>ipcRenderer.send('midi-send',id,data),
 listen:handler=>{ipcRenderer.on('midi-in',(_,id,data)=>handler(id,data))},
 menu:handler=>{ipcRenderer.on('app-menu',(_,action)=>handler(action))}
})
contextBridge.exposeInMainWorld('accordClock',{read:v=>ipcRenderer.invoke('clock',v),stop:()=>ipcRenderer.send('clock-stop')})
