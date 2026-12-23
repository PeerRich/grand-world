"use client";

import { useEffect, useRef, useState } from "react";
import { button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Direction } from "./direction";
import type { Dict } from "@/lib/i18n/en";

const CHANNELS = ["lit", "albedo", "normal", "roughness", "ao"] as const;

const FRAGMENT = `#version 300 es
precision highp float; uniform vec2 uSize; uniform float uSplit,uLight; uniform int uCh; out vec4 o;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
// Old brick, half covered by flaking plaster.
struct M{ vec3 a; float r,z,k; };
M mat(vec2 p){
  M m; vec2 b=p*vec2(2.35,6.4); float row=floor(b.y); b.x+=.5*mod(row,2.)+.05*h(vec2(row,2.));
  vec2 id=floor(b),f=fract(b)-.5; vec2 e=vec2(.5)-abs(f); e/=vec2(2.35,6.4);
  float wob=(fbm(p*9.)-.5)*.022; float d=min(e.x,e.y)+wob;
  float face=smoothstep(.008,.024,d); float pit=fbm(p*34.+id);
  float t=h(id); vec3 br=mix(vec3(.29,.105,.062),vec3(.44,.2,.115),t); br=mix(br,vec3(.17,.09,.075),step(.86,h(id+4.)));
  br*=.65+.7*pit; vec3 mo=vec3(.4,.365,.31)*(.65+.6*fbm(p*24.));
  m.a=mix(mo,br,face); m.z=face*(.55+.12*t)-.16*pit*face+.05*fbm(p*50.); m.r=mix(.95,.72+.2*pit,face); m.k=mix(.42,1.,smoothstep(.0,.035,d));
  float pl=fbm(p*1.15+vec2(3.1,1.7))+.16*fbm(p*7.)-.1*p.y; float cover=smoothstep(.565,.572,pl); float rim=smoothstep(.5,.565,pl);
  vec3 pc=mix(vec3(.56,.49,.36),vec3(.66,.6,.48),fbm(p*3.2)); pc*=.8+.32*fbm(p*17.); pc=mix(pc,pc*vec3(.66,.62,.55),smoothstep(.55,.8,fbm(p*vec2(6.,.8)+8.)));
  float crack=(1.-smoothstep(.0,.012,abs(fbm(p*2.6+11.)-.5)))*cover;
  m.a=mix(m.a,pc,cover)*(1.-.55*crack); m.z=mix(m.z,1.25+.09*fbm(p*12.)+.05*fbm(p*44.)-.35*crack,cover); m.r=mix(m.r,.6+.25*fbm(p*12.),cover);
  m.k=mix(m.k*mix(1.,.45,rim*(1.-cover)),1.-.5*crack,cover); return m;
}
vec3 nor(vec2 p){ float e=.0022; float a=mat(p).z; return normalize(vec3(a-mat(p+vec2(e,0)).z,a-mat(p+vec2(0,e)).z,.075)); }
vec3 lit(vec2 p,vec2 uv){ M m=mat(p); vec3 N=nor(p); float asp=uSize.x/uSize.y; vec3 P=vec3(uv.x*asp,uv.y,0.);
  vec3 L=vec3(uLight*asp,.86,.34)-P; float d2=dot(L,L); L/=sqrt(d2); vec3 V=vec3(0,0,1),H=normalize(L+V);
  float a=m.r*m.r, nh=max(dot(N,H),0.); float D=a*a/(3.1416*pow(nh*nh*(a*a-1.)+1.,2.)); float nl=max(dot(N,L),0.);
  float sh=1.; for(int i=1;i<9;i++){ float t=float(i)*.006; float z=mat(p+normalize(L.xy)*t*2.4).z; sh=min(sh,1.-smoothstep(0.,.35,z-m.z-t*L.z/length(L.xy)*16.)); }
  vec3 key=vec3(1.,.74,.45)*1.15/(d2+.12); return m.a*m.k*vec3(.1,.13,.16)+(m.a+vec3(.04)*D*.6)*nl*key*mix(.25,1.,sh); }
vec3 cap(vec2 uv,float asp){ // what a low-quality photo keeps: baked sun, blur, compression blocks
  vec2 q=uv*vec2(asp,1.); float g=230.; vec2 px=q*g; vec2 cell=floor(px/8.); vec3 c=vec3(0.); float w=0.;
  for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 d=vec2(x,y); float k=exp(-dot(d,d)*.32); c+=mat((q+d*.0052)*2.4).a*k; w+=k; } c/=w;
  float s=1.-smoothstep(-.02,.02,q.y-.95+q.x*.42+.05*sin(q.x*19.)); c*=mix(vec3(1.75,1.62,1.4),vec3(.42,.5,.62),s);
  c=mix(vec3(dot(c,vec3(.33))),c,.7)+.03; vec2 f=fract(px/8.)-.5; c+=(h(cell)-.5)*.05+(h(cell+9.)-.5)*.06*f.x+(h(cell+5.)-.5)*.06*f.y; c+=(n(px*1.3)-.5)*.045; return floor(c*44.+.5)/44.; }
void main(){ vec2 uv=gl_FragCoord.xy/uSize; float asp=uSize.x/uSize.y; vec2 p=uv*vec2(asp,1.)*2.4; vec3 c;
  if(uv.x<uSplit) c=cap(uv,asp);
  else if(uCh==0) c=lit(p,uv); else if(uCh==1) c=mat(p).a; else if(uCh==2){ o=vec4(nor(p)*.5+.5,1.); return; }
  else { M m=mat(p); o=vec4(vec3(uCh==3?m.r:m.k),1.); return; }
  c=c/(c+.55)*1.42; o=vec4(pow(max(c,0.),vec3(1./2.2)),1.); }`;

