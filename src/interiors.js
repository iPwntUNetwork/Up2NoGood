import { MAT } from './core.js';
/* Rooms behind glass. The pane itself is flat; the fragment shader follows the view ray into a box behind it,
   so shelves, counters, blinds and ceilings shift correctly as the camera moves. No extra geometry. */
const VS = 'varying vec3 vIp,vId;flat varying vec2 vSz;flat varying float vSd;';
const NOISE = `float h1(float n){return fract(sin(n*12.9898)*43758.5453);}float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float bx(vec2 p,vec2 c,vec2 h){vec2 d=abs(p-c)-h;return max(d.x,d.y);}float aa(float d){float w=fwidth(d)+.002;return 1.-smoothstep(-w,w,d);}
vec3 pal(float n){return n<.14?vec3(.62,.16,.12):n<.28?vec3(.78,.52,.16):n<.42?vec3(.16,.32,.42):n<.56?vec3(.82,.78,.68):n<.7?vec3(.22,.38,.26):n<.84?vec3(.12,.12,.15):vec3(.55,.33,.42);}`;
const SHOP = `vec3 room(vec3 o,vec3 d,vec2 sz,float s){float W=sz.x*.5,H=sz.y,D=4.2;d.z=min(d.z,-.02);vec3 q=vec3(d.x>0.?W-o.x:-W-o.x,d.y>0.?H-o.y:-o.y,-D)/(vec3(abs(d.x)<1e-4?1e-4:d.x,abs(d.y)<1e-4?1e-4:d.y,d.z));float t=min(q.x,min(q.y,q.z));vec3 p=o+d*t;float kind=floor(h1(s)*4.);
vec3 wall=mix(vec3(.72,.66,.55),pal(h1(s+3.))*.7+.18,step(.45,h1(s+5.))),c;float k=clamp(-p.z/D,0.,1.);
if(t==q.z){c=wall*.8;vec2 g=vec2(p.x,p.y);if(kind<2.){/* shelving */vec2 cell=vec2(.16+.1*h1(s+2.),.42);vec2 id=floor(g/cell),f=fract(g/cell);float n=h2(id+s);float item=step(.1,f.x)*step(f.x,.9)*step(.12,f.y)*step(f.y,.35+.5*n);c=mix(vec3(.2,.14,.09),pal(h2(id+s*1.7))*1.1,item);c=mix(c,vec3(.36,.25,.15),step(f.y,.09));c=mix(c,wall*.8,step(2.2,g.y));}
else if(kind<3.){/* cafe counter and menu board */c=mix(c,vec3(.07,.08,.08),aa(bx(g,vec2(0.,2.1),vec2(W*.62,.34))));c+=vec3(.5,.48,.4)*step(.6,fract(g.y*9.))*step(.35,h2(floor(g*vec2(14.,9.))))*aa(bx(g,vec2(0.,2.1),vec2(W*.56,.27)));c=mix(c,vec3(.34,.21,.12)*(.8+.2*step(.08,fract(g.x*5.))),step(g.y,1.05));c=mix(c,vec3(.75,.72,.66),step(abs(g.y-1.07),.035));}
else{/* framed pictures */float x=mod(g.x+W,1.1)-.55;c=mix(c,vec3(.12,.1,.09),aa(bx(vec2(x,g.y),vec2(0.,1.6),vec2(.36,.46))));c=mix(c,pal(h2(vec2(floor((g.x+W)/1.1),s))),aa(bx(vec2(x,g.y),vec2(0.,1.6),vec2(.31,.41))));}}
else if(t==q.y){if(d.y>0.){float l=step(abs(fract(p.x*.8+.5)-.5),.1)*step(abs(fract(-p.z*.75)-.5),.38);c=vec3(.62,.6,.55)+l*vec3(2.2,1.9,1.4);}else{vec3 a=h1(s+7.)<.5?vec3(.42,.29,.18):vec3(.45,.44,.42);c=a*(.85+.15*step(.06,fract(p.x*4.)))*.8;}}
else{c=wall*(.62+.18*step(1.,p.y));vec2 cell=vec2(.3,.42),g=vec2(p.z,p.y),id=floor(g/cell),f=fract(g/cell);if(kind<2.&&p.y<2.1)c=mix(vec3(.2,.14,.09),pal(h2(id+s*2.3)),step(.12,f.y)*step(f.y,.75)*step(.1,f.x));}
c*=mix(1.,.5,k);/* lamps and stock at two depths */
float t2=(-1.9-o.z)/d.z;vec3 a=o+d*t2;if(t2<t&&abs(a.x)<W){float x=mod(a.x+W+h1(s+4.)*.6,1.3)-.65;if(kind>=2.){float pd=length(vec2(x,(a.y-H*.80)*1.3))-.15;c=mix(c,vec3(1.9,1.45,.8),aa(max(pd,-(a.y-H*.76))));c=mix(c,vec3(.05),aa(bx(vec2(x,a.y),vec2(0.,H),vec2(.008,H*.17))));}
else{float r=bx(vec2(x,a.y),vec2(0.,1.28),vec2(.52,.016));float cl=bx(vec2(mod(x+.5,.1)-.05,a.y),vec2(0.,.92+.12*h2(vec2(floor((a.x+W)*10.),s))),vec2(.044,.34));if(abs(x)<.5)c=mix(c,pal(h2(vec2(floor((a.x+W)*10.),s+1.)))*.8,aa(cl));c=mix(c,vec3(.5),aa(r));}}
float t1=(-.45-o.z)/d.z;a=o+d*t1;if(t1<t&&abs(a.x)<W){float i=floor((a.x+W)/.8),x=mod(a.x+W,.8)-.4,n=h2(vec2(i,s));vec3 m=pal(h2(vec2(i,s+9.)));float b=sz.y*.13;float e=1.;if(kind<1.){/* mannequin */float y=a.y-b;float body=min(bx(vec2(x*(1.+.5*abs(y-1.05)),y),vec2(0.,1.02),vec2(.16,.32)),min(length(vec2(x,(y-1.5)*.82))-.085,bx(vec2(abs(x),y),vec2(.075,.38),vec2(.05,.4))));if(n>.3){c=mix(c,y>1.38?vec3(.8,.74,.66):y>.7?m*1.1:pal(h2(vec2(i,s+4.)))*.8,aa(body));}}
else{/* plinths with goods, plants */float hh=.35+.35*n;c=mix(c,vec3(.78,.74,.66),aa(bx(vec2(x,a.y),vec2(0.,b+hh*.5),vec2(.3,hh*.5))));if(kind<2.){c=mix(c,m*1.1,aa(bx(vec2(x,a.y),vec2(-.1,b+hh+.14),vec2(.09,.14))));c=mix(c,m.zxy,aa(length(vec2(x-.13,a.y-b-hh-.1))-.1));}else{float pl=length(vec2(x,(a.y-b-hh-.34)*.8)+.05*sin(vec2(a.y,a.x)*38.))-.19;c=mix(c,vec3(.12,.3,.12),aa(pl));c=mix(c,vec3(.62,.32,.2),aa(bx(vec2(x,a.y),vec2(0.,b+hh+.08),vec2(.09,.08))));}}}
return c;}`;
const ROOM = `vec3 room(vec3 o,vec3 d,vec2 sz,float s){float W=sz.x*.5,H=sz.y,D=3.2,R=W+.5;d.z=min(d.z,-.02);vec3 q=vec3(d.x>0.?R-o.x:-R-o.x,d.y>0.?H+.35-o.y:-.9-o.y,-D)/(vec3(abs(d.x)<1e-4?1e-4:d.x,abs(d.y)<1e-4?1e-4:d.y,d.z));float t=min(q.x,min(q.y,q.z));vec3 p=o+d*t,wall=mix(vec3(.46,.43,.38),vec3(.36,.42,.45),h1(s+1.)),c;float lit=step(.72,h1(s+2.));
if(t==q.y&&d.y>0.){float l=step(abs(fract(p.x*.55)-.5),.11)*step(abs(fract(p.z*.7)-.5),.36);c=vec3(.5,.5,.47)*(.45+.6*lit)+l*lit*vec3(1.6,1.5,1.25);}else if(t==q.y)c=vec3(.16,.13,.11);else if(t==q.z){c=wall*(.42+.5*lit);c=mix(c,pal(h1(s+6.))*(.4+.4*lit),aa(bx(p.xy,vec2((h1(s+8.)-.5)*W,H*.5),vec2(.42,.3))));c=mix(c,vec3(.14,.1,.07)*(1.+lit),step(p.y,H*.18));}else c=wall*(.32+.4*lit);
float k=h1(s+4.);vec3 cv=mix(vec3(.80,.76,.66),mix(vec3(.62,.66,.66),vec3(.55,.42,.34),step(.6,h1(s+11.))),step(.4,h1(s+9.)));float t1=(-.1-o.z)/d.z;vec3 a=o+d*t1;
if(k<.34){float y=H*(.35+.6*h1(s+5.));if(a.y>y)c=cv*(.62+.08*sin(a.y*60.));if(abs(a.y-y)<.02)c=cv*.45;}/* roller blind */
else if(k<.62){float w=W*(.45+.3*h1(s+5.));float e=W-abs(a.x);if(e<W-w)c=cv*(.52+.2*sin(a.x*34.));}/* curtains */
else if(k<.76){float f=fract(a.y*13.);if(f<.62)c=mix(c,vec3(.66,.67,.65),.82)*(.7+.4*f);}/* venetians */
return c;}`;
const mk = (src, k, tint) => { const m = MAT.glass.clone(); m.roughness = .07; m.metalness = .12; m.envMapIntensity = 1.15; m.customProgramCacheKey = () => 'room_' + k; const base = MAT.glass.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { if (base) base.call(m, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VS).replace('#include <begin_vertex>', `#include <begin_vertex>
      mat4 iMx=modelMatrix;
      #ifdef USE_INSTANCING
      iMx=modelMatrix*instanceMatrix;
      #endif
      vec3 sc=vec3(length(iMx[0].xyz),length(iMx[1].xyz),length(iMx[2].xyz));vec3 wp=(iMx*vec4(position,1.)).xyz;vIp=vec3(position.xy*sc.xy,0.);vId=(transpose(mat3(iMx))*(wp-cameraPosition))/sc;vSz=sc.xy;vSd=floor(fract(dot(iMx[3].xyz,vec3(.1317,.271,.0931)))*997.)*.061;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + VS + NOISE + src).replace('#include <color_fragment>', `#include <color_fragment>\nvec3 inn=room(vIp,normalize(vId),vSz,vSd);diffuseColor.rgb*=${tint};`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=inn*${k === 'shop' ? '.62' : '.5'};`); }; return m; };
export const SHOPIN = mk(SHOP, 'shop', '.10'), ROOMIN = mk(ROOM, 'room', '.30');
