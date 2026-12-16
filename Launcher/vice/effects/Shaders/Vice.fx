// VICE / NED - NED Vision. SDR, colour and optics, no depth dependency.
uniform float Strength < ui_type="slider"; ui_min=0.0; ui_max=1.0; ui_label="Mix"; > = 0.85;
uniform float Contrast < ui_type="slider"; ui_min=-0.3; ui_max=0.45; > = 0.12;
uniform float Vibrance < ui_type="slider"; ui_min=-0.4; ui_max=0.5; > = 0.10;
uniform float Warmth < ui_type="slider"; ui_min=-1.0; ui_max=1.0; > = 0.18;
uniform float Shade < ui_type="slider"; ui_min=-1.0; ui_max=1.0; ui_label="Shadow tint"; > = 0.30;
uniform float Lift < ui_type="slider"; ui_min=-0.2; ui_max=0.25; ui_label="Shadow recovery"; > = 0.08;
uniform float Shoulder < ui_type="slider"; ui_min=0.0; ui_max=0.4; ui_label="Highlight compression"; > = 0.16;
uniform float Detail < ui_type="slider"; ui_min=0.0; ui_max=0.8; ui_label="Local contrast"; > = 0.0;
// Defaults keep earlier Coastal files compatible.
uniform float Vision < ui_type="slider"; ui_min=0.0; ui_max=1.0; ui_category="NED Vision"; ui_label="Colour separation"; > = 0.0;
uniform float Marine < ui_type="slider"; ui_min=-1.0; ui_max=1.0; ui_category="NED Vision"; ui_label="Blue to turquoise"; > = 0.0;
uniform float Foliage < ui_type="slider"; ui_min=-1.0; ui_max=1.0; ui_category="NED Vision"; ui_label="Leaf greens"; > = 0.0;
uniform float Amber < ui_type="slider"; ui_min=-1.0; ui_max=1.0; ui_category="NED Vision"; ui_label="Amber light"; > = 0.0;
uniform float Pink < ui_type="slider"; ui_min=-1.0; ui_max=1.0; ui_category="NED Vision"; ui_label="Pink lights"; > = 0.0;
uniform float Protect < ui_type="slider"; ui_min=0.0; ui_max=1.0; ui_category="NED Vision"; ui_label="Protect skin hues"; > = 0.0;
uniform float Exposure < ui_type="slider"; ui_min=-0.18; ui_max=0.18; ui_label="Midtone light"; > = 0.0;
uniform float Sky < ui_type="slider"; ui_min=-1.0; ui_max=1.0; ui_label="Clear blues"; > = 0.0;
uniform float Balance < ui_type="slider"; ui_min=-1.0; ui_max=1.0; ui_label="Daylight balance"; > = 0.0;
uniform float Film < ui_type="slider"; ui_min=0.0; ui_max=1.0; ui_category="NED Vision"; ui_label="Daylight and shadow balance"; > = 0.0;
uniform float Atmosphere < ui_type="slider"; ui_min=0.0; ui_max=1.0; ui_category="NED Vision"; ui_label="Sky depth and olive greens"; > = 0.0;
uniform float Rolloff < ui_type="slider"; ui_min=0.0; ui_max=1.0; ui_category="NED Vision"; ui_label="Bright colour roll-off"; > = 0.0;
// NED Vision 3.0. Classify the existing daylight, never draw a fixed sky
// onto the screen. Alpha in the softened light buffer carries local luma.
uniform float Zenith < ui_type="slider"; ui_min=0.0; ui_max=1.0; ui_category="Coast"; ui_label="Sky density"; > = 0.0;
uniform float Front < ui_type="slider"; ui_min=-1.0; ui_max=1.0; ui_category="Coast"; ui_label="Storm to sunset"; > = 0.0;
uniform float Air < ui_type="slider"; ui_min=0.0; ui_max=1.0; ui_category="Coast"; ui_label="Daylight diffusion"; > = 0.0;
uniform float Surface < ui_type="slider"; ui_min=0.0; ui_max=1.0; ui_category="Coast"; ui_label="Surface definition"; > = 0.0;
uniform float Glint < ui_type="slider"; ui_min=0.0; ui_max=1.0; ui_category="Coast"; ui_label="Specular contrast"; > = 0.0;
texture2D Source : COLOR;
sampler2D Frame { Texture=Source; AddressU=CLAMP; AddressV=CLAMP; };
float luma(float3 c) {return dot(c,float3(.2126,.7152,.0722));}
// Constant arguments let the compiler remove the luma dot product per tint.
float3 hueAxis(float3 tint) { return tint-luma(tint); }
void Fullscreen(uint id: SV_VertexID,out float4 pos:SV_Position,out float2 uv:TEXCOORD){
 uv=float2((id<<1)&2,id&2);
 pos=float4(uv*float2(2,-2)+float2(-1,1),0,1);
}
// Quarter-resolution radiance and neighbourhood luminance. This technique
// is independent so the other presets still pay for the colour pass only.
uniform float Glow < ui_type="slider"; ui_min=0.0; ui_max=0.5; ui_category="NED Vision"; ui_label="Sun and lamp bloom"; > = 0.12;
uniform float Clarity < ui_type="slider"; ui_min=0.0; ui_max=0.5; ui_category="NED Vision"; ui_label="Wide local contrast"; > = 0.16;
texture2D Radiance { Width=BUFFER_WIDTH/4; Height=BUFFER_HEIGHT/4; Format=RGBA8; };
texture2D Horizontal { Width=BUFFER_WIDTH/4; Height=BUFFER_HEIGHT/4; Format=RGBA8; };
texture2D DiffuseLight { Width=BUFFER_WIDTH/4; Height=BUFFER_HEIGHT/4; Format=RGBA8; };
sampler2D Lights { Texture=Radiance; AddressU=CLAMP; AddressV=CLAMP; };
sampler2D Across { Texture=Horizontal; AddressU=CLAMP; AddressV=CLAMP; };
sampler2D SoftLight { Texture=DiffuseLight; AddressU=CLAMP; AddressV=CLAMP; };
float4 brightSample(float2 uv){
 float3 c=tex2D(Frame,uv).rgb;
 float y=luma(c);
 float light=.65*y+.35*max(c.r,max(c.g,c.b));
 return float4(c*smoothstep(.63,.97,light),y);
}
float4 ExtractLight(float4 pos:SV_Position,float2 uv:TEXCOORD):SV_Target{
 float2 d=float2(BUFFER_RCP_WIDTH,BUFFER_RCP_HEIGHT);
 return .25*(brightSample(uv+d)+brightSample(uv-d)+brightSample(uv+d*float2(1,-1))+brightSample(uv+d*float2(-1,1)));
}
float4 diffuse5(sampler2D sourceTex,float2 uv,float2 stepUV){
 return tex2D(sourceTex,uv)*.227028
       +(tex2D(sourceTex,uv+stepUV*1.384615)+tex2D(sourceTex,uv-stepUV*1.384615))*.316216
       +(tex2D(sourceTex,uv+stepUV*3.230769)+tex2D(sourceTex,uv-stepUV*3.230769))*.070270;
}
float4 SpreadX(float4 pos:SV_Position,float2 uv:TEXCOORD):SV_Target{
 return diffuse5(Lights,uv,float2(4*BUFFER_RCP_WIDTH,0));
}
float4 SpreadY(float4 pos:SV_Position,float2 uv:TEXCOORD):SV_Target{
 return diffuse5(Across,uv,float2(0,4*BUFFER_RCP_HEIGHT));
}
float4 opticsInput(float2 uv){
 float4 raw=tex2D(Frame,uv), soft=tex2D(SoftLight,uv);
 float y=luma(raw.rgb);
 float contrast=clamp(y-soft.a,-.065,.065)*4*y*(1-y)*Clarity;
 // Only spread bright detail into darker surroundings. Protect flat sky and black.
 float3 halo=max(soft.rgb-raw.rgb*smoothstep(.57,.94,y),0);
 float3 light=Glow*halo*(1-raw.rgb)*(.45+.55*smoothstep(.0,.18,y));
 return float4(saturate(raw.rgb+Strength*(contrast+light)),raw.a);
}
float4 applyGrade(float4 raw, float2 uv){
 float y=luma(raw.rgb);
 float mid=4*y*(1-y);
 float3 chroma=raw.rgb-y;
 float spread=max(raw.r,max(raw.g,raw.b))-min(raw.r,min(raw.g,raw.b));
 float low=1-smoothstep(.04,.50,y);
 float high=smoothstep(.48,.97,y);
 // Steeper midtones and a gentle roll-off, without moving black and white.
 float bias=Contrast*(y-.5)+Lift*low-Shoulder*high*.44+Exposure*mid;
 float curve=y+mid*clamp(bias,-.21,.21);
 float3 saturated=chroma*(1+Vibrance*saturate(1-1.35*spread));
 float3 c=raw.rgb;
 float skin=smoothstep(.02,.14,raw.r-raw.b)*smoothstep(.0,.09,raw.g-raw.b);
 float weight=mid*(1-.65*skin);
 float cool=weight*Shade*(1-high), warm=weight*Warmth*(1-low);
 const float3 coldAxis=float3(-.054,.009,.068), hotAxis=float3(.098,.023,-.078);
 // Soft, overlapping hue keys. No depth, scene history or extra frame reads.
 [branch] if(Vision>0.0){
   float blue=smoothstep(.015,.26,min(raw.b-raw.r,raw.g-raw.r)*.70+(raw.b-raw.r)*.30);
   float green=smoothstep(.01,.21,min(raw.g-raw.b,raw.g-raw.r*.85));
   float gold=smoothstep(.02,.25,min(raw.r-raw.b,raw.g-raw.b))*smoothstep(-.07,.05,raw.r-raw.g);
   float rose=smoothstep(.015,.25,min(raw.r-raw.g,raw.b-raw.g));
   float face=skin*smoothstep(.0,.13,raw.r-raw.g-.2*(raw.g-raw.b))*(1-smoothstep(.24,.53,raw.r-raw.g))*smoothstep(.03,.35,y);
   // Remove the tan cast from low-chroma surfaces without cooling faces.
   float neutral=1-smoothstep(.075,.29,spread);
   float skyMask=smoothstep(.012,.155,raw.b-raw.r)*smoothstep(-.02,.08,raw.g-raw.r);
   float leaf=smoothstep(.018,.15,raw.g-raw.b)*smoothstep(-.085,.065,raw.g-raw.r);
   float3 hue=Balance*neutral*hueAxis(float3(-.045,.006,.079))
             +Sky*skyMask*hueAxis(float3(-.124,.018,.144))
             +leaf*Foliage*hueAxis(float3(-.043,.035,-.014))
             +blue*Marine*hueAxis(float3(-.092,.097,.009))
             +green*Foliage*hueAxis(float3(-.044,.032,.019))
             +gold*Amber*hueAxis(float3(.105,.018,-.115))
             +rose*Pink*hueAxis(float3(.076,-.048,.061));
   // Broad colour keys, independent of screen location or time of day.
   // Separate cyan water from blue sky and keep white paint and clouds neutral.
   float daylight=Film*Vision;
   float depth=Atmosphere*Vision;
   float skyBlue=skyMask*smoothstep(.005,.145,raw.b-raw.g);
   float greens=leaf*(1-gold);
   float sun=smoothstep(.4,.88,y)*(1-smoothstep(.85,1.0,y));
   float anchor=daylight*neutral;
   hue*=1.0-anchor*.82;
   hue+=Film*(sun*hueAxis(float3(.048,.012,-.043))
         +low*hueAxis(float3(-.024,.005,.026)))*(1.0-.8*neutral)
         +Atmosphere*(greens*hueAxis(float3(.069,-.015,-.043))
                    +skyBlue*hueAxis(float3(-.026,.005,.045)));
   // Hold the black point, open dark midtones, deepen blue and soften sunlit whites.
   curve+=mid*(daylight*(.045*low-.048*high+.017*mid)
                   -depth*.048*skyBlue);
   float tint=1.0-.88*anchor;
   float roll=Rolloff*Vision*(.42*high+.19*smoothstep(.32,.80,spread));
   // Preserve luminance as hue changes and keep saturated signs inside SDR.
   float3 delta=saturated+tint*(cool*hueAxis(coldAxis)+warm*hueAxis(hotAxis))+mid*Vision*hue;
   delta=lerp(delta,chroma,face*Protect*Vision)*(1.0-roll);
   float peak=max(delta.r,max(delta.g,delta.b));
   float trough=min(delta.r,min(delta.g,delta.b));
   float fit=min(1.0,min((1.0-curve)/max(peak,.00001),curve/max(-trough,.00001)));
   c=curve+delta*lerp(1.0,saturate(fit),Vision);
 } else {
   c=curve+saturated+cool*coldAxis+warm*hotAxis;
 }
 // One sample when Detail is zero. Optional four neighbours for restrained edge contrast.
 [branch] if(Detail>0.001){
   float2 d=float2(BUFFER_RCP_WIDTH,BUFFER_RCP_HEIGHT)*1.5;
   float3 avg=(tex2Dlod(Frame,float4(uv+d,0,0)).rgb+tex2Dlod(Frame,float4(uv-d,0,0)).rgb+
    tex2Dlod(Frame,float4(uv+float2(d.x,-d.y),0,0)).rgb+tex2Dlod(Frame,float4(uv+float2(-d.x,d.y),0,0)).rgb)*.25;
   c+=clamp(y-luma(avg),-.038,.038)*mid*Detail;
 }
 return float4(lerp(raw.rgb,saturate(c),Strength),raw.a);
}
// Combine light and grading before writing SDR. Avoid a full-screen colour
// copy, another scene sample and the intermediate 8-bit quantisation.
float4 Ultra(float4 pos:SV_Position,float2 uv:TEXCOORD):SV_Target{
 [branch] if(Strength<=0.0) return tex2D(Frame,uv);
 return applyGrade(opticsInput(uv),uv);
}
float4 Grade(float4 pos:SV_Position,float2 uv:TEXCOORD):SV_Target{
 float4 raw=tex2D(Frame,uv);
 [branch] if(Strength<=0.0) return raw;
 return applyGrade(raw,uv);
}
// Restrained four-tap detail. Avoid boosting hard HUD edges, near-black
// noise, silhouettes and pixels already near the display ceiling.
float surfaceDetail(float2 uv, float y) {
 float2 d=float2(BUFFER_RCP_WIDTH, BUFFER_RCP_HEIGHT);
 float4 n=float4(luma(tex2D(Frame,uv+float2(d.x,0)).rgb),
                 luma(tex2D(Frame,uv-float2(d.x,0)).rgb),
                 luma(tex2D(Frame,uv+float2(0,d.y)).rgb),
                 luma(tex2D(Frame,uv-float2(0,d.y)).rgb));
 float hi=max(max(n.x,n.y),max(n.z,n.w));
 float lo=min(min(n.x,n.y),min(n.z,n.w));
 float span=max(hi,y)-min(lo,y);
 float band=smoothstep(.009,.046,span)*(1-smoothstep(.15,.41,span));
 float highPass=y-dot(n,float4(.25,.25,.25,.25));
 return clamp(highPass,-.046,.046)*band*smoothstep(.04,.22,y)*(1-smoothstep(.78,.97,y));
}
float4 CoastLight(float4 pos:SV_Position,float2 uv:TEXCOORD):SV_Target {
 float4 src=tex2D(Frame,uv);
 [branch] if(Strength<=0) return src;
 float4 localLight=tex2D(SoftLight,uv);
 float y=luma(src.rgb);
 float dy=y-localLight.a;
 float daylight=smoothstep(.23,.66,localLight.a);
 float bright=smoothstep(.52,.87,y);
 float cloud=1-smoothstep(.02,.18,abs(dy));
 float blue=smoothstep(.025,.19,src.b-src.r)*smoothstep(.005,.11,src.g-src.r);
 float sun=max(Front,0), storm=max(-Front,0);
 float sky=daylight*cloud*blue;
 float3 marine=float3(-.115,-.027,.037);
 float3 airColour=lerp(float3(.79,.88,1),float3(1,.76,.57),sun);
 float3 skyShift=marine*Zenith+sun*float3(.20,.032,-.035)
                 -storm*float3(.052,.097,.136);
 float3 c=src.rgb+sky*skyShift;
 // Tint light falling through mist, including sky colours reflected in water.
 float veil=Air*daylight*cloud*(1-bright)*.095;
 c=lerp(c,airColour,veil);
 c+=bright*daylight*cloud*(1-blue)*(.052*sun*float3(1,.35,-.85)-.075*storm);
 float3 radiance=max(localLight.rgb-src.rgb*smoothstep(.55,.96,y),0);
 float3 scatter=Glow*radiance*airColour*(1-src.rgb)*smoothstep(.005,.17,y);
 float micro=0;
 [branch] if(Surface!=0) micro=surfaceDetail(uv,y)*Surface;
 float spec=Glint*smoothstep(.045,.30,dy)*bright*.22*(1-y);
 float broad=clamp(dy,-.065,.065)*4*y*(1-y)*Clarity;
 c=saturate(c+micro+spec+broad+scatter);
 // Apply the preset mix once, including all optics. Preserve black, white and alpha.
 float4 graded=applyGrade(float4(c,src.a),uv);
 float endpoint=smoothstep(0,.032,y)*(1-smoothstep(.94,1,y));
 return float4(lerp(src.rgb,graded.rgb-(1-Strength)*(c-src.rgb),endpoint),src.a);
}
// Lightweight local lighting. Reuse quarter-resolution luminance and
// radiance instead of four full-resolution neighbours. The scene sample
// carries detail and alpha. Neither the clock nor a depth buffer is needed.
// Downweight the axis across an edge. Limit the correction to the local
// brightness range so thin details cannot introduce new extrema.
float prismDetail(float2 uv,float y) {
 float2 d=float2(BUFFER_RCP_WIDTH,BUFFER_RCP_HEIGHT);
 float2 a=float2(luma(tex2D(Frame,uv+d.xy*float2(1,0)).rgb),
                 luma(tex2D(Frame,uv+d.xy*float2(0,1)).rgb));
 float2 b=float2(luma(tex2D(Frame,uv-d.xy*float2(1,0)).rgb),
                 luma(tex2D(Frame,uv-d.xy*float2(0,1)).rgb));
 float2 diff=max(abs(a-y),abs(b-y));
 float2 w=.018+diff.yx;
 float hp=y-.5*dot(w,a+b)/(w.x+w.y);
 float lo=min(y,min(min(a.x,a.y),min(b.x,b.y)));
 float hi=max(y,max(max(a.x,a.y),max(b.x,b.y)));
 float gate=smoothstep(.012,.048,hi-lo)*(1-smoothstep(.15,.32,hi-lo));
 return clamp(hp,max(-.036,lo-y),min(.036,hi-y))*gate;
}
float4 adaptiveLight(float2 uv, float4 src, bool prism) {
 float4 soft=tex2D(SoftLight,uv);
 float y=luma(src.rgb);
 float delta=y-soft.a;
 float dark=1-smoothstep(.10,.45,soft.a);
 float sun=smoothstep(.28,.75,soft.a);
 float envelope=4*y*(1-y);
 // Restrict shadow recovery to dark midtones. Avoid grey blacks, halos on
 // silhouettes, and excessive sharpening of isolated light sources.
 float shadow=(1-smoothstep(.16,.48,y))*smoothstep(.025,.18,y);
 float recovery=dark*shadow*(.022+.09*Lift);
 float roll=smoothstep(.65,.99,y)*sun*Shoulder*.24*envelope;
 float band=1-smoothstep(.055,.20,abs(delta));
 float local=clamp(delta,-.048,.048)*(Clarity+.19*Surface)*band*envelope;
 float sky=smoothstep(.025,.20,src.b-src.r)*smoothstep(.015,.12,src.g-src.r)
           *sun*band*(1-smoothstep(.74,.98,y));
 float3 gradient=float3(-.085,-.027,.016)*sky*Zenith;
 float3 mist=lerp(float3(.79,.89,1),float3(1,.86,.70),saturate(.5+Front*.5));
 float3 spread=max(soft.rgb-src.rgb*smoothstep(.49,.84,y),0);
 float3 light=mist*spread*Glow*(1-src.rgb)*smoothstep(.01,.12,y);
 float spec=Glint*smoothstep(.07,.36,delta)*smoothstep(.5,.85,y)*(1-y)*.14;
 float3 c=src.rgb+gradient+light+spec+recovery-roll+local;
 c=lerp(c,mist,.053*Air*sun*band*envelope);
 if(prism) {
   float leaf=smoothstep(.015,.14,src.g-max(src.r,src.b));
   float water=smoothstep(.025,.22,min(src.g,src.b)-src.r);
   float3 tint=leaf*hueAxis(float3(.026,.018,-.046))
              +water*hueAxis(float3(-.042,.022,.013));
   float chroma=max(src.r,max(src.g,src.b))-min(src.r,min(src.g,src.b));
   c+=tint*envelope*(1-smoothstep(.32,.66,chroma));
   [branch] if(Surface!=0) c+=Surface*prismDetail(uv,y)*envelope;
 }
 float4 graded=applyGrade(float4(saturate(c),src.a),uv);
 float mixWeight=smoothstep(.005,.045,y)*(1-smoothstep(.92,1,y));
 return float4(lerp(src.rgb,graded.rgb-(1-Strength)*(saturate(c)-src.rgb),mixWeight),src.a);
}
float4 BayLight(float4 pos:SV_Position,float2 uv:TEXCOORD):SV_Target {
 float4 src=tex2D(Frame,uv);
 [branch] if(Strength<=0) return src;
 return adaptiveLight(uv,src,false);
}
float4 PrismLight(float4 pos:SV_Position,float2 uv:TEXCOORD):SV_Target {
 float4 src=tex2D(Frame,uv);
 [branch] if(Strength<=0) return src;
 return adaptiveLight(uv,src,true);
}
technique PrismVision < ui_label="NED Vision 3.2 | Colour and detail"; > {
 pass { VertexShader=Fullscreen; PixelShader=ExtractLight; RenderTarget=Radiance; }
 pass { VertexShader=Fullscreen; PixelShader=SpreadX; RenderTarget=Horizontal; }
 pass { VertexShader=Fullscreen; PixelShader=SpreadY; RenderTarget=DiffuseLight; }
 pass { VertexShader=Fullscreen; PixelShader=PrismLight; }
}
technique BayVision < ui_label="NED Vision 3.1 | Adaptive light"; > {
 pass { VertexShader=Fullscreen; PixelShader=ExtractLight; RenderTarget=Radiance; }
 pass { VertexShader=Fullscreen; PixelShader=SpreadX; RenderTarget=Horizontal; }
 pass { VertexShader=Fullscreen; PixelShader=SpreadY; RenderTarget=DiffuseLight; }
 pass { VertexShader=Fullscreen; PixelShader=BayLight; }
}
technique CoastVision < ui_label="NED Vision 3 | Atmosphere and surface"; > {
 pass { VertexShader=Fullscreen; PixelShader=ExtractLight; RenderTarget=Radiance; }
 pass { VertexShader=Fullscreen; PixelShader=SpreadX; RenderTarget=Horizontal; }
 pass { VertexShader=Fullscreen; PixelShader=SpreadY; RenderTarget=DiffuseLight; }
 pass { VertexShader=Fullscreen; PixelShader=CoastLight; }
}
technique VisionUltra < ui_label="NED Vision | Ultra | Light and colour"; > {
 pass { VertexShader=Fullscreen; PixelShader=ExtractLight; RenderTarget=Radiance; }
 pass { VertexShader=Fullscreen; PixelShader=SpreadX; RenderTarget=Horizontal; }
 pass { VertexShader=Fullscreen; PixelShader=SpreadY; RenderTarget=DiffuseLight; }
 pass { VertexShader=Fullscreen; PixelShader=Ultra; }
}
technique ViceGrade < ui_label="NED Vision | SDR"; > {
 pass { VertexShader=Fullscreen; PixelShader=Grade; }
}

