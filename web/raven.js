// The raven: where every grain of sand sits, and the shaders that move and draw them.
// Nothing here knows about links. app.js decides which feather belongs to which link.

// x runs from tail to beak, y is up, z runs along the wings. A wing is a flat plan (span a, chord c) bent at the wrist.
// Always the same number for the same address, so a link keeps its own feather for good.
export const hash = (s) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 1540483477);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

let rs = 7;
const rnd = () => {
  rs = (rs * 1664525 + 1013904223) >>> 0;
  return rs / 4294967296;
};
const lerp = (a, b, t) => a + (b - a) * t,
  WR = 0.56;
const FE = []; // side, a, c, angle, length, width, curve, link slot
const bone = (q) => (q < 0.5 ? [lerp(0, 0.27, q * 2), lerp(0, -0.05, q * 2)] : [lerp(0.27, WR, q * 2 - 1), lerp(-0.05, 0.12, q * 2 - 1)]);
for (const s of [1, -1]) {
  const sl = (k) => k * 2 + (s > 0 ? 0 : 1);
  for (let i = 0; i < 10; i++) {
    const t = i / 9;
    FE.push([
      s,
      lerp(0.83, 0.57, t),
      lerp(0.1, 0.11, t),
      lerp(-0.12, 1.12, Math.pow(t, 0.95)),
      [0.8, 0.92, 0.99, 1, 0.95, 0.88, 0.8, 0.73, 0.67, 0.63][i],
      lerp(0.05, 0.078, t),
      lerp(0.15, 0.1, t),
      sl(i),
    ]);
  }
  for (let i = 0; i < 14; i++) {
    const t = i / 13,
      [a, c] = bone(1 - t * 0.93);
    FE.push([s, a, c - 0.01, lerp(1.2, 1.68, t), lerp(0.6, 0.44, t), 0.08, 0.05, sl(10 + i)]);
  }
  for (const [n, l, w, back] of [
    [20, 0.27, 0.058, 0],
    [20, 0.18, 0.05, 0.02],
    [18, 0.12, 0.045, 0.045],
  ])
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      let a, c, g;
      if (t < 0.36) {
        const k = t / 0.36;
        a = lerp(0.83, 0.57, k);
        c = lerp(0.1, 0.11, k);
        g = lerp(0.12, 1.05, k);
      } else {
        const k = (t - 0.36) / 0.64;
        [a, c] = bone(1 - k * 0.95);
        g = lerp(1.12, 1.62, k);
      }
      FE.push([s, a, c + back, g, l * lerp(0.9, 1.1, t), w, 0.05, -1]);
    }
}
for (let i = 0; i < 12; i++) {
  const k = (i - 5.5) / 5.5;
  FE.push([0, k * 0.05, 0, Math.PI / 2 - k * 0.36, 0.62 - 0.17 * Math.abs(k) ** 1.4, 0.06, k * 0.05, -1]);
}
const NF = FE.length,
  FT = new Float32Array(NF * 3 * 4);
