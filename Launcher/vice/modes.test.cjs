const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const script=fs.readFileSync('ui/vice.js','utf8')
const html=fs.readFileSync('ui/index.html','utf8')
const modes=[...html.match(/<select id="recover"[^>]*>([\s\S]+?)<\/select>/)[1].matchAll(/value="(\w+)"/g)].map(match=>match[1])
const nodes=new Map()
function $(id){
  if(!nodes.has(id))nodes.set(id,{style:{setProperty(){}},querySelector:s=>$(id+s),setAttribute(){}})
  return nodes.get(id)
}
const cfg=Object.freeze({paths:{gameDir:'test'},launch:Object.freeze({resolution:'1920x1080',useMfgUnlocker:true})})
const values={upscaler:'dlss',upscaler_mode:'ultra quality',frame_generation:'2x',frame_rate:'60'}
const ctx={$,cfg,values,syncBackgroundAnimation(){},document:{body:{classList:{toggle(){}}}},ready:true,active:'',look:'Vision',text:String}
const displayFormatter=script.slice(script.indexOf('function launcherDisplayText('),script.indexOf('function warn('))
vm.runInNewContext(displayFormatter,ctx)
vm.runInNewContext(script.slice(script.indexOf('function render('),script.indexOf('async function start(kind)')),ctx)
assert.deepEqual(modes,['warm','visionBalancedFg','visionBalanced','visionFlow','vision','visionFg','vision720Fg','vision720','predict','predictLook','warmNoReflex','explore','stable','quality','pacing','frames','clean','normal','savedRtOff'])
for(const mode of modes){
  $('recover').value=mode
  ctx.render()
  const summary=$('profile').textContent
  if(mode==='visionFlow')assert.match(summary,/1120 × 624 .*DLSS Balanced.*Balanced RT/)
  assert.equal(summary.includes('Reflex off'),['pacing','warmNoReflex'].includes(mode))
  assert.equal(summary.includes('dlss quality'),mode==='quality')
  assert.equal(summary.includes('Frame Gen off'),!['normal','savedRtOff','visionFg','vision720Fg','visionBalancedFg'].includes(mode))
  assert.equal(summary.includes('ReShade off'),!['frames','normal','savedRtOff','predictLook'].includes(mode)&&!mode.startsWith('vision'))
  assert.equal(summary.includes('NED Vision 0.1.2'),mode.startsWith('vision'))
  assert.equal(ctx.launchOptions('play').mode,mode==='savedRtOff'?'normal':mode)
  if(mode==='savedRtOff'){
    assert.equal(ctx.launchOptions('play').trial,'savedRtOff')
    assert.equal(ctx.launchOptions('shaders').trial,'control')
    assert.match(summary,/RT off/)
  }
  assert.equal(ctx.launchOptions('shaders').mode,'normal')
  assert.equal(ctx.launchOptions('play').config,cfg)
  assert.equal(values.upscaler_mode,'ultra quality')
}
for(const mode of ['visionFg','vision720Fg','vision720','visionBalanced','visionBalancedFg']){
  $('recover').value=mode
  $('recover').onchange()
  assert.equal(ctx.launchOptions('play').trial,'extendedHd')
  for(const grade of ['Nocturne','Estuary','Solstice','Marina','Bayside','Afterdark','Horizon','Sundown','Squall','Vision']){
    $('sky').value=grade
    assert.equal(ctx.launchOptions('play').look,grade)
    assert.equal(ctx.launchOptions('shaders').look,'Vision')
  }
  $('sky').value=''
  assert.equal($('profile').textContent.includes('2× Frame Gen'),mode.endsWith('Fg'))
  assert.equal($('profile').textContent.includes('1280 × 720'),mode.includes('720')||mode.includes('Balanced'))
  assert.equal(ctx.launchOptions('shaders').trial,'control')
}
for(const id of ['resident','prebind','streaming','adaptive','adaptiveHd','extendedHd','performanceHd','foliageHd','materialHd','rtOffHd']){
  $('recover').value='vision'
  $('visionTrial').value=id
  ctx.render()
  assert.equal($('visionRow').hidden,false)
  assert.equal($('trialRow').hidden,true)
  assert.equal(ctx.launchOptions('play').trial,id)
  if(id==='rtOffHd'){
    assert.match($('profile').textContent,/RT off/)
    assert.doesNotMatch($('profile').textContent,/Balanced RT|Full RT/)
    assert.match(html,/value="rtOffHd"/)
  }
  assert.equal(ctx.launchOptions('shaders').trial,'control')
  $('recover').value='normal'
  $('recover').onchange()
  assert.equal($('visionRow').hidden,true)
  assert.equal($('visionTrial').value,'control')
}
const trials=[...html.match(/<select id="trial">([\s\S]+?)<\/select>/)[1].matchAll(/value="(\w+)"/g)].map(m=>m[1])
assert.equal(trials.length,12)
for(const mode of ['predict','predictLook'])for(const trial of trials){
  $('recover').value=mode
  $('trial').value=trial
  ctx.render()
  assert.equal($('trialRow').hidden,false)
  assert.equal(ctx.launchOptions('play').trial,trial)
  assert.equal(ctx.launchOptions('shaders').trial,'control')
  assert.equal($('profile').textContent.includes('30 FPS cap'),trial==='paced')
  assert.equal($('profile').textContent.includes('dlss quality'),trial==='quality')
  assert.ok($('modeHint').textContent)
  $('recover').value='normal'
  $('recover').onchange()
  assert.equal(ctx.launchOptions('play').trial,'control')
  assert.equal($('trialRow').hidden,true)
}
for(const [upscaler,scale] of [['fsr','native'],['dlss','balanced']]){
  $('recover').value='quality'
  values.upscaler=upscaler
  values.upscaler_mode=scale
  ctx.render()
  assert.equal(ctx.launchOptions('play').mode,'stable')
  $('recover').value='predict'
  $('trial').value='quality'
  ctx.render()
  assert.equal(ctx.launchOptions('play').trial,'control')
}
console.log('Launch mode checks passed')