// Estuary separates local detail from broad glare. The two eighth-size
// passes collect bright neighbourhoods and a second luminance scale.
// This is a lens approximation. Neither depth nor motion vectors are required.
texture2D EstuaryX { Width=BUFFER_WIDTH/8; Height=BUFFER_HEIGHT/8; Format=RGBA16F; };
texture2D EstuaryY { Width=BUFFER_WIDTH/8; Height=BUFFER_HEIGHT/8; Format=RGBA16F; };
sampler2D EstuaryLine { Texture=EstuaryX; AddressU=CLAMP; AddressV=CLAMP; };
sampler2D EstuaryField { Texture=EstuaryY; AddressU=CLAMP; AddressV=CLAMP; };
float4 EstuaryWide(float4 pos:SV_Position,float2 uv:TEXCOORD):SV_Target {
 return diffuse5(SoftLight,uv,float2(16*BUFFER_RCP_WIDTH,0));
}
float4 EstuaryVeil(float4 pos:SV_Position,float2 uv:TEXCOORD):SV_Target {
 return diffuse5(EstuaryLine,uv,float2(0,12*BUFFER_RCP_HEIGHT));
}
float4 EstuaryLens(float4 pos:SV_Position,float2 uv:TEXCOORD):SV_Target {
 float4 src=tex2D(Frame,uv);
 [branch] if(Strength<=0) return src;
 float4 base=adaptiveLight(uv,src,true);
 float4 wide=tex2D(EstuaryField,uv);
 float4 nearLight=tex2D(SoftLight,uv);
 float y=luma(src.rgb);
 // Bound the gain on silhouettes, UI whites, deep blacks and large sky gradients.
 float mid=smoothstep(.025,.16,y)*(1-smoothstep(.74,.99,y));
 float edge=1-smoothstep(.05,.23,abs(y-nearLight.a));
 float broad=clamp(nearLight.a-wide.a,-.09,.09);
 float night=1-smoothstep(.08,.50,wide.a);
 float3 warm=float3(1,.78,.57);
 float3 halo=max(wide.rgb-nearLight.rgb*.62,0);
 float3 lens=Glow*halo*(1+night)*lerp(float3(1,1,1),warm,.42+.28*night);
 float3 adjusted=base.rgb+(lens*(1-base.rgb)+Clarity*broad*edge)*mid*Strength;
 return float4(saturate(adjusted),src.a);
}
technique EstuaryVision < ui_label="NED Vision | Estuary optics"; > {
 pass { VertexShader=Fullscreen; PixelShader=ExtractLight; RenderTarget=Radiance; }
 pass { VertexShader=Fullscreen; PixelShader=SpreadX; RenderTarget=Horizontal; }
 pass { VertexShader=Fullscreen; PixelShader=SpreadY; RenderTarget=DiffuseLight; }
 pass { VertexShader=Fullscreen; PixelShader=EstuaryWide; RenderTarget=EstuaryX; }
 pass { VertexShader=Fullscreen; PixelShader=EstuaryVeil; RenderTarget=EstuaryY; }
 pass { VertexShader=Fullscreen; PixelShader=EstuaryLens; }
}

