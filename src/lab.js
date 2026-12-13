// Atelier. Les canaux partagent les échantillons, chaque piste a sa chaîne d'effets.
const patterns = new Map([
 ["0,4,7","majeur"],["0,3,7","mineur"],["0,3,6","diminué"],["0,4,8","augmenté"],
 ["0,2,7","sus2"],["0,5,7","sus4"],["0,4,7,10","7"],["0,3,7,10","m7"],
 ["0,4,7,11","maj7"],["0,3,6,10","ø7"],["0,3,6,9","dim7"]
])
function chordLabel(){
 const keys=[...active.values()].map(x=>x.n).sort((a,b)=>a-b)
 const pcs=[...new Set(keys.map(k=>k%12))]
 if(pcs.length<3||pcs.length>4)return ""
 for(const r of pcs){
  const suffix=patterns.get(pcs.map(p=>(p-r+12)%12).sort((a,b)=>a-b).join())
  if(suffix)return nameOf(r)+" "+suffix+(r===pcs[0]?"":" / "+nameOf(pcs[0]))+"    ·    "
 }
 return ""
}
const textures=[
 ["Grand piano","Naturel",20000,0,0,"#67edce"],
 ["Feutre","Doux et intime",1450,0,0,"#efb88d"],
 ["Cathédrale","Grande réverbération",7000,.52,0,"#baa7ff"],
 ["Brume","Voilé et lointain",1150,.8,0,"#9fcbff"],
 ["Échos","Retards en cascade",5200,.2,.4,"#f4a8ba"],
 ["Cristal","Aigu et lumineux",15000,.36,0,"#8adfd6"]
]
const makeStrip=(sound=0)=>({sound,gain:85,pan:0,fx:0,mute:false,solo:false,role:""})
const pianoStrip=makeStrip(), nodes=new WeakMap()
let strips=[], impulse, editTrack=0,editBar=0, low=60, unit=.5, undo=[],pane=0
const partIndex=x=>x.track??(x.h==="l"?1:0)
const partTitle=i=>trackNames[i]??["Main droite","Main gauche"][i]
const audible=s=>s&&!s.mute&&(!strips.includes(s)||s.solo||!strips.some(c=>c.solo))
function dispose(s){
 const graph=nodes.get(s)
 if(graph){Object.values(graph).forEach(n=>n.disconnect());nodes.delete(s)}
}
function initMix(names){
 strips.forEach(dispose)
 strips=Array.from({length:names.length||2},()=>makeStrip())
 undo=[];editBar=editTrack=0;low=60
}
function stripNode(s){
 if(nodes.has(s))return nodes.get(s).input
 const input=ctx.createBiquadFilter(), high=ctx.createBiquadFilter(), vol=ctx.createGain(),pan=ctx.createStereoPanner()
 const verb=ctx.createConvolver(),wet=ctx.createGain(), delay=ctx.createDelay(),echo=ctx.createGain(),feedback=ctx.createGain()
 if(!impulse){
  impulse=ctx.createBuffer(2,Math.floor(ctx.sampleRate*2.7),ctx.sampleRate)
  for(let ch=0;ch<2;ch++){
   let a=impulse.getChannelData(ch)
   for(let i=0;i<a.length;i++)a[i]=(2*Math.random()-1)*(1-i/a.length)**3
  }
 }
 verb.buffer=impulse
 delay.delayTime.value=.34;feedback.gain.value=.35
 high.type="highshelf";high.frequency.value=2900
 input.connect(high);high.connect(vol)
 high.connect(verb).connect(wet).connect(vol)
 high.connect(delay).connect(echo).connect(vol);delay.connect(feedback).connect(delay)
 vol.connect(pan).connect(compressor)
 nodes.set(s,{input,high,vol,pan,verb,wet,delay,echo,feedback})
 syncStrip(s,true)
 return input
}
function syncStrip(s,init=false){
 const graph=nodes.get(s);if(!graph)return
 const {input,high,vol,pan,wet,echo}=graph
 const [, ,freq,room,amount]=textures[s.sound]
 const set=(p,v)=>init?p.value=v:p.setTargetAtTime(v,ctx.currentTime,.015)
 set(input.frequency,freq);set(high.gain,s.sound===5?6:0)
 set(wet.gain,Math.min(1,room+s.fx/100));set(echo.gain,amount)
 set(pan.pan,s.pan/100);set(vol.gain,audible(s)?s.gain/85:0)
}
const el=(tag,cls="",content="")=>{let e=document.createElement(tag);e.className=cls;e.textContent=content;return e}
function button(text,fn,c="outline"){
 const e=el("button",c,text);e.onclick=fn;return e
}
function choose(labels,value,fn,aria){
 const e=el("select")
 labels.forEach((s,i)=>e.add(new Option(s,i)))
 e.value=value;e.setAttribute("aria-label",aria);e.onchange=()=>{fn(+e.value);e.blur()};return e
}
const bench=$("bench"),line=()=>el("div","line")
function heading(text,action){
 const row=line()
 row.append(el("strong","space",text));if(action)row.append(action);bench.append(row)
}
function labMessage(s){$("labStatus").textContent=s}
function openPane(i){
 pane=i;labMessage("");bench.replaceChildren()
 all("#panes button").forEach((b,j)=>b.setAttribute("aria-pressed",i===j))
 ;[soundPane,mixPane,editPane,orchestraPane,bookPane][i]()
}
on("create",()=>{show("lab");openPane(direct?0:1)})
all("#panes button").forEach((b,i)=>b.onclick=()=>openPane(i))
function soundPane(){
 heading("Son du clavier en direct",button("Jouer",()=>{closePanel();switchView(true);warm()},"primary"))
 const grid=el("div","textureGrid")
 textures.forEach(([title,desc,,, ,color],i)=>{
  let card=button("",()=>{
   pianoStrip.sound=i;syncStrip(pianoStrip)
   if(localPiano())[60,64,67].forEach((n,j)=>tone(n,.67,j*.115,.8))
   else labMessage("Le piano interne est coupé dans Studio.")
   updateCards()
  },"texture")
  let bars=el("div","wave")
  for(let k=0;k<38;k++){let b=el("b");b.style.height=(9+88*Math.abs(Math.sin(k*.23+i)*Math.cos(k*.11+i*2)))+"%";bars.append(b)}
  card.style.setProperty("--t",color);card.append(bars,el("strong","",title),el("small","",desc));grid.append(card)
 })
 function updateCards(){[...grid.children].forEach((e,i)=>e.setAttribute("aria-pressed",i===pianoStrip.sound))}
 updateCards();bench.append(grid)
 bench.append(button("Ouvrir le looper",()=>{closePanel();switchView(true);showLooper()}))
}
function runSong(){
 if(direct)switchView(false)
 if(practice)setMode(false)
 play()
}
function transport(){
 const b=button(playing?"Pause":"Écouter",()=>{runSong();b.textContent=playing?"Pause":"Écouter"},"primary")
 b.id="labPlay";return b
}
function mixPane(){
 heading($("titleText").textContent,transport())
 const box=el("div","mixTable")
 const labels=el("div","strip labels")
 for(let s of ["Piste","Son","Volume","Pan.","Réverb.","Solo / Muet"])labels.append(el("span","",s))
 box.append(labels)
 strips.forEach((s,i)=>{
  const row=el("div","strip"),title=partTitle(i)
  row.append(el("strong","",title),choose(textures.map(x=>x[0]),s.sound,n=>{s.sound=n;syncStrip(s)},title+" · Son"))
  for(const [key,min,max,label] of [["gain",0,120,"Volume"],["pan",-100,100,"Panoramique"],["fx",0,100,"Réverbération"]]){
   const range=el("input");range.type="range";range.min=min;range.max=max;range.value=s[key]
   range.setAttribute("aria-label",title+" · "+label)
   range.oninput=()=>{s[key]=+range.value;range.title=label+" "+range.value;fill(range);syncStrip(s)}
   range.ondblclick=()=>{range.value=makeStrip()[key];range.oninput()}
   range.oninput();row.append(range)
  }
  const opts=line()
  for(let [key,t,h] of [["solo","S","Solo"],["mute","M","Muet"]]){
   const b=button(t,()=>{
    s[key]=!s[key];b.setAttribute("aria-pressed",s[key]);strips.forEach(c=>syncStrip(c))
    if(playing)reset()
   })
   b.title=h;b.setAttribute("aria-label",title+" · "+h);b.setAttribute("aria-pressed",s[key]);opts.append(b)
  }
  row.append(opts);box.append(row)
 })
 bench.append(box,el("small","","S pour isoler une piste, M pour la couper. Les effets s’appliquent au piano interne."))
 if(trackChoice>=0||$("hand").value!=="both")bench.append(button("Rétablir l’ensemble",()=>{parts(trackNames);$("hand").value="both";selectNotes();mixPaneRefresh()}))
}
function mixPaneRefresh(){openPane(1)}
function orchestraPane(){
 heading("Répartir les parties")
 strips.forEach((s,i)=>{
  const row=line(),name=el("input")
  name.placeholder="Élève ou groupe";name.maxLength=50;name.value=s.role
  name.setAttribute("aria-label","Interprète de "+partTitle(i));name.oninput=()=>s.role=name.value
  const list=music.filter(x=>partIndex(x)===i)
  const study=button("Travailler",()=>{
   closePanel();switchView(false);pause()
   $("hand").value=trackNames.length?"both":i?"l":"r"
   trackChoice=trackNames.length?i:-1;$("parts").value=trackChoice
   strips.forEach(t=>{t.mute=t.solo=false;syncStrip(t)})
   setMode(true);jump(start)
  })
  const save=button("MIDI",()=>saveMidi(list,bpm,beats,s.role||partTitle(i)))
  save.disabled=study.disabled=!list.length
  row.append(el("strong","space",partTitle(i)),name,study,save);bench.append(row)
 })
 bench.append(el("small","","Utilise des prénoms ou des groupes. Enregistre la répartition dans le carnet."))
}
function saveEdit(){
 pause()
 undo.push({music:music.slice(),total})
 if(undo.length>24)undo.shift()
}
function applyEdit(){
 pause()
 music.sort((a,b)=>a.t-b.t)
 total=Math.max(total,1,Math.ceil(music.reduce((a,x)=>Math.max(a,x.t+x.d),0)/beats))
 end=total*beats;start=0;loop=false
 $("repeat").classList.remove("active");$("loopText").textContent="Boucle"
 $("seek").max=$("from").max=$("to").max=total;$("seek").max=end
 $("from").value=1;$("to").value=total
 $("subtitle").textContent="Atelier · "+total+" mes. · "+beats+"/4"
 $("hand").value="both";parts(trackNames);selectNotes()
 jump(editBar*beats);openPane(2)
}
function centerPitch(){
 let x=music.find(x=>partIndex(x)===editTrack&&Math.floor(x.t/beats)===editBar)
 if(x) low=clamp(12*Math.floor(x.n/12),0,115)
 else low=editTrack===1?48:60
}
function editPane(){
 const controls=line(),step=(name,fn)=>button(name,fn,"mini")
 const back=step("Annuler",()=>{const prev=undo.pop();music=prev.music;total=prev.total;editBar=Math.min(total-1,editBar);applyEdit()})
 back.disabled=!undo.length
 controls.append(choose(strips.map((_,i)=>partTitle(i)),editTrack,i=>{editTrack=i;centerPitch();openPane(2)},"Piste"),
 step("‹",()=>{editBar=Math.max(0,editBar-1);centerPitch();openPane(2)}),
 el("strong","","Mes. "+(editBar+1)),step("›",()=>{editBar=Math.min(total,editBar+1);centerPitch();openPane(2)}),
 step("−",()=>{low=Math.max(0,low-12);openPane(2)}),el("span","",noteName(low)),step("+",()=>{low=Math.min(115,low+12);openPane(2)}),
 choose(["Double croche","Croche","Noire","Blanche","Ronde"],Math.log2(unit)+2,i=>{unit=2**(i-2)},"Durée"),back)
 bench.append(controls)
 const area=line(),paper=el("div","miniScore"),roll=el("div","editRoll")
 roll.style.setProperty("--count",beats*4)
 const grid=el("div","editGrid")
 grid.style.minWidth=(beats*4*15+38)+"px"
 const begin=editBar*beats
 const entries=music.filter(x=>partIndex(x)===editTrack&&x.t>=begin&&x.t<begin+beats)
 for(let pitch=low+12;pitch>=low;pitch--){
  const row=el("div","editRow"+(black[pitch%12]?" blackRow":""))
  row.append(button(noteName(pitch),()=>tone(pitch,.72,0,.4),"keyName"))
  for(let k=0;k<beats*4;k++){
   let t=begin+k/4
   const x=entries.find(x=>x.n===pitch&&k===Math.min(beats*4-1,Math.round((x.t-begin)*4)))
   const b=button("",()=>{
    saveEdit()
    if(x)music.splice(music.indexOf(x),1)
    else{
     const note={t,n:pitch,v:.76,d:Math.min(unit,begin+beats-t),h:trackNames.length?(pitch>=60?"r":"l"):editTrack?"l":"r"}
     if(trackNames.length)note.track=editTrack
     music.push(note);if(localPiano())tone(pitch,.76,0,note.d*60/bpm,strips[editTrack])
    }
    applyEdit()
   },"slot"+(k%4===0?" downBeat":""))
   b.setAttribute("aria-label",noteName(pitch)+" · temps "+(k/4+1))
   b.setAttribute("aria-pressed",!!x)
   if(x){const bar=el("span");bar.style.width="calc("+Math.min(beats*4-k,Math.max(1,x.d*4))*100+"% - 2px)";b.append(bar)}
   row.append(b)
  }
  grid.append(row)
 }
 roll.append(grid);area.append(roll,paper);bench.append(area)
 const staff=h=>voice(h,editBar,editBar+1,editTrack)
 ABCJS.renderAbc(paper,"X:1\nM:"+beats+"/4\nL:1/16\n%%stretchlast 1\n%%score {1 | 2}\nV:1 clef=treble\nV:2 clef=bass\nK:C\n[V:1] "+staff("r")+"\n[V:2] "+staff("l"),{staffwidth:280,responsive:"resize",paddingtop:14,paddingbottom:14})
 const actions=line()
 actions.append(button("Nouveau",()=>{
  if(!confirm("Remplacer le morceau par une page vide ? Pense au carnet pour le conserver."))return
  pause();switchView(false);initMix([]);parts([]);music=[];total=1;beats=4;practice=false;press("learn",false);press("listen",true)
  $("titleText").textContent="Ma composition";applyEdit()
 }),el("small","space","Clique pour écrire ou retirer une note. La flèche › ajoute une mesure vide à compléter."),
 button("Voir la partition",()=>{switchView(false);closePanel();jump(editBar*beats)},"primary"))
 bench.append(actions)
}
const bookKey="accord.carnet.v1"
function bookPane(){
 let list=[]
 try{list=JSON.parse(localStorage.getItem(bookKey)||"[]")}catch{}
 function persist(items){
  try{localStorage.setItem(bookKey,JSON.stringify(items));openPane(4)}
  catch{labMessage("Stockage local indisponible ou plein. Exporte ta version en MIDI.")}
 }
 const row=line(),name=el("input"),memo=el("input"),levels=["Essai","En progrès","Maîtrisé"]
 name.value=$("titleText").textContent;name.maxLength=80;name.placeholder="Nom de la version"
 memo.placeholder="Une réussite, un objectif…";memo.maxLength=180;memo.className="space"
 const rank=choose(levels,0,()=>{},"Progression")
 row.append(name,rank);bench.append(row)
 const save=line()
 save.append(memo,button("Conserver",()=>{
  if(!music.length)return labMessage("Ajoute une note pour conserver ton morceau.")
  persist([{date:Date.now(),title:name.value.trim()||"Ma version",level:+rank.value,memo:memo.value,bpm,beats,strips,trackNames,music},...list])
 },"primary"))
 bench.append(save,el("small","","Versions sur cet appareil · partition, mixage et groupes. Pour garder une boucle, passe d’abord par « Vers le mixage »."))
 if(direct&&saved?.length)bench.append(button("Ouvrir la dernière prise MIDI",()=>{$("replay").click();show("lab");openPane(4)}))
 for(const [i,p] of list.entries()){
  const row=line(),info=el("div","space")
  info.append(el("strong","",p.title+" · "+levels[p.level]),el("small","",new Date(p.date).toLocaleString("fr-FR")+" · "+p.bpm+" BPM · "+p.music.length+" notes"),el("div","",p.memo))
  row.append(info,button("Ouvrir",()=>{load(p.title,"Carnet",p.music,p.beats,p.bpm,p.trackNames);strips=p.strips;say("Version ouverte")}),
  button("Retirer",()=>{if(confirm("Supprimer cette version du carnet ?"))persist(list.filter((_,k)=>k!==i))},"mini"))
  bench.append(row)
 }
}
// Looper MIDI en 4/4. Une prise par cycle, départ sur le prochain premier temps.
let layers=[], pendingLayer=null, layerTimer, loopOrigin=0, layerBeat=0, lastTick=0,
 layerRate=96, layerLength=8, clickOn=true, linkClock=null,linkBusy=false,layerStops=[]
