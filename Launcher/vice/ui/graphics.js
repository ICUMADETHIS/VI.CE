// Every choice uses the same field and validation path as the Advanced page.
function makeTier(name,resolution,cap,detail,distance,light,shadow,cache,consoleProfile='series-s'){
  return {name, values:{
    console:consoleProfile,resolution,frame_rate:cap,upscaler:'off',upscaler_mode:'default',
    frame_generation:'off',frame_warp:'off',texture_detail:detail,draw_scale:distance,
    lighting_quality:light,reflection_quality:light,water_quality:light,
    tree_quality:light,volumetrics_quality:shadow,local_shadow_quality:shadow,
    directional_shadow_quality:shadow,particle_quality:light,keptMipsMb:cache,
    nedSaved:'off',nedPack:'off',neural_rendering:'off'
  }}
}
const tiers = {
  potato:makeTier('Potato mode','1280x720','30','2 levels down','40%','low','low','512'),
  low:makeTier('Low spec','1664x936','30','1 level down','60%','medium','low','1024'),
  mid:makeTier('Mid spec','1920x1080','30','full','80%','medium','medium','1536'),
  high:makeTier('High spec','2560x1440','60','full','100%','high','medium','2048','series-x')
}
function matchingTier(read){
  return Object.entries(tiers).find(([,tier])=>Object.entries(tier.values).every(([key,value])=>read(key)===value))?.[0]
}
function stageTier(fields,id){
  const changes=Object.entries(tiers[id].values)
  for(const [key,value] of changes){
    const field=fields.get(key)
    if(!field || ![...field.select.options].some(o=>o.value===value))throw Error('Unsupported preset option: '+key+' / '+value)
  }
  for(const [key,value] of changes)fields.get(key).select.value=value
}