// Nocturne. Separate street lamps and saturated signs from diffuse surfaces.
// Radiance in RGB, neighbourhood luminance in A. Reuse the Estuary targets.
float4 NightEmitter(float2 uv){
 float3 c=tex2D(Frame,uv).rgb;
 float y=luma(c);
 float peak=max(c.r,max(c.g,c.b));
 float gate=smoothstep(.50,.96,lerp(y,peak,.64));
 return float4(c*c*gate,y);
}
float4 NightExtract(float4 pos:SV_Position,float2 uv:TEXCOORD):SV_Target{
 float2 p=float2(BUFFER_RCP_WIDTH,BUFFER_RCP_HEIGHT);
 float2 q=p*float2(-1,1);
 return .25*(NightEmitter(uv+p)+NightEmitter(uv-p)+NightEmitter(uv+q)+NightEmitter(uv-q));
}
float4 NocturneLens(float4 pos:SV_Position,float2 uv:TEXCOORD):SV_Target{
 float4 raw=tex2D(Frame,uv);
 [branch] if(Strength<=0) return raw;
 float4 closeField=tex2D(SoftLight,uv);
 float4 farField=tex2D(EstuaryField,uv);
 float y=luma(raw.rgb);
 float night=1-smoothstep(.13,.47,farField.a);
 // Keep daytime and transitions neutral. Dark interiors can also qualify.
 float4 graded=applyGrade(raw,uv);
 float3 c=lerp(raw.rgb,graded.rgb,night);
 float cover=smoothstep(.009,.085,y)*(1-smoothstep(.64,.99,y));
 float3 pools=closeField.rgb*.7+farField.rgb*.3;
 float energy=luma(pools);
 float lamp=smoothstep(.006,.11,energy);
 float chroma=max(raw.r,max(raw.g,raw.b))-min(raw.r,min(raw.g,raw.b));
 float shade=(1-lamp)*(1-smoothstep(.13,.41,chroma));
 float toe=1-smoothstep(.085,.42,y);
 // Cool, neutral unlit surfaces. Keep road markings and faces legible.
 float3 dusk=shade*toe*float3(-.016,-.006,.008);
 float local=clamp(y-closeField.a,-.06,.06);
 float detail=Clarity*local*(1-smoothstep(.07,.25,abs(y-closeField.a)));
 float glint=Glint*smoothstep(.08,.40,y-closeField.a)*smoothstep(.28,.70,y)*.085;
 // A tight core and wider scatter. Colour comes from the emitter.
 float3 core=max(closeField.rgb-.46*raw.rgb*raw.rgb,0);
 float3 haze=max(farField.rgb-.28*closeField.rgb,0);
 float3 bloom=Glow*(1.20*core+1.65*haze);
 bloom=bloom/(1+4*bloom);
 float warm=smoothstep(.002,.065,pools.r-pools.b);
 bloom*=lerp(float3(.93,.98,1),float3(1.12,.94,.74),warm);
 float3 surface=dusk+detail+glint+Surface*prismDetail(uv,y)*.55;
 float3 finalRGB=c+night*Strength*(cover*surface+bloom*(1-c)*(1-smoothstep(.55,.98,y)));
 return float4(saturate(finalRGB),raw.a);
}
technique NocturneVision < ui_label="NED Vision | Nocturne"; > {
 pass { VertexShader=Fullscreen; PixelShader=NightExtract; RenderTarget=Radiance; }
 pass { VertexShader=Fullscreen; PixelShader=SpreadX; RenderTarget=Horizontal; }
 pass { VertexShader=Fullscreen; PixelShader=SpreadY; RenderTarget=DiffuseLight; }
 pass { VertexShader=Fullscreen; PixelShader=EstuaryWide; RenderTarget=EstuaryX; }
 pass { VertexShader=Fullscreen; PixelShader=EstuaryVeil; RenderTarget=EstuaryY; }
 pass { VertexShader=Fullscreen; PixelShader=NocturneLens; }
}
