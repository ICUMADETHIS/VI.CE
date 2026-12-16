const fs=require('node:fs'), assert=require('node:assert/strict'), vm=require('node:vm')
const {tiers,matchingTier,stageTier}=vm.runInNewContext(fs.readFileSync('ui/graphics.js','utf8')+'\n;({tiers,matchingTier,stageTier})')
const {definitions,config}=JSON.parse(fs.readFileSync(process.argv[2],'utf8'))
const fields=new Map(definitions.map(d=>[d.key,{select:{options:['default',...d.choices].map(value=>({value}))}}]))
for(const [key,value] of Object.entries(config.launch)){
 if(!fields.has(key))fields.set(key,{select:{options:(typeof value==='boolean'?['off','on']:key==='console'?['series-s','series-x']:key==='keptMipsMb'?['512','1024','1536','2048']:['off']).map(value=>({value}))}})
}
const cases=[]
assert.deepEqual(Object.keys(tiers),['potato','low','mid','high'])
for(const name of Object.keys(tiers)){
 stageTier(fields,name)
 assert.equal(matchingTier(k=>fields.get(k).select.value),name)
 const c=structuredClone(config),changes={}
 for(const [k,v] of Object.entries(tiers[name].values)){
   if(Object.hasOwn(c.launch,k))c.launch[k]=typeof c.launch[k]==='boolean'?v==='on':k==='keptMipsMb'?Number(v):v
   else changes[k]=v
 }
 cases.push([c,changes])
}
fields.delete('water_quality')
assert.throws(()=>stageTier(fields,'potato'),/water_quality/)
assert.equal(fields.get('resolution').select.value,'2560x1440')
fs.writeFileSync(process.argv[3],JSON.stringify(cases))
console.log('Four preset mappings and atomic staging passed')
