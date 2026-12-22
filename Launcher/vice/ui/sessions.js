// Keep a small local history. No save paths, player data or full log lines.
function recentSessions(){
  try{
    const rows=JSON.parse(localStorage.getItem('viceSessions')||'[]')
    return Array.isArray(rows)?rows.filter(r=>r && Number.isFinite(r.fps)).slice(0,12):[]
  }catch{return []}
}
function saveSession(report,label,detail,failed){
  const row={...report,label,detail,failed,at:Date.now()}
  try{localStorage.setItem('viceSessions',JSON.stringify([row,...recentSessions()].slice(0,12)))}
  catch(error){console.warn('Session history unavailable',error)}
}
function compareSession(row,older){
  // Avoid mixing short shutdowns, different render inputs and interrupted runs.
  const measured=r=>!r.editedLighting && !r.failed && r.seconds>=30 && Number.isFinite(r.hitches) && r.input
  if(!measured(row))return ''
  const prior=older.find(r=>measured(r) && r.input===row.input && r.label===row.label && r.detail===row.detail)
  if(!prior)return ''
  const rate=r=>60*r.hitches/r.seconds
  const delta=n=>(n>0?'+':'')+n.toFixed(1)
  return 'Previous run with this mode, cache and input · '+delta(row.fps-prior.fps)+' base FPS · '+delta(rate(row)-rate(prior))+' hitches/min'
}
function showSessions(container){
  const rows=recentSessions()
  container.replaceChildren()
  const add=(parent,tag,text)=>{
    const node=document.createElement(tag)
    node.textContent=launcherDisplayText(text)
    parent.append(node)
    return node
  }
  if(!rows.length){
    add(container,'h2','No measured sessions yet')
    add(container,'p','Play with DLSS enabled, then close the game normally to see your results.')
    return
  }
  for(const [index,r] of rows.entries()){
    const item=add(container,'details','')
    item.open=index===0
    const summary=add(item,'summary','')
    const title=add(summary,'span','')
    add(title,'strong',r.label)
    const date=new Date(r.at).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
    add(title,'small',[date,r.detail,r.failed?'Interrupted':null].filter(Boolean).join(' · '))
    add(summary,'b',r.fps.toFixed(1)+' base FPS')
    // Closed history rows only need a heading until the user expands them.
    if(index===0)renderMetrics(item,r,rows.slice(index+1))
    else item.ontoggle=()=>{
      if(!item.open)return
      item.ontoggle=null
      renderMetrics(item,r,rows.slice(index+1))
    }
  }
  function renderMetrics(item,r,older){
    const grid=add(item,'div','')
    const mb=value=>value==null?'—':value.toLocaleString('en-GB')+' MB'
    const metric=(key,value)=>{
      const col=add(grid,'span','')
      add(col,'small',key)
      add(col,'strong',value)
    }
    metric('Render input',r.input||'—')
    metric('2× FG samples',r.samples?r.fg+' / '+r.samples:'—')
    metric('Worst frame',Number(r.worst).toFixed(1)+' ms')
    metric('Hitches ≥100 ms',r.hitches)
    metric('Peak VRAM',mb(r.vram||null))
    metric('Texture cache',mb(r.textures))
    metric('Min. headroom',mb(r.headroom))
    metric('Measured',Math.floor(r.seconds/60)+'m '+r.seconds%60+'s')
    if(r.windows>0){
      const tail=r.p99Windows>0?' · '+r.paced+'/'+r.p99Windows+' also held p99 at or below 33.33 ms':''
      add(item,'p','30+ base FPS in '+r.atTarget+'/'+r.windows+' intervals'+tail)
    }
    add(item,'p','Waits ≥50 ms during hitches · Pipeline '+r.pipeline+' · Translation '+r.translation+' · Reflex '+r.reflex+' · GPU '+r.gpu)
    if(Number.isFinite(r.slow) && r.seconds>0){
      add(item,'p','Logged frames ≥65 ms · '+r.slow+' ('+(60*r.slow/r.seconds).toFixed(1)+'/min) · Includes '+r.hitches+' ≥100 ms')
    }
    if(r.editedLighting){
      add(item,'p','Lighting changed in game. Each result follows the listed change and excludes the transition interval.')
      for(const part of r.lighting||[]){
        add(item,'p',part.change+' · '+Number(part.fps).toFixed(1)+' base FPS over '+part.seconds+'s')
      }
    }
    const comparison=compareSession(r,older)
    if(comparison)add(item,'p',comparison)
    if(r.prepared!=null)add(item,'p',r.prepared.toLocaleString('en-GB')+' pipelines ready '+r.startup+'s after launch')
  }
}
