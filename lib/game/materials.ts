import * as THREE from "three";

/** The only spot light is the player's low beam: like a real one, it stops at about bumper height on a wall. */
const LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace(
  "getSpotLightInfo( spotLight, geometryPosition, directLight );",
  "getSpotLightInfo( spotLight, geometryPosition, directLight ); directLight.color*=1.-smoothstep(.7,1.7,vW.y);",
);

/** Uniforms shared by every material, so one write per frame relights the city. */
export const shared = {
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uFog: { value: new THREE.Color() },
  uFogSun: { value: new THREE.Color() },
  uZenith: { value: new THREE.Color() },
  uLamp: { value: 1 },
  uNight: { value: 0 },
  uTime: { value: 0 },
  uReflect: { value: null as THREE.Texture | null },
  uReflectMat: { value: new THREE.Matrix4() },
  uReflectOn: { value: 1 },
};

const NOISE = /* glsl */ `
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
// Rotated, incommensurate octaves, so the lattice never lines up with a street.
float grain(vec2 p){ mat2 r=mat2(.799,.602,-.602,.799); p=r*p; float s=vnoise(p)*.46; p=r*p*1.73+3.1; s+=vnoise(p)*.33; p=r*p*1.91+7.7; return s+vnoise(p)*.21; }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=mat2(1.62,1.22,-1.22,1.62)*p+17.1; a*=.5; } return s; }
`;

const COMMON = /* glsl */ `
varying vec3 vW; varying vec3 vWN;
uniform vec3 uSunDir,uFog,uFogSun; uniform float uLamp,uNight,uTime;
${NOISE}
// Street lamps repeat every 32 m on both axes, so their light is solved
// analytically instead of with thousands of point lights.
vec3 lampLight(vec3 p, vec3 n){
  vec2 s=mod(p.xz+48.,96.)-48.; vec2 c=abs(s); vec2 sg=sign(s);
  vec2 q=mod(p.zx,32.)-16.;
  float hy=7.3-p.y; if(hy<0.) return vec3(0.);
  vec3 a=vec3((5.6-c.x)*sg.x,hy,-q.x); vec3 b=vec3(-q.y,hy,(5.6-c.y)*sg.y);
  float da=dot(a,a), db=dot(b,b);
  float ia=max(dot(n,a),0.)*hy/(da*da), ib=max(dot(n,b),0.)*hy/(db*db);
  return vec3(1.,.62,.29)*(ia+ib)*165.;
}
`;

type Patch = { vertexHead?: string; vertexMain?: string; head?: string; color?: string; normal?: string; emissive?: string; surface?: boolean; occlusion?: string; coat?: string };

