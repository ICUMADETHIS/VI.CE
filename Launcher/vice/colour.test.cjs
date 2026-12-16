// Run with node colour.test.cjs [path to the Colour directory]
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const assert = require('node:assert/strict')
const {previewGrade} = vm.runInNewContext(fs.readFileSync('ui/colour.js','utf8')+'\n;({previewGrade})')
const dir=process.argv[2]||'effects'
const source=fs.readFileSync(path.join(dir,'Shaders','Vice.fx'),'utf8')
const uniforms=[...source.matchAll(/^uniform float (\w+)/gm)].map(x=>x[1])
const samples=[[95,162,226],[96,138,60],[194,135,99],[236,82,182],[29,32,38],[239,217,154]]
const outputs=new Set()
const bay=['Bayside','Afterdark']
const prism=['Solstice','Marina']
const coast=['Nocturne','Estuary',...prism,...bay,'Horizon','Sundown','Squall']
for(const name of [...coast,'Vision','Natural','Lagoon','Coastal','Neon','Night','Cinema','Sunset']){
  const ini=fs.readFileSync(path.join(dir,'Presets',name+'.ini'),'utf8')
  const techniques=name==='Nocturne'?'NocturneVision@Vice.fx':name==='Estuary'?'EstuaryVision@Vice.fx':prism.includes(name)?'PrismVision@Vice.fx':bay.includes(name)?'BayVision@Vice.fx':coast.includes(name)?'CoastVision@Vice.fx':name==='Vision'?'VisionUltra@Vice.fx':'ViceGrade@Vice.fx'
  assert.equal(ini.match(/^Techniques=(.*)$/m)[1],techniques)
  const p=Object.fromEntries([...ini.matchAll(/^(\w+)=(-?[\d.]+)\s*$/gm)].map(m=>[m[1],Number(m[2])]))
  for(const key of uniforms)assert(Number.isFinite(p[key]),name+' missing '+key)
  if(bay.includes(name))assert.equal(p.Detail,0,'extra full-resolution taps must stay disabled')
  if(name!=='Coastal')assert.equal(p.Detail,0)
  const rgb=(r,g,b)=>{
    const raw=[r,g,b,81]
    previewGrade(raw,p)
    assert.equal(raw.pop(),81)
    assert(raw.every(n=>n>=-1e-8 && n<=255+1e-8))
    return raw
  }
  assert.deepEqual(rgb(0,0,0),[0,0,0])
  assert.deepEqual(rgb(255,255,255).map(Math.round),[255,255,255])
  if(name==='Vision'){
    // Keep whites and greys near neutral and retain blue highlight headroom.
    for(const grey of [32,96,128,180,224]){
      const channels=rgb(grey,grey,grey)
      assert(Math.max(...channels)-Math.min(...channels)<6,'neutral tint too strong')
    }
    const [r,g,b]=rgb(95,162,226)
    assert(r<g && g<b && b<250,'blue sky clipping')
    const [red,green,blue]=rgb(194,135,99)
    assert(red>green && green>blue && red-green<70,'skin hue shifted')
    for(const field of ['Film','Atmosphere','Rolloff']){
      const base=[95,162,226,81]
      previewGrade(base,{...p,[field]:0})
      assert.notDeepEqual(base.slice(0,3),[r,g,b])
    }
  }else if(coast.includes(name)){
    assert(p.Surface>0 && p.Glint>0 && p.Zenith>0)
    assert(Math.abs(p.Front)<=1)
  }else{
    assert.equal(p.Film+p.Atmosphere+p.Rolloff,0)
  }
  let last=-1
  for(let i=0;i<256;i++){
    const [r,g,b]=rgb(i,i,i)
    const y=.2126*r+.7152*g+.0722*b
    assert(y>=last,name+' reverses luminance')
    last=y
  }
  const row=samples.map(c=>'#'+rgb(...c).map(n=>Math.round(n).toString(16).padStart(2,'0')).join('')).join(' ')
  console.log(name.padEnd(8),row)
  outputs.add(row)
  const identity=samples.flatMap(c=>[...c,255])
  const copy=identity.slice()
  previewGrade(copy,{...p,Strength:0})
  assert.deepEqual(copy,identity)
}
assert.equal(outputs.size,17)

// The canvas copies pixels synchronously. The next button can reuse that
// buffer, but must begin with the source even when its preset is Off.
async function checkGallery(){
  let allocated=0,decoded=0
  const source=new Uint8ClampedArray([95,162,226,255])
  const output=[]
  const ctx={
    Image:class{async decode(){decoded++}},
    ImageData:class{constructor(width){allocated++;this.width=width;this.data=new Uint8ClampedArray(4)}},
    performance:{now:()=>0}
  }
  const paint=vm.runInNewContext(fs.readFileSync('ui/colour.js','utf8')+'\n;paintGrades',ctx)
  const buttons=['Vision','Off'].map(look=>{
    const canvas={dataset:{},getContext:()=>({
      drawImage(){},getImageData:()=>({data:source}),
      putImageData(frame){output.push([...frame.data])}
    })}
    return {dataset:{look},querySelector:()=>canvas}
  })
  const container={children:buttons,parentElement:{hidden:false},closest:()=>({open:true})}
  const grades=async()=>[{Strength:1,Contrast:.35}]
  const stale=paint(container,grades)
  container.parentElement.hidden=true
  await stale
  assert.equal(decoded,0)
  container.parentElement.hidden=false
  await paint(container,grades)
  await paint(container,grades)
  assert.equal(decoded,1)
  assert.equal(allocated,1)
  assert.equal(output.length,2)
  assert.notDeepEqual(output[0],output[1])
  assert.deepEqual(output[1],[...source])
}
checkGallery().catch(error=>{console.error(error);process.exitCode=1})

// Sliced colour previews must give the same clamped pixels as one pass.
{
  const a=Uint8ClampedArray.from({length:240*84*4},(_,i)=>i%251)
  const b=a.slice()
  const preset={Strength:1,Vision:1,Film:.77,Atmosphere:.58,Rolloff:.82}
  previewGrade(a,preset)
  const stride=240*4*8
  for(let i=0;i<b.length;i+=stride)previewGrade(b.subarray(i,i+stride),preset)
  assert.deepEqual(a,b)
}