const vane = (t, u) => {
  const r = Math.min(1, Math.max(0, (t - 0.08) / 0.2)),
    k = Math.max(0, (t - 0.4) / 0.6);
  return u * r * r * (3 - 2 * r) * Math.sqrt(Math.max(0, 1 - k ** 3.2)) * (u < 0 ? 0.62 : 1);
};
// Body outline: x, centre height, half height, half width.
const BD = [
  [-0.52, 0.02, 0.035, 0.06],
  [-0.38, 0, 0.1, 0.115],
  [-0.18, -0.03, 0.165, 0.17],
  [0.04, -0.04, 0.195, 0.19],
  [0.2, -0.02, 0.185, 0.175],
  [0.32, 0.02, 0.155, 0.145],
  [0.42, 0.055, 0.128, 0.118],
  [0.51, 0.08, 0.118, 0.108],
  [0.59, 0.085, 0.098, 0.088],
  [0.645, 0.075, 0.066, 0.054],
  [0.71, 0.068, 0.056, 0.036],
  [0.78, 0.056, 0.044, 0.025],
  [0.835, 0.036, 0.026, 0.014],
  [0.86, 0.01, 0.007, 0.005],
];
const prof = (x) => {
  let i = 0;
  while (i < BD.length - 2 && x > BD[i + 1][0]) i++;
  const a = BD[i],
    b = BD[i + 1],
    k = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0]))),
    e = k * k * (3 - 2 * k);
  return [lerp(a[1], b[1], e), lerp(a[2], b[2], e), lerp(a[3], b[3], e)];
};
const G = []; // kind/feather, three coordinates, three randoms, highlight, then place in the single big feather
const big = () => {
  const r = rnd();
  let t, u;
  if (r < 0.09) {
    t = rnd();
    u = ((rnd() - 0.5) * 0.05) / (1 - 0.6 * t);
    return [t, u, 1];
  }
  if (r < 0.17) return [0.13 + rnd() * 0.14, (rnd() - 0.5) * 2 * rnd(), 2];
  const b = Math.floor(rnd() * 92) / 92;
  u = (rnd() < 0.5 ? -1 : 1) * (r < 0.34 ? 0.93 + 0.07 * rnd() : Math.sqrt(rnd()));
  return [0.2 + b * 0.7 + (rnd() - 0.5) * 0.0035, u, 0];
};
const put = (k, a, b, c, h = 0) => G.push(k, a, b, c, rnd(), rnd(), rnd(), h, ...big());
FE.forEach((f, i) => {
  const link = f[7] >= 0,
    n = link ? 620 : f[0] ? 90 : 330;
  for (let j = 0; j < n; j++) {
    const r = rnd();
    let t, u;
    if (r < 0.15) {
      t = rnd();
      u = (rnd() - 0.5) * 0.07;
    } else if (r < 0.42) {
      t = 0.1 + 0.9 * Math.sqrt(rnd());
      u = (rnd() < 0.6 ? -1 : 1) * (0.93 + 0.07 * rnd());
    } else {
      const nb = link ? 34 : 16,
        b = Math.floor(rnd() * nb) / nb;
      u = rnd() < 0.5 ? -rnd() : rnd();
      t = Math.min(1, 0.14 + b * 0.8 + Math.abs(u) * 0.07 + (rnd() - 0.5) * 0.006);
    }
    put(i, t, vane(t, u), (rnd() - 0.5) * 0.006);
  }
});
for (let j = 0; j < 30000; j++) {
  const head = j < 13000,
    x = head ? lerp(0.4, 0.86, Math.pow(rnd(), 0.9)) : lerp(-0.52, 0.44, rnd()),
    [y, h, w] = prof(x),
    a = rnd() * 6.2832;
  let X = x,
    Y = y + Math.sin(a) * h,
    Z = Math.cos(a) * w;
  if (Math.sin(a) < -0.25 && x > 0.24 && x < 0.52) {
    const c = Math.floor(x * 46),
      k = ((c * 37) % 11) / 11,
      q = rnd();
    Y -= q * (0.02 + 0.055 * k);
    X -= q * 0.035 * (1 + k);
  } // shaggy throat
  else if (!head) {
    const q = rnd() * rnd();
    X -= q * 0.03;
  }
  put(-1, X, Y, Z);
}
for (let j = 0; j < 900; j++) {
  const x = lerp(0.6, 0.83, rnd()),
    [y, h, w] = prof(x);
  put(-1, x, y - h * 0.18 + (rnd() - 0.5) * 0.003, (rnd() < 0.5 ? -1 : 1) * w * 1.02, 0);
}
for (let j = 0; j < 520; j++) {
  const a = rnd() * 6.2832,
    r = 0.0135 * Math.sqrt(rnd());
  put(-1, 0.578 + Math.cos(a) * r, 0.112 + Math.sin(a) * r, (j & 1 ? -1 : 1) * 0.094, 1);
}
const NG = G.length / 11;
const wing = (s, a, c, n, p1, p2) => {
  const i = Math.min(a, WR),
    o = a - i,
    y1 = Math.sin(p1),
    z1 = Math.cos(p1),
    y2 = Math.sin(p2),
    z2 = Math.cos(p2),
    k = Math.min(1, Math.max(0, (a - WR + 0.1) / 0.2));
  return [0.14 + c, 0.075 + y1 * i + y2 * o + lerp(z1, z2, k) * n, s * (0.075 + z1 * i + z2 * o - lerp(y1, y2, k) * n)];
};
const GV = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;
const GF = `#version 300 es
precision highp float;uniform vec2 uR,uC;uniform vec3 uG;out vec4 o;float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){vec2 u=gl_FragCoord.xy/uR;u.y=1.-u.y;vec2 d=(u-uC)*vec2(uR.x/uR.y,1.);float l=dot(d,d);vec3 c=mix(uG*mix(.86,.93,dot(uG,vec3(.33))),min(vec3(1),uG*1.07+.035),exp(-l*1.7));c+=(h(gl_FragCoord.xy)-.5)*.02;o=vec4(c,1);}`;
const PV = `#version 300 es
precision highp float;precision highp sampler2D;layout(location=0)in vec4 A;layout(location=1)in vec4 R;layout(location=2)in vec3 F;
uniform sampler2D uF;uniform vec2 uS,uC,uC2;uniform float uZ,uZ2,uT,uM,uB,uW,uK,uD,uSh,uDim,uV,uRing,uPat,uSeed;uniform vec4 uP;uniform vec3 uY,uY2;uniform vec4 uQ;uniform vec3 uG,uI,uH;out vec4 v;
vec3 turn(vec3 p,vec3 y){float c=cos(y.x),s=sin(y.x);p=vec3(-(p.x*c+p.z*s),p.y,p.z*c-p.x*s);c=cos(y.y);s=sin(y.y);p.yz=vec2(p.y*c-p.z*s,p.y*s+p.z*c);c=cos(y.z);s=sin(y.z);p.xy=vec2(p.x*c-p.y*s,p.x*s+p.y*c);return p;}
vec3 swirl(vec3 p,float t){return vec3(sin(p.y*3.1+t+R.x*6.)+sin(p.z*4.7-t*1.3),sin(p.z*3.7+t*.8+R.y*6.)+sin(p.x*4.1+t),sin(p.x*3.3-t+R.z*6.)+sin(p.y*4.9+t*1.1))*.5;}
float hs(float x){return fract(sin(x*91.7+uSeed*311.)*4375.5);}
void main(){vec3 p,hn=vec3(0);float hi=0.,al=1.,drop=0.,fl=0.;
 if(A.x>=0.){int i=int(A.x);vec4 a=texelFetch(uF,ivec2(0,i),0),b=texelFetch(uF,ivec2(1,i),0),e=texelFetch(uF,ivec2(2,i),0);float t=A.y,L=b.x*(1.+.1*e.x),g=a.w+b.z*t*1.4;hi=e.x;drop=e.y;if(R.x>e.z)al=0.;
  float x=a.y+cos(g)*t*L-sin(g)*A.z*b.y,c=a.z-sin(g)*t*L-cos(g)*A.z*b.y,n=.1*t*t*L+e.x*.05*t+A.w-.35*A.z*A.z*b.y;
  if(a.x!=0.){float q=min(x,.56),r=x-q,k=clamp((x-.46)/.2,0.,1.);vec2 s1=vec2(sin(uP.x),cos(uP.x)),s2=vec2(sin(uP.y),cos(uP.y));p=vec3(.14+c,.075+s1.x*q+s2.x*r+mix(s1.y,s2.y,k)*n,a.x*(.075+s1.y*q+s2.y*r-mix(s1.x,s2.x,k)*n));}
  else p=vec3(-.45+c,.02-.1*t*t+A.w,x);}
 else{p=A.yzw;float k=smoothstep(.26,.5,p.x),an=uP.z*k,c=cos(an),s=sin(an);vec2 q=p.xy-vec2(.33,.03);p.xy=mix(p.xy,vec2(.33,.03)+vec2(q.x*c-q.y*s,q.x*s+q.y*c),k);hi=R.w;an=uP.w*k;c=cos(an);s=sin(an);q=vec2(p.y-.05,p.z);p.yz=vec2(.05+q.x*c-q.y*s,q.x*s+q.y*c);hn=vec3(0.,A.z-mix(-.03,.07,smoothstep(.2,.5,A.y)),A.w);hn.yz=vec2(hn.y*c-hn.z*s,hn.y*s+hn.z*c);}
 float sh=pow(R.y,3.);p+=swirl(p*1.3,uT*.6)*(.004+.05*uK*sh+.75*uK*uK*sh*sh);
 vec3 w=turn(p,uY);if(A.x<0.)al*=smoothstep(-.03,.02,turn(hn,uY).z);
 if(drop>0.){float d=smoothstep(0.,1.,clamp(drop*1.7-R.z*.7,0.,1.));w=mix(w,vec3(w.x*.7+(R.x-.5)*1.6,uD+.02+.02*R.z,w.z*.5+(R.y-.5)*1.4),vec3(d,d*d*d,d));al*=mix(1.,.85,d);hi*=1.-d;}
 // the one big feather, cut differently for every link
 float t=F.x,sd=F.y<0.?-1.:1.,au=abs(F.y),y=t,wd,bh=0.;
 if(F.z<.5){float sp=0.;for(int k=0;k<5;k++){float q=float(k),b0=.3+.58*hs(q+sd*7.);sp+=sign(t-b0)*.022*au*au*exp(-abs(t-b0)*34.)*step(.35,hs(q+20.+sd));}float b=t+sp;y=b+au*.085+.05*au*au;float r=clamp((b-.2)/.2,0.,1.),k2=clamp((b-.45)/.45,0.,1.);wd=(sd<0.?.66:1.)*(r*r*(3.-2.*r))*sqrt(max(0.,1.-pow(k2,2.6)))*(.9+.1*hs(floor(t*92.)+sd));
  float q=b*(9.+6.*hs(3.));if(uPat<.5)bh=step(.62,fract(q-au*.5));else if(uPat<1.5){vec2 z=vec2(F.y*wd/.62,(b-.7)/.105);float d=length(z);bh=step(d,.42)+step(.72,d)*step(d,1.);}else if(uPat<2.5)bh=step(.72,au);else bh=step(.35,sin(q*2.4+sin(F.y*5.+uSeed*9.)*1.6)*sin(F.y*8.+q));}
 else if(F.z<1.5){wd=1.;if(uRing>.5&&t>.085&&t<.115){bh=1.;y=t;wd=3.2;}}
 else{wd=.75;y=t-.06*au;}
 float X=F.y*wd*uQ.x,Y=(y-.5)*2.25,bd=uQ.y*(y-.3)*(y-.3)*2.2;vec3 q=vec3(X+bd,Y,-.55*X*X/uQ.x+.12*sin(y*3.+uT*.7)*y);q.x+=.035*sin(uT*.9+y*2.)*y;
 if(F.z>1.5)q+=swirl(vec3(F*9.),uT*.5)*.03;q+=swirl(q*1.3,uT*.6)*.004;
 float cy=cos(uY2.x),sy=sin(uY2.x);q=vec3(q.x*cy+q.z*sy,q.y,q.z*cy-q.x*sy);cy=cos(uY2.z);sy=sin(uY2.z);q.xy=vec2(q.x*cy-q.y*sy,q.x*sy+q.y*cy);
 float m=clamp(uM*1.75-R.x*.75,0.,1.);m=m*m*(3.-2.*m);float br=sin(m*3.14159);
 vec3 sw=swirl(mix(w,q,m)*1.1+R.xyz,uT*.5+m*2.);vec3 P=mix(w,q,m)+sw*br*(.12+.5*R.y*R.y);
 float b=clamp(uB*1.6-R.z*.6,0.,1.);b=b*b*(3.-2.*b);P=mix(P,mix(vec3(-1.2-2.8*R.x,1.7+1.6*R.y,(R.z-.5)*2.),vec3(sign(uV)*(1.9+2.6*R.x),(R.y-.5)*2.4+P.y*.4,(R.z-.5)*1.6),abs(uV))+sw*.6,b);
 vec2 C=mix(uC,uC2,m);float Z=mix(uZ,uZ2,m);
 if(uSh>.5){P=mix(vec3(P.x,uD,P.z),vec3(P.x*.9,-1.3,P.z+P.y*.22),m);}
 float pr=5.2/(5.2-P.z);vec2 s=C+vec2(P.x,-P.y)*Z*pr;
 hi=mix(hi,bh,m);al=mix(al,1.,m);
 float far=clamp(.5-P.z*.55,0.,1.);vec3 col=mix(uI,uH,step(.5,hi+(R.z-.5)*.5*step(.02,hi)*step(hi,.98)));col=mix(col,uG,far*mix(.42,.3,m)*(1.-hi*.7));
 float z=(.8+.95*R.z*R.z+.5*hi*(1.-m))*pr*uW;
 if(uSh>.5){z=uW*(9.+13.*R.z);v=vec4(uG*uG*.3,.034*al*uDim);}else v=vec4(col,al*(.72+.28*R.y));
 gl_PointSize=z;gl_Position=vec4(s/uS*vec2(2,-2)+vec2(-1,1),0,1);if(al<.01)gl_Position=vec4(9);}`;
