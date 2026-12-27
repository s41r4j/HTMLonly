/* ==========================================================================
   HTMLonly · Nature
   One natural disaster at a time, played over the explorer window.

   Every icon, button and panel on screen becomes a physical object with
   weight and corners. A WebGL shader paints the weather behind or in front of
   them, 2D canvases add debris, and the disaster acts on the objects: water
   lifts them, fire burns them, lightning and meteors aim at them. Afterwards
   the page is rebuilt piece by piece on a blueprint of itself.
   Without WebGL the objects still move, over a tinted window.

   HTMLonlyNature.play({ name, canvasHost, win, onHeal, onDock, onEnd }) → { skip, stop }
   ========================================================================== */
(() => {
'use strict';

const ACT = 6.6, HEAL = 5.6;           // seconds of disaster, seconds of rebuilding
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

const TEXT = {
  earthquake: ['Earthquake', 'Magnitude 9.1. The folders were never bolted down.'],
  flood: ['Flash flood', 'Water levels rising fast. Icons are learning to swim.'],
  tornado: ['Tornado', 'An EF5 is reorganising your files. Not alphabetically.'],
  wildfire: ['Wildfire', 'Spreading through the window at 80 km/h.'],
  drought: ['Drought', 'No rain for 400 days. The pixels are cracking.'],
  meteors: ['Meteor shower', 'Several large rocks, aimed at your desktop.'],
  blizzard: ['Blizzard', 'Minus 40 degrees. The CSS has frozen solid.'],
  storm: ['Thunderstorm', 'Lightning never strikes twice. It has not read the forecast.'],
  volcano: ['Volcanic eruption', 'Lava flows downhill. Your window is downhill.'],
};

/* ---------------------------------------------------------------- shaders
   Every scene returns premultiplied colour. p.y runs 0..1 upwards, p.x 0..A. */
const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const HEAD = `
precision highp float;
uniform vec2 R; uniform float T, K; uniform vec4 E; uniform vec4 M[8]; uniform vec4 F[6]; uniform vec4 B[16]; uniform float H[16];
float h1(float n){ return fract(sin(n * 91.3458) * 47453.5453); }
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h2(vec2 p){ float n = h(p); return vec2(n, h(p + n + 1.7)); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a*n2(p); p = mat2(1.6,1.2,-1.2,1.6)*p + 3.1; a *= .5; } return s; }
float fbm3(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 3; i++){ s += a*n2(p); p = mat2(1.6,1.2,-1.2,1.6)*p + 3.1; a *= .5; } return s; }
// distance to the nearest cell border, and the cell's own random number
vec2 cells(vec2 x){
  vec2 n = floor(x), f = fract(x), mg, mr; float md = 8., id = 0.;
  for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++){ vec2 g = vec2(float(i),float(j)); vec2 o = h2(n+g); vec2 r = g+o-f; float d = dot(r,r); if (d<md){ md=d; mr=r; mg=g; id=h(n+g+7.); } }
  md = 8.;
  for (int j=-2;j<=2;j++) for (int i=-2;i<=2;i++){ vec2 g = mg+vec2(float(i),float(j)); vec2 o = h2(n+g); vec2 r = g+o-f; if (dot(mr-r,mr-r)>.0001) md = min(md, dot(.5*(mr+r), normalize(r-mr))); }
  return vec2(md, id);
}
vec4 over(vec4 a, vec4 b){ return a + b*(1.-a.a); }
vec4 pm(vec3 c, float a){ a = clamp(a,0.,1.); return vec4(c*a, a); }
float rainL(vec2 p, float s, float sp, float slant){
  p.x += p.y*slant; p *= vec2(s, s*.05); p.y += T*sp; vec2 i = floor(p), f = fract(p);
  float r = h(i); p.x -= .0; return step(.72, r) * smoothstep(.5,.0,abs(f.x-.2-r*.6)*9.) * smoothstep(0.,.35,f.y)*smoothstep(1.,.5,f.y);
}
`;
const TAIL = '\nvoid main(){ vec2 uv = gl_FragCoord.xy/R; vec2 p = vec2(uv.x*R.x/R.y, uv.y); vec4 c = scene(uv,p,R.x/R.y); c.rgb += (h(gl_FragCoord.xy + fract(T)*91.) - .5)*.03*c.a; gl_FragColor = clamp(c,0.,1.); }';

const FRAG = {
  drought: `
vec4 scene(vec2 uv, vec2 p, float A){
  float hor = mix(-.06, .46, smoothstep(0.,1.,K));
  float hz = sin(uv.y*70. - T*5.)*.004*smoothstep(.22,.0,abs(uv.y-hor))*K;      // heat shimmer at the horizon
  p.x += hz; uv.x += hz;
  vec4 col = pm(mix(vec3(.93,.52,.16), vec3(.98,.80,.46), smoothstep(hor, 1., uv.y)), .5*K);
  // the sun
  vec2 sp = p - vec2(A*.76, mix(1.2,.78,K)); float sd = length(sp);
  float rays = .5+.5*fbm3(vec2(atan(sp.y,sp.x)*5., T*.35));
  col = over(pm(vec3(1.,.83,.42), (exp(-sd*5.)*.95 + exp(-sd*1.7)*.35*rays)*K), col);
  col = over(pm(vec3(1.,.97,.85), smoothstep(.105,.092,sd)*K), col);
  // dusty hills
  float hill = hor + .05*fbm3(vec2(p.x*2.3,2.)) + .02*sin(p.x*3.);
  col = over(pm(vec3(.62,.36,.18), smoothstep(.004,-.004,uv.y-hill)*.8*K), col);
  // cracked ground, in perspective
  float d = hor - uv.y;
  if (d > 0.){
    float z = .11/(d+.012);
    vec2 q = vec2((p.x-A*.5)*z*4.2, z*4.6);
    vec2 w = q + (vec2(fbm3(q*1.7), fbm3(q*1.7+9.))-.5)*.35;
    vec2 c = cells(w); vec2 c2 = cells(w*3.1+4.);
    float grow = smoothstep(.1,1., K) ;
    float wd = mix(.0,.085,grow)*(.55+.9*fbm3(q*.7+3.));
    float crack = smoothstep(wd, wd*.35, c.x), fine = smoothstep(.05*grow,.01,c2.x)*.45*grow;
    float lip = smoothstep(wd+.13, wd, c.x)*(1.-crack);
    vec3 clay = mix(vec3(.70,.45,.26), vec3(.88,.64,.40), c.y*.75 + .35*fbm(q*5.));
    clay *= .82 + .3*fbm3(q*14.);
    clay += lip*vec3(.20,.15,.08);
    clay = mix(clay, vec3(.36,.19,.09), fine);
    clay = mix(clay, vec3(.12,.055,.025), crack);
    clay = mix(clay, vec3(.95,.70,.40), exp(-d*16.)*.75);
    col = over(pm(clay, .97*smoothstep(0.,.03,K)), col);
  }
  // blowing dust
  float dust = fbm(vec2(p.x*1.6 - T*.9, p.y*5. + T*.1));
  col = over(pm(vec3(.93,.72,.44), smoothstep(.45,.95,dust)*.5*K*smoothstep(.95,.1,uv.y)), col);
  return col;
}`,
  flood: `
float surf(float x){ return E.x + (sin(x*5.2+T*1.9)*.016 + sin(x*9.7-T*2.7)*.009 + sin(x*2.1+T*1.1)*.02)*E.y; }
vec4 scene(vec2 uv, vec2 p, float A){
  float cl = fbm(vec2(p.x*1.8+T*.12, p.y*2.6-T*.05));
  vec4 col = pm(vec3(.20,.26,.34), (.42 + .4*cl*smoothstep(.45,1.,uv.y))*K);
  float rn = rainL(p,55.,1.9,.12)+rainL(p+3.3,85.,2.5,.14)*.7+rainL(p+8.1,130.,3.1,.16)*.45;
  col = over(pm(vec3(.80,.89,1.), rn*.45*K), col);
  float back = surf(p.x*1.25+1.7)+.018, s = surf(p.x);
  col = over(pm(vec3(.16,.40,.60), smoothstep(.003,-.003,uv.y-back)*.55), col);
  float d = s - uv.y;
  if (d > -.004){
    float dep = clamp(d/max(E.x,.05),0.,1.);
    vec3 w = mix(vec3(.12,.55,.74), vec3(.01,.09,.21), pow(dep,.7));
    // caustics: two warped layers multiplied
    vec2 q = vec2(p.x*7., (p.y-s)*9.); vec2 wq = q + vec2(fbm3(q*.6+T*.35), fbm3(q*.6-T*.3))*2.;
    float ca = pow(1.-abs(2.*n2(wq+T*.25)-1.),5.)*pow(1.-abs(2.*n2(wq*1.4-T*.3)-1.),3.);
    w += vec3(.45,.85,.9)*ca*1.5*exp(-d*3.2);
    // light shafts
    float sh = fbm3(vec2(p.x*4.5+d*1.8 + T*.12, T*.18));
    w += vec3(.25,.55,.62)*smoothstep(.45,.85,sh)*exp(-d*2.4)*.55;
    float a = mix(.60,.93,smoothstep(0.,.8,dep));
    col = over(pm(w, a*smoothstep(-.003,.002,d)), col);
    float foam = smoothstep(.014,.0,abs(d-.002)) * (.45+.55*fbm3(vec2(p.x*24.-T*1.4, T)));
    foam += smoothstep(.05,.0,d)*smoothstep(.56,.8,fbm3(vec2(p.x*13.+T*.6,d*46.)))*.8*step(0.,d);
    col = over(pm(vec3(.93,.98,1.), foam*.95*smoothstep(0.,.05,E.x)), col);
  }
  return col;
}`,
  wildfire: `
vec4 scene(vec2 uv, vec2 p, float A){
  vec4 col = pm(vec3(.30,.09,.02), .52*K);
  // smoke
  vec2 sq = vec2(p.x*1.5, p.y*1.7 - T*.45); float sm = fbm(sq + fbm3(sq*1.6 - T*.1)*1.2);
  col = over(pm(mix(vec3(.10,.07,.06), vec3(.48,.20,.07), smoothstep(.75,.1,uv.y)), smoothstep(.34,.85,sm)*.85*K*smoothstep(.02,.5,uv.y)), col);
  // two sheets of flame, the far one slower and darker
  for (int i=0;i<2;i++){
    float f = float(i), sc = mix(2.4,3.6,f);
    vec2 q = vec2(p.x*sc + f*7.3, p.y*sc*.62 - T*mix(1.25,2.0,f));
    q.x += (fbm3(vec2(p.x*2.+f*3., p.y*3. - T*1.1))-.5)*1.5*uv.y*1.8;
    float nz = fbm(q + vec2(0., fbm3(q*1.8)));
    float top = K*smoothstep(E.x+.12, E.x-.45, p.x)*mix(.92,.62,f)*(.55+.75*n2(vec2(p.x*1.7+f*5., T*.55)));
    float v = nz*1.55 - uv.y/max(top,.001)*1.02 + .18;
    float heat = clamp(v*1.35,0.,1.12);
    vec3 fc = vec3(1.4*heat, .70*pow(heat,2.1), .20*pow(heat,5.)) * (.78+.34*nz);
    float a = smoothstep(.03,.42,v)*K;
    col = over(vec4(min(fc,vec3(1.))*a, a*mix(.92,.96,f)), col);
  }
  // flames that feed on the objects themselves
  float best = 0.;
  for (int i=0;i<16;i++){ vec4 b = B[i]; if (H[i] <= .01) continue; float y = p.y-b.y+b.w, tg = fbm3(vec2(p.x*15. + float(i)*3.7, y*3. - T*2.2)), dx = abs(p.x-b.x + (tg-.5)*.05*smoothstep(0.,.1,y))/(b.z*1.05+.012);
    float tall = min(b.w*1.7+.07, .3)*(.25+1.5*tg)*(1.-.45*dx*dx);          // separate tongues, not one dome
    best = max(best, H[i]*smoothstep(1.12,.72,dx)*(1.08 - max(y,0.)/max(tall,.01))*smoothstep(-.03,.012,y)); }
  if (best > 0.){
    float nz = fbm(vec2(p.x*8., p.y*5.5 - T*2.9) + fbm3(p*vec2(13.,9.) - vec2(0.,T*2.4))*.9), v = best*.95 + nz*1.15 - .82, heat = clamp(v*1.7,0.,1.1);
    vec3 fc = vec3(1.4*heat, .72*pow(heat,2.), .22*pow(heat,5.)); col = over(vec4(min(fc,vec3(1.)), 1.)*smoothstep(.0,.3,v)*.94, col);
  }
  col.rgb += vec3(.55,.18,.03)*smoothstep(E.x+.4,E.x-.4,p.x)*exp(-uv.y*3.2)*K*(.7+.3*n2(vec2(T*7.,1.)))*.55;   // glow
  return col;
}`,
  tornado: `
vec4 scene(vec2 uv, vec2 p, float A){
  float cl = fbm(vec2(p.x*1.7 - T*.3, p.y*3.) + fbm3(p*2.+T*.12)*1.3);
  vec4 col = pm(mix(vec3(.12,.15,.15), vec3(.36,.40,.36), cl), (.55+.38*smoothstep(.4,1.,uv.y))*K);
  // rotating wall cloud around the funnel's mouth
  float y = uv.y, cx = E.x + sin(T*1.7 + y*4.)*.035*(1.-y*.3) + (y-.0)*(y-.0)*E.y;
  float r = (.018 + .055*y + .24*pow(y,3.2))*E.z;
  vec2 m = vec2((p.x-(E.x+E.y))/.8, (y-1.02)/.2); float ml = length(m);
  float ang = atan(m.y,m.x);
  float wall = fbm(vec2(ang*2.2 + T*1.7 + ml*3., ml*4.));
  col = over(pm(mix(vec3(.10,.12,.12),vec3(.42,.45,.42),wall), smoothstep(1.15,.5,ml+ (wall-.5)*.5)*.93*K), col);
  float x = (p.x-cx)/r + (fbm3(vec2(y*9.-T*2.4, T))-.5)*.42;
  if (abs(x) < 1.25){
    float xx = clamp(x,-1.,1.), a = asin(xx), dep = cos(a);
    float tw = fbm(vec2(a*1.5 - T*5.2 + y*5., y*7.5 - T*1.2 + a*1.2));
    float st = fbm3(vec2(a*3.2 - T*8. + y*9., y*24.));
    vec3 fc = mix(vec3(.13,.13,.12), vec3(.74,.73,.68), clamp(tw*.95 + dep*.25 - .16 + (st-.5)*.45,0.,1.));
    fc *= .55 + .55*smoothstep(-1.,.7,-xx);                                     // light from the left
    float al = smoothstep(1.22,.72,abs(x) + (tw-.5)*.35);
    col = over(pm(fc, al*.97*K), col);
  }
  // dust skirt where it touches down
  vec2 g = vec2((p.x-E.x)/.34, y/.17); float gl = length(g);
  float du = fbm(vec2(g.x*2.6 - T*3.2*sign(g.x+.001)*.4, g.y*2.6 - T*1.3)+T*.6);
  col = over(pm(mix(vec3(.30,.24,.17), vec3(.66,.56,.42), du), smoothstep(1.25,.15,gl + (du-.5)*1.1)*.93*K*E.z), col);
  float sr = fbm(vec2(p.x*2.4 - T*3.4, p.y*22.)); col = over(pm(vec3(.62,.57,.47), smoothstep(.58,.95,sr)*.5*K*smoothstep(.7,.0,uv.y)), col);
  return col;
}`,
  earthquake: `
vec4 scene(vec2 uv, vec2 p, float A){                    // what lies under the window, seen through the cracks
  vec2 q = p*3.4; float wv = fbm3(q*1.3 + T*.05);
  float strata = fbm(vec2(p.x*4. + wv, p.y*17. + wv*4.)), grit = fbm(p*34.);
  vec3 rock_ = mix(vec3(.045,.03,.025), vec3(.30,.20,.14), strata*.7 + grit*.45) * (.55 + .6*fbm3(q*.7));
  vec2 c = cells(q*.8 + (vec2(fbm3(q*1.6), fbm3(q*1.6+7.))-.5)*1.1);
  float vein = smoothstep(.17,.02,c.x), fl = fbm(q*2.6 + vec2(T*.22,-T*.3) + wv*2.);
  vec3 lava = mix(vec3(.85,.13,.01), vec3(1.,.78,.32), smoothstep(.35,.75,fl)) * (.8 + .25*sin(T*2.1 + c.y*20.));
  vec3 col = mix(rock_, lava, vein*smoothstep(.15,.6,fl+.2));
  col += vec3(.95,.26,.04)*smoothstep(.42,.0,c.x)*.32;
  float sm = fbm(vec2(p.x*2., p.y*2.-T*.35) + wv); col = mix(col, vec3(.16,.12,.10), smoothstep(.5,.95,sm)*.65);
  return vec4(col, 1.) * smoothstep(0.,.12,K);
}`,
  meteors: `
vec4 scene(vec2 uv, vec2 p, float A){
  vec4 col = pm(mix(vec3(.06,.03,.13), vec3(.012,.015,.06), uv.y), .84*K);
  float nb = fbm(p*1.8+vec2(T*.02,3.)); col.rgb += (vec3(.32,.12,.45)*smoothstep(.45,.85,nb) + vec3(.06,.18,.38)*smoothstep(.4,.9,fbm(p*2.3+9.)))*.5*K;
  for (int i=0;i<2;i++){ float s = 42.+float(i)*46.; vec2 g = floor(p*s), f = fract(p*s)-.5; float r = h(g+float(i)*17.); vec2 o = (h2(g)-.5)*.6;
    col.rgb += vec3(.9,.95,1.)*step(.93,r)*smoothstep(.13,.0,length(f-o))*(.55+.45*sin(T*4.+r*90.))*K; }
  for (int i=0;i<8;i++){
    vec4 m = M[i]; if (m.w <= 0.) continue;
    vec2 d = p-m.xy; float l = length(d*vec2(1.,1.25)), t = m.z, a = atan(d.y,d.x);
    float burn = smoothstep(.075*m.w,.02,l + (fbm3(d*26.)-.5)*.05);                       // crater
    col = over(pm(mix(vec3(.03,.02,.02), vec3(1.,.36,.06), smoothstep(.5,1.,fbm3(d*42.+t*.4))*exp(-t*.9)), burn*.92*K), col);
    float R1 = .07 + (1.-exp(-t*3.2))*.21*m.w, bl = fbm(d*9. + vec2(0.,-t*1.6) + m.xy*7.);
    float ball = smoothstep(R1, R1*.25, l + (bl-.5)*.17)*exp(-t*2.1);
    vec3 bc = mix(vec3(.24,.08,.04), vec3(1.,.90,.55), clamp(ball*1.7 + bl*.5 - .35,0.,1.)); bc = mix(bc, vec3(1.,.45,.10), .35);
    col = over(pm(bc, ball*1.35*K), col);
    float ring = smoothstep(.022,.0,abs(l - t*.85*m.w))*exp(-t*2.8);
    col.rgb += (vec3(1.,.72,.42)*ring*.8 + vec3(1.,.55,.22)*exp(-l*8.)*exp(-t*5.))*K;
  }
  for (int i=0;i<6;i++){                                   // burning trails
    vec4 f = F[i]; float r = length(f.zw); if (r <= 0.) continue; vec2 dir = f.zw/r, d = p-f.xy;
    col.rgb += vec3(1.,.5,.2)*exp(-length(d)/r*.24)*.75*K;
    float al = dot(d,-dir)/r, pe = dot(d, vec2(-dir.y,dir.x))/r; if (al < -2.5 || al > 34.) continue;
    float nz = fbm(vec2(al*.32 - T*9., pe*.8 + f.x*3.)), w = 1.25 + max(al,0.)*.085, core = 1.-abs(pe + (nz-.5)*al*.12)/w;
    float v = core*(1.-al/34.) + (nz-.5)*.9*smoothstep(0.,8.,al); v *= smoothstep(-2.5,.2,al); float ht = clamp(v*1.5,0.,1.25);
    col = over(vec4(min(vec3(1.5*ht,.95*pow(ht,1.9),.6*pow(ht,4.)),vec3(1.)),1.)*smoothstep(.02,.4,v)*K, col);
  }
  return col;
}`,
  blizzard: `
vec4 scene(vec2 uv, vec2 p, float A){
  vec4 col = pm(vec3(.63,.74,.85), .40*K);
  float gust = fbm(vec2(p.x*1.3 - T*1.5, p.y*3.4 + T*.35) + fbm3(p*2.)*.8);
  col = over(pm(vec3(.93,.97,1.), smoothstep(.40,.92,gust)*.78*K), col);
  for (int i=0;i<6;i++){
    float f = float(i), s = 5.+f*4.6, sp = 1.5-f*.12;
    vec2 q = p*s; q.x -= T*s*.42*sp + sin(T*.9+f)*1.1; q.y += T*s*.26*sp; q.x += sin(q.y*.6+f*2.)*.35;
    vec2 g = floor(q), fr = fract(q)-.5; vec2 o = (h2(g+f*13.)-.5)*.62; float r = h(g+f*31.);
    float sz = mix(.05,.19,r)*(1.-f*.05);
    col = over(pm(vec3(1.), smoothstep(sz, sz*.25, length((fr-o)*vec2(.8,1.)))*step(.38,r)*(.95-f*.09)*K), col);
  }
  // frost creeping in from the edges, as crystal ridges
  vec2 e = min(vec2(p.x, uv.y), vec2(A-p.x, 1.-uv.y)); float ed = min(e.x,e.y);
  float reach = K*.27*(.45+1.1*fbm(p*3.2+2.));
  float cr = 1.-abs(2.*fbm(p*13.+fbm3(p*7.)*1.7)-1.), fine = cells(p*17.+fbm3(p*6.)*2.).x;
  float fr = smoothstep(reach, reach*.12, ed + (1.-cr)*.055);
  vec3 ice = mix(vec3(.66,.84,.96), vec3(1.), pow(cr,5.)*.9 + smoothstep(.07,.0,fine)*.55);
  col = over(pm(ice, fr*(.58+.4*pow(cr,3.))), col);
  // drifts piling up along the bottom
  float dr = E.x*(.10 + .10*fbm3(vec2(p.x*2.1,3.)) + .02*sin(p.x*6.+1.)), dd = dr-uv.y;
  col = over(pm(mix(vec3(.99,1.,1.), vec3(.67,.79,.91), clamp(dd*6.,0.,1.) + (fbm3(p*18.)-.5)*.16), smoothstep(-.004,.006,dd)*step(.001,dr)), col);
  return col;
}`,
  storm: `
vec4 scene(vec2 uv, vec2 p, float A){
  vec2 q = vec2(p.x*1.5 + T*.13, p.y*2.5); float w = fbm3(q*1.3 - T*.08), c = fbm(q + w*1.7), c2 = fbm(q*2.1 + c*2. + T*.1);
  float cloud = smoothstep(.12,.95, uv.y*1.05 + (c-.5)*.85);
  vec3 cc = mix(vec3(.045,.055,.095), vec3(.31,.35,.44), smoothstep(.25,.8,c2)*.85);
  float lx = exp(-abs(p.x-E.y)*2.3);
  cc += vec3(.62,.70,1.)*E.x*lx*smoothstep(.3,.85,c2)*1.25;
  vec4 col = pm(vec3(.035,.045,.095), .70*K);
  col = over(pm(cc, cloud*.96*K), col);
  float rn = rainL(p,48.,2.3,.26)+rainL(p+2.7,80.,2.9,.28)*.75+rainL(p+9.1,125.,3.6,.30)*.5;
  col = over(pm(mix(vec3(.55,.65,.86), vec3(1.), E.x*lx), rn*.5*K), col);
  float mist = fbm(vec2(p.x*3.-T*1.1, p.y*6.)); col = over(pm(vec3(.50,.58,.72), mist*smoothstep(.22,.0,uv.y)*.75*K), col);
  col.rgb += vec3(.55,.63,.95)*E.x*(.13 + .4*lx)*K; col.a = max(col.a, E.x*.25*K);
  return col;
}`,
  volcano: `
vec4 scene(vec2 uv, vec2 p, float A){
  float cx = A*.5, top = mix(-.1,.47,smoothstep(0.,.8,K)); vec2 v = p-vec2(cx,top);
  vec4 col = pm(mix(vec3(.38,.07,.02), vec3(.08,.03,.05), uv.y), .74*K);
  // ash column, rolling upwards and spreading
  float wd = .05 + .62*pow(max(v.y,0.),1.15);
  vec2 aq = vec2(v.x/(wd+.12)*1.25, v.y*2.6 - T*.95); float an = fbm(aq*1.7 + fbm(aq*2.2 - T*.2)*1.25);
  float ash = smoothstep(1.05,.35, abs(v.x)/wd*.78 + (.55-an)*1.35)*smoothstep(-.03,.04,v.y)*E.x;
  vec3 ac = mix(vec3(.055,.045,.05), vec3(.44,.38,.37), smoothstep(.3,.8,an));
  ac += vec3(1.,.32,.05)*exp(-max(v.y,0.)*5.5)*(.35+an)*1.15;
  col = over(pm(ac, ash*.97), col);
  col.rgb += vec3(1.,.30,.05)*exp(-length(v*vec2(1.,1.3))*5.)*.75*E.x;
  // the mountain
  float ax = abs(v.x), rough = (fbm(vec2(p.x*6.,1.))-.5)*.05;
  float edge = top - max(ax-.055,0.)*.86 + max(ax-.055,0.)*max(ax-.055,0.)*.34 + rough*smoothstep(.05,.2,ax) - .018*smoothstep(.055,.0,ax);
  float d = edge-uv.y;
  if (d > -.004){
    float ro = fbm(vec2(v.x*9./(1.+d*1.6), d*7.)), rid = fbm(vec2(v.x*20./(1.+d*4.)+ro*2., d*5.));
    vec3 rock = mix(vec3(.05,.03,.03), vec3(.26,.17,.14), rid*ro*1.8) * (.7+.5*smoothstep(-.4,.4,-v.x));
    // rivers of lava, following the ridges down
    float u = v.x/(.075+d*1.02) + (fbm3(vec2(v.x*6.,d*5.))-.5)*.42, lava = 0.;
    for (int i=0;i<4;i++){ float f = float(i), c = -.66+f*.44+sin(d*(9.+f*3.)+f*2.)*.055; lava = max(lava, smoothstep(.085+.03*sin(d*22.+f),.015,abs(u-c))); }
    lava *= smoothstep(E.y+.03, E.y-.06, d);
    float fl = fbm(vec2(u*9., d*13. - T*1.35)), crust = smoothstep(.52,.72,fl);
    vec3 lc = mix(vec3(1.,.30,.03), vec3(1.,.88,.42), smoothstep(.3,.6,1.-fl)); lc = mix(lc, vec3(.24,.05,.02), crust*.65);
    rock += vec3(1.,.27,.04)*smoothstep(.0,1.,lava)*.35;
    col = over(pm(mix(rock, lc, smoothstep(.15,.6,lava)), .985*smoothstep(-.003,.003,d)*smoothstep(0.,.15,K)), col);
  }
  return col;
}`,
};

function makeGL(canvas, name) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('HTMLonly nature:', name, gl.getShaderInfoLog(s)); return null; } return s; };
  const v = sh(gl.VERTEX_SHADER, VERT), f = sh(gl.FRAGMENT_SHADER, HEAD + FRAG[name] + TAIL);
  if (!v || !f) return null;
  const pr = gl.createProgram(); gl.attachShader(pr, v); gl.attachShader(pr, f); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(['R', 'T', 'K', 'E', 'M', 'F', 'B', 'H'].map(n => [n, gl.getUniformLocation(pr, n)]));
  return {
    size(W, H, q = 1) { // soft shapes do not need every pixel: about 1.3 megapixels, less when the machine struggles
      const s = Math.min(1, Math.sqrt(1.3e6 / (W * H))) * q;
      canvas.width = Math.max(2, Math.round(W * s)); canvas.height = Math.max(2, Math.round(H * s));
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    draw(t, k, e, m, f, b, ht) {
      gl.uniform2f(U.R, canvas.width, canvas.height); gl.uniform1f(U.T, t); gl.uniform1f(U.K, k);
      gl.uniform4f(U.E, e[0] || 0, e[1] || 0, e[2] || 0, e[3] || 0);
      if (U.M && m) gl.uniform4fv(U.M, m); if (U.F && f) gl.uniform4fv(U.F, f); if (U.B) gl.uniform4fv(U.B, b); if (U.H) gl.uniform1fv(U.H, ht);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    free() { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); },
  };
}

