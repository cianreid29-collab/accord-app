'use strict'
const {app, BrowserWindow,session,Menu,dialog,ipcMain,shell,systemPreferences}=require('electron')
const path=require('node:path')
const { pathToFileURL }=require('node:url')
const routing=require('./midi.cjs')
const mac=process.platform==='darwin'
const home=path.join(__dirname,'index.html')
const own=pathToFileURL(home).href
app.setName('Accord')
if(process.platform==='win32')app.setAppUserModelId('fr.accord.piano')
let win,midi
const local=wc=>!!win&&!win.isDestroyed()&&wc===win.webContents&&wc.getURL()===own
function trusted(e){return local(e.sender)&&e.senderFrame===e.sender.mainFrame}
function devices(){
 if(!midi){
  const lib=require(path.join(process.resourcesPath,'midi.node'))
  midi=routing(lib,process.platform,(id,data)=>{
   if(win&&!win.isDestroyed())win.webContents.send('midi-in',id,data)
  })
 }
 return midi
}
function integrations(){
 session.defaultSession.setPermissionCheckHandler((wc,p)=>local(wc)&&p==='media')
 session.defaultSession.setPermissionRequestHandler(async(wc,permission,done,d)=>{
  if(!local(wc)||permission!=='media'||!d.mediaTypes?.includes('audio')||d.mediaTypes.includes('video'))return done(false)
  try{done(mac?await systemPreferences.askForMediaAccess('microphone'):true)}catch{done(false)}
 })
 for(const [action,method] of [['list','list'],['open','open'],['close','close']]){
  ipcMain.handle('midi-'+action,(e,...args)=>{
   if(!trusted(e))throw Error('Fenêtre inconnue')
   return devices()[method](...args)
  })
 }
 ipcMain.on('midi-send',(e,id,data)=>{
  if(trusted(e))try{midi?.send(id,data)}catch{midi?.close('output')}
 })
}
function external(url){
 try{const u=new URL(url)
 if(u.protocol==='https:'&&['github.com','creativecommons.org','archive.org'].includes(u.hostname))shell.openExternal(u.href).catch(()=>{})}catch{}
}
function menu(){
 const action=(label,accelerator,cmd)=>({label,accelerator,click:()=>win?.webContents.send('app-menu',cmd)})
 Menu.setApplicationMenu(Menu.buildFromTemplate([
 ...(mac?[{label:'Accord',submenu:[{role:'about'},{type:'separator'},{label:'Masquer Accord',role:'hide'},{label:'Quitter Accord',role:'quit'}]}]:[]),
 {label:'Fichier',submenu:[action('Accueil','CmdOrCtrl+Shift+H','home'),action('Importer un fichier…','CmdOrCtrl+O','open'),{type:'separator'},{label:mac?'Fermer':'Quitter',role:mac?'close':'quit'}]},
 {label:'Édition',submenu:[{role:'undo'},{role:'redo'},{type:'separator'},{role:'cut'},{role:'copy'},{role:'paste'},{role:'selectAll'}]},
 {label:'Affichage',submenu:[{label:'Plein écran',role:'togglefullscreen'},{role:'zoomIn'},{role:'zoomOut'},{role:'resetZoom'}]},
 {label:'Aide',submenu:[action('Aide et crédits','F1','help'),action('Arrêter les notes','CmdOrCtrl+.','stop')]}
 ]))
}
function create(){
 win=new BrowserWindow({title:'Accord',width:1340,height:875,minWidth:750,minHeight:610,show:false,backgroundColor:'#090c17',autoHideMenuBar:!mac,webPreferences:{
 preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true,backgroundThrottling:false,spellcheck:false
 }})
 const wc=win.webContents
 wc.setWindowOpenHandler(({url})=>{external(url);return{action:'deny'}})
 wc.on('will-navigate',(e,url)=>{e.preventDefault();external(url)})
 win.once('ready-to-show',()=>win.show())
 win.on('closed',()=>{midi?.reset();win=null})
 wc.on('render-process-gone',()=>midi?.reset())
 win.loadFile(home).catch(err=>dialog.showErrorBox('Accord',err.message))
}
app.whenReady().then(()=>{
 integrations();menu()
 if(mac)try{devices()}catch{}
 create()
 app.on('activate',()=>{if(!win)create()})
})
app.on('window-all-closed',()=>{if(!mac)app.quit()})
app.on('before-quit',()=>midi?.quit())
let clock
function stopClock(){clock?.stdin.end();clock=null}
app.on('window-all-closed',stopClock)
ipcMain.on('clock-stop',e=>{if(trusted(e))stopClock()})
ipcMain.handle('clock',(e,v)=>{
 if(!trusted(e))throw Error()
 if(Number.isFinite(v)){
 stopClock()
 clock=require('node:child_process').spawn(path.join(process.resourcesPath,process.platform==='win32'?'clock.exe':'clock'),[String(v)],{windowsHide:true})
 clock.on('error',()=>{});clock.stdin.on('error',()=>{})
 }
 const c=clock
 return new Promise((resolve,reject)=>{
 const timer=setTimeout(()=>reject(Error('Link')),2000)
 c.stdout.once('data',d=>{clearTimeout(timer);const a=d.toString().trim().split(' ').map(Number);if(a.length===3&&a.every(Number.isFinite))resolve(a);else reject(Error())})
 c.stdin.write('beat\n')
 })
})
