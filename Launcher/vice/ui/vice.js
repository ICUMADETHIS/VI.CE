'use strict'
const $ = id => document.getElementById(id)
const { core: {invoke}, event: {listen}, window: {getCurrentWindow} } = window.__TAURI__
const win = getCurrentWindow()
let cfg, values, defs, active = '', ready = false, saving = false
const panel = $('panel')
const fields = new Map()
const looks = {
  Nocturne:'Cool shadows, amber lamps and neon spill',
  Estuary:'Coastal daylight, soft lamp glare',
  Vision:'Clear skies, warm sun, natural greens',
  Natural:'Clean whites, subtle colour',
  Coastal:'Warm coast, crisp detail',
  Lagoon:'Turquoise water, vivid palms',
  Sunset:'Amber sun, coral highlights',
  Night:'Open shadows, softer lamps',
  Neon:'Deep blue, electric pink',
  Cinema:'Muted teal, warm skin',
  Off:'Original colours'
}
function preference(key){
  try{return localStorage.getItem(key)}catch{return null}
}
let look = preference('visionLook')
if(!Object.hasOwn(looks,look))look='Estuary'
let draft=look
function choose(id) {
  draft=id
  for(const b of $('looks').children) b.setAttribute('aria-pressed',b.dataset.look===id)
  dirty()
}
for(const [name,detail] of Object.entries(looks)){
  const btn=document.createElement('button')
  btn.dataset.look=name
  const description=document.createElement('span')
  description.textContent=detail
  const swatch=document.createElement('canvas')
  swatch.width=240
  swatch.height=84
  swatch.setAttribute('aria-hidden','true')
  btn.append(swatch,name==='Vision'?'NED Vision':name,description)
  btn.onclick=()=>choose(name)
  $('looks').append(btn)
}
const text = value => ({
  default:'Auto',dlss:'DLSS',fsr:'FSR',xess:'XeSS','series-s':'Series S','series-x':'Series X',
  '2x':'2×','3x':'3×','4x':'4×',on:'On',off:'Off'
}[value] || String(value).replace(/(\d)x(\d)/,'$1 × $2').replace(/\b[a-z]/g,s=>s.toUpperCase()))
function warn(error, title='Something went wrong') {
  $('errorTitle').textContent=title
  $('problem').textContent=String(error)
  if (!$('warning').open) $('warning').showModal()
}
$('min').onclick=()=>win.minimize()
$('max').onclick=()=>win.toggleMaximize()
$('close').onclick=()=>active ? win.minimize() : win.close()
function closeSettings(){
  if(saving)return
  if($('apply').disabled)panel.close()
  else $('discard').showModal()
}
$('discard').onclose=()=>{
  if($('discard').returnValue==='leave'){
    restoreLaunch()
    resetForm()
    panel.close()
  }
  $('discard').returnValue=''
}
$('back').onclick=closeSettings
$('logs').onclick=()=>invoke('open_logs').catch(e=>warn(e))
function theme(key) {
  document.body.classList.toggle('pink',key==='day')
  for(const id of ['day','night']) $(id).setAttribute('aria-pressed',id===key)
}
theme(preference('art')==='day'?'day':'night')
for(const id of ['day','night']) $(id).onclick=()=>{
  theme(id)
  try{localStorage.setItem('art',id)}catch(error){console.warn('Theme storage unavailable',error)}
}
$('worldSetup').onclick=()=>tab('scenery')
let currentPage='display'
function markOverrides(){
  if(!fields.size)return
  const mode=recoveryMode()
  const keys=new Set()
  if(mode!=='normal')keys.add('frame_generation')
  if(isUltra(mode)){
    for(const key of ['draw_scale','texture_detail','keptMipsMb','reflection_quality',
      'rt_directional_shadows','rt_local_shadows','rt_dynamic_shadows','lighting_quality',
      'global_illumination_quality','volumetrics_lighting_quality','water_reflection_ssr',
      'texture_streaming_quality','tex_lod_scale_buildings','tex_lod_scale_objects','tex_lod_scale_hd'])keys.add(key)
    if(mode==='visionFlow'||mode.startsWith('visionBalanced')||mode.startsWith('vision720')){
      for(const key of ['resolution','upscaler','upscaler_mode'])keys.add(key)
    }
    if(mode.endsWith('Fg')){keys.add('frame_generator');keys.add('upscaler')}
    if(['adaptiveHd','extendedHd','performanceHd','materialHd','rtOffHd','foliageHd'].includes(currentTrial())){
      for(const key of ['ped_max_texture_quality','ped_prop_max_texture_quality','vehicle_max_texture_quality'])keys.add(key)
    }
  }
  const pick=k=>fields.get(k)?.select?.value||original(k,{launch:true})
  if(pick('nedQuality')!=='off' && (isUltra(mode)||mode==='normal'&&pick('nedSaved')==='on')){
    if(pick('nedLight')!=='off')for(const key of 'lighting_quality reflection_quality global_illumination_quality directional_shadow_quality mirror_quality shadow_soft_shadows local_shadow_quality shadow_long_shadows'.split(' '))keys.add(key)
    if(pick('nedWater')!=='off')for(const key of 'water_quality water_lighting_quality water_simulation_quality water_surface_wave_sim_quality water_tessellation_quality water_reflection_ssr'.split(' '))keys.add(key)
    if(pick('nedTerrain')!=='off')for(const key of 'tree_quality imposter_quality shadow_grass_shadows grass_lod tree_tessellation_enabled'.split(' '))keys.add(key)
    if(pick('nedMaterials')!=='off')for(const key of 'texture_quality texture_streaming_quality ped_max_texture_quality ped_prop_max_texture_quality vehicle_max_texture_quality tex_lod_scale_buildings tex_lod_scale_objects tex_lod_scale_hd pom_quality decal_quality subsurface_scatter_quality alpha_transmission'.split(' '))keys.add(key)
    if(pick('nedAir')!=='off')for(const key of 'timecycle_quality volumetrics_quality volumetrics_lighting_quality particle_quality'.split(' '))keys.add(key)
    if(pick('nedQuality')!=='cinematic')keys.delete('tree_tessellation_enabled')
  }
  let marked=false
  for(const [key,field] of fields){
    const override=keys.has(key)
    field.el.classList.toggle('overridden',override)
    if(override && currentPage===field.page)marked=true
  }
  $('overrides').hidden=!marked
}
$('useSaved').onclick=()=>{
  fields.get('nedSaved').select.value='off'
  $('recover').value='normal'
  $('recover').onchange()
  markOverrides()
  dirty()
}
function tab(name) {
  currentPage=name
  $('categories').hidden=name==='simple'
  $('advanced').setAttribute('aria-pressed',name!=='simple')
  $('search').hidden=name==='simple'
  if(name==='simple')previewTier()
  $('search').value=''
  $('results').hidden=true
  $(name).scrollTop=0
  markOverrides()
  if(name==='sessions')showSessions($('runHistory'))
  if(name==='grade')paintGrades($('looks'),invoke).catch(e=>console.warn('Colour preview',e))
  for(const b of document.querySelectorAll('[data-tab]')) {
    b.setAttribute('aria-pressed',b.dataset.tab===name)
    $(b.dataset.tab).hidden=b.dataset.tab!==name
    if(b.dataset.tab===name) $('heading').textContent=b.textContent
  }
}
for(const b of document.querySelectorAll('[data-tab]')) b.onclick=()=>tab(b.dataset.tab)
tab('simple')
$('search').oninput=()=>{
  const q=$('search').value.toLowerCase().trim()
  if(!q)return tab(currentPage)
  const results=$('results')
  $(currentPage).hidden=true
  $('overrides').hidden=true
  results.hidden=false
  results.replaceChildren()
  results.scrollTop=0
  $('heading').textContent='Search results'
  const targets=[...fields,...launchIds.map(id=>[id,{label:$(id).getAttribute('aria-label')||'Performance trial',page:'setup',el:$(id).closest('label'),select:$(id)}])]
  for(const [key,{label,page,el,select}] of targets){
    const name=document.querySelector('[data-tab="'+page+'"]').textContent
    const haystack=(label+' '+key.replaceAll('_',' ')+' '+name+' '+el.textContent).toLowerCase()
    if(!q.split(/\s+/).every(word=>haystack.includes(word)))continue
    const button=document.createElement('button')
    const value=document.createElement('span')
    value.textContent=name+'  ›'
    button.append(label,value)
    button.onclick=()=>{
      tab(page)
      const target=el.hidden?$('recover'):select.hidden?el.querySelector('button[aria-pressed=true]'):select
      target?.focus()
      target?.scrollIntoView({block:'center'})
    }
    results.append(button)
  }
  if(!results.children.length)results.textContent='No matches. Try shadows, DLSS or textures.'
}
document.addEventListener('keydown',event=>{
  if(!panel.open||saving||$('discard').open||$('warning').open||!event.ctrlKey)return
  if(event.key==='f'){event.preventDefault();if(currentPage==='simple')tab('setup');$('search').select();$('search').focus()}
  if(event.key==='s'){event.preventDefault();$('apply').click()}
})
function row(page,key,label,choices,launch=false,help='') {
  const el=document.createElement('label'), select=document.createElement('select')
  const list=choices || ['default',...defs[key].choices]
  for(const v of list) select.add(new Option(text(v),v))
  const control=document.createElement('div')
  const title=document.createElement('span')
  title.textContent=label
  el.append(title,control)
  control.append(select)
  if(list.length<=3 && list.every(v=>text(v).length<=10)){
    select.hidden=true
    control.className='segments'
    for(const option of select.options){
      const button=document.createElement('button')
      button.type='button'
      button.setAttribute('aria-label',label+' '+option.text)
      button.textContent=option.text
      button.onclick=e=>{e.preventDefault();select.value=option.value;dirty()}
      control.append(button)
    }
  }
  select.onchange=dirty
  select.setAttribute('aria-label',label)
  const description=help||defs[key]?.description
  if(description){
    const detail=document.createElement('small')
    detail.textContent=description
    title.append(detail)
  }
  if(defs[key]?.advanced){el.classList.add('experimental');el.title='Experimental game setting'}
  $(page).append(el)
  fields.set(key,{select,launch,label,el,page:el.closest('section').id})
}
const effectOptions=['particle_quality','volumetrics_quality','water_tessellation_quality','decal_quality','pom_quality','mirror_quality']
function draftEffects(value){
  for(const key of effectOptions){
    const f=fields.get(key)
    if(f && (value==='default'||defs[key].choices.includes(value)))f.select.value=value
  }
  dirty()
}
function effectSummary(settings){
  const edits=effectOptions.flatMap(key=>{
    const v=settings[key]
    return v && v!=='default'?[key.replace('_quality','').replaceAll('_',' ')+' '+v]:[]
  })
  return edits.join(', ')
}
function buildSettings(){
  const heading=(page,name)=>{
    const h=document.createElement('h2')
    h.textContent=name
    $(page).append(h)
  }
  const add=(page,key,label,choices=['on','off'],help='')=>row(page,key,label,choices,true,help)
  const game=(page,keys)=>{
    for(const k of keys.split(' ')){
      const d=defs[k]
      if(d&&!d.launchOnly&&!fields.has(k))row(page,k,({frame_rate:'FPS cap',upscaler_mode:'Render quality',upscaler_sharpening:'Sharpening'})[k]||d.label)
    }
  }
  heading('scenery','Scene profile')
  add('scenery','nedSaved','Use with Saved settings',undefined,'Includes Saved settings with RT off. Your original values stay on disk.')
  add('scenery','nedQuality','Scene quality',['off','natural','cinematic'],'Natural balances detail and frame time. Cinematic increases GPU load. Off removes these extra layers.')
  add('scenery','nedSky','Weather',['original','coast','linger','storm'],'Coast extends golden hour. Linger holds it longer. Storm strengthens existing rain. Original keeps the standard forecast.')
  heading('scenery','Scene layers')
  add('scenery','nedLight','Light & shadows',undefined,'Indirect light, soft shadows, mirrors and reflections. Keeps your RT switches.')
  add('scenery','nedAir','Atmosphere',undefined,'Volumetric light, time of day detail and particles.')
  add('scenery','nedWater','Ocean & waterways',undefined,'Wave simulation, water lighting and screen-space reflections.')
  add('world','nedTerrain','Vegetation',undefined,'Tree detail, distant foliage and grass shadows.')
  add('scenery','nedMaterials','Surface detail',undefined,'Texture streaming, filtering, decals and character detail. Uses more VRAM.')
  heading('scenery','HD texture pack')
  add('scenery','nedPack','Streamed surfaces',['off','capture','apply'],'Capture exports up to 256 MiB per session for editing. Apply loads prepared DDS files at startup. Independent of scene quality and ReShade.')
  heading('display','Screen')
  add('display','console','Console profile',['series-s','series-x'],'Series S uses less video memory.')
  row('display','resolution','Output resolution',null,true)
  game('display','display_mode frame_rate scaling_mode sync_interval')
  add('display','vsync','Vertical sync')
  add('display','allowTearing','Allow tearing')
  add('display','ultrawide','Ultrawide')
  heading('display','Colour & HDR')
  game('display','gamma hdr hdr_peak_brightness hdr_black_level hdr_brightness hdr_paper_white')
  heading('render','Upscaling')
  game('render','upscaler upscaler_mode upscaler_sharpener upscaler_sharpening taa ray_reconstruction')
  add('render','dlssPreset','DLSS model',['default','M','L','K','J','E','D','C','B','A'])
  heading('render','Frame generation & latency')
  add('render','nedPacing','Pace DLSS 2×',undefined,'Limits real frames to 30 FPS while doubling is confirmed. Leaves game time unchanged.')
  game('render','frame_generation frame_generator reflex frame_warp frame_warp_reach')
  heading('render','Streaming')
  add('render','packetOrder','Read priority',['off','oldest','tail'],'Oldest prioritises waiting reads. Tail prioritises the last reads of a pending request. Off uses standard scheduling.')
  add('render','halfHud','1080p HUD targets',undefined,'Reduces interface memory on eligible displays up to 1080p with shared GPU memory pools. May soften the HUD. Applies on next launch.')
  add('render','ntcMode','Neural textures',['off','on'],'Requires the optional NTC renderer and NVIDIA tools. Keep off for the standard build.')
  heading('render','Experimental rendering')
  game('render','neural_rendering neural_rendering_scale vrs_enabled')
  heading('lighting','Shadows & reflections')
  add('lighting','shadowIsolation','Isolate local shadows',undefined,'Protects local shadow maps against unexpected changes between draws.')
  const keys=Object.keys(defs)
  const group=(page,pattern)=>game(page,keys.filter(k=>pattern.test(k)&&!effectOptions.includes(k)).join(' '))
  group('lighting',/shadow|lighting|illumination|reflection|^rt_|^ssro/)
  heading('world','Population & distance')
  game('world','texture_detail draw_scale crowd_density traffic_density')
  group('world',/tree|lod|vehicle|imposter|texture|grass|water|timecycle|mip/)
  heading('camera','View & motion')
  game('camera','first_person first_person_fov motion_blur motion_blur_limit motion_blur_scale')
  heading('camera','Lens effects')
  game('camera','heat_haze depth_of_field vignette aim_vignette dark_edges rain_fix')
  game('fxFields',effectOptions.join(' '))
  heading('extraFx','Additional experiments')
  game('prefs','panel_scale perf_alerts')
  game('extraFx',keys.filter(k=>!['desired_fps','graphics_quality_preset'].includes(k)).join(' '))
  $('reduceFx').onclick=()=>draftEffects('low')
  $('resetFx').onclick=()=>draftEffects('default')
  heading('engine','Pipelines & memory')
  add('engine','prepareMode','Shader preparation',['fast','balanced','full'],'Full prepares all available pipelines before play and takes longer.')
  add('engine','lazyPipelines','Compile on demand',undefined,'Allows some pipeline work during play. Launch profiles can override this.')
  add('engine','subrenderWorkers','Render workers',['5','6','7','8'])
  add('engine','asyncCompute','Async compute')
  add('engine','keptMipsMb','Texture cache · MiB',['default','512','1024','1536','2048','3072','4096'],'Saved settings only. HD profiles set their own cache limits.')
  add('engine','dstorageCacheGb','DirectStorage cache · GiB',['default','1','2','4','8'],'Limits the on-disk streaming cache.')
  heading('engine','Memory & submission')
  add('engine','tightAlignment','Compact GPU buffers',undefined,'Use smaller allocations on supported GPUs. Other GPUs keep normal alignment.')
  add('engine','copyBudget','Check VRAM before growth',undefined,'Limit new copy buffers when memory is tight. May increase system memory traffic.')
  add('engine','copyBins','Group copy buffers',undefined,'Separate temporary GPU copies by source and size.')
  add('engine','prepareOnClose','Early submission',undefined,'Submit groups as they become ready, including when using a stability profile.')
  heading('engine','Experimental ray tracing')
  add('engine','fastTraceBlas','Faster geometry tracing',undefined,'Prioritises ray queries for eligible geometry. Building structures may cost more.')
  add('engine','rtBuildBatches','Faster scene builds',undefined,'Favour faster structure builds and skip unnecessary barriers. May increase ray traversal time.')
  add('pad','dsInput','Input driver',['auto','native','sdl'])
  add('pad','dsHaptics','Haptic feedback')
  add('pad','dsTriggers','Adaptive triggers')
  add('pad','dsTriggerStrength','Trigger strength',['weak','medium','strong','off'])
  heading('prefs','Startup & diagnostics')
  for(const [key,name] of [['autoMinimize','Minimise on launch'],['skipIntro','Skip intro'],['perfOverlay','Performance overlay'],['hidePipelineBanner','Hide compilation banner'],['gpuCrashDiagnostics','GPU crash diagnostics']])add('prefs',key,name)
}
const launchIds=['recover','sky','visionTrial','trial']
let before=[]
const snapshot=()=>launchIds.map(id=>$(id).value)
function launchEdited(){
  return before.length?launchIds.some((id,i)=>$(id).value!==before[i]):false
}
function restoreLaunch(){
  launchIds.forEach((id,i)=>$(id).value=before[i])
  render()
}
function readField(k,f){
  const v=f.select.value
  if(typeof cfg.launch[k]==='boolean')return v==='on'
  if(['subrenderWorkers','keptMipsMb','dstorageCacheGb'].includes(k))return v==='default'?null:Number(v)
  return v
}
function original(key,f){
  const v=f.launch?cfg.launch[key]:values[key]
  return typeof v==='boolean'?(v?'on':'off'):String(v??'default')
}
function dirty(){
  if(!$('search').value)markOverrides()
  let count=Number(draft!==look)+Number(launchEdited())
  for(const [k,f] of fields){
    const el=f.select, edited=el.value!==original(k,f)
    if(edited)count++
    el.closest('label').classList.toggle('edited',edited)
    if(el.hidden && f.selected!==el.selectedIndex){
      f.selected=el.selectedIndex
      el.parentNode.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',i===f.selected))
    }
  }
  previewTier()
  const changed=count>0
  $('undo').disabled=!changed
  $('feedback').textContent=changed?count+' unsaved change'+(count===1?'':'s'):''
  $('apply').disabled=!changed
  $('shaders').disabled=changed
}
function resetForm(){
    for(const [key,f] of fields){
      const val=original(key,f)
      if(![...f.select.options].some(o=>o.value===val)) f.select.add(new Option(text(val),val))
      f.select.value=val
    }
    choose(look)
}
$('undo').onclick=()=>{restoreLaunch();resetForm();if(!$('search').value)markOverrides()}
async function openSettings(page){
  if(active||!ready||panel.open||$('settings').disabled)return
  $('settings').disabled=true
  try{
    await refresh()
    if(!fields.size)buildSettings()
    before=snapshot()
    resetForm()
    if(!active){
      panel.showModal()
      tab(page)
      if(page==='simple')document.querySelector('[data-tier]').focus()
      else $('search').focus()
    }
  }catch(e){warn(e)}finally{$('settings').disabled=!!active}
}
panel.oncancel=e=>{
  e.preventDefault()
  if($('search').value)tab(currentPage)
  else closeSettings()
}
$('settings').onclick=()=>openSettings('simple')
$('history').onclick=()=>openSettings('sessions')
$('customise').onclick=()=>openSettings('display')
for(const id of launchIds)$(id).addEventListener('change',()=>{if(panel.open)queueMicrotask(dirty)})