/** Adds world-space lamp light, canyon occlusion and directional fog to a standard material. */
export function patch<T extends THREE.MeshStandardMaterial>(mat: T, key: string, p: Patch = {}): T {
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vW; varying vec3 vWN;\n${p.vertexHead ?? ""}`)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vec4 gwp=vec4(position,1.); vec3 gwn=normal;
        #ifdef USE_INSTANCING
          gwp=instanceMatrix*gwp; gwn=mat3(instanceMatrix)*gwn;
        #endif
        vW=(modelMatrix*gwp).xyz; vWN=normalize(mat3(modelMatrix)*gwn);
        ${p.vertexMain ?? ""}`,
      );
    let f = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${COMMON}\n${p.head ?? ""}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${p.color ?? ""}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${p.normal ?? ""}`)
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*lampLight(vW,normalize(vWN))*uLamp;
        ${p.emissive ?? ""}`,
      )
      .replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>\n${p.coat ?? ""}`)
      .replace("#include <lights_fragment_begin>", LIGHTS)
      .replace(
        "#include <aomap_fragment>",
        `#include <aomap_fragment>
        float gwOcc=${p.occlusion ?? "mix(.42,1.,smoothstep(0.,45.,vW.y))"};
        reflectedLight.indirectDiffuse*=gwOcc; reflectedLight.indirectSpecular*=gwOcc;`,
      )
      .replace(
        "#include <fog_fragment>",
        `vec3 gwv=vW-cameraPosition; float gwd=length(gwv); gwv/=gwd;
        float gwf=1.-exp(-gwd*gwd*.0000052);
        gl_FragColor.rgb=mix(min(gl_FragColor.rgb,vec3(5.)),mix(uFog,uFogSun,pow(max(dot(gwv,uSunDir),0.),5.)),gwf);`,
      );
    if (p.surface) {
      f = f
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor=gRough;")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor=gMetal;");
    }
    shader.fragmentShader = f;
  };
  return mat;
}

export function facadeMaterial() {
  return patch(new THREE.MeshStandardMaterial({ envMapIntensity: 1 }), "gw-facade", {
    surface: true,
    vertexHead: "attribute vec2 aMeta; varying vec2 vUv2; varying float vDim; varying vec2 vMeta; varying float vTop;",
    vertexMain: /* glsl */ `
      vec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      vTop=step(.5,abs(normal.y)); vMeta=aMeta;
      bool xf=abs(normal.x)>.5; vDim=xf?sc.z:sc.x;
      vUv2=vec2(((xf?position.z:position.x)+.5)*vDim, vW.y);`,
    head: /* glsl */ `
      varying vec2 vUv2; varying float vDim; varying vec2 vMeta; varying float vTop;
      float gRough, gMetal, gGlass; vec3 gEmit; vec2 gCell;
      // Ray/box intersection against a virtual room behind each pane.
      vec3 room(vec2 uv, vec2 size, vec3 ray, float id, float px, out float lum){
        float depth=4.5; vec3 inv=1./max(abs(ray),vec3(1e-3));
        float tx=(ray.x>0.?size.x-uv.x:uv.x)*inv.x, ty=(ray.y>0.?size.y-uv.y:uv.y)*inv.y, tz=depth*inv.z;
        float t=min(tz,min(tx,ty)); vec3 hit=vec3(uv,0.)+ray*t;
        vec3 wall=mix(vec3(.62,.54,.44),vec3(.42,.5,.55),step(.62,fract(id*7.13)));
        lum=mix(1.,.35,hit.z/depth);
        if(t==ty){ if(ray.y>0.){ vec2 g=abs(fract(hit.xz*vec2(.6,.55))-.5); lum=g.x<.12&&g.y<.3?4.5:.55; } else { wall*=.35; } } else if(size.y>4.) wall*=.55+.5*smoothstep(0.,3.4,hit.y);
        else if(t==tz){ float f=step(hit.y,.9+.9*h21(vec2(id,floor(hit.x*1.3)))); wall*=mix(1.,.3,f); }
        // Shelving and stock on the back and side walls of ground-floor rooms.
        if(size.y>4.&&t!=ty&&hit.y<2.7&&fract(id*11.)<.4){ vec2 k=vec2(t==tz?hit.x:hit.z,hit.y)*vec2(5.5,2.6)+id*9.; vec2 kf=fract(k); float it=h21(floor(k)+id);
          wall=mix(vec3(.1,.075,.05),mix(vec3(.3,.22,.15),vec3(it,h21(floor(k)+3.)*.8,h21(floor(k)+8.)*.5),.14)*(.35+.6*it)*(.55+.45*smoothstep(.0,.3,kf.y))*(1.-.6*smoothstep(.4,.95,kf.y))*(.6+.4*sin(kf.x*3.14))*mix(1.,.6,hit.z/depth),step(.12,kf.y)*step(.08,kf.x)*step(kf.y,.45+.5*it));
          wall=mix(wall,vec3(.13,.095,.065)*mix(1.,.6,hit.z/depth),smoothstep(.18,.6,px*7.)); }
        else if(size.y>4.){ // Counter with goods, pendant lamps and a darker dado.
          if(t!=ty){ wall*=mix(vec3(.5,.42,.34),vec3(1.),smoothstep(1.25,1.3,hit.y)); vec2 fr=abs(fract(vec2(t==tz?hit.x:hit.z,hit.y-1.5)*vec2(.62,.7)+id)-.5); if(hit.y>1.6&&hit.y<2.9&&max(fr.x,fr.y)<.3) wall*=.35+.5*h21(floor(vec2(t==tz?hit.x:hit.z,hit.y-1.5)*vec2(.62,.7)+id)+id); }
          float tc=1.7*inv.z; vec3 q=vec3(uv,0.)+ray*tc; if(tc<t&&q.y<1.05&&q.x>size.x*.3){ wall=vec3(.2,.13,.08)*(.6+.8*vnoise(q.xy*vec2(1.5,14.)*(1.-smoothstep(.2,.7,px*14.))))+step(.99,q.y)*.25; lum=.8; }
          for(int i=0;i<2;i++){ vec2 lp=vec2(size.x*(.42+.34*float(i)),2.75); vec2 lq=(vec2(uv)+ray.xy*(1.8*inv.z))-lp; if(1.8*inv.z<t+.01){ wall+=vec3(3.,2.3,1.4)*(1.-smoothstep(.09,.13,length(lq))); wall*=1.-.8*step(abs(lq.x),.012)*step(0.,lq.y); } }
        }
        return wall;
      }`,
    color: /* glsl */ `
      float sd=vMeta.x, st=vMeta.y; gEmit=vec3(0.); gMetal=0.; gGlass=0.; gCell=vec2(0.);
      float grime=fbm(vUv2*vec2(.9,.12)+sd*40.), fine=vnoise(vUv2*6.);
      vec3 wall; gRough=.86;
      if(st<.5){ // brick
        vec2 b=vUv2*vec2(4.,12.); b.x+=.5*mod(floor(b.y),2.); vec2 bf=abs(fract(b)-.5);
        float w=max(fwidth(b.x),fwidth(b.y)); float mortar=mix(max(smoothstep(.42,.48,bf.x),smoothstep(.36,.46,bf.y)),.25,smoothstep(.25,.8,w));
        vec3 brick=mix(vec3(.2,.085,.055),vec3(.27,.17,.115),fract(sd*5.3));
        brick*=mix(.7+.6*h21(floor(b)),1.,smoothstep(.25,.8,w)); wall=mix(brick,vec3(.25,.235,.21),mortar);
      } else if(st<1.5) wall=mix(vec3(.24,.235,.225),vec3(.36,.345,.315),fract(sd*3.7));
      else if(st<2.5){ wall=mix(vec3(.045,.05,.055),vec3(.14,.145,.15),fract(sd*9.1)); gRough=.38; }
      else if(st<3.5) wall=mix(vec3(.4,.36,.29),vec3(.3,.28,.25),fract(sd*4.9));
      else wall=vec3(.19,.19,.185)*(.7+.6*fract(sd*13.));
      wall*=(.62+.62*grime)*(.92+.16*fine);
      wall*=mix(.55,1.,smoothstep(0.,2.2,vW.y));

      if(vTop>.5){ wall=vec3(.075,.075,.073)*(.6+.9*fbm(vW.xz*.6)); gRough=.95; gMetal=0.; }
      else if(st<3.5){
        bool shop=vUv2.y<4.8; float fh=shop?4.8:3.6; float y0=shop?0.:4.8;
        float want=st>1.5&&st<2.5?1.7:(st<.5?2.7:3.1); if(shop) want=5.2;
        float bays=max(1.,floor(vDim/want)), bw=vDim/bays;
        vec2 cell=vec2(floor(vUv2.x/bw),floor((vUv2.y-y0)/fh)+(shop?-9.:0.));
        vec2 uv=vec2(mod(vUv2.x,bw),mod(vUv2.y-y0,fh)); vec2 sz=vec2(bw,fh);
        gCell=cell;
        float face=dot(vWN,vec3(1.,0.,2.)); float id=h21(cell+vec2(sd*91.+face*3.,sd*37.));
        vec2 lo,hi;
        if(shop){ lo=vec2(.3,.55); hi=vec2(bw-.3,3.5); }
        else if(st<.5){ lo=vec2(bw*.24,.9); hi=vec2(bw*.76,2.95); }
        else if(st<1.5){ lo=vec2(.22,.95); hi=vec2(bw-.22,2.9); }
        else if(st<2.5){ lo=vec2(.045,.55); hi=vec2(bw-.045,3.52); }
        else { lo=vec2(bw*.27,.6); hi=vec2(bw*.73,3.05); }
        vec2 aa=max(fwidth(vUv2),vec2(1e-4));
        vec2 e=smoothstep(lo-aa,lo+aa,uv)*(1.-smoothstep(hi-aa,hi+aa,uv));
        float g=e.x*e.y;
        float blur=smoothstep(.35,1.1,max(aa.x/bw,aa.y/fh)*1.6);
        g=mix(g,(hi.x-lo.x)*(hi.y-lo.y)/(bw*fh),blur);
        // mullions and sill
        if(!shop&&st<1.8){ float m=abs(uv.x-bw*.5); g*=mix(smoothstep(.02,.02+aa.x,m),1.,blur); g*=mix(smoothstep(.02,.02+aa.y,abs(uv.y-2.25)),1.,blur);
          float sill=step(lo.y-.16,uv.y)*step(uv.y,lo.y)*step(lo.x-.1,uv.x)*step(uv.x,hi.x+.1); wall=mix(wall,wall*1.5+.03,sill*(1.-blur)); }
        if(shop){ // Door bay on one side, transom above, slim frames between the panes.
          float dw=min(1.15,bw*.32), dx=uv.x-.3; float fr=max(1.-smoothstep(.035,.035+aa.x,abs(dx-dw)),1.-smoothstep(.03,.03+aa.y,abs(uv.y-2.75)));
          fr=max(fr,(1.-smoothstep(.02,.02+aa.x,abs(dx-dw-(bw-.6-dw)*.5)))*step(dw,dx)); fr=max(fr,step(dx,dw)*step(uv.y,.85));
          fr=max(fr,step(abs(dx-dw+.16),.018)*step(abs(uv.y-1.35),.3)); wall=mix(wall,vec3(.03,.032,.034),g*(1.-blur)); fr=clamp(fr,0.,1.)*(1.-blur)*g; g*=1.-fr; gRough=mix(gRough,.4,fr); }
        vec3 vd=normalize(vW-cameraPosition); vec3 nn=normalize(vWN);
        vec3 tang=abs(nn.x)>.5?vec3(0,0,1):vec3(1,0,0);
        vec3 ray=vec3(dot(vd,tang),vd.y,max(-dot(vd,nn),.02));
        float lum; vec3 rm=room(uv,sz,ray,id,max(aa.x,aa.y)*1.6,lum);
        float occupied=shop?step(.25,id):step(1.-mix(.08,.34,uNight),id);
        vec3 tint=mix(vec3(1.,.66,.34),vec3(.84,.93,1.),step(.68,fract(id*31.7)));
        float blind=(shop?0.:1.)*step(.6,fract(id*17.3))*step(hi.y-(hi.y-lo.y)*fract(id*53.1)*.8,uv.y);
        float slat=.75+.25*step(.3,fract(uv.y*9.)); vec3 inside=mix(rm*lum,vec3(.5,.42,.32)*.55*mix(slat,.9,blur),blind);
        float power=(shop?.68:.56)*(.3+1.1*fract(id*71.))*mix(.16,1.,uNight);
        gEmit=inside*tint*occupied*power*g;
        gEmit+=rm*.018*g*(1.-uNight*.8);
        if(shop){ // sign fascia: colour only, never lettering
          float band=step(3.72,uv.y)*step(uv.y,4.4)*step(.3,uv.x)*step(uv.x,bw-.3)*(1.-blur);
          float pk=fract(id*3.3); vec3 sc=pk<.35?vec3(.95,.62,.24):pk<.6?vec3(.9,.86,.74):pk<.8?vec3(.12,.5,.36):vec3(.72,.14,.07);
          wall=mix(wall,sc*.12,band); gEmit+=sc*band*step(.45,id)*uNight*.9*step(.12,abs(uv.y-4.06));
        }
                float lintel=smoothstep(hi.y-.4,hi.y,uv.y)*g; 
        diffuseColor.rgb=mix(wall,vec3(.018,.022,.025),g); gRough=mix(gRough,.07,g); gMetal=mix(gMetal,.0,g); gGlass=g;
        gEmit*=1.-.55*lintel;
      }
      if(vTop>.5||st>3.5) diffuseColor.rgb=wall;`,
    normal: /* glsl */ `
      if(gGlass>.01){ vec2 j=vec2(h21(gCell+vMeta.x*17.),h21(gCell.yx+vMeta.x*29.))-.5; normal=normalize(normal+vec3(j*.035*gGlass,0.)); }`,
    emissive: `totalEmissiveRadiance+=gEmit;`,
    occlusion: "mix(.3,1.,smoothstep(0.,60.,vW.y))*(1.+gGlass*1.6)",
  });
}

/** `slab` is the raised pavement; otherwise the roadway. */
export function groundMaterial(slab: boolean) {
  return patch(new THREE.MeshStandardMaterial({ envMapIntensity: 1 }), slab ? "gw-slab" : "gw-road", {
    surface: true,
    vertexHead: `${slab ? "attribute float aPark; varying float vPark;" : ""} varying vec4 vR; uniform mat4 uReflectMat;`,
    vertexMain: `${slab ? "vPark=aPark;" : ""} vR=uReflectMat*vec4(vW.x,0.,vW.z,1.);`,
    head: /* glsl */ `
      ${slab ? "varying float vPark;" : ""} varying vec4 vR; uniform sampler2D uReflect; uniform float uReflectOn;
      float gRough,gMetal,gWet;
      float band(float x,float a,float b){ float w=max(fwidth(x),1e-4); return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x)); }`,
    color: /* glsl */ `
      gMetal=0.; vec2 p=vW.xz; vec2 s=mod(p+48.,96.)-48.; vec2 c=abs(s);
      float big=fbm(p*.055), med=fbm(p*.7), grit=grain(p*31.);
      float gritFade=1.-smoothstep(.2,1.2,fwidth(p.x*22.)+fwidth(p.y*22.));
      ${
        slab
          ? /* glsl */ `
      vec2 g=abs(fract(p/1.2)-.5); float gw=max(fwidth(p.x),fwidth(p.y))/1.2;
      float joint=smoothstep(.485-gw,.5,max(g.x,g.y))*(1.-smoothstep(.15,.6,gw));
      vec3 col=vec3(.2,.195,.185)*(.62+.6*med)*(.9+.2*h21(floor(p/1.2)));
      col*=1.-.55*joint; float edge=min(c.x,c.y); col=mix(col,vec3(.27,.265,.25)*(.7+.4*med),1.-step(7.32,edge));
      gWet=(.25+.5*smoothstep(.5,.68,big))*mix(.2,1.,uNight); gRough=mix(.9,.35,gWet);
      if(vPark>.5&&edge>11.){ float path=1.-smoothstep(1.5,1.6,abs(s.x-s.y));
        col=mix(vec3(.028,.05,.017)*(.5+1.1*med)*(.7+.6*mix(.5,grit,gritFade)),vec3(.2,.17,.12)*(.6+.6*med),path); gWet=0.; gRough=.95; }`
          : /* glsl */ `
      vec3 col=vec3(.036,.037,.039)*(.65+.7*med)*(1.+(grit-.5)*1.7*gritFade);
      vec2 patchId=floor(p/vec2(7.,11.)); col*=.88+.24*h21(patchId);
      // Crack sealant: a warped contour, broken up so it never closes into a loop.
      float tar=abs(vnoise(p*.35+9.+(vec2(vnoise(p*1.9),vnoise(p.yx*1.9+4.))-.5)*1.2)-.5); col*=mix(1.,mix(.78,1.,smoothstep(.0,.012+fwidth(tar),tar)),smoothstep(.6,.7,vnoise(p*.23+31.)));
      float zs=step(c.x,7.)*step(12.8,c.y), xs=step(c.y,7.)*step(12.8,c.x);
      float dz=step(fract(p.y/8.),.5), dx=step(fract(p.x/8.),.5);
      float m=zs*(band(c.x,-.1,.075)*dz+band(c.x,4.62,4.72))+xs*(band(c.y,-.1,.075)*dx+band(c.y,4.62,4.72));
      float cz=band(c.y,7.6,10.8)*band(abs(fract(c.x/1.3)-.5),-.1,.24)*step(c.x,6.6);
      float cx=band(c.x,7.6,10.8)*band(abs(fract(c.y/1.3)-.5),-.1,.24)*step(c.y,6.6);
      m+=cz+cx+band(c.y,12.1,12.5)*step(c.x,4.6)*step(0.,-s.x*s.y)+band(c.x,12.1,12.5)*step(c.y,4.6)*step(0.,s.x*s.y);
      col=mix(col,vec3(.42,.41,.38),clamp(m,0.,1.)*(.35+.5*smoothstep(.3,.6,med)));
      // Rain dries off by day and only the puddles stay.
      gWet=mix(.5*smoothstep(.76,.84,big+.16*med),.3+.68*smoothstep(.45,.66,big+.16*med),uNight); col*=mix(mix(vec3(2.3,1.95,1.55),vec3(1.),uNight),vec3(.6),gWet); gRough=mix(mix(.96,.8,uNight),.12,gWet);`
      }
      diffuseColor.rgb=col;`,
    emissive: /* glsl */ `
      { vec3 vd=normalize(cameraPosition-vW); float fr=.035+.965*pow(clamp(1.-vd.y,0.,1.),4.2);
        vec2 ripple=(vec2(vnoise(vW.xz*3.1),vnoise(vW.zx*3.7+5.))-.5); float rough=1.-gWet;
        float gr=grain(vW.xz*37.); float far=length(vW-cameraPosition);
        gr=mix(.5,gr,1.-smoothstep(6.,24.,far));
        vec2 ruv=vR.xy/vR.w+ripple*vec2(.006,.012)*(.3+rough);
        // Each tap reads the mip level as tall as the gap between taps, so the streak has no holes to fill with noise.
        vec3 r=vec3(0.); float spread=.006+.026*rough; float lod=max(0.,log2(spread*float(textureSize(uReflect,0).y))+.5);
        for(int i=0;i<9;i++){ float k=float(i)-4.; r+=min(textureLod(uReflect,clamp(ruv+vec2(0.,k*spread),.002,.998),lod).rgb,vec3(2.2)); }
        totalEmissiveRadiance+=r*.17*(.7+.3*gr)*fr*gWet*uReflectOn*${slab ? ".55" : "1.15"}; }`,
    occlusion: "mix(mix(.75,.42,uNight),.25,gWet*uReflectOn)",
  });
}

export function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: shared,
    vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vD; uniform vec3 uSunDir,uFog,uFogSun,uZenith; uniform float uNight,uTime; ${NOISE}
      void main(){
        vec3 d=normalize(vD); float up=max(d.y,0.); float s=max(dot(d,uSunDir),0.);
        vec3 hor=mix(uFog,uFogSun,pow(s,5.));
        vec3 col=mix(hor,uZenith,pow(smoothstep(0.,.62,up),.55));
        vec2 cp=d.xz/(up+.14); float cl=fbm(cp*1.1+uTime*.004), wisp=fbm(cp*vec2(.7,2.6)+3.);
        float cover=smoothstep(.46,.78,cl*.65+wisp*.4)*smoothstep(.02,.22,up);
        vec3 lit=mix(uZenith*1.1+uFog*.45,uFogSun*1.1+uFog*.2,pow(s,3.)*.8+.04);
        col=mix(col,lit,cover*.75);
        col+=uFogSun*pow(s,260.)*.5*(1.-cover*.7)+vec3(1.,.72,.42)*smoothstep(.99955,.9998,s)*3.*step(.0,uSunDir.y+.02)*(1.-cover*.8);
        vec2 sp=d.xz/(up+.4)*190.; float star=step(.9965,h21(floor(sp)))*(1.-smoothstep(.1,.5,length(fract(sp)-.5)));
        col+=star*(1.-smoothstep(-.22,.02,uSunDir.y))*.35*(1.-cover)*smoothstep(.1,.4,up);
        gl_FragColor=vec4(col,1.);
      }`,
  });
}

