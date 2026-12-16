// Small SDR preview of Vice.fx. Colour only, excluding spatial sharpening.
function previewGrade(data, p) {
  if(!p || !p.Strength)return
  const {Strength:mix,Contrast=.12,Vibrance=.1,Warmth=.18,Shade=.3,Lift=.08,Shoulder=.16,
    Exposure=0,Sky=0,Balance=0,Vision=0,Marine=0,Foliage=0,Amber=0,Pink=0,Protect=0,Film=0,Atmosphere=0,Rolloff=0}=p
  const optics=Film!==0 || Atmosphere!==0 || Rolloff!==0
  const clamp=x=>Math.min(1,Math.max(x,0))
  const smooth=(a,b,x)=>{
    const t=clamp((x-a)/(b-a))
    return t*t*(3-2*t)
  }
  const luma=(r,g,b)=>.2126*r+.7152*g+.0722*b
  for(let i=0;i<data.length;i+=4){
    const r=data[i]/255,g=data[i+1]/255,b=data[i+2]/255
    const y=luma(r,g,b),mid=4*y*(1-y)
    const low=1-smooth(.04,.50,y),high=smooth(.48,.97,y)
    const bias=Contrast*(y-.5)+Lift*low-Shoulder*high*.44+Exposure*mid
    let curve=y+mid*Math.max(-.21,Math.min(.21,bias))
    const spread=Math.max(r,g,b)-Math.min(r,g,b)
    const sat=1+Vibrance*clamp(1-1.35*spread)
    const skin=smooth(.02,.14,r-b)*smooth(0,.09,g-b)
    const cool=mid*(1-.65*skin)*Shade*(1-high)
    const warm=mid*(1-.65*skin)*Warmth*(1-low)
    const blue=mid*Vision*Marine*smooth(.015,.26,.7*Math.min(b-r,g-r)+.3*(b-r))
    const green=mid*Vision*Foliage*smooth(.01,.21,Math.min(g-b,g-.85*r))
    const goldMask=smooth(.02,.25,Math.min(r-b,g-b))*smooth(-.07,.05,r-g)
    const skyMask=smooth(.012,.155,b-r)*smooth(-.02,.08,g-r)
    const leafMask=smooth(.018,.15,g-b)*smooth(-.085,.065,g-r)
    const n=1-smooth(.075,.29,spread)
    const gold=mid*Vision*Amber*goldMask
    const rose=mid*Vision*Pink*smooth(.015,.25,Math.min(r-g,b-g))
    const neutral=mid*Vision*Balance*n
    const sky=mid*Vision*Sky*skyMask
    const leaf=mid*Vision*Foliage*leafMask
    const anchor=Film*Vision*n
    const tint=1-.88*anchor, hue=1-.82*anchor
    let a=(r-y)*sat+tint*(-.054*cool+.098*warm)+hue*(-.045*neutral-.124*sky-.043*leaf-.092*blue-.044*green+.105*gold+.076*rose)
    let d=(g-y)*sat+tint*(+.009*cool+.023*warm)+hue*(+.006*neutral+.018*sky+.035*leaf+.097*blue+.032*green+.018*gold-.048*rose)
    let e=(b-y)*sat+tint*(+.068*cool-.078*warm)+hue*(+.079*neutral+.144*sky-.014*leaf+.009*blue+.019*green-.115*gold+.061*rose)
    let retain=1
    if(optics){
      const skyBlue=skyMask*smooth(.005,.145,b-g)
      const greens=leafMask*(1-goldMask)
      const sun=smooth(.4,.88,y)*(1-smooth(.85,1,y))
      const light=mid*Vision*Film*(1-.8*n), depth=mid*Vision*Atmosphere
      curve+=mid*Vision*(Film*(.045*low-.048*high+.017*mid)-Atmosphere*.048*skyBlue)
      retain=1-Rolloff*Vision*(.42*high+.19*smooth(.32,.80,spread))
      a=a+light*(.048*sun-.024*low)+depth*(.069*greens-.026*skyBlue)
      d=d+light*(.012*sun+.005*low)+depth*(-.015*greens+.005*skyBlue)
      e=e+light*(-.043*sun+.026*low)+depth*(-.043*greens+.045*skyBlue)
    }
    if(Vision>0){
      const v=luma(a,d,e)
      const face=skin*smooth(0,.13,r-g-.2*(g-b))*(1-smooth(.24,.53,r-g))*smooth(.03,.35,y)*Protect*Vision
      a=((a-v)*(1-face)+(r-y)*face)*retain
      d=((d-v)*(1-face)+(g-y)*face)*retain
      e=((e-v)*(1-face)+(b-y)*face)*retain
      const fit=clamp(Math.min((1-curve)/Math.max(.00001,a,d,e),curve/Math.max(.00001,-a,-d,-e)))
      const scale=1+(fit-1)*Vision
      a*=scale;d*=scale;e*=scale
    }
    data[i]=255*(r+mix*(clamp(curve+a)-r))
    data[i+1]=255*(g+mix*(clamp(curve+d)-g))
    data[i+2]=255*(b+mix*(clamp(curve+e)-b))
  }
}

let previewPixels, previewRequest=0
async function paintGrades(container, invoke){
  const request=++previewRequest
  const buttons=[...container.children]
  const looks=buttons.map(b=>b.dataset.look).filter(name=>name!=='Off')
  const grades=await invoke('grade_previews',{looks})
  const visible=()=>request===previewRequest && container.closest('dialog').open && !container.parentElement.hidden
  if(!visible())return
  if(!previewPixels){
    const image=new Image()
    image.src='reference.jpg'
    let gameplay=true
    try { await image.decode() } catch {
      gameplay=false
      image.src='boulevard.png'
      await image.decode()
    }
    if(!visible())return
    const ctx=buttons[0].querySelector('canvas').getContext('2d')
    // Use the local ungraded scene when bundled. Exclude the performance HUD.
    if(gameplay)ctx.drawImage(image,336,120,1584,554,0,0,240,84)
    else ctx.drawImage(image,0,image.height*.63,image.width*.241,image.height*.15,0,0,240,84)
    previewPixels=ctx.getImageData(0,0,240,84)
  }
  let frame, started=performance.now()
  for(const button of buttons){
    if(!visible())return
    const canvas=button.querySelector('canvas')
    const preset=grades[looks.indexOf(button.dataset.look)]
    const signature=JSON.stringify(preset||{})
    if(canvas.dataset.grade===signature)continue
    frame??=new ImageData(240,84)
    frame.data.set(previewPixels.data)
    // Yield within expensive previews, keeping the partially graded
    // pixels private until the full image is ready.
    const stride=frame.width*4*8
    for(let offset=0;offset<frame.data.length;offset+=stride){
      previewGrade(frame.data.subarray(offset,offset+stride),preset)
      if(performance.now()-started>=6){
        await new Promise(resolve=>requestAnimationFrame(resolve))
        if(!visible())return
        started=performance.now()
      }
    }
    canvas.getContext('2d').putImageData(frame,0,0)
    canvas.dataset.grade=signature
    if(performance.now()-started>=6){
      await new Promise(resolve=>requestAnimationFrame(resolve))
      started=performance.now()
    }
  }
}