$('apply').onclick=async()=>{
  const next=structuredClone(cfg), changes={}
  let configChange=false
  for(const [k,f] of fields) {
    const v=f.select.value
    if(v===original(k,f))continue
    if(f.launch) {
      next.launch[k]=readField(k,f)
      configChange=true
    }else changes[k]=v
  }
  saving=true
  panel.inert=true
  try{
    if(configChange){
      await invoke('save_config',{config:next})
      cfg=next
    }
    if(Object.keys(changes).length)
      values=await invoke('save_settings',{dataDir:cfg.paths.dataDir,changes})
    if(draft!==look){
      localStorage.setItem('visionLook',draft)
      look=draft
    }
    before=snapshot()
    resetForm()
    if(!$('search').value)markOverrides()
    $('feedback').textContent='Saved'
  }catch(e){dirty();warn(e)}finally{panel.inert=false;saving=false;render()}
}
function syncBackgroundAnimation(){
  document.body.classList.toggle('quietPlay',active==='play' && (document.hidden || !document.hasFocus()))
}
window.addEventListener('blur',syncBackgroundAnimation)
window.addEventListener('focus',syncBackgroundAnimation)
document.addEventListener('visibilitychange',syncBackgroundAnimation)
function render(message){
  syncBackgroundAnimation()
  document.body.classList.toggle('playing',active==='play')
  const busy=!!active
  $('recovery').hidden=busy
  for(const id of ['settings','customise','history'])$(id).disabled=busy||!ready
  $('close').title=busy?'Minimise while running':'Close'
  $('play').disabled=!ready||active==='play'
  $('play').setAttribute('aria-label',active==='shaders'?'Cancel preparation':'Play')
  $('play').querySelector('img').hidden=busy
  $('play').querySelector('svg').style.display=busy?'none':''
  const action=$('play').querySelector('span')
  action.hidden=!busy
  action.textContent=active==='play'?'In game':'Cancel'
  $('status').textContent=message||(active==='play'?'Launching game':active==='shaders'?'Preparing shaders':ready?'Ready to play':'Check game files')
  $('status').style.setProperty('--light',busy?'#ffb368':ready?'#69f6bf':'#ff759f')
  if(!values)return
  const quality=$('recover').querySelector('[value="quality"]')
  quality.disabled=values.upscaler!=='dlss'||!['native','ultra quality'].includes(values.upscaler_mode)
  if(quality.disabled && recoveryMode()==='quality')$('recover').value='stable'
  const mode=recoveryMode()
  const ultra=isUltra(mode), fg=ultra && mode.endsWith('Fg')
  const flow=mode==='visionFlow'
  const balanced=flow||mode.startsWith('visionBalanced')
  const upscale=balanced||mode.startsWith('vision720')
  $('skyRow').hidden=busy||!ultra
  $('visionRow').hidden=busy||!ultra
  $('trialRow').hidden=busy||!['predict','predictLook'].includes(mode)
  $('trial').querySelector('[value="quality"]').disabled=quality.disabled
  if(quality.disabled && $('trial').value==='quality')$('trial').value='control'
  const trial=currentTrial()
  const parts=[flow?'1120 × 624 → 1920 × 1080':upscale?'1280 × 720 → 1920 × 1080':text(cfg.launch.resolution)]
  if(upscale)parts.push(flow?'DLSS Balanced':'DLSS Quality')
  else if(fg)parts.push('DLSS '+text(values.upscaler_mode||'default'))
  else if(values.upscaler && values.upscaler!=='off')parts.push(text(values.upscaler)+' '+text(mode==='quality'||trial==='quality'?'quality':values.upscaler_mode||'default'))
  if(fg)parts.push('2× Frame Gen')
  else if(mode!=='normal')parts.push('Frame Gen off')
  else if(values.frame_generation && values.frame_generation!=='off')parts.push(text(values.frame_generator||'auto')+' '+text(values.frame_generation)+' Frame Gen requested')
  if(cfg.launch.nedPacing!==false && (fg || mode==='normal' && values.frame_generation==='2x' && values.frame_generator==='dlss'))parts.push('30 base FPS ceiling')
  else if(trial==='paced')parts.push('30 FPS cap')
  else if(values.frame_rate)parts.push(values.frame_rate+' FPS cap')
  const hint={
    quality:'Predictive preload with a lower internal resolution. Output resolution stays the same.',
    savedRtOff:'Keeps your saved settings and turns scene ray tracing off. Lighting and reflections may be missing.',
    rtOffHd:'Scene ray tracing disabled for this launch. Shadows, reflections and indirect light may disappear. Use Foliage test to compare with RT on.',
    materialHd:'Experimental NVIDIA fix for flickering trees and objects. Compare with Foliage test. May increase shader compilation time.',
    foliageHd:'Native texture filtering with moving shadows on. Try this if leaves or objects flicker. Settings → Experimental adjusts other effects.',
    performanceHd:'Lower shadows and lighting · HD textures · 3 GB cache. F10 → Lighting changes this session only.',
    extendedHd:'F10 → Lighting to test shadows and light in game. HD textures · 3 GB cache · 1.5 GB decoded in RAM.',
    adaptiveHd:'Ultra texture limits for characters, accessories and vehicles. Adaptive cache up to 2 GB.',
    adaptive:'Retains up to 2 GB of textures as VRAM allows, plus 1 GB of decompressed assets in RAM.',
    streaming:'Keeps shaders in RAM with up to 1.5 GB of textures and 1 GB of decompressed assets.',
    resident:'Keeps shaders in RAM for reuse. Full texture detail with a 1 GB texture cache.',
    prebind:'Keeps shaders in RAM and prepares pipeline bindings on startup. May take longer to load.',
    workers:'Allows up to four CPU workers to compile shaders during play.',
    cache:'Retains up to 1 GB of reusable texture detail when VRAM is available.',
    combined:'Four shader workers and up to 1 GB of retained textures. GPU memory limits stay active.',
    paced:'Limits the game to 30 FPS for more consistent frame times.',
    translate6:'Uses six CPU threads to translate graphics commands.',
    render6:'Uses six game rendering threads instead of the configured count.',
    submit:'Lets the GPU start work while the CPU finishes preparing a batch.',
    stream:'Keeps up to 640 MB of texture detail for revisited areas. Uses more VRAM.',
    upload:'Experimental. Reuses free space in GPU upload buffers.',
    sweep:'Experimental. Spreads descriptor cleanup across multiple passes.'
  }[trial]||{
    warm:'Loads previously used pipelines before play.',
    vision:'85% draw distance · Full texture detail · Dynamic weather fix · Soft bloom · 1 GB cache',
    predictLook:'Preloads related shaders with the selected colour preset. Frame generation stays off.',
    predict:'Experimental. Preloads likely cutscene and scene variants when memory permits.',
    warmNoReflex:'Same preload with NVIDIA Reflex disabled for this run.',
    explore:'Loads a wider set of pipelines. Startup can take considerably longer.'
  }[mode]
  $('modeHint').hidden=busy||!hint
  $('modeHint').textContent=hint||''
  if(mode==='pacing'||mode==='warmNoReflex')parts.push('Reflex off')
  else if(mode==='warm')parts.push('Reflex '+text(values.reflex||'default'))
  if(trial==='savedRtOff')parts.push('RT off')
  if(ultra)parts.push('NED Vision 0.1.1 · '+($('sky').value||'Estuary')+(trial==='rtOffHd'?' · RT off':trial==='performanceHd'?' · Lower lighting':balanced?' · Balanced RT':' · Full RT'))
  else if(!['normal','frames','predictLook'].includes(mode))parts.push('ReShade off')
  else if(look!=='Off')parts.push(look==='Vision'?'NED Vision':'ReShade '+look)
  if(cfg.launch.nedQuality && cfg.launch.nedQuality!=='off' && (ultra||mode==='normal'&&cfg.launch.nedSaved))parts.push(text(cfg.launch.nedQuality)+' scene')
  if(cfg.launch.nedPack && cfg.launch.nedPack!=='off')parts.push('HD pack · '+text(cfg.launch.nedPack))
  $('profile').textContent=parts.join('   ·   ')
  const title=ultra?(trial==='rtOffHd'?'Scene RT off':trial==='materialHd'?'NVIDIA materials':trial==='performanceHd'?'Lower lighting':balanced?'Balanced':'Full lighting'):$('recover').selectedOptions?.[0]?.textContent
  const preset=typeof matchingTier==='function' && $('recover').value==='normal' &&
    matchingTier(k=>original(k,{launch:Object.hasOwn(cfg.launch,k)}))
  $('headline').textContent=active==='shaders'?'Shader preparation':preset?tiers[preset].name:title||'Saved settings'
  const detail=$('visionTrial').selectedOptions?.[0]?.textContent
  $('summary').textContent=active?'':(ultra?[$('sky').value||'Estuary',upscale?'1080p':text(cfg.launch.resolution),fg?'DLSS 2×':'No frame gen',detail?.includes(title)?'':detail].filter(Boolean).join('   /   '):parts.slice(0,3).join('   /   '))
}
async function refresh(){
  values=await invoke('load_settings',{dataDir:cfg.paths.dataDir})
  render()
}
function recoveryMode(){
  return $('recover').value==='savedRtOff'?'normal':$('recover').value
}
function isUltra(mode){
  return ['vision','visionFg','vision720Fg','vision720','visionBalancedFg','visionBalanced','visionFlow'].includes(mode)
}
function currentTrial(){
  if($('recover').value==='savedRtOff')return 'savedRtOff'
  if(isUltra(recoveryMode()))return $('visionTrial').value||'control'
  return ['predict','predictLook'].includes(recoveryMode())?($('trial').value||'control'):'control'
}
$('recover').onchange=()=>{
  $('trial').value='control'
  if(!isUltra(recoveryMode()))$('visionTrial').value='control'
  else if(!$('visionTrial').value||$('visionTrial').value==='control')$('visionTrial').value='extendedHd'
  render()
}
$('sky').onchange=()=>render()
$('visionTrial').onchange=()=>render()
$('trial').onchange=()=>render()
function launchOptions(kind){
  const mode=kind==='play'?recoveryMode():'normal'
  const trial=kind==='play'?currentTrial():'control'
  const grade=isUltra(mode)?($('sky').value||'Estuary'):look
  return {config:cfg,kind,mode,trial,look:grade,changes:{}}
}
async function start(kind){
  if(active||!ready)return
  panel.close()
  active=kind
  render()
  try{await invoke('start_process',launchOptions(kind))}
  catch(e){active='';render();warn(e,'Could not start')}
}
$('play').onclick=async()=>{
  if(active==='shaders'){
    $('play').disabled=true
    try{await invoke('stop_process')}catch(e){render();warn(e)}
  }else await start('play')
}
$('shaders').onclick=()=>start('shaders')
function previewTier(){
  if(!fields.size)return
  const read=k=>fields.get(k)?.select.value
  const selected=$('recover').value==='normal'&&matchingTier(read)
  for(const b of document.querySelectorAll('[data-tier]'))b.setAttribute('aria-pressed',b.dataset.tier===selected)
  $('tierLabel').textContent=selected?tiers[selected].name:'Custom settings'
  $('tierPreview').textContent=$('recover').value==='normal'?
    [text(read('resolution')),read('frame_rate')==='default'?'Auto FPS':read('frame_rate')+' FPS cap',text(read('draw_scale'))+' distance',text(read('lighting_quality'))+' lighting'].join('  ·  '):
    'Advanced profile · '+$('recover').selectedOptions[0].textContent
}
for(const button of document.querySelectorAll('[data-tier]'))button.onclick=()=>{
  try{
    stageTier(fields,button.dataset.tier)
    $('recover').value='normal'
    $('recover').onchange()
    dirty()
  }catch(e){warn(e,'Graphics preset')}
}
$('advanced').onclick=()=>tab('setup')
$('readPost').onclick=()=>$('post').showModal()
$('post').onclose=()=>{
  try{localStorage.setItem('seenRelease','0.1.1')}catch{}
  document.querySelector('.bulletin').classList.add('seen')
}
if(preference('seenRelease')==='0.1.1')document.querySelector('.bulletin').classList.add('seen')