const PF = `#version 300 es
precision highp float;in vec4 v;uniform float uSh;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*2.;float a=uSh>.5?exp(-d*d*3.)*(1.-smoothstep(.8,1.,d)):1.-smoothstep(.72,1.,d);o=vec4(v.rgb,1.)*a*v.a;}`;

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

// Draws on one canvas. `ok` is false where WebGL is missing, and then nothing is drawn.
export const stage = (cv) => {
  const gl = cv.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
  let pg, pp, vg, vp, tex;
  const U = {};
  const prog = (a, b) => {
    const p = gl.createProgram();
    for (const [t, s] of [
      [gl.VERTEX_SHADER, a],
      [gl.FRAGMENT_SHADER, b],
    ]) {
      const o = gl.createShader(t);
      gl.shaderSource(o, s);
      gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o));
      gl.attachShader(p, o);
    }
    gl.linkProgram(p);
    const u = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) {
      const n = gl.getActiveUniform(p, i).name;
      u[n] = gl.getUniformLocation(p, n);
    }
    return [p, u];
  };
  const start = () => {
    [pg, U.g] = prog(GV, GF);
    [pp, U.p] = prog(PV, PF);
    vg = gl.createVertexArray();
    vp = gl.createVertexArray();
    gl.bindVertexArray(vp);
    // shuffle so any prefix of the grains is an even sample
    const o = new Float32Array(NG * 11),
      ix = Array.from({ length: NG }, (_, i) => i);
    for (let i = NG - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [ix[i], ix[j]] = [ix[j], ix[i]];
    }
    ix.forEach((k, i) => {
      for (let c = 0; c < 11; c++) o[i * 11 + c] = G[k * 11 + c];
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, o, gl.STATIC_DRAW);
    [
      [4, 0],
      [4, 16],
      [3, 32],
    ].forEach(([n, f], i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, 44, f);
    });
    tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 3, NF, 0, gl.RGBA, gl.FLOAT, FT);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  };
  let ok = false;
  if (gl)
    try {
      start();
      ok = true;
    } catch (e) {
      console.error(e.message);
    }
  cv.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    ok = false;
  });
  cv.addEventListener("webglcontextrestored", () => {
    start();
    ok = true;
  });

  // The raven, the big feather, or anything in between: P.M goes from one to the other.
  const paint = ({ W, H, Rt, P, clock, x }) => {
    const small = W < 760;
    if (!ok) return;
    gl.viewport(0, 0, cv.width, cv.height);
    gl.useProgram(pg);
    gl.bindVertexArray(vg);
    let u = U.g;
    gl.uniform2f(u.uR, cv.width, cv.height);
    gl.uniform2f(u.uC, lerp(P.x, P.x2, P.M) / W, lerp(P.y, P.y2, P.M) / H - 0.06);
    gl.uniform3fv(u.uG, P.col[0]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(pp);
    gl.bindVertexArray(vp);
    u = U.p;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 3, NF, gl.RGBA, gl.FLOAT, FT);
    const ps = Math.max(0.8, Math.min(1.5, lerp(P.z, P.z2, P.M) / 270));
    gl.uniform2f(u.uS, W, H);
    gl.uniform2f(u.uC, P.x, P.y);
    gl.uniform2f(u.uC2, P.x2, P.y2);
    for (const [k, v] of Object.entries({
      uZ: P.z,
      uZ2: P.z2,
      uT: clock,
      uM: P.M,
      uB: P.B,
      uK: P.K,
      uV: P.V,
      uD: small ? -1.18 : -1.32,
      uDim: small ? 0.45 - 0.3 * P.M : 0.85,
      uRing: x.ring ? 1 : 0,
      uPat: x.pat,
      uSeed: x.seed,
      uW: Rt * ps * 1.42,
    }))
      gl.uniform1f(u[k], v);
    gl.uniform4f(u.uP, P.p1, P.p2, P.nod, P.H);
    gl.uniform3f(u.uY, P.Y + P.yaw, P.X + P.pit, P.R);
    gl.uniform3f(u.uY2, 0.28 + P.yaw + Math.sin(clock * 0.4) * 0.12, 0, small ? -0.62 : -0.16);
    gl.uniform4f(u.uQ, lerp(0.3, 0.4, hash(x.url + "w")), lerp(-0.34, 0.34, x.seed), 0, 0);
    gl.uniform3fv(u.uG, P.col[0]);
    gl.uniform3fv(u.uI, P.col[1]);
    gl.uniform3fv(u.uH, P.col[2]);
    gl.uniform1f(u.uSh, 1);
    gl.drawArrays(gl.POINTS, 0, (NG / 7) | 0);
    gl.uniform1f(u.uSh, 0);
    gl.drawArrays(gl.POINTS, 0, NG);
  };

  // One link's feather, drawn once into another canvas.
  const plume = (x, c, w, h, cx, cy, z, ang) => {
    if (!ok) return;
    const k = Math.min(devicePixelRatio || 1, 2, cv.width / w, cv.height / h),
      pw = Math.floor(w * k),
      ph = Math.floor(h * k);
    c.width = pw;
    c.height = ph;
    gl.viewport(0, cv.height - ph, pw, ph);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, cv.height - ph, pw, ph);
    const g = rgb(x.pal[0]);
    gl.clearColor(...g, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(pp);
    gl.bindVertexArray(vp);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const u = U.p;
    gl.uniform2f(u.uS, w, h);
    gl.uniform2f(u.uC, cx, cy);
    gl.uniform2f(u.uC2, cx, cy);
    for (const [n, v] of Object.entries({
      uZ: z,
      uZ2: z,
      uT: x.seed * 9,
      uM: 1,
      uB: 0,
      uV: 0,
      uK: 0,
      uD: -1.3,
      uDim: 1,
      uSh: 0,
      uRing: x.ring ? 1 : 0,
      uPat: x.pat,
      uSeed: x.seed,
      uW: k * Math.max(0.8, Math.min(1.5, z / 200)) * 1.42,
    }))
      gl.uniform1f(u[n], v);
    gl.uniform4f(u.uP, 0.4, 0.4, 0, 0);
    gl.uniform3f(u.uY, 0, 0, 0);
    gl.uniform3f(u.uY2, 0.2, 0, ang);
    gl.uniform4f(u.uQ, lerp(0.3, 0.4, hash(x.url + "w")), lerp(-0.34, 0.34, x.seed), 0, 0);
    gl.uniform3fv(u.uG, g);
    gl.uniform3fv(u.uI, rgb(x.pal[1]));
    gl.uniform3fv(u.uH, rgb(x.pal[2]));
    gl.drawArrays(gl.POINTS, 0, NG);
    gl.disable(gl.SCISSOR_TEST);
    c.getContext("2d").drawImage(cv, 0, 0, pw, ph, 0, 0, pw, ph);
  };
  return {
    paint,
    plume,
    get ok() {
      return ok;
    },
  };
};
export { lerp, FE, FT, wing, rgb };
