// No WebView or game process required. Check the settings catalogue against
// the same definitions the Rust launcher imports, including untested rows.
const fs=require('node:fs')
const vm=require('node:vm')
const assert=require('node:assert/strict')
const js=fs.readFileSync('ui/vice.js','utf8')
const html=fs.readFileSync('ui/index.html','utf8')
const source=fs.readFileSync('../crates/larp-game/src/settings.rs','utf8')
const config=fs.readFileSync('src-tauri/src/config.rs','utf8')
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1])
assert.equal(new Set(ids).size,ids.length,'duplicate control IDs')
for(const [,id] of js.matchAll(/\$\('([^']+)'\)/g))assert(ids.includes(id),id)
const pages=[...html.matchAll(/data-tab="(\w+)"/g)].map(m=>m[1])
assert.equal(pages.length,14)
for(const page of pages)assert(html.includes('<section id="'+page+'"'))
const defs={}
for(const [,key] of source.matchAll(/(?:key: |untested\()"([a-z0-9_]+)"/g)){
  defs[key]={key,label:key,choices:['low','high'],launchOnly:key==='resolution'}
}
assert(Object.keys(defs).length>80)
const fields=new Map()
const nodes=Object.fromEntries(ids.map(id=>[id,{append(){}}]))
const cfg={launch:{}}
const ctx={
  defs,fields,cfg,document:{createElement:()=>({})},
  $:id=>nodes[id],row(page,key,label,choices,launch=false){
    assert(nodes[page],page)
    assert(!fields.has(key),'Duplicate setting '+key)
    if(launch){
      const field=key.replace(/[A-Z]/g,m=>'_'+m.toLowerCase())
      assert(config.includes('pub '+field+':'),key)
    }else assert(defs[key]&&!defs[key].launchOnly,key)
    fields.set(key,{page,launch})
  }
}
vm.runInNewContext(js.slice(js.indexOf('const effectOptions='),js.indexOf('function dirty()')),ctx)
ctx.buildSettings()
for(const key of Object.keys(defs)){
  if(!['desired_fps','graphics_quality_preset'].includes(key))assert(fields.has(key),key)
}
for(const [key,page] of Object.entries({
  shadowIsolation:'lighting',local_shadow_quality:'lighting',rt_dynamic_shadows:'lighting',
  descriptorBatch:'engine',hdr_paper_white:'display',frame_warp:'render',
  vehicle_lod_bias:'world',mirror_quality:'fxFields',dsInput:'pad'
}))assert.equal(fields.get(key)?.page,page,key)
for(const [key,original,selected,expected] of [
  ['keptMipsMb',null,'3072',3072],['dstorageCacheGb',4,'default',null],
  ['subrenderWorkers',8,'5',5],['shadowIsolation',true,'off',false],
  ['dsInput','auto','native','native']
]){
  cfg.launch[key]=original
  assert.equal(ctx.original(key,{launch:true}),String(original===true?'on':original??'default'))
  assert.equal(ctx.readField(key,{select:{value:selected}}),expected)
}
for(const id of ['recover','sky','visionTrial','trial'])nodes[id].value='baseline'
vm.runInNewContext('before=snapshot()',ctx)
assert(!ctx.launchEdited())
nodes.visionTrial.value='rtOffHd'
assert(ctx.launchEdited())
ctx.render=()=>{}
ctx.restoreLaunch()
assert(!ctx.launchEdited())
console.log(pages.length+' pages, '+fields.size+' settings. Catalogue, type conversion and profile rollback passed.')

// A profile override must never mutate the saved value.
for(const f of fields.values()){
  f.el={classList:{toggle:(_,on)=>{f.overridden=on}}}
}
ctx.currentPage='lighting'
ctx.recoveryMode=()=>'visionFlow'
ctx.isUltra=mode=>mode.startsWith('vision')
ctx.currentTrial=()=>'rtOffHd'
vm.runInNewContext(js.slice(js.indexOf('function markOverrides()'),js.indexOf("$('useSaved').onclick")),ctx)
ctx.markOverrides()
for(const key of ['resolution','frame_generation','vehicle_max_texture_quality','rt_dynamic_shadows','draw_scale']){
  assert(fields.get(key).overridden,key)
}
assert.equal(nodes.overrides.hidden,false)
assert(!fields.get('shadowIsolation').overridden)
ctx.recoveryMode=()=>'normal'
ctx.markOverrides()
assert.equal(nodes.overrides.hidden,true)
assert(![...fields.values()].some(f=>f.overridden))
console.log('Profile override indicators passed.')

Object.assign(cfg.launch,{nedSaved:true,nedQuality:'natural',nedWater:false})
ctx.markOverrides()
assert(fields.get('lighting_quality').overridden)
assert(!fields.get('water_quality').overridden)
assert(!fields.get('tree_tessellation_enabled').overridden)
assert(!fields.get('rt_dynamic_shadows').overridden)
fields.get('nedQuality').select={value:'cinematic'}
ctx.markOverrides()
assert(fields.get('tree_tessellation_enabled').overridden)
fields.get('nedQuality').select.value='off'
ctx.markOverrides()
assert(![...fields.values()].some(f=>f.overridden))
console.log('Saved scene layer indicators passed.')