const linkTime=()=>linkClock.beat+(now()-linkClock.time)*linkClock.tempo/60
function beatNow(){
 return (linkClock?linkTime():now()*layerRate/60)-loopOrigin
}
function showLooper(){
 $("layers").hidden=false;press("showLoop",true);paintLayers()
}
function hideLooper(){
 stopLayers();disconnectLink();$("layers").hidden=true;press("showLoop",false)
}
on("showLoop",()=> $("layers").hidden?showLooper():hideLooper())
on("tick",()=>{clickOn=!clickOn;press("tick",clickOn)})
function paintLayers(){
 const running=!!layerTimer
 $("layerStart").textContent=pendingLayer?"Annuler la prise":layers.length?"Ajouter une couche":"Enregistrer"
 $("layerPlay").textContent=running?"Arrêter":"Lire"
 $("layerPlay").disabled=!running&&!layers.length
 $("undoLayer").hidden=!layers.length||!!pendingLayer
 $("toMix").disabled=!layers.length||!!pendingLayer
 $("bars").disabled=running||!!layers.length
 $("pulseRate").disabled=running||linkBusy||!!linkClock
 $("syncLink").disabled=running||linkBusy
 $("stacks").replaceChildren(...layers.map((l,i)=>{
  const b=button("P"+(i+1),()=>{l.strip.mute=!l.strip.mute;syncStrip(l.strip);paintLayers()},"mini")
  b.title="Activer ou couper la piste "+(i+1);b.setAttribute("aria-pressed",!l.strip.mute);return b
 }))
 if(!running){
  $("pulse").firstElementChild.style.width="0"
  $("phase").textContent=layers.length?layers.length+" piste"+(layers.length>1?"s":"")+" · clique sur un numéro pour couper le son":"Joue après les quatre clics de départ."
 }
}
function captureLoop(a){
 if(!pendingLayer)return
 const offset=beatNow()-pendingLayer.begin
 if(offset<-.11||offset>=layerLength)return
 const t=clamp(Math.round(offset*4)/4,0,layerLength-.25)
 a.layerNote={n:a.n,v:a.v,h:a.h,t,d:0}
 a.layerStart=pendingLayer.begin
 pendingLayer.list.push(a.layerNote)
}
function releaseLoop(a){
 const note=a.layerNote
 if(note&&!note.d)note.d=clamp(Math.round((beatNow()-a.layerStart-note.t)*4)/4,.25,layerLength-note.t)
}
function finishLayer(){
 if(pendingLayer?.list.length){
  for(const x of pendingLayer.list)if(!x.d)x.d=layerLength-x.t
  layers.push(pendingLayer)
 }else if(pendingLayer)say("Aucune note captée")
 pendingLayer=null;paintLayers()
}
function stopLayers(){
 clearInterval(layerTimer);layerTimer=null
 if(pendingLayer)finishLayer()
 layerStops.forEach(x=>x.stop(true));layerStops=[];if(direct)cancelMidi()
 for(const a of history)if(a.layer&&a.death>now())a.death=now()
 paintLayers()
}
function clickBeat(delay,first){
 const osc=ctx.createOscillator(), gain=ctx.createGain(),t=ctx.currentTime+delay
 osc.frequency.value=first?1240:840
 gain.gain.setValueAtTime(.14,t);gain.gain.exponentialRampToValueAtTime(.0001,t+.055)
 osc.connect(gain).connect(master);osc.start(t);osc.stop(t+.06)
}
function layerPump(){
 const b=beatNow(),seconds=60/(linkClock?.tempo||layerRate)
 if(!Number.isFinite(b))return
 if(Math.abs(b-layerBeat)>1)lastTick=Math.ceil(b*4)
 layerBeat=b
 if(pendingLayer&&b>=pendingLayer.begin+layerLength-.045)finishLayer()
 layerStops=layerStops.filter(x=>x.until>now())
 while(lastTick/4<=b+.036/seconds){
  const t=lastTick++/4,offset=t%layerLength,delay=Math.max(0,(t-b)*seconds)
  if(t< b-.12)continue
  if(Number.isInteger(t)&&(clickOn||t<0)&&t>=-4)clickBeat(delay,t%4===0)
  if(t<0)continue
  layers.forEach((l,i)=>{
   if(l.strip.mute)return
   for(const x of l.list){
    if(x.t!==offset)continue
    const len=seconds*x.d, birth=now()+delay
    if(localPiano())layerStops.push({until:birth+len+.4,stop:tone(x.n,x.v,delay,len*.94,l.strip)})
    sendPart({...x,track:i},delay,len)
    history.push({...x,birth,death:birth+len,layer:true})
   }
  })
 }
 $("pulse").firstElementChild.style.width=100*(b<0?clamp((4+b)/4,0,1):(b%layerLength)/layerLength)+"%"
 const left=pendingLayer?pendingLayer.begin-b:-b
 $("phase").textContent=left>0?"Départ dans "+Math.ceil(left):(pendingLayer?"● Prise":"Lecture")+" · mesure "+(1+Math.floor(b%layerLength/4))+" · temps "+(Math.floor(b)%4+1)
}
function startLayers(record){
 warm()
 layerLength=4*+$("bars").value
 layerRate=clamp(+$("pulseRate").value||96,25,240);$("pulseRate").value=layerRate
 const value=linkClock?linkTime():now()*layerRate/60
 loopOrigin=linkClock?Math.ceil((value+(record?3.85:.1))/4)*4:value+(record?4:.03)
 layerBeat=beatNow();lastTick=Math.ceil((layerBeat-.08)*4)
 layerTimer=setInterval(layerPump,12)
 if(record)armLayer(0)
 layerPump();paintLayers()
}
function armLayer(begin){pendingLayer={list:[],strip:makeStrip(pianoStrip.sound),begin};paintLayers()}
on("layerStart",()=>{
 if(pendingLayer){pendingLayer=null;if(!layers.length)stopLayers();paintLayers();return}
 if(!layerTimer)startLayers(true)
 else armLayer(Math.max(0,Math.ceil((beatNow()+.15)/layerLength)*layerLength))
})
on("layerPlay",()=>layerTimer?stopLayers():startLayers(false))
on("undoLayer",()=>{stopLayers();dispose(layers.pop().strip);paintLayers()})
on("toMix",()=>{
 const tempo=linkClock?.tempo||+$("pulseRate").value
 const list=layers.flatMap((l,i)=>l.list.map(x=>({...x,track:i})))
 load("Mes boucles","Looper",list,4,tempo,layers.map((l,i)=>"Piste "+(i+1)))
 strips=layers.map(l=>({...l.strip}))
 total=+$("bars").value;end=total*beats;$("to").max=$("from").max=total;$("seek").max=end
 $("from").value=1;$("to").value=total;range(true)
 $("subtitle").textContent="Looper · "+total+" mes. · 4/4"
 show("lab");openPane(1)
})
const nativeClock=window.accordClock
let linkSession=0
function disconnectLink(){
 linkSession++
 if(linkClock||linkBusy)nativeClock?.stop()
 linkClock=null;linkBusy=false;press("syncLink",false);$("peers").textContent="";paintLayers()
}
on("syncLink",async()=>{
 if(!nativeClock){say("Ableton Link est disponible dans Accord pour macOS et Windows.");return}
 if(linkClock)return disconnectLink()
 const id=++linkSession
 linkBusy=true;paintLayers();$("peers").textContent="Connexion…"
 async function read(first){
  const t=now()
  try{
   const [beat,tempo,peers]=await nativeClock.read(first?+$("pulseRate").value:null)
   if(id!==linkSession)return
   const time=first?now():(t+now())/2
   linkClock={beat,tempo,time}
   $("pulseRate").value=Math.round(tempo*10)/10
   $("peers").textContent=peers?peers+" pair"+(peers>1?"s":""):"En attente"
   if(first){linkBusy=false;press("syncLink",true);paintLayers()}
   setTimeout(()=>read(false),75)
  }catch{
   if(id!==linkSession)return
   stopLayers();disconnectLink();say("Link indisponible. Vérifie l’accès au réseau local.")
  }
 }
 read(true)
})