// Verify that the end-of-run report survives settings refresh, and that
// starting a new game clears the previous run's numbers.
async function sessionReport(){
  vm.runInNewContext(script.slice(script.indexOf('const effectOptions='),script.indexOf('function buildSettings()')),ctx)
  assert.equal(ctx.effectSummary({particle_quality:'low',pom_quality:'default'}),'particle low')
  let status
  Object.assign(ctx,{
    warn:e=>{throw e},refresh:async()=>ctx.render(),
    invoke:async name=>name==='bootstrap'?{config:cfg,values,definitions:[],playtimeMs:3661000}:values,
    listen:async(name,handler)=>{assert.equal(name,'process-status');status=handler},
    document:{...ctx.document,querySelector:$}
  })
  vm.runInNewContext(script.slice(script.indexOf('async function boot()'),script.indexOf('boot().catch')),ctx)
  await ctx.boot()
  assert.equal($('playtime').textContent,'1h 01m 01s')
  let recorded
  ctx.saveSession=(...params)=>{recorded=params}
  $('recover').value='vision720Fg'
  $('recover').selectedOptions=[{textContent:'720p → 1080p · 2× FG'}]
  $('visionTrial').selectedOptions=[{textContent:'Keep in RAM'}]
  await status({payload:{kind:'play',active:true,message:'Preparing shaders'}})
  assert.equal($('status').textContent,'Preparing shaders')
  await status({payload:{kind:'play',active:true,playtimeMs:3722000,message:'Loading world',performance:'6936 pipelines ready'}})
  assert.equal($('session').textContent,'6936 pipelines ready')
  assert.equal($('playtime').textContent,'1h 02m 02s')
  assert.equal(recorded,undefined)
  const performance='After DLSS start · 24.1 FPS over 760s · longest frame 237.6 ms'
  await status({payload:{kind:'play',active:false,performance,report:{fps:24.1},failed:false}})
  assert.equal(recorded[0].fps,24.1)
  assert.equal(recorded[1],'720p → 1080p · 2× FG')
  assert.equal(recorded[2],'Keep in RAM')
  assert.equal($('session').hidden,false)
  assert.equal($('session').textContent,performance)
  await status({payload:{kind:'play',active:true}})
  assert.equal($('session').hidden,true)
  assert.equal($('session').textContent,'')
  console.log('Session report checks passed')
}
// Keep only measured sessions, use the newest one first and tolerate
// a corrupt or disabled WebView store.
function historyTest(){
  let saved='invalid'
  const scope={localStorage:{getItem:()=>saved,setItem:(_,s)=>{saved=s}},
    document:{createElement:tag=>({tag,children:[],append(child){this.children.push(child)}})}}
  vm.runInNewContext(displayFormatter,scope)
  vm.runInNewContext(fs.readFileSync('ui/sessions.js','utf8'),scope)
  assert.equal(scope.recentSessions().length,0)
  for(let i=0;i<15;i++){
    scope.saveSession({fps:20+i,worst:62,hitches:0,seconds:40,fg:4,samples:5,
      input:'1280×720',prepared:6936,startup:17},'720p','Extended',false)
  }
  const rows=scope.recentSessions()
  assert.equal(rows.length,12)
  assert.equal(rows[0].fps,34)
  const panel=scope.document.createElement('div')
  panel.replaceChildren=()=>panel.children=[]
  scope.showSessions(panel)
  assert.equal(panel.children.length,12)
  assert.equal(panel.children[0].open,true)
  assert.equal(panel.children[1].open,false)
  assert.equal(panel.children[0].children[1].children[1].children[1].textContent,'4 / 5')
  const next=panel.children[1]
  assert.equal(next.children.length,1)
  next.open=true
  next.ontoggle()
  assert.equal(next.ontoggle,null)
  assert.ok(next.children.length>1)
  const row={fps:24,seconds:60,hitches:2,label:'Ultra',input:'1280×720',detail:'RAM'}
  const prior={...row,seconds:120,hitches:2,fps:22}
  assert.match(scope.compareSession(row,[prior]),/\+2.0 base FPS · \+1.0 hitches/)
  for(const change of [{editedLighting:true},{failed:true},{seconds:12},{input:'other'},{label:'other'},{detail:'other'}])
    assert.equal(scope.compareSession(row,[{...prior,...change}]),'')
  console.log('History checks passed')
}
historyTest()
sessionReport().catch(e=>{console.error(e);process.exitCode=1})