/* ------------------------------------------------------------- 2D helpers */
function emoji(c, s, x, y, size, rot = 0, flip = 1) {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(flip, 1);
  c.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#000'; c.fillText(s, 0, 0); c.restore();
}
function glow(c, x, y, r, stops) {
  const g = c.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([o, col]) => g.addColorStop(o, col));
  c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
}
const rock = (n = 7) => Array.from({ length: n }, (_, i) => [i / n * TAU, rnd(.65, 1.1)]);
function poly(c, pts, x, y, s, rot) { c.beginPath(); pts.forEach(([a, r], i) => { const X = x + Math.cos(a + rot) * r * s, Y = y + Math.sin(a + rot) * r * s; i ? c.lineTo(X, Y) : c.moveTo(X, Y); }); c.closePath(); c.fill(); }
function lump(c, d, x, y, s, rot, col, lit) { // a small stone, lit from above
  c.fillStyle = col; poly(c, d, x, y, s, rot); c.save(); c.clip(); c.fillStyle = lit; c.beginPath(); c.ellipse(x - s * .3, y - s * .45, s * .85, s * .6, 0, 0, TAU); c.fill(); c.restore();
}
function tumbleweed(size) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size * 2; const c = cv.getContext('2d'); c.translate(size, size); c.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    const k = rnd(.55, 1.1); c.strokeStyle = `rgba(${150 * k | 0},${104 * k | 0},${54 * k | 0},${rnd(.5, .95)})`; c.lineWidth = rnd(.7, 2); c.beginPath();
    const a = rnd(0, TAU), r = size * rnd(.5, .93); c.ellipse(rnd(-3, 3), rnd(-3, 3), r, r * rnd(.25, .95), a, rnd(0, 3), rnd(3.4, 6.2)); c.stroke();
  }
  return cv;
}
// soft, lumpy puffs of smoke and dust, painted once per colour
const PUFFS = new Map();
function puffSprite(col) {
  if (PUFFS.has(col)) return PUFFS.get(col);
  const set = Array.from({ length: 4 }, () => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d');
    for (let i = 0; i < 26; i++) { const a = rnd(0, TAU), d = rnd(0, 34), r = rnd(12, 30), x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${col},.2)`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }
    c.globalCompositeOperation = 'source-atop'; const g = c.createLinearGradient(0, 20, 0, 112); g.addColorStop(0, 'rgba(255,255,255,.28)'); g.addColorStop(1, `rgba(0,0,0,${parseInt(col) > 200 ? .06 : .32})`); c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    return cv;
  });
  PUFFS.set(col, set); return set;
}
function boltPath(x, y0, tx, y1) { // wanders, but ends exactly on its target
  const n = 26, main = [], arms = []; let off = 0;
  for (let i = 0; i <= n; i++) { const k = i / n; off = i === n ? 0 : off * .86 + rnd(-26, 26); main.push([mix(x, tx, k) + off * Math.sin(k * Math.PI) ** .4, mix(y0, y1, k) + rnd(-5, 5) * (i && i < n)]); }
  for (let i = 3; i < n - 3; i++) if (Math.random() < .3) { let [ax, ay] = main[i]; const d = Math.random() < .5 ? -1 : 1, arm = [[ax, ay]]; for (let j = 0; j < rnd(4, 10); j++) { ax += d * rnd(6, 26); ay += rnd(6, 24); arm.push([ax, ay]); } arms.push(arm); }
  return { main, arms };
}
function line(c, pts) { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); }

/* ------------------------------------------------------------- the objects
   Every icon, button and panel you can see becomes a rigid body: a rectangle
   with mass, spin and corners that catch on the ground and on each other. */
const PARTS = ['.content .it', '.wtab', '.wtab-new', '.wc', '.tb .nav', '.tb .ttl > span', '.tb .crumbs', '.tb .cap', '.cmdbar > button', '.ubar > *', '.tb .search', '.tb > .tbtn',
  '.pp-stage', '.pp-hd', '.pp-btns > *', '.pp-tip', '.pp .desc', '.pp dl', '.pp-empty > *', '.sb-a', '.pathbar > *', '.skin-btn', '.dirty', '.stxt', '.sb-r > *'];
const tagOf = n => { const m = s => n.matches(s); return m('.it') ? (n.dataset.key || '')[0] === 'f' ? 'details' : n.querySelector('.ti img') ? 'img' : 'article' : m('.search') ? 'input' : m('.wc,.nav,.crumbs,.cap') ? 'nav' : m('.ttl > span,h3') ? 'h1' : m('.pp-stage') ? 'iframe' : m('button,.btn') ? 'button' : m('p,.stxt,.sub') ? 'p' : m('dl') ? 'dl' : 'div'; };
function collect(win, limit) {
  const W = innerWidth, H = innerHeight, out = [], box = win.querySelector('.content').getBoundingClientRect();
  for (const sel of PARTS) for (const n of win.querySelectorAll(sel)) {
    if (out.length >= limit) return out;
    if (out.some(b => b.src === n || b.src.contains(n) || n.contains(b.src))) continue;
    const r = n.getBoundingClientRect(), st = getComputedStyle(n);
    if (r.width < 6 || r.height < 6 || st.display === 'inline' || st.visibility === 'hidden' || r.right < 0 || r.left > W || r.bottom < 0 || r.top > H) continue;
    if (n.matches('.it') && (r.top + r.height / 2 < box.top || r.top + r.height / 2 > box.bottom)) continue; // scrolled out of sight
    const hx = r.left + r.width / 2, hy = r.top + r.height / 2;
    out.push({ src: n, hx, hy, x: hx, y: hy, w: r.width, h: r.height, vx: 0, vy: 0, a: 0, va: 0, s: 1, sy: 1, q: Math.random(), p: Math.random(), loose: false, dang: 0, front: false, char: 0, burn: 0, fire: 0, ice: 0, hot: 0, wet: 0, ground: false, bare: !n.matches('.pp-stage,.search') && /^(transparent|rgba\(.*, 0\))$/.test(st.backgroundColor) && st.backgroundImage === 'none', tag: tagOf(n), name: (n.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 18) });
  }
  return out;
}
// lose the nail on one side first, swing from the other, then fall
function unhook(b, time = rnd(.25, .8)) { if (b.loose || b.dang) return; b.dang = time; b.dt0 = time; b.side = b.p < .5 ? -1 : 1; b.da = 0; b.dv = 0; }
function dangle(b, dt) {
  const L = Math.hypot(b.w, b.h) / 2, rest = Math.atan2(b.w, b.h) * b.side; // where its weight hangs straight below the nail
  b.dv += (Math.sin(rest - b.da) * 900 / Math.max(L, 30) - b.dv * 1.4) * dt; b.da += b.dv * dt; b.dang -= dt;
  const cx = b.hx - b.side * b.w / 2, cy = b.hy - b.h / 2, c = Math.cos(b.da), s = Math.sin(b.da), rx = b.side * b.w / 2, ry = b.h / 2;
  b.x = cx + rx * c - ry * s; b.y = cy + rx * s + ry * c; b.a = b.da;
  if (b.dang <= 0) { b.dang = 0; b.loose = true; b.va = b.dv; b.vx = -b.dv * (b.y - cy) * .7; b.vy = b.dv * (b.x - cx) * .7; }
}
const flat = (x, b, G) => G.H;
function physics(bodies, dt, G, g, floor = flat, o = {}) {
  const N = 3, h = dt / N, e = o.bounce ?? .28, mu = o.friction ?? .55;
  for (let n = 0; n < N; n++) {
    for (const b of bodies) {
      if (!b.loose || b.held) continue;
      b.vy += g * h; b.x += b.vx * h; b.y += b.vy * h; b.a += b.va * h;
      const c = Math.cos(b.a), s = Math.sin(b.a), hw = b.w / 2 * b.s, hh = b.h / 2 * b.s, I = (hw * hw + hh * hh) / 3; let deep = 0, nx = 0, ny = -1; b.ground = false;
      for (const [lx, ly] of [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]) {
        const rx = lx * c - ly * s, ry = lx * s + ly * c, px = b.x + rx, fy = floor(px, b, G), pen = b.y + ry - fy; if (pen <= 0) continue;
        const sl = (floor(px + 3, b, G) - floor(px - 3, b, G)) / 6, L = Math.hypot(sl, 1); nx = sl / L; ny = -1 / L; if (pen > deep) deep = pen;
        const vx = b.vx - b.va * ry, vy = b.vy + b.va * rx, vn = vx * nx + vy * ny; b.ground = true;
        if (vn < 0) {
          const rn = rx * ny - ry * nx, j = -(1 + (vn < -90 ? e : 0)) * vn / (1 + rn * rn / I) * .5; b.vx += j * nx; b.vy += j * ny; b.va += rn * j / I;
          const tx = -ny, ty = nx, vt = vx * tx + vy * ty, rt = rx * ty - ry * tx, f = clamp(-vt / (1 + rt * rt / I) * .5, -mu * j, mu * j); b.vx += f * tx; b.vy += f * ty; b.va += rt * f / I;
          if (vn < -260 && o.hit) o.hit(b, px, fy, -vn);
        }
      }
      if (deep) { b.x += nx * Math.max(0, deep - .5) * .6; b.y += ny * Math.max(0, deep - .5) * .6; b.va *= 1 - 2.2 * h; b.vx *= 1 - .6 * h; }
      if (b.x < hw && b.vx < 0) { b.x = hw; b.vx *= -.35; } if (b.x > G.W - hw && b.vx > 0) { b.x = G.W - hw; b.vx *= -.35; }
    }
    if (o.collide !== false) for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j]; if (!a.loose || !b.loose || a.held || b.held) continue;
      const ra = Math.sqrt(a.w * a.h) * .44, rb = Math.sqrt(b.w * b.h) * .44, dx = b.x - a.x, dy = b.y - a.y, R = ra + rb; if (Math.abs(dx) > R || Math.abs(dy) > R) continue;
      const d = Math.hypot(dx, dy) || 1; if (d >= R) continue;
      const nx = dx / d, ny = dy / d, pen = (R - d) * .22, vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; a.x -= nx * pen; a.y -= ny * pen; b.x += nx * pen; b.y += ny * pen;
      if (vn < 0) { const k = -vn * .62; a.vx -= nx * k; a.vy -= ny * k; b.vx += nx * k; b.vy += ny * k; const sp = ((b.vx - a.vx) * -ny + (b.vy - a.vy) * nx) * .0012; a.va += sp; b.va += sp; }
    }
  }
}

/* ----------------------------------------------------- a window in pieces */
function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function shatter(W, H, ex, ey, n) {
  const pts = [[ex, ey - 60], [ex + 70, ey + 90]]; for (let t = 0; pts.length < n && t < 400; t++) { const p = [rnd(0, W), rnd(0, H)]; if (pts.every(q => Math.hypot(q[0] - p[0], (q[1] - p[1]) * 1.2) > Math.min(W, H) * .27)) pts.push(p); }
  const edge = p => p[0] < 1 || p[0] > W - 1 ? (p[0] < 1 ? 'l' : 'r') : p[1] < 1 ? 't' : p[1] > H - 1 ? 'b' : '';
  const rough = (a, b) => { // both neighbours compute the same jagged line
    if (edge(a) && edge(a) === edge(b)) return [a];
    const sw = a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]), [p, q] = sw ? [b, a] : [a, b], L = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.max(1, Math.round(L / 26)), nx = -(q[1] - p[1]) / (L || 1), ny = (q[0] - p[0]) / (L || 1), out = [];
    for (let i = 0; i <= m; i++) { const k = i / m, d = i && i < m ? (hash(Math.round(p[0] + i * 7), Math.round(p[1])) - .5) * 26 + Math.sin(k * 9 + p[0]) * 7 * Math.sin(k * Math.PI) : 0; out.push([mix(p[0], q[0], k) + nx * d, mix(p[1], q[1], k) + ny * d]); }
    if (sw) out.reverse(); out.pop(); return out;
  };
  return pts.map((s, i) => {
    let P = [[0, 0], [W, 0], [W, H], [0, H]];
    pts.forEach((o, j) => { if (i === j) return; const mx = (s[0] + o[0]) / 2, my = (s[1] + o[1]) / 2, dx = o[0] - s[0], dy = o[1] - s[1], side = p => (p[0] - mx) * dx + (p[1] - my) * dy, out = []; P.forEach((a, k) => { const b = P[(k + 1) % P.length], A = side(a), B = side(b); if (A <= 0) out.push(a); if (A * B < 0) { const t = A / (A - B); out.push([Math.round((a[0] + (b[0] - a[0]) * t) * 4) / 4, Math.round((a[1] + (b[1] - a[1]) * t) * 4) / 4]); } }); P = out; });
    return { c: s, pts: P.flatMap((a, k) => rough(a, P[(k + 1) % P.length])) };
  }).filter(x => x.pts.length > 2);
}

/* ----------------------------------------------------------------- scenes
   act(S, G, u, dt, k)   the forces on the objects (u: seconds since the start)
   uni(S, G, u, k)       four numbers for the shader
   over / under          2D drawing in front of and behind the objects
   lift                  objects in front of the shader (true) or inside it */
const near = (list, x, y, r) => list.filter(b => Math.hypot(b.x - x, b.y - y) < r);
const kick = (b, x, y, power, r) => { const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1, f = power * Math.exp(-d / r) / Math.sqrt(clamp(b.w * b.h / 9000, .6, 6)); b.loose = true; b.dang = 0; b.vx += dx / d * f; b.vy += dy / d * f - f * .55; b.va += (dx / d) * f * .009 + rnd(-1, 1) * f * .004; };
const SCENES = {
  drought: { text: 'ink', cls: 'dry', tint: [205, 130, 45], lift: true, pal: ['#8ff08a', '#ffe27a', '#ff9ec4'], sky: 'rainbow', dusk: '22,34,26',
    init(S, G) { S.tw = [[-90, 330, 46, 0], [-420, 400, 30, .4], [-760, 460, 22, .9]].map(([x, v, s, d]) => ({ x, v, s, d, cv: tumbleweed(s), hop: 0, vy: 0, r: 0 })); S.m = Array.from({ length: 80 }, () => ({ x: rnd(0, G.W), y: rnd(0, G.H), v: rnd(60, 240), s: rnd(.8, 2.4) })); for (const b of G.b) { b.t0 = .9 + b.q * 2.7; b.depth = b.p; } },
    uni: () => [], floor: (x, b, G) => G.H * mix(.62, .97, b.depth),
    act(S, G, u, dt) {
      for (const b of G.b) {
        if (b.loose) { b.s += (mix(.58, 1.12, b.depth) - b.s) * Math.min(1, dt * 3); continue; }
        const w = smooth(.2, b.t0, u); b.sy = 1 - .16 * w; b.hot = w * .8; b.a = b.dang ? b.a : (b.q - .5) * .16 * w; if (u > b.t0) unhook(b);
      }
      physics(G.b, dt, G, 1300, this.floor, { collide: false, bounce: .2, friction: .9, hit: (b, x, y, v) => G.puff(x, y, '196,150,98', 3, v * .1, 26) });
    },
    under(c, S, G, k) { G.shadows(c, this.floor, k); },
    over(c, S, u, dt, k, G) {
      c.fillStyle = `rgba(255,226,170,${.55 * k})`; for (const m of S.m) { m.x = (m.x + m.v * dt) % G.W; c.fillRect(m.x, m.y + Math.sin(u * 2 + m.x * .02) * 6, m.s * 2.4, m.s); }
      for (const w of S.tw) {
        w.x += w.v * dt * (.8 + .3 * Math.sin(u * 2 + w.d * 9)); w.r += w.v * dt / w.s; w.vy += 900 * dt; w.hop += w.vy * dt; if (w.hop > 0) { w.hop = 0; w.vy = -rnd(150, 330); G.puff(w.x, G.H * (.93 - w.d * .12), '206,160,104', 1, 14, 14); }
        const y = G.H * (.93 - w.d * .12) - w.s; c.globalAlpha = k; c.fillStyle = `rgba(40,18,6,${.35 * clamp(1 + w.hop / 120, .2, 1)})`; c.beginPath(); c.ellipse(w.x + 10, y + w.s, w.s * .95, w.s * .17, 0, 0, TAU); c.fill();
        c.save(); c.translate(w.x, y + w.hop); c.rotate(w.r); c.drawImage(w.cv, -w.s, -w.s, w.s * 2, w.s * 2); c.restore(); c.globalAlpha = 1;
      }
    } },

  flood: { text: 'lit', cls: 'wet', tint: [20, 80, 130], fade: 2.6, pal: ['#8be9ff', '#ffffff', '#5fb4ff'], sky: 'rainbow', dusk: '10,30,52',
    init(S, G) {
      S.bub = []; S.drop = []; S.lvl = 0; S.t = 0; S.duck = { x: G.W * .2, v: 46 }; S.boat = { x: G.W * .74, v: -30 };
      S.y = x => { const px = x / G.H, w = Math.min(1, Math.max(0, S.lvl) * 4); return G.H * (1 - S.lvl - (Math.sin(px * 5.2 + S.t * 1.9) * .016 + Math.sin(px * 9.7 - S.t * 2.7) * .009 + Math.sin(px * 2.1 + S.t * 1.1) * .02) * w); };
      for (const b of G.b) b.lite = b.q < .16 ? .82 : rnd(1.35, 2.1); // a few are heavier than water
    },
    uni(S, G, u, k) { S.t = u; S.lvl = .8 * k * smooth(0, 4.6, u) - .05 * (1 - k); return [S.lvl, Math.min(1, Math.max(0, S.lvl) * 4)]; },
    act(S, G, u, dt, k) {
      for (const b of G.b) {
        const sy = S.y(b.x), sub = clamp((b.y + b.h / 2 - sy) / b.h, 0, 1), sl = (S.y(b.x + 20) - S.y(b.x - 20)) / 40;
        b.wet += ((sub > .35 ? 1 : 0) - b.wet) * Math.min(1, dt * 4);
        if (!b.loose) { if (sub > .3) { b.loose = true; b.vy = -20; S.splash = [b.x, sy]; } else b.a = Math.sin(u * 5 + b.q * 9) * .012 * k; continue; }
        b.vy -= 900 * b.lite * sub * dt; const drag = Math.min(.9, (sub * 3.1 + .05) * dt); b.vx -= b.vx * drag; b.vy -= (b.vy - Math.cos(b.x / G.H * 5.2 + u * 1.9) * 26) * drag;
        b.vx += (Math.sin(u * .8 + b.q * 7) * 95 + sl * 420) * sub * dt; b.va += ((Math.sin(sl * 1.5 + Math.sin(u * 1.6 + b.q * 8) * .2 - b.a) * 7) * sub - b.va * 2.1 * sub) * dt;
        if (Math.random() < sub * dt * 5) S.bub.push({ x: b.x + rnd(-b.w / 2, b.w / 2), y: b.y, r: rnd(1, 4), v: rnd(70, 160), w: rnd(0, 6) });
      }
      physics(G.b, dt, G, 900, flat);
      if (S.splash) { const [x, y] = S.splash; S.splash = null; for (let i = 0; i < 18; i++) S.drop.push({ x: x + rnd(-30, 30), y, vx: rnd(-130, 130), vy: rnd(-300, -80), s: rnd(1.5, 4) }); }
    },
    over(c, S, u, dt, k, G) {
      if (Math.random() < .7 * k) S.bub.push({ x: rnd(0, G.W), y: G.H + 8, r: rnd(1.5, 7), v: rnd(60, 170), w: rnd(0, 6) });
      S.bub = S.bub.filter(b => (b.y -= b.v * dt) > S.y(b.x) + 6);
      for (const b of S.bub) { const x = b.x + Math.sin(b.y / 22 + b.w) * 5; c.strokeStyle = 'rgba(225,246,255,.6)'; c.lineWidth = 1; c.beginPath(); c.arc(x, b.y, b.r, 0, TAU); c.stroke(); c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.arc(x - b.r * .35, b.y - b.r * .35, b.r * .22, 0, TAU); c.fill(); }
      for (const b of G.b) { // foam where something breaks the surface
        const sy = S.y(b.x); if (!b.loose || b.lifted || Math.abs(b.y - sy) > b.h * .55) continue; const r = b.w * .56 + Math.sin(u * 4 + b.q * 9) * 3;
        for (let i = 0; i < 2; i++) { c.strokeStyle = `rgba(240,250,255,${(.6 - i * .32) * k})`; c.lineWidth = 2.6 - i; c.beginPath(); c.ellipse(b.x, S.y(b.x) + 2, r + i * 11, 5 + i * 3, 0, 0, TAU); c.stroke(); }
      }
      for (let i = 0; i < 4 * k; i++) { const x = rnd(0, G.W); S.drop.push({ x, y: S.y(x), vx: rnd(-40, 40), vy: rnd(-150, -50), s: 2 }); }
      c.fillStyle = 'rgba(232,247,255,.85)'; S.drop = S.drop.filter(d => (d.vy += 720 * dt, d.x += d.vx * dt, d.y += d.vy * dt, d.vy < 190)); for (const d of S.drop) { c.beginPath(); c.ellipse(d.x, d.y, d.s * .5, d.s * .8, 0, 0, TAU); c.fill(); }
      if (S.lvl > .02) for (const [o, e, s] of [[S.duck, '🦆', 46], [S.boat, '⛵', 58]]) { o.x += o.v * dt; const sl = Math.atan2(S.y(o.x + 24) - S.y(o.x - 24), 48); emoji(c, e, o.x, S.y(o.x) - s * .3, s, sl, o.v > 0 ? -1 : 1); }
    } },

  wildfire: { cls: 'burn', tint: [190, 60, 5], pal: ['#ffb85c', '#ff7a33', '#fff0c0'], sky: 'embers', dusk: '30,14,10',
    init(S) { S.e = []; S.ash = []; },
    uni(S, G, u) { S.f = mix(-.25, G.A + .5, smooth(.1, 4.3, u) * .55 + clamp((u - .1) / 4.2, 0, 1) * .45); return [S.f]; },
    act(S, G, u, dt, k) {
      for (const b of G.b) {
        if (b.lifted) continue; const reach = S.f - b.hx / G.H - (1 - b.hy / G.H) * .42; // it climbs, so higher things catch later
        if (reach > 0 && u < ACT) b.fire = Math.min(1, b.fire + dt * 1.6);
        if (b.fire > .4) { b.char = Math.min(1, b.char + dt * .75); if (b.char > .45) b.burn = Math.min(1, b.burn + dt * (.28 + .2 * b.q)); }
        if (b.burn > .22 + b.p * .3) unhook(b, rnd(.2, .5)); if (u > ACT) b.fire = Math.max(0, b.fire - dt * .8);
        b.heat = b.fire * (1 - b.burn ** 3) * k; if (!b.loose && !b.dang) b.a = Math.sin(u * 17 + b.q * 30) * .012 * b.fire;
        const n = b.heat * dt * 16; for (let i = 0; i < n || Math.random() < n - i; i++) { if (i > 3) break; S.e.push({ x: b.x + rnd(-b.w / 2, b.w / 2), y: b.y + b.h * (.5 - b.burn), vx: rnd(-25, 45), vy: rnd(-240, -80), l: 0, m: rnd(.7, 1.9), s: rnd(.8, 2.4), w: rnd(0, 6) }); }
        if (b.burn > .3 && Math.random() < dt * 5) S.ash.push({ x: b.x + rnd(-b.w / 2, b.w / 2), y: b.y, w: rnd(0, 6), s: rnd(2, 6), v: rnd(26, 70), r: rnd(0, 6) });
      }
      physics(G.b, dt, G, 1200, flat, { hit: (b, x, y, v) => { G.puff(x, y - 4, '66,58,54', 2, v * .08, 22); for (let i = 0; i < 10; i++) S.e.push({ x, y, vx: rnd(-160, 160), vy: rnd(-300, -60), l: 0, m: rnd(.4, 1.1), s: rnd(1, 2.6), w: rnd(0, 6) }); } });
    },
    over(c, S, u, dt, k, G) {
      for (let i = 0; i < 4 * k; i++) { const x = rnd(0, Math.min(G.W, S.f * G.H)); S.e.push({ x, y: G.H * rnd(.55, 1), vx: rnd(-20, 70), vy: rnd(-420, -140), l: 0, m: rnd(1, 2.8), s: rnd(.8, 2.6), w: rnd(0, 6) }); }
      S.ash = S.ash.filter(a => (a.y += a.v * dt) < G.H + 8); for (const a of S.ash) { a.r += dt * 2; c.fillStyle = `rgba(52,48,46,${.75 * Math.max(k, .2)})`; c.beginPath(); c.ellipse(a.x + Math.sin(u * 2 + a.w) * 16, a.y, a.s, a.s * Math.abs(Math.sin(a.r)) + .5, a.r, 0, TAU); c.fill(); }
      S.e = S.e.filter(e => (e.l += dt) < e.m && e.y > -10); c.globalCompositeOperation = 'lighter';
      for (const e of S.e) { const ox = e.x, oy = e.y; e.x += (e.vx + Math.sin(e.l * 5 + e.w) * 70) * dt; e.y += e.vy * dt; const q = 1 - e.l / e.m; c.strokeStyle = `rgba(255,${90 + 130 * q | 0},${70 * q | 0},${q})`; c.lineWidth = e.s; c.lineCap = 'round'; c.beginPath(); c.moveTo(ox, oy); c.lineTo(e.x + (e.x - ox), e.y + (e.y - oy)); c.stroke(); }
      c.globalCompositeOperation = 'source-over';
    } },

  tornado: { cls: 'twist', tint: [50, 58, 56], lift: true, pal: ['#c8fff0', '#ffffff', '#ffe9a8'], sky: 'sun', dusk: '20,30,32',
    init(S, G) {
      const junk = ['🐄', '🌳', '🚲', '🏠', '🛒', '🐓', '🪣'];
      S.deb = Array.from({ length: 110 }, (_, i) => ({ h: Math.random(), a: rnd(0, TAU), sp: rnd(3.2, 6), s: rnd(2, 8), r: rnd(1, 1.7), up: rnd(.1, .26), e: junk[i] || '', c: ['#3a332a', '#6d5b43', '#8a7a5f', '#2b2b28'][i % 4], p: rock(5) }));
      S.at = h => { const y = clamp(h, 0, 1), cx = S.x + Math.sin(S.t * 1.7 + y * 4) * .035 * (1 - y * .3) + y * y * S.lean, r = (.018 + .055 * y + .24 * y ** 3.2) * S.g; return { x: cx * G.H, r: r * G.H, y: (1 - y) * G.H }; };
      S.x = -.2; S.lean = .1; S.g = 0; S.t = 0;
    },
    uni(S, G, u, k) { S.t = u; S.x = G.A * mix(.04, .93, smooth(0, 1, u / ACT)) + Math.sin(u * 1.4) * .05; S.lean = .16 * Math.cos(u * .9); S.g = k; return [S.x, S.lean, S.g]; },
    act(S, G, u, dt, k) {
      for (const b of G.b) {
        if (b.lifted) continue; const h = 1 - b.y / G.H, f = S.at(h), dx = f.x - b.x, big = Math.sqrt(b.w * b.h) / 90, pull = Math.exp(-Math.abs(dx) / (G.H * .3)) * k;
        if (!b.loose) { b.x = b.hx + Math.sin(u * 23 + b.q * 40) * 5 * pull; b.a = Math.sign(dx) * pull * .3 + Math.sin(u * 19 + b.q * 30) * .06 * pull; if (Math.abs(dx) < f.r + G.H * .16 && u > .8 && u < ACT - 1.2) { b.loose = b.held = true; b.an = dx > 0 ? Math.PI : 0; b.hh = clamp(h, .05, .85); G.puff(b.x, b.y, '150,140,120', 2, 30, 30); } continue; }
        if (!b.held) { b.vx += Math.sign(dx) * pull * 700 * dt; b.s += (1 - b.s) * dt * 3; continue; }
        b.an += (3.1 + b.q * 1.9) * dt; b.hh += (.07 + .09 * b.p) * dt; const g = S.at(b.hh), R = g.r * 1.15 + 34 + 55 * b.q + big * 18, tx = g.x + Math.cos(b.an) * R, ty = g.y + Math.sin(b.an) * R * .24, z = Math.sin(b.an);
        b.vx += ((tx - b.x) * 46 - b.vx * 7) * dt; b.vy += ((ty - b.y) * 46 - b.vy * 7) * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.va += ((5 + b.q * 7) * (b.p < .5 ? 1 : -1) - b.va) * dt * 2; b.a += b.va * dt; b.front = z > -.1; b.s = 1 + .22 * z; b.char = z < 0 ? .3 : 0;
        if (b.hh > .97 || u > ACT - .9 + b.q * .5) { b.held = false; b.front = true; b.char = 0; b.vx *= 1.25; b.vy -= 160; } // flung out
      }
      physics(G.b, dt, G, 1300, flat, { hit: (b, x, y, v) => G.puff(x, y, '142,120,92', 2, v * .08, 26) });
    },
    over(c, S, u, dt, k, G) {
      const back = [], front = []; for (const d of S.deb) { d.a += d.sp * dt; d.h += d.up * dt; if (d.h > .95) d.h = 0; (Math.sin(d.a) > 0 ? front : back).push(d); }
      for (const [set, al] of [[back, .22], [front, 1]]) for (const d of set) { const f = S.at(d.h), R = f.r * d.r + 26, x = f.x + Math.cos(d.a) * R, y = f.y + Math.sin(d.a) * R * .2; c.globalAlpha = al * k; if (d.e) emoji(c, d.e, x, y, 24 + 16 * (1 + Math.sin(d.a)) * .6, d.a * 1.6); else { c.fillStyle = d.c; poly(c, d.p, x, y, d.s, d.a * 3); } }
      c.globalAlpha = 1;
    },
    shake: (u, k) => [Math.sin(u * 17) * 2 * k, 0] },

  earthquake: { cls: 'quake', tint: [70, 45, 25], lift: true, slabs: true, fade: 3, pal: ['#ffd76a', '#fff3c4', '#ffb52e'], sky: 'gold', dusk: '26,18,12',
    init(S, G) { S.d = []; S.next = 0; S.amp = 0; S.ex = G.W * rnd(.35, .65); S.ey = G.H * rnd(.4, .6); for (const b of G.b) b.t0 = .7 + b.q * 2.6; },
    uni(S, G, u, k) { S.amp = (.35 + .65 * Math.abs(Math.sin(u * 2.1) * Math.sin(u * .9 + 1))) * k * (1 - smooth(ACT - 1.2, ACT, u)); S.open = smooth(.5, 3.4, u) * .72 + smooth(3.6, 5.4, u) * .28; return []; },
    act(S, G, u, dt) {
      for (const b of G.b) { if (b.lifted) continue; if (!b.loose && !b.dang) { b.x = b.hx + Math.sin(u * 47 + b.q * 50) * 5 * S.amp; b.y = b.hy + Math.cos(u * 53 + b.q * 40) * 4 * S.amp; b.a = Math.sin(u * 41 + b.q * 30) * .05 * S.amp; if (u > b.t0) unhook(b); } else if (b.ground && Math.random() < S.amp * dt * 9) { b.vy -= rnd(60, 260) * S.amp; b.va += rnd(-2, 2); b.vx += rnd(-70, 70); } }
      physics(G.b, dt, G, 1700, flat, { hit: (b, x, y, v) => G.puff(x, y, '158,142,122', 2, v * .08, 24) });
      if ((S.next -= dt) < 0 && S.amp > .25) { S.next = rnd(.05, .15); const x = rnd(0, G.W); for (let i = 0; i < rnd(2, 6); i++) S.d.push({ x: x + rnd(-30, 30), y: rnd(-40, -10), vx: rnd(-40, 40), vy: rnd(0, 160), s: rnd(2, 14), r: rnd(0, 6), vr: rnd(-6, 6), p: rock(9), b: 0, g: rnd(95, 165) | 0 }); if (Math.random() < .5) G.puff(x, rnd(0, G.H), '150,134,116', 1, 26, 46); }
    },
    over(c, S, u, dt, k, G) {
      S.d = S.d.filter(d => d.b < 3 && d.y < G.H + 40);
      for (const d of S.d) { d.vy += 1700 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.r += d.vr * dt; if (d.y > G.H - d.s && d.vy > 0) { d.y = G.H - d.s; d.vy *= -.3; d.vx *= .6; d.vr *= .5; d.b++; } lump(c, d.p, d.x, d.y, d.s, d.r, `rgb(${d.g * .55 | 0},${d.g * .5 | 0},${d.g * .42 | 0})`, `rgba(${d.g + 60},${d.g + 48},${d.g + 28},.75)`); }
    },
    slab(s, S, u, h, G) { // away from the epicentre, tipping, some of them sinking
      const o = S.open * (h < 0 ? 1 : 1 - smooth(.35, 2.5, h)), dx = s.c[0] - S.ex, dy = s.c[1] - S.ey, d = Math.hypot(dx, dy) || 1, f = (26 + 20 * s.q) * o;
      return { x: dx / d * f + Math.sin(u * 57 + s.q * 9) * 7 * S.amp, y: dy / d * f + 16 * s.q * o + Math.cos(u * 49 + s.q * 7) * 6 * S.amp, r: (s.p - .5) * 4.6 * o + Math.sin(u * 43 + s.q * 5) * .35 * S.amp, s: 1 - (s.q > .55 ? .06 : .015) * o, dark: (s.q > .55 ? .3 : .08) * o };
    },
    shake: (u, k, S) => [Math.sin(u * 61) * 7 * S.amp, Math.sin(u * 53) * 5 * S.amp] },

  meteors: { text: 'lit', cls: 'night', tint: [8, 8, 34], lift: true, pal: ['#a9c4ff', '#ffffff', '#d9a8ff'], sky: 'aurora', dusk: '8,10,30',
    init(S) { S.m = []; S.hits = []; S.sp = []; S.next = .5; S.buf = new Float32Array(32); S.fb = new Float32Array(24); },
    uni: () => [],
    act(S, G, u, dt) {
      if ((S.next -= dt) < 0 && u < ACT - 1.5 && S.m.length < 6) { // aimed at something that is still standing
        S.next = rnd(.3, .62); const up = G.b.filter(b => !b.loose), t = up.length && Math.random() < .8 ? up[Math.random() * up.length | 0] : null, r = t ? rnd(9, 17) : rnd(6, 20), ty = t ? t.hy : G.H * rnd(.35, .93), tx = t ? t.hx : G.W * rnd(.06, .94), v = rnd(900, 1250), a = rnd(.85, 1.15), fl = (ty + 200) / Math.sin(a) / v;
        S.m.push({ x: tx + Math.cos(a) * v * fl, y: -200, vx: -Math.cos(a) * v, vy: Math.sin(a) * v, ty, r, p: rock(11), rot: 0, t });
      }
      S.m = S.m.filter(m => {
        m.x += m.vx * dt; m.y += m.vy * dt; m.rot += dt * 7; if (Math.random() < .5) G.puff(m.x, m.y, '70,58,56', 1, 10, m.r * 1.3);
        for (let i = 0; i < 2; i++) S.sp.push({ x: m.x + rnd(-m.r, m.r) * .6, y: m.y, vx: m.vx * .16 + rnd(-60, 60), vy: m.vy * .14 + rnd(-60, 60), l: 0, m: rnd(.25, .7), s: rnd(.8, 2.4) });
        if (m.y < m.ty) return true;
        S.hits.push({ x: m.x, y: m.y, t: 0, w: m.r / 12 }); if (S.hits.length > 8) S.hits.shift(); S.boom = .001;
        for (const b of near(G.b, m.x, m.y, 190 + m.r * 16)) kick(b, m.x - m.vx * .01, m.y + 14, 420 + m.r * 52, 150); if (m.t) { m.t.char = .85; m.t.fire = 1; }
        for (let i = 0; i < 26 + m.r * 3; i++) { const a = rnd(-Math.PI, 0); S.sp.push({ x: m.x, y: m.y, vx: Math.cos(a) * rnd(80, 620), vy: Math.sin(a) * rnd(120, 760), g: 1, l: 0, m: rnd(.4, 1.4), s: rnd(1, 3.4) }); } G.puff(m.x, m.y, '88,74,70', 7, 90, 34);
        return false;
      });
      physics(G.b, dt, G, 1300, flat, { hit: (b, x, y, v) => G.puff(x, y, '96,88,96', 1, v * .06, 20) });
      S.buf.fill(0); S.hits.forEach((q, i) => { q.t += dt; S.buf.set([q.x / G.H, 1 - q.y / G.H, q.t, q.w], i * 4); });
      S.fb.fill(0); S.m.forEach((m, i) => { const L = Math.hypot(m.vx, m.vy); S.fb.set([m.x / G.H, 1 - m.y / G.H, -m.vx / L * m.r / G.H, m.vy / L * m.r / G.H], i * 4); });
    },
    over(c, S, u, dt, k) {
      c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; S.sp = S.sp.filter(s => (s.l += dt) < s.m);
      for (const s of S.sp) { const x = s.x, y = s.y; if (s.g) s.vy += 900 * dt; s.x += s.vx * dt; s.y += s.vy * dt; const q = 1 - s.l / s.m; c.strokeStyle = `rgba(255,${110 + 130 * q | 0},${150 * q * q | 0},${q})`; c.lineWidth = s.s * q + .4; c.beginPath(); c.moveTo(x, y); c.lineTo(s.x, s.y); c.stroke(); }
      c.globalCompositeOperation = 'source-over'; for (const m of S.m) lump(c, m.p, m.x, m.y, m.r, m.rot, '#2a1611', 'rgba(120,64,38,.6)');
    },
    shake(u, k, S) { let a = 0; for (const h of S.hits) a += h.w * Math.exp(-h.t * 5); a = Math.min(a, 1.5); return [Math.sin(u * 71) * 11 * a, Math.cos(u * 63) * 10 * a]; } },

  blizzard: { text: 'ink', cls: 'frozen', tint: [205, 225, 240], pal: ['#c9f1ff', '#ffffff', '#9fd4ff'], sky: 'aurora', dusk: '14,28,48',
    init(S, G) { S.f = Array.from({ length: 22 }, () => ({ x: rnd(0, G.W), y: rnd(0, G.H), s: rnd(5, 14), r: rnd(0, 6), v: rnd(.7, 1.5) })); for (const b of G.b) { b.t0 = b.q < .5 ? 2 + b.q * 4.5 : 99; b.bump = Array.from({ length: 9 }, () => rnd(.6, 1.2)); b.icl = Array.from({ length: 7 }, () => [Math.random(), rnd(.3, 1)]); } },
    uni: (S, G, u, k) => [S.pile = smooth(.4, 5.4, u) * k],
    floor: (x, b, G) => G.H * (1 - G.S.pile * .1),
    act(S, G, u, dt, k) {
      const cold = 1 - smooth(2, 3.6, u);
      for (const b of G.b) {
        if (b.lifted) continue; b.ice = smooth(.8 + b.p, 3.4 + b.p, u) * Math.min(1, k * 1.4); b.cap = smooth(.6, 5.6, u) * Math.min(1, k * 1.5);
        if (b.loose || b.dang) continue; const g = (.6 + .4 * Math.sin(u * 2 + b.hx / 200)) * k; b.x = b.hx + Math.sin(u * 58 + b.q * 40) * 2.2 * cold * k + 7 * g * cold; b.y = b.hy + 5 * b.cap; b.a = (.05 * g * cold + .05 * b.q * b.cap) * (b.p < .5 ? 1 : -.6); if (u > b.t0 && u < ACT) unhook(b, .7);
      }
      physics(G.b, dt, G, 1100, this.floor, { bounce: .04, friction: 1, hit: (b, x, y, v) => G.puff(x, y, '236,246,255', 5, v * .13, 28) });
    },
    over(c, S, u, dt, k, G) {
      for (const b of G.b) if (b.cap > .02 && !b.lifted) { // snow settles on whatever is there, icicles hang below it
        const sn = Math.abs(Math.sin(b.a)) < .5, w = b.w * .94, t = Math.min(15, b.h * .3) * b.cap; c.save(); c.translate(b.x, b.y); c.rotate(b.a); if (Math.cos(b.a) < 0) c.rotate(Math.PI); const top = -b.h / 2 + 2;
        if (sn) { const g = c.createLinearGradient(0, top - t, 0, top + 4); g.addColorStop(0, '#fff'); g.addColorStop(1, '#c3dbee'); c.fillStyle = g; c.beginPath(); c.moveTo(-w / 2, top + 3); for (let i = 0; i < 9; i++) { const x = -w / 2 + w * (i + .5) / 9, y = top - t * b.bump[i] * Math.sin((i + .5) / 9 * Math.PI) ** .45; c.quadraticCurveTo(x - w / 18, y, x, y); } c.quadraticCurveTo(w / 2, top - t * .3, w / 2, top + 3); c.quadraticCurveTo(0, top + 8, -w / 2, top + 3); c.fill(); }
        if (!b.loose) for (const [p, l] of b.icl) { const x = -w / 2 + w * p, L = l * Math.min(22, b.h * .4) * b.ice, y = b.h / 2 - 3; const g = c.createLinearGradient(0, y, 0, y + L); g.addColorStop(0, 'rgba(228,245,255,.95)'); g.addColorStop(1, 'rgba(160,205,240,.55)'); c.fillStyle = g; c.beginPath(); c.moveTo(x - 2.6, y); c.lineTo(x + 2.6, y); c.lineTo(x, y + L); c.fill(); }
        c.restore();
      }
      c.strokeStyle = '#fff'; c.lineCap = 'round';
      for (const f of S.f) { f.x += (330 + Math.sin(u * 1.4) * 140) * f.v * dt; f.y += 165 * f.v * dt; f.r += dt * 1.6 * f.v; if (f.x > G.W + 30) f.x = -30; if (f.y > G.H + 30) { f.y = -30; f.x = rnd(-G.W * .3, G.W); } c.globalAlpha = .8 * k; c.lineWidth = f.s / 10; c.save(); c.translate(f.x, f.y); c.rotate(f.r); c.beginPath(); for (let i = 0; i < 6; i++) { c.rotate(TAU / 6); c.moveTo(0, 0); c.lineTo(0, -f.s); c.moveTo(0, -f.s * .55); c.lineTo(f.s * .28, -f.s * .85); c.moveTo(0, -f.s * .55); c.lineTo(-f.s * .28, -f.s * .85); } c.stroke(); c.restore(); }
      c.globalAlpha = 1;
    } },

  storm: { text: 'lit', cls: 'dark', tint: [10, 14, 34], pal: ['#b8ccff', '#ffffff', '#8fe3ff'], sky: 'rainbow', dusk: '12,16,36',
    init(S) { S.next = .9; S.b = null; S.fl = 0; S.x = 0; S.sp = []; S.hits = []; },
    uni(S, G, u, k) { S.gust = (.55 + .45 * Math.sin(u * 2.3)) * k; return [S.fl * .8, S.x]; },
    act(S, G, u, dt, k) { // strikes real objects, never more than about two flashes a second
      S.next -= dt; S.fl = Math.max(0, S.fl - dt * 3.2);
      if (S.next < 0 && u < ACT - .7) {
        S.next = rnd(.65, 1.05); const up = G.b.filter(b => !b.char), t = up.length ? up[Math.random() * up.length | 0] : null, x = t ? t.x : G.W * rnd(.1, .9), y = t ? t.y - t.h * .3 : G.H * .95;
        S.b = Object.assign(boltPath(x + rnd(-200, 200), -10, x, y), { t: 0 }); S.fl = 1; S.x = x / G.H; S.hits.push({ x, y, t: 0, b: t }); if (S.hits.length > 4) S.hits.shift();
        for (let i = 0; i < 46; i++) { const a = rnd(-Math.PI, 0); S.sp.push({ x, y, vx: Math.cos(a) * rnd(60, 460), vy: Math.sin(a) * rnd(80, 480), l: 0, m: rnd(.25, .9) }); }
        if (t) { t.char = .8; t.fire = 1; for (const b of near(G.b, x, y, 230)) kick(b, x, y - 10, 520, 110); G.puff(x, y, '90,92,104', 5, 40, 26); }
      }
      if (S.b && (S.b.t += dt) > .45) S.b = null; for (const q of S.hits) q.t += dt;
      for (const b of G.b) { if (b.lifted) continue; if (b.loose) { b.vx -= 620 * S.gust * dt; b.va -= S.gust * dt * 3; } else if (!b.dang) { const g = S.gust * (.6 + .4 * Math.sin(u * 7 + b.hx / 90)); b.a = -.17 * g + Math.sin(u * 13 + b.q * 20) * .035 * k; b.x = b.hx - 13 * g; if (b.q < .3 && u > 2 + b.q * 9) unhook(b); } }
      physics(G.b, dt, G, 1300, flat, { hit: (b, x, y, v) => { for (let i = 0; i < 6; i++) S.sp.push({ x, y, vx: rnd(-160, 160), vy: rnd(-260, -40), l: 0, m: rnd(.2, .5) }); } });
    },
    over(c, S, u, dt, k, G) {
      c.lineJoin = 'round'; c.lineCap = 'round';
      if (S.b) { const a = clamp(1 - S.b.t / .45, 0, 1) * (S.b.t > .1 && S.b.t < .15 ? .35 : 1); c.save(); c.globalCompositeOperation = 'lighter'; for (const [w, al, bl] of [[14, .15, 36], [5, .5, 16], [2.2, 1, 6]]) { c.shadowColor = '#8fb0ff'; c.shadowBlur = bl; c.strokeStyle = `rgba(215,228,255,${al * a})`; c.lineWidth = w; line(c, S.b.main); c.lineWidth = w * .4; S.b.arms.forEach(x => line(c, x)); } c.shadowBlur = 0; const e = S.b.main[S.b.main.length - 1]; glow(c, e[0], e[1], 170, [[0, `rgba(235,242,255,${.85 * a})`], [.3, `rgba(120,160,255,${.3 * a})`], [1, 'rgba(80,110,255,0)']]); c.restore(); }
      for (const q of S.hits) if (q.b && q.t < 1.3 && !q.b.lifted) { // current crawling over what it hit
        const b = q.b, a = 1 - q.t / 1.3; c.save(); c.translate(b.x, b.y); c.rotate(b.a); c.globalCompositeOperation = 'lighter'; c.strokeStyle = `rgba(170,200,255,${a})`; c.lineWidth = 1.4; c.shadowColor = '#7fa4ff'; c.shadowBlur = 8;
        for (let i = 0; i < 3; i++) { let x = rnd(-.5, .5) * b.w, y = rnd(-.5, .5) * b.h; c.beginPath(); c.moveTo(x, y); for (let j = 0; j < 6; j++) { x = clamp(x + rnd(-16, 16), -b.w * .55, b.w * .55); y = clamp(y + rnd(-14, 14), -b.h * .55, b.h * .55); c.lineTo(x, y); } c.stroke(); } c.restore();
      }
      S.sp = S.sp.filter(s => (s.l += dt) < s.m); for (const s of S.sp) { const x = s.x, y = s.y; s.vy += 900 * dt; s.x += s.vx * dt; s.y += s.vy * dt; c.strokeStyle = `rgba(210,225,255,${1 - s.l / s.m})`; c.lineWidth = 1.7; c.beginPath(); c.moveTo(x, y); c.lineTo(s.x, s.y); c.stroke(); }
      c.strokeStyle = `rgba(200,218,248,${.6 * k})`; c.lineWidth = 1; c.beginPath(); for (let i = 0; i < 24; i++) { const x = rnd(0, G.W), y = G.H * rnd(.9, .995), r = rnd(2, 8); c.moveTo(x + r, y); c.ellipse(x, y, r, r * .3, 0, 0, TAU); }
      for (const b of G.b) if (!b.lifted && Math.random() < .5) { const l = rnd(-.5, .5), X = b.x + Math.cos(b.a) * b.w * l + Math.sin(b.a) * b.h / 2, Y = b.y + Math.sin(b.a) * b.w * l - Math.cos(b.a) * b.h / 2; c.moveTo(X, Y); c.lineTo(X + rnd(-7, 7), Y - rnd(3, 9)); } // and bouncing off every object
      c.stroke();
    },
    shake: (u, k, S) => { const q = S.hits[S.hits.length - 1], a = q ? Math.exp(-q.t * 8) : 0; return [Math.sin(u * 67) * 7 * a, Math.cos(u * 59) * 6 * a]; } },

  volcano: { text: 'lit', cls: 'lava', tint: [90, 18, 4], lift: true, pal: ['#ffcf6b', '#ff8a3c', '#fff1c9'], sky: 'embers', dusk: '28,12,14',
    init(S, G) { S.b = []; S.on = 0; S.k = 0; for (const b of G.b) b.t0 = 1.05 + Math.hypot(b.hx - G.W / 2, b.hy - G.H * .53) / G.W * .7; },
    uni(S, G, u, k) { S.k = k; S.on = smooth(.7, 1.3, u) * k; return [S.on, smooth(.9, 4.2, u) * .85]; },
    floor(x, b, G) { const top = mix(-.1, .47, smooth(0, .8, G.S.k)), a = Math.max(Math.abs(x - G.W / 2) / G.H - .055, 0); return Math.min(G.H, G.H * (1 - (top - a * .86 + Math.min(a, 1.2) ** 2 * .34)) + 6); },
    act(S, G, u, dt) {
      const x0 = G.W / 2, y0 = G.H * (1 - mix(-.1, .47, smooth(0, .8, S.k)));
      if (S.on > .3 && u < ACT - .6) for (let i = 0; i < 7; i++) { const big = Math.random() < .055; S.b.push({ x: x0 + rnd(-24, 24), y: y0, vx: rnd(-330, 330) * (big ? 1.4 : 1), vy: -rnd(330, 1000) * Math.sqrt(G.H / 900), r: big ? rnd(8, 16) : rnd(1, 3.6), big, p: rock(10), l: 0 }); }
      S.b = S.b.filter(b => { b.l += dt; b.vy += 820 * dt; b.x += b.vx * dt; b.y += b.vy * dt; if (!b.big) return b.y < G.H + 20; if (Math.random() < .55) G.puff(b.x, b.y, '58,48,48', 1, 8, b.r * 1.5); for (const o of G.b) if (b.vy > 0 && Math.hypot(o.x - b.x, o.y - b.y) < b.r + Math.min(o.w, o.h) * .45) { kick(o, b.x, b.y, 380, 120); o.char = .8; o.fire = 1; b.l = 9; } if (b.l > 8 || (b.vy > 0 && b.y > this.floor(b.x, b, G))) { G.puff(b.x, b.y, '72,58,54', 4, 50, 22); return false; } return true; });
      for (const b of G.b) { if (b.lifted) continue; if (!b.loose) { b.x = b.hx + Math.sin(u * 51 + b.q * 30) * 3 * smooth(.2, 1, u); if (u > b.t0) { kick(b, x0, y0 + 60, 1500, G.W * .5); b.pop = 0; } } else if (b.pop != null && b.pop < 1) { b.pop += dt / 1.3; b.s = 1 + .5 * Math.sin(Math.min(1, b.pop) * Math.PI) * b.p; } }
      physics(G.b, dt, G, 1150, this.floor, { friction: .35, hit: (b, x, y, v) => G.puff(x, y, '84,66,60', 2, v * .07, 24) });
    },
    under(c, S, G, k) { G.shadows(c, this.floor, k); },
    over(c, S, u, dt, k) {
      c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
      for (const b of S.b) { const q = clamp(1 - b.l / 2.2, .2, 1); if (b.big) glow(c, b.x, b.y, b.r * 4.5, [[0, `rgba(255,150,50,${.6 * k})`], [1, 'rgba(255,60,0,0)']]); else { c.strokeStyle = `rgba(255,${70 + 150 * q | 0},${90 * q * q | 0},${.95 * k})`; c.lineWidth = b.r; c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(b.x - b.vx * .026, b.y - b.vy * .026); c.stroke(); } }
      c.globalCompositeOperation = 'source-over'; for (const b of S.b) if (b.big) { lump(c, b.p, b.x, b.y, b.r, b.l * 6, '#2a0f08', 'rgba(255,120,40,.85)'); }
    },
    shake: (u, k, S) => { const a = S.on * (.4 + 1.2 * Math.exp(-Math.max(0, u - 1) * 2)); return [Math.sin(u * 57) * 5 * a, Math.cos(u * 49) * 5 * a]; } },
};

/* ------------------------------------------------------------ the rebuild
   Everything lifts off, a blueprint of the page is drawn in light, and each
   object flies back to its own outline and locks in. Then the lights come on. */
const FLY = 1.45, ease = k => k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
function healPlan(G) {
  const list = [...G.b].sort((a, b) => (a.hy / G.H * .9 + a.hx / G.W) - (b.hy / G.H * .9 + b.hx / G.W));
  list.forEach((b, i) => { b.go = .75 + 2.15 * i / Math.max(1, list.length - 1); b.trail = []; b.done = 0; });
}
function healBody(b, h, dt, G) {
  const up = smooth(b.go - .75, b.go, h);
  if (up > 0 && !b.lifted) { b.lifted = true; b.held = true; b.front = true; b.fx = b.x; b.fy = b.y; b.fa = Math.atan2(Math.sin(b.a), Math.cos(b.a)); b.fs = b.s; b.f0 = { char: b.char, burn: b.burn, ice: b.ice, hot: b.hot, wet: b.wet, sy: b.sy }; b.turn = b.p < .5 ? -TAU : TAU; }
  if (!b.lifted) return;
  const hx = b.fx + Math.sin(h * 2 + b.q * 9) * 7 * up, hy = b.fy - 46 * up - Math.sin(h * 3 + b.q * 7) * 5 * up, k = clamp((h - b.go) / FLY, 0, 1), e = ease(k), far = Math.hypot(b.hx - hx, b.hy - hy);
  const mx = (hx + b.hx) / 2 + (b.q - .5) * (far * .7 + 160), my = Math.min(hy, b.hy) - 50 - far * .16 * b.p, i = 1 - e; // a lazy arc home
  b.x = i * i * hx + 2 * i * e * mx + e * e * b.hx; b.y = i * i * hy + 2 * i * e * my + e * e * b.hy; b.a = b.fa * (1 - up * .4) * (1 - e) + (far > 160 ? b.turn * Math.sin(e * Math.PI / 2) * (1 - e) : 0);
  const mend = 1 - smooth(.15, .85, k); for (const p of ['char', 'burn', 'ice', 'hot', 'wet']) b[p] = b.f0[p] * mend; b.sy = mix(b.f0.sy, 1, e); b.fire = 0; b.s = mix(b.fs, 1, e) * (1 + .1 * Math.sin(k * Math.PI)); b.shine = Math.sin(Math.min(1, k * 1.02) * Math.PI);
  if (k > 0 && k < 1) { b.trail.push([b.x, b.y]); if (b.trail.length > 22) b.trail.shift(); } else b.trail.splice(0, 2);
  if (k >= 1) { if (!b.done) { b.done = .0001; G.docked++; for (let n = 0; n < 9; n++) { const a = rnd(0, TAU); G.sparks.push({ x: b.hx + Math.cos(a) * b.w * .5, y: b.hy + Math.sin(a) * b.h * .5, vx: Math.cos(a) * rnd(30, 170), vy: Math.sin(a) * rnd(30, 170), l: 0, m: rnd(.4, 1), c: n }); } } b.done += dt; b.x = b.hx; b.y = b.hy; b.a = 0; b.s = 1 + .085 * Math.exp(-b.done * 6) * Math.sin(b.done * 17); if (b.done > 1) b.s = 1; }
}
function healUnder(c, h, G, sc) {
  const on = smooth(.25, 1.7, h), out = smooth(HEAL - 1.55, HEAL - .1, h), cx = G.W / 2, cy = G.H / 2, R = out * Math.hypot(cx, cy) * 1.15;
  if (on <= 0 || out >= 1) return;
  c.save(); c.globalAlpha = on; const g = c.createRadialGradient(cx, cy * .8, 0, cx, cy, Math.hypot(cx, cy)); g.addColorStop(0, `rgba(${sc.dusk},.86)`); g.addColorStop(1, `rgba(${sc.dusk.split(',').map(v => v * .4 | 0)},.97)`); c.fillStyle = g; c.fillRect(0, 0, G.W, G.H);
  sky(c, sc.sky, h, G, sc.pal);
  c.strokeStyle = sc.pal[0]; c.lineWidth = 1; c.globalAlpha = .075 * on; c.beginPath(); const s = smooth(.4, 1.9, h); for (let x = cx % 48; x < G.W; x += 48) { c.moveTo(x, cy - cy * s); c.lineTo(x, cy + cy * s); } for (let y = cy % 48; y < G.H; y += 48) { c.moveTo(cx - cx * s, y); c.lineTo(cx + cx * s, y); } c.stroke();
  // each object's outline, drawn before it arrives
  c.font = '600 10px ui-monospace,"SF Mono",Menlo,Consolas,monospace'; c.textBaseline = 'alphabetic';
  for (const b of G.b) {
    const d = smooth(b.go - .7, b.go + .35, h), gone = smooth(0, .7, b.done || 0); if (d <= 0 || gone >= 1) continue;
    const x = b.hx - b.w / 2 - 3, y = b.hy - b.h / 2 - 3, w = b.w + 6, H = b.h + 6, P = 2 * (w + H), col = sc.pal[0]; c.strokeStyle = c.fillStyle = col; c.globalAlpha = .9 * on * (1 - gone); c.lineWidth = 1.3; c.setLineDash([P * d, P]); c.strokeRect(x, y, w, H); c.setLineDash([]);
    c.globalAlpha = .1 * d * on * (1 - gone); c.fillRect(x, y, w, H);
    if (b.w > 40) { const full = `<${b.tag}>`, n = Math.ceil(full.length * smooth(b.go - .5, b.go + .2, h)); c.globalAlpha = .85 * on * (1 - gone); c.fillText(full.slice(0, n), x, y > 14 ? y - 4 : y + H + 11); }
  }
  c.globalAlpha = 1;
  if (out > 0) { // daylight spreads from the middle and wipes the blueprint away
    c.globalCompositeOperation = 'destination-out'; const m = c.createRadialGradient(cx, cy, Math.max(0, R - 190), cx, cy, R + 1); m.addColorStop(0, '#000'); m.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = m; c.beginPath(); c.arc(cx, cy, R + 1, 0, TAU); c.fill(); c.globalCompositeOperation = 'source-over';
  }
  c.restore();
}
function sky(c, kind, h, G, pal) {
  const k = smooth(.8, 2.4, h), { W, H } = G; c.save();
  if (kind === 'rainbow') { const x = W / 2, y = H * 1.12, r = Math.min(W * .56, H * .98), w = r * .13, g = c.createRadialGradient(x, y, r - w, x, y, r); ['148,90,255', '80,120,255', '60,210,255', '90,235,130', '255,235,90', '255,160,60', '255,80,80'].forEach((q, i) => g.addColorStop(.06 + i * .146, `rgba(${q},.34)`)); g.addColorStop(0, 'rgba(148,90,255,0)'); g.addColorStop(1, 'rgba(255,80,80,0)'); c.globalCompositeOperation = 'lighter'; c.strokeStyle = g; c.lineWidth = w; c.beginPath(); c.arc(x, y, r - w / 2, Math.PI, Math.PI + Math.PI * k); c.stroke(); }
  else if (kind === 'aurora') { c.globalCompositeOperation = 'lighter'; for (let b = 0; b < 3; b++) for (let x = 0; x < W; x += 9) { const n = Math.sin(x * .004 + h * .7 + b * 2) + Math.sin(x * .011 - h * .5 + b), y = H * (.16 + b * .1) + n * 34, L = H * (.24 + .1 * Math.sin(x * .02 + h + b)), a = (.05 + .05 * Math.sin(x * .031 + h * 2.2 + b * 3)) * k; const g = c.createLinearGradient(0, y - L * .35, 0, y + L); g.addColorStop(0, 'rgba(150,110,255,0)'); g.addColorStop(.35, `rgba(${b === 1 ? '120,150,255' : '80,255,190'},${Math.max(0, a) * 2})`); g.addColorStop(1, 'rgba(60,200,220,0)'); c.fillStyle = g; c.fillRect(x, y - L * .35, 9, L * 1.35); } }
  else { c.globalCompositeOperation = 'lighter'; const x = W * .5, y = -H * .12; for (let i = 0; i < 15; i++) { const a = Math.PI / 2 + (i - 7) * .15 + Math.sin(h * .5 + i * 2) * .04, w = .028 + .022 * Math.sin(i * 5 + h), L = H * 1.5, g = c.createRadialGradient(x, y, 0, x, y, L); g.addColorStop(0, `rgba(255,222,150,${.24 * k})`); g.addColorStop(1, 'rgba(255,200,110,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a - w) * L, y + Math.sin(a - w) * L); c.lineTo(x + Math.cos(a + w) * L, y + Math.sin(a + w) * L); c.fill(); } }
  c.restore();
}
function healOver(c, h, dt, G, sc, S) {
  c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
  const fade = 1 - smooth(HEAL - .8, HEAL, h);
  if (S.slabs) { // the cracks are mended with gold
    const a = smooth(1.5, 2.5, h) * (1 - smooth(3.4, 4.6, h)); if (a > 0) for (const s of S.slabs) { c.globalAlpha = a * .5; c.shadowColor = '#ffb52e'; c.shadowBlur = 14; c.strokeStyle = '#ffc94d'; c.lineWidth = 2.6; c.setLineDash([smooth(1.5, 2.9, h) * 3000, 3000]); c.beginPath(); s.pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.stroke(); } c.setLineDash([]); c.shadowBlur = 0;
  }
  for (const b of G.b) { // ribbons of light behind whatever is flying
    const T = b.trail; if (!T || T.length < 2) continue; const col = sc.pal[(b.q * sc.pal.length) | 0];
    for (let i = 1; i < T.length; i++) { const q = i / T.length; c.globalAlpha = q * q * .75 * fade; c.strokeStyle = col; c.lineWidth = 1 + q * 5; c.beginPath(); c.moveTo(...T[i - 1]); c.lineTo(...T[i]); c.stroke(); }
    if (Math.random() < .5) G.sparks.push({ x: b.x + rnd(-b.w, b.w) * .3, y: b.y + rnd(-b.h, b.h) * .3, vx: rnd(-30, 30), vy: rnd(-10, 50), l: 0, m: rnd(.5, 1.3), c: (b.p * 9) | 0 });
  }
  for (const b of G.b) if (b.done && b.done < .8) { const q = b.done / .8, g = 4 + q * 20; c.globalAlpha = (1 - q) ** 2 * .9; c.strokeStyle = sc.pal[1]; c.lineWidth = 2.4 * (1 - q) + .3; c.beginPath(); c.roundRect(b.hx - b.w / 2 - g, b.hy - b.h / 2 - g, b.w + g * 2, b.h + g * 2, 10 + g * .5); c.stroke(); }
  G.sparks = G.sparks.filter(s => (s.l += dt) < s.m); for (const s of G.sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 1 - 2 * dt; s.vy *= 1 - 2 * dt; const q = 1 - s.l / s.m, r = 2.6 * q; c.globalAlpha = q * fade; c.fillStyle = sc.pal[s.c % sc.pal.length]; c.beginPath(); c.moveTo(s.x, s.y - r * 2); c.lineTo(s.x + r * .5, s.y); c.lineTo(s.x, s.y + r * 2); c.lineTo(s.x - r * .5, s.y); c.fill(); }
  const out = smooth(HEAL - 1.55, HEAL - .1, h); if (out > 0 && out < 1) { const R = out * Math.hypot(G.W, G.H) * .575; c.globalAlpha = (1 - out) * .9; c.strokeStyle = sc.pal[1]; c.shadowColor = sc.pal[0]; c.shadowBlur = 40; c.lineWidth = 5; c.beginPath(); c.arc(G.W / 2, G.H / 2, Math.max(1, R - 70), 0, TAU); c.stroke(); }
  c.restore();
}

/* ----------------------------------------------------------------- player */
// paper burning away from the bottom up: a tall mask that slides past the object
let BURN = '';
function burnMask() {
  if (BURN) return BURN; const cv = document.createElement('canvas'); cv.width = 128; cv.height = 384; const c = cv.getContext('2d'), im = c.createImageData(128, 384);
  const n = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
  for (let y = 0; y < 384; y++) for (let x = 0; x < 128; x++) { const v = n(x / 17, y / 17) * .55 + n(x / 7, y / 7) * .3 + n(x / 3, y / 3) * .15, k = (y - 128) / 128; im.data[(y * 128 + x) * 4 + 3] = clamp((v - k * 1.3 + .15) * 14, 0, 1) * 255; }
  c.putImageData(im, 0, 0); return BURN = `url(${cv.toDataURL()})`;
}
function play({ name, canvasHost, win, onHeal, onDock, onEnd }) {
  const sc = SCENES[name], S = {}, G = { W: 0, H: 0, A: 1, S, b: [], puffs: [], sparks: [], docked: 0 };
  const mk = () => document.createElement('canvas'), glc = mk(), cvU = mk(), cvO = mk(), cu = cvU.getContext('2d'), co = cvO.getContext('2d');
  let gl = null; try { gl = makeGL(glc, name); } catch (e) {}
  let q = 1;
  const fit = () => { G.W = innerWidth; G.H = innerHeight; G.A = G.W / G.H; const d = Math.min(2, window.devicePixelRatio || 1); for (const [v, c] of [[cvU, cu], [cvO, co]]) { v.width = G.W * d; v.height = G.H * d; c.setTransform(d, 0, 0, d, 0, 0); } if (gl) gl.size(G.W, G.H, q); };
  fit(); window.addEventListener('resize', fit);

  // Lift every object off the page: two copies of the window with nothing but
  // the objects showing, one behind the weather and one in front of it.
  const real = win.getBoundingClientRect(); G.b = collect(win, G.W < 700 ? 40 : 72);
  G.b.forEach((b, i) => b.src.setAttribute('data-doom', i));
  const copy = cls => {
    const n = win.cloneNode(true); n.className += ' ' + cls; n.setAttribute('aria-hidden', 'true'); n.inert = true; n.querySelectorAll('[id]').forEach(x => x.removeAttribute('id')); n.querySelectorAll('video,audio,.pp-load,.ql-load').forEach(x => x.remove());
    n.querySelectorAll('iframe').forEach(x => { const d = document.createElement('div'); d.className = 'dpage'; x.replaceWith(d); const ph = d.parentNode.querySelector('.pp-ph'); if (ph) { ph.classList.remove('done'); d.remove(); } });
    n.querySelectorAll('.pp-stage').forEach(x => { if (!x.children.length) { const d = document.createElement('div'); d.className = 'dpage'; x.append(d); } });
    n.querySelectorAll('img').forEach(x => { x.loading = 'eager'; x.decoding = 'sync'; }); n.style.cssText = `position:absolute!important;left:${real.left}px!important;top:${real.top}px!important;width:${real.width}px!important;height:${real.height}px!important`; return n;
  };
  const lo = copy('dstage'), hi = copy('dstage'); let slabBox = null;
  if (sc.slabs) {
    G.b.forEach(b => b.src.classList.add('doom-lift')); slabBox = document.createElement('div'); slabBox.className = 'dslabs'; sc.init(S, G);
    S.slabs = shatter(G.W, G.H, S.ex, S.ey, G.W < 700 ? 5 : 8).map(s => { const o = document.createElement('div'); o.className = 'dslab'; const w = copy('dpane'); w.style.clipPath = `polygon(${s.pts.map(([x, y]) => `${(x - real.left).toFixed(1)}px ${(y - real.top).toFixed(1)}px`).join(',')})`; o.style.transformOrigin = `${s.c[0]}px ${s.c[1]}px`; o.append(w); slabBox.append(o); return Object.assign(s, { el: o, pane: w, q: Math.random(), p: Math.random() }); });
    G.b.forEach(b => b.src.classList.remove('doom-lift'));
  } else sc.init(S, G);
  canvasHost.append(lo, ...(gl ? [glc] : []), ...(slabBox ? [slabBox] : []), cvU, hi, cvO);
  for (const [k, st] of [['lo', lo], ['hi', hi]]) G.b.forEach((b, i) => { const n = st.querySelector(`[data-doom="${i}"]`); n.classList.add('dbody'); n.style.transform = 'none'; b[k] = n; });
  G.b.forEach(b => { b.src.removeAttribute('data-doom'); b.front = !!sc.lift; for (const k of ['lo', 'hi']) { const r = b[k].getBoundingClientRect(); b[k + 'x'] = b.hx - r.left - r.width / 2; b[k + 'y'] = b.hy - r.top - r.height / 2; } });

  G.puff = (x, y, col, n, v, r) => { if (G.puffs.length < 170) for (let i = 0; i < n; i++) G.puffs.push({ x: x + rnd(-r, r) * .4, y: y + rnd(-r, r) * .25, vx: rnd(-v, v), vy: rnd(-v, 0) * .7, r: r * rnd(.7, 1.3), l: 0, m: rnd(.8, 2), i: puffSprite(col)[Math.random() * 4 | 0], a: rnd(0, 6) }); };
  G.shadows = (c, floor, k) => { for (const b of G.b) { if (b.lifted || (!b.loose && !b.dang)) continue; const fy = floor(b.x, b, G), up = Math.max(0, fy - b.y - b.h * b.s / 2), a = .42 * k * Math.exp(-up / 160); if (a < .02) continue; c.fillStyle = `rgba(30,14,6,${a})`; c.beginPath(); c.ellipse(b.x + up * .12 + 6, fy - 1, (Math.abs(Math.cos(b.a)) * b.w + Math.abs(Math.sin(b.a)) * b.h) * .52 * b.s, 7 + up * .03, 0, 0, TAU); c.fill(); } };
  const hide = (n, v) => { if (n._v !== v) { n._v = v; n.classList.toggle('doff', !v); } };
  const mask = burnMask();
  const pose = (b, sx, sy) => {
    const f = !!(b.front || b.lifted), n = f ? b.hi : b.lo, hang = b.loose || b.dang || b.lifted ? 0 : 1; hide(b.hi, f); hide(b.lo, !f);
    n.style.translate = `${(b.x - b.hx + (f ? b.hix : b.lox) + sx * hang).toFixed(1)}px ${(b.y - b.hy + (f ? b.hiy : b.loy) + sy * hang).toFixed(1)}px`; n.style.rotate = b.a.toFixed(4) + 'rad'; n.style.scale = b.sy === 1 ? b.s.toFixed(3) : `${b.s.toFixed(3)} ${(b.s * b.sy).toFixed(3)}`;
    if (b.bare) { const ink = healing ? (Math.hypot(b.hx - G.W / 2, b.hy - G.H / 2) > G.day - 90 ? 'lit' : '') : G.k > .4 ? sc.text || '' : ''; if (n._t !== ink) { n.classList.toggle('dlit', ink === 'lit'); n.classList.toggle('dink', ink === 'ink'); n._t = ink; } }
    const big = b.w * b.h > 60000, ch = big && name !== 'wildfire' ? b.char * .22 : b.char; // big panels get scorch marks, small things blacken
    if (big) { const o = name === 'wildfire' ? 0 : b.char; if (n._c !== o) { n._c = o; n.classList.toggle('dchar', o > .02); n.style.setProperty('--char', o.toFixed(2)); } }
    let fl = ''; if (ch > .02) fl += `sepia(${(.7 * ch).toFixed(2)}) brightness(${(1 - .82 * ch).toFixed(2)})`; if (b.ice > .02) fl += `saturate(${(1 - .7 * b.ice).toFixed(2)}) brightness(${(1 + .16 * b.ice).toFixed(2)}) contrast(${(1 - .12 * b.ice).toFixed(2)})`; if (b.hot > .02) fl += `sepia(${(.75 * b.hot).toFixed(2)}) contrast(${(1 - .15 * b.hot).toFixed(2)})`; if (b.wet > .4 && !b.lifted && WOB) fl += ' url(#doom-wob)'; if (b.shine > .05) fl += ` brightness(${(1 + .45 * b.shine).toFixed(2)})`;
    if (n._f !== fl) n.style.filter = n._f = fl;
    const m = b.burn > .01; if (m) { if (!n._m) { n._m = 1; n.style.webkitMask = n.style.mask = `${mask} 0 0 / 100% 300% no-repeat`; } n.style.webkitMaskPosition = n.style.maskPosition = `0 ${(b.burn * 100).toFixed(1)}%`; } else if (n._m) { n._m = 0; n.style.webkitMask = n.style.mask = ''; }
  };
  const WOB = !!window.chrome && G.W > 700; let wob = null; // refraction under water: only where SVG filters on live elements are fast
  if (WOB && name === 'flood') { const d = document.createElement('div'); d.innerHTML = '<svg width="0" height="0" style="position:absolute"><filter id="doom-wob" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".012 .03" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="9" xChannelSelector="R" yChannelSelector="G"/></filter></svg>'; canvasHost.append(d); wob = d.querySelector('feDisplacementMap'); }

  let raf = 0, t = 0, last = performance.now(), over = false, speed = 1, healing = false, slow = 0; const B = new Float32Array(64), HT = new Float32Array(16);
  const stop = () => {
    if (over) return; over = true; cancelAnimationFrame(raf); window.removeEventListener('resize', fit);
    G.b.forEach(b => b.src.classList.remove('doom-lift')); win.style.removeProperty('translate');
    setTimeout(() => { if (gl) gl.free(); canvasHost.replaceChildren(); }, 450);
  };
  G.b.forEach(b => pose(b, 0, 0)); requestAnimationFrame(() => requestAnimationFrame(() => { if (!over) G.b.forEach(b => b.src.classList.add('doom-lift')); })); // copies are painted before the originals go
  const frame = now => {
    if (over) return;
    const real = (now - last) / 1000, dt = clamp(real, 0, .034) * speed; last = now; t += dt; // counts played time, so a hidden tab just pauses
    slow = real > .024 && real < .2 ? slow + 1 : Math.max(0, slow - .5); if (gl && slow > 14 && q > .3) { q *= .7; slow = 0; gl.size(G.W, G.H, q); } // busy machine: softer weather, same motion
    const h = t - ACT; if (h >= HEAL) { stop(); onEnd(); return; }
    if (h >= 0 && !healing) { healing = true; healPlan(G); onHeal && onHeal(G.b.length); }
    const k = smooth(0, 1.1, t) * (1 - smooth(0, sc.fade || 2.2, h)), E = sc.uni(S, G, t, k), was = G.docked;
    G.k = k; G.day = smooth(HEAL - 1.55, HEAL - .1, h) * Math.hypot(G.W, G.H) * .575;
    sc.act(S, G, t, dt, k); for (const b of G.b) if (b.dang && !b.lifted) dangle(b, dt);
    if (h >= 0) for (const b of G.b) healBody(b, h, dt, G); if (G.docked !== was && onDock) onDock(G.docked, G.b.length);
    const [sx, sy] = sc.shake ? sc.shake(t, k, S) : [0, 0]; win.style.translate = `${sx.toFixed(1)}px ${sy.toFixed(1)}px`; for (const b of G.b) pose(b, sx, sy);
    if (S.slabs) { const off = h > 3; if (slabBox.hidden !== off) slabBox.hidden = off; if (!off) for (const s of S.slabs) { const o = sc.slab(s, S, t, h, G); s.el.style.transform = `translate(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px) rotate(${o.r.toFixed(3)}deg) scale(${o.s.toFixed(4)})`; s.pane.style.filter = o.dark > .01 ? `brightness(${(1 - o.dark).toFixed(2)})` : ''; } }
    if (wob) wob.setAttribute('scale', (10 + 5 * Math.sin(t * 2.6)).toFixed(1));
    if (gl) { B.fill(0); HT.fill(0); G.b.filter(b => b.heat > .02 && !b.lifted).sort((a, b) => b.heat - a.heat).slice(0, 16).forEach((b, i) => { B.set([b.x / G.H, 1 - b.y / G.H, (Math.abs(Math.cos(b.a)) * b.w + Math.abs(Math.sin(b.a)) * b.h) / 2 / G.H, b.h / 2 / G.H], i * 4); HT[i] = b.heat; }); gl.draw(t, k, E, S.buf, S.fb, B, HT); }
    cu.clearRect(0, 0, G.W, G.H); co.clearRect(0, 0, G.W, G.H);
    if (!gl) { cu.fillStyle = `rgba(${sc.tint},${.55 * k})`; cu.fillRect(0, 0, G.W, G.H); }
    if (sc.under) sc.under(cu, S, G, k); if (h >= 0) healUnder(cu, h, G, sc);
    if (k > .01) { co.globalAlpha = 1; const g = h > 0 ? 1 - smooth(.3, 1.8, h) : 1; if (g > 0) { cvO.style.opacity = 1; sc.over(co, S, t, dt, k * g, G); } }
    G.puffs = G.puffs.filter(p => (p.l += dt) < p.m); for (const p of G.puffs) { p.x += p.vx * dt; p.y += (p.vy - 12) * dt; p.vx *= 1 - 1.6 * dt; p.vy *= 1 - 1.6 * dt; p.a += dt * .3; const z = p.l / p.m, r = p.r * (1 + z * 2.1); co.globalAlpha = Math.min(1, z * 8) * (1 - z) * .85; co.save(); co.translate(p.x, p.y); co.rotate(p.a); co.drawImage(p.i, -r, -r, r * 2, r * 2); co.restore(); } co.globalAlpha = 1;
    for (const b of G.b) if (b.fire > .02 && !b.lifted && name !== 'wildfire') { b.fire -= dt * .5; if (Math.random() < b.fire * .5) G.puff(b.x, b.y - b.h * .3, '60,56,58', 1, 10, 13); } // whatever was hit keeps smoking
    if (h >= 0) healOver(co, h, dt, G, sc, S);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  // skipping the disaster still plays the rebuild, only faster; skipping that ends it
  return { stop, skip() { if (t < ACT) { t = ACT; speed = 1.8; } else { stop(); onEnd(); } }, get t() { return t; }, get bodies() { return G.b; }, get healing() { return healing; } };
}

window.HTMLonlyNature = { names: Object.keys(SCENES), text: TEXT, cls: n => SCENES[n].cls, act: ACT, heal: HEAL, play };
})();