const KEYS: [number, number[], number[], number[]][] = [
  [-0.28, [0.006, 0.012, 0.026], [0.026, 0.034, 0.045], [0.034, 0.038, 0.046]],
  [-0.08, [0.012, 0.04, 0.072], [0.062, 0.088, 0.1], [0.4, 0.2, 0.07]],
  [0.05, [0.05, 0.13, 0.2], [0.2, 0.25, 0.26], [0.82, 0.46, 0.18]],
  [0.25, [0.12, 0.24, 0.48], [0.46, 0.54, 0.62], [0.72, 0.62, 0.46]],
  [0.8, [0.13, 0.3, 0.58], [0.6, 0.7, 0.78], [0.85, 0.85, 0.8]],
];

/** Writes sun direction, sky and fog colours for an hour of day (0–24). */
export function setTimeOfDay(hour: number, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight) {
  const a = ((hour - 6) / 12) * Math.PI;
  const el = Math.sin(a);
  shared.uSunDir.value.set(Math.cos(a), el * 0.85, 0.05 + 0.4 * Math.max(0, el) ** 2).normalize();
  let k = 0;
  while (k < KEYS.length - 2 && el > KEYS[k + 1][0]) k++;
  const [e0, z0, h0, s0] = KEYS[k];
  const [e1, z1, h1, s1] = KEYS[k + 1];
  const t = Math.min(1, Math.max(0, (el - e0) / (e1 - e0)));
  const mix = (c: THREE.Color, x: number[], y: number[]) =>
    c.setRGB(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t, THREE.LinearSRGBColorSpace);
  mix(shared.uZenith.value, z0, z1);
  mix(shared.uFog.value, h0, h1);
  mix(shared.uFogSun.value, s0, s1);

  const night = 1 - THREE.MathUtils.smoothstep(el, -0.05, 0.3);
  shared.uNight.value = night;
  shared.uLamp.value = 1 - THREE.MathUtils.smoothstep(el, 0.06, 0.24);

  if (el > 0) {
    sun.position.copy(shared.uSunDir.value);
    sun.color.setRGB(1, 0.55 + 0.4 * Math.min(1, el * 2.2), 0.28 + 0.6 * Math.min(1, el * 1.8));
    sun.intensity = (4.4 + 2 * el) * THREE.MathUtils.smoothstep(el, 0, 0.12);
  } else {
    sun.position.set(0.4, 0.8, 0.3);
    sun.color.setRGB(0.55, 0.68, 1);
    sun.intensity = 0.16 * THREE.MathUtils.smoothstep(-el, 0, 0.2);
  }
  hemi.color.copy(shared.uZenith.value).lerp(shared.uFog.value, 0.5);
  // Shade under a clear sky is cool, not blue: pull the fill toward its own grey by day.
  const grey = hemi.color.r * 0.3 + hemi.color.g * 0.5 + hemi.color.b * 0.2;
  hemi.color.lerp(new THREE.Color(grey, grey, grey), 0.8 * (1 - night));
  hemi.groundColor.copy(shared.uFog.value).multiplyScalar(0.25);
  // Open sky lights the street well before the sun clears the roofs.
  hemi.intensity = 0.55 + 1.75 * Math.max(0, el) ** 0.35;
}