$('recover').value='savedRtOff'
values.frame_generator='dlss'
ctx.cfg={launch:{...cfg.launch,nedSaved:true,nedQuality:'natural',nedPacing:true}}
ctx.active=''
ctx.render()
assert.match($('profile').textContent,/30 base FPS ceiling/)
assert.match($('profile').textContent,/natural scene/)
ctx.cfg.launch.nedPacing=false
ctx.render()
assert.doesNotMatch($('profile').textContent,/30 base FPS ceiling/)
console.log('Saved DLSS pacing passed.')

// Patch notes open at the top and remember only the version actually read.
{
  const config=JSON.parse(fs.readFileSync('src-tauri/tauri.conf.json','utf8'))
  const version=html.match(/class="bulletin"[^>]*data-release="([^"]+)"/)[1]
  assert.equal(version,config.version)
  assert.doesNotMatch(html,/vodka/i)
  assert.equal(ctx.launcherDisplayText('VODKA: error in vodka.exe'), 'VI.CE: error in ViceRuntime.exe')
  const saved=new Map([['seenPatchNotes','0.1.1']])
  const seen=new Set()
  const notes={scrollTop:240}
  const post={showModal(){this.open=true},querySelector:()=>notes}
  const button={}
  const bulletin={dataset:{release:version},classList:seen}
  const scope={
    $:id=>id==='post'?post:button,
    document:{querySelector:()=>bulletin},
    localStorage:{setItem:(key,value)=>saved.set(key,value)},
    preference:key=>saved.get(key)
  }
  const handlers=script.slice(script.indexOf('const bulletin = document.querySelector'),script.indexOf('async function locateGame'))
  vm.runInNewContext(handlers,scope)
  assert(!seen.has('seen'))
  button.onclick()
  assert(post.open)
  assert.equal(notes.scrollTop,0)
  post.onclose()
  assert.equal(saved.get('seenPatchNotes'),version)
  assert(seen.has('seen'))
  seen.clear()
  vm.runInNewContext(handlers,{...scope})
  assert(seen.has('seen'))
  console.log('Patch notes opening and version tracking passed.')
}