function setup(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true });
  if (!gl) return null;
  const program = gl.createProgram();
  const sources: [number, string][] = [
    [gl.VERTEX_SHADER, "#version 300 es\nvoid main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }"],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ];
  for (const [type, src] of sources) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(program, s);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error("Material demo shader failed:", gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);
  const at = (n: string) => gl.getUniformLocation(program, n);
  const u = { size: at("uSize"), split: at("uSplit"), light: at("uLight"), ch: at("uCh") };
  return (split: number, light: number, ch: number) => {
    const ratio = Math.min(devicePixelRatio, 1.5);
    const w = Math.round(canvas.clientWidth * ratio);
    const h = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    gl.viewport(0, 0, w, h);
    gl.uniform2f(u.size, w, h);
    gl.uniform1f(u.split, split);
    gl.uniform1f(u.light, light);
    gl.uniform1i(u.ch, ch);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

export function MaterialLab({ t }: { t: Dict["preview"]["pipe"] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const draw = useRef<ReturnType<typeof setup>>(null);
  const [split, setSplit] = useState(42);
  const [light, setLight] = useState(70);
  const [channel, setChannel] = useState<(typeof CHANNELS)[number]>("lit");
  const state = useRef({ split, light, channel });

  useEffect(() => {
    state.current = { split, light, channel };
    const frame = requestAnimationFrame(() => draw.current?.(split / 100, light / 100, CHANNELS.indexOf(channel)));
    return () => cancelAnimationFrame(frame);
  }, [split, light, channel]);

  useEffect(() => {
    const el = canvas.current!;
    const paint = () => {
      const s = state.current;
      draw.current?.(s.split / 100, s.light / 100, CHANNELS.indexOf(s.channel));
    };
    // Compile only when the demo is about to be seen.
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        draw.current = setup(el);
        paint();
      },
      { rootMargin: "300px" },
    );
    io.observe(el);
    const ro = new ResizeObserver(paint);
    ro.observe(el);
    return () => {
      io.disconnect();
      ro.disconnect();
    };
  }, []);

  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.type === "pointermove" && !(e.buttons & 1)) return;
    if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId);
    const r = e.currentTarget.getBoundingClientRect();
    setSplit(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)));
  };

  return (
    <Direction dir="ltr"><div dir="ltr">
      <div className="relative aspect-[4/5] cursor-ew-resize touch-pan-y select-none overflow-hidden rounded-md bg-ink sm:aspect-[21/10]" onPointerDown={drag} onPointerMove={drag}>
        <canvas aria-hidden="true" className="absolute inset-0 size-full" ref={canvas} />
        <div aria-hidden="true" className="-translate-x-1/2 absolute inset-y-0 w-0.5 bg-foreground" style={{ left: `${split}%` }}>
          <span className="-translate-x-1/2 -translate-y-1/2 absolute top-1/2 left-1/2 flex h-11 w-7 items-center justify-center gap-1 rounded-sm bg-foreground"><i className="h-4 w-px bg-ink" /><i className="h-4 w-px bg-ink" /></span>
        </div>
        <span className="absolute bottom-3 left-3 rounded-sm bg-ink px-2.5 py-1 font-semibold text-sm" hidden={split < 18}>{t.before}</span>
        <span className="absolute right-3 bottom-3 rounded-sm bg-ink px-2.5 py-1 font-semibold text-sm" hidden={split > 78}>{t.after}</span>
      </div>
      <div className="mt-6 grid gap-6 md:grid-cols-2 md:gap-10">
        <label className="block"><span className="text-muted-foreground">{t.split}</span><Slider className="py-3" getAriaLabel={() => t.split} onValueChange={(v) => setSplit(v as number)} value={split} /></label>
        <label className="block"><span className="text-muted-foreground">{t.light}</span><Slider className="py-3" disabled={channel !== "lit"} getAriaLabel={() => t.light} onValueChange={(v) => setLight(v as number)} value={light} /></label>
      </div>
      <div aria-label={t.channel} className="mt-4 flex flex-wrap gap-2" role="group">
        {CHANNELS.map((c) => (
          <button aria-pressed={c === channel} className={button({ variant: "outline", size: "sm", className: "aria-pressed:border-sodium aria-pressed:text-sodium" })} key={c} onClick={() => setChannel(c)} type="button">{t.channels[c]}</button>
        ))}
      </div>
    </div></Direction>
  );
}