async function locateGame(first){
  const action=first?$('locate'):$('relocate')
  if(first)$('locationError').textContent=''
  action.disabled=true
  try{
    const folder=await invoke('plugin:dialog|open',{options:{directory:true,multiple:false,title:'Choose the installed game folder'}})
    if(!folder)return
    await invoke('choose_game',{folder})
    cfg.paths.gameDir=folder
    $('pathLabel').textContent=folder
    if(first){
      ready=true
      $('install').close()
      render()
      await openSettings('simple')
    }
  }catch(e){
    if(first)$('locationError').textContent=String(e)
    else warn(e,'Game location')
  }finally{action.disabled=false}
}
$('quitSetup').onclick=()=>win.close()
$('install').oncancel=e=>{e.preventDefault();win.close()}
$('locate').onclick=()=>locateGame(true)
$('relocate').onclick=()=>locateGame(false)

async function boot(){
  function setPlaytime(ms){
    const seconds=Math.floor(ms/1000)
    const pad=n=>String(n).padStart(2,'0')
    const label=Number.isSafeInteger(ms)&&ms>=0?
      Math.floor(seconds/3600)+'h '+pad(Math.floor(seconds/60)%60)+'m '+pad(seconds%60)+'s':'Unavailable'
    if($('playtime').textContent!==label)$('playtime').textContent=label
  }
  const info=await invoke('bootstrap')
  setPlaytime(info.playtimeMs)
  values=info.values
  cfg=info.config
  defs=Object.fromEntries(info.definitions.map(d=>[d.key,d]))
  await listen('process-status',async({payload:s})=>{
    active=s.active?s.kind:''
    if(s.kind==='play'){
      if(s.playtimeMs!=null)setPlaytime(s.playtimeMs)
      if(!s.active && s.report){
        const label=$('recover').selectedOptions[0].textContent
        const detail=isUltra(recoveryMode())?$('visionTrial'):(['predict','predictLook'].includes(recoveryMode())?$('trial'):null)
        const light=isUltra(recoveryMode())?$('sky').value:null
        saveSession(s.report,label,[detail?.selectedOptions[0]?.textContent,light,effectSummary(values)].filter(Boolean).join(' · '),s.failed)
      }
      if($('session').textContent!==(s.performance||''))$('session').textContent=s.performance||''
      if($('session').hidden!==!s.performance)$('session').hidden=!s.performance
    }
    const progress=document.querySelector('progress')
    progress.hidden=!(active&&s.total)
    if(s.total){progress.max=s.total;progress.value=s.done||0}
    if(active==='play' && $('status').textContent===s.message)return
    if(!s.active||s.kind!=='shaders'||!s.total)render(s.active?s.message:'')
    else if($('status').textContent!=='Preparing shaders')render('Preparing shaders')
    if(!s.active){
      try{await refresh()}catch(e){warn(e)}
      if(s.failed&&!s.cancelled)warn(s.message,'Session ended')
      else if(s.kind==='shaders'&&!s.cancelled)render('Shaders prepared')
    }
  })
  $('pathLabel').textContent=cfg.paths.gameDir
  ready=!info.needsGame
  render()
  if(info.needsGame)$('install').showModal()
}
boot().catch(e=>{render();warn(e,'Launcher setup')})
