// Interactive 3D teeth. Each tooth is a list of measurements (TEETH below) that one WebGL shader turns
// into a solid, so there are no model files or 3D library to download and it works offline.
// Model space: 1 unit = 1 cm, y = 0 at the neck, +y towards the biting edge, +x mesial, +z facial.
window.Teeth = (() => {
  const $ = id => document.getElementById(id)

  // ---------- teeth ----------
  // X, F, L: half-width, facial depth and lingual depth of the crown at 0, 1/3, 2/3 and all of its height.
  // cusps: [x, z, height, slope]. roots: [from x, from z, tip x, tip z, half-width, half-depth, length].
  // In a tooth with several roots the first "root" is the shared trunk. cut: where the section opens.
  const TEETH = [
    { id: '11', arch: 'upper', name: 'Central incisor', size: [10.5, 13, 8.5, 7], H: 1.05, n: 2.5, ridge: 0, cut: 0, enamel: .09,
      X: [.35, .395, .43, .4], F: [.3, .35, .26, .11], L: [.3, .24, .09, .08],
      cusps: [[.27, .02, 1.05, .1], [-.2, .02, 1.03, .2]], roots: [[0, 0, -.04, -.02, .34, .3, 1.3]],
      about: 'The widest front tooth, with a nearly straight biting edge for cutting. It has one cone-shaped root and usually one canal.',
      marks: [['Mesioincisal angle', 'The sharper of the two corners. The distoincisal angle is more rounded, which helps tell left from right.', [.36, .03, 1]],
        ['Distoincisal angle', 'The more rounded corner of the biting edge, facing away from the midline.', [-.36, .03, .98]],
        ['Cingulum', 'The bulge on the palatal surface near the neck. Above it lies the shallow lingual fossa.', [0, -.27, .22]]] },
    { id: '13', arch: 'upper', name: 'Canine', size: [10, 17, 7.5, 8], H: 1, n: 2.1, ridge: 0, cut: 0, enamel: .1,
      X: [.28, .36, .37, .22], F: [.35, .42, .31, .1], L: [.35, .36, .17, .07],
      cusps: [[.03, .03, 1, .7]], roots: [[0, 0, -.07, 0, .28, .35, 1.7]],
      about: 'The longest tooth in the mouth. Its single long root anchors it firmly for tearing and for guiding the jaw.',
      marks: [['Cusp tip', 'One pointed cusp. The mesial slope is usually shorter than the distal slope.', [.03, .03, .98]],
        ['Cingulum', 'A large palatal bulge near the neck, often joined to the cusp by a lingual ridge.', [0, -.36, .25]]] },
    { id: '14', arch: 'upper', name: 'First premolar', size: [8.5, 14, 7, 9], H: .85, n: 2.3, ridge: .6, cut: .23, enamel: .12,
      X: [.25, .33, .345, .28], F: [.4, .46, .41, .25], L: [.4, .45, .41, .24],
      cusps: [[-.02, .23, .85, .75], [.03, -.22, .76, .75]], roots: [[0, 0, 0, 0, .25, .4, .85], [0, .2, -.05, .25, .17, .17, 1.4], [0, -.2, -.05, -.24, .17, .16, 1.35]],
      about: 'Two cusps, with the buccal one taller. It is the premolar most likely to have two roots, one buccal and one palatal.',
      marks: [['Buccal cusp', 'The taller and sharper cusp, on the cheek side.', [-.02, .23, .83]],
        ['Palatal cusp', 'Slightly shorter than the buccal cusp and set a little towards the mesial.', [.03, -.22, .74]],
        ['Buccal root', 'One of two roots in most upper first premolars.', [0, .2, -.75], [-.05, .25, -1.4]],
        ['Palatal root', 'The second root. Each root normally has its own canal.', [0, -.2, -.75], [-.05, -.24, -1.35]]] },
    { id: '16', arch: 'upper', name: 'First molar', size: [7.5, 13, 10, 11], H: .75, n: 2.8, ridge: .54, cut: .28, enamel: .13,
      X: [.4, .5, .51, .42], F: [.48, .56, .52, .4], L: [.48, .56, .53, .4],
      cusps: [[.23, .28, .73, .75], [-.22, .26, .69, .75], [.18, -.23, .75, .65], [-.27, -.29, .62, .8]],
      roots: [[0, 0, 0, 0, .4, .48, .72], [.2, .26, .25, .33, .16, .2, 1.2], [-.2, .26, -.32, .3, .15, .17, 1.15], [0, -.26, 0, -.55, .21, .17, 1.3]],
      about: 'Four main cusps and three roots, two buccal and one palatal. Many also carry a small extra cusp of Carabelli on the palatal side, which this model leaves out.',
      marks: [['Mesiobuccal cusp', 'The front cusp on the cheek side. It is the upper landmark in Angle’s molar classification.', [.23, .28, .72]],
        ['Distobuccal cusp', 'The rear cusp on the cheek side.', [-.22, .26, .68]],
        ['Mesiopalatal cusp', 'The largest cusp of this tooth.', [.18, -.23, .74]],
        ['Distopalatal cusp', 'The smallest of the four main cusps.', [-.27, -.29, .61]],
        ['Mesiobuccal root', 'Often has a second canal (MB2), which is easy to miss. This model draws one canal per root.', [.21, .27, -.6], [.25, .33, -1.2]],
        ['Distobuccal root', 'Usually the smallest of the three roots, with one canal.', [-.22, .27, -.6], [-.32, .3, -1.15]],
        ['Palatal root', 'The longest root, spreading towards the palate.', [0, -.36, -.6], [0, -.55, -1.3]]] },
    { id: '41', arch: 'lower', name: 'Central incisor', size: [9, 12.5, 5, 6], H: .9, n: 2.5, ridge: 0, cut: 0, enamel: .07,
      X: [.175, .215, .25, .25], F: [.27, .27, .18, .09], L: [.27, .23, .1, .07],
      cusps: [[.16, .01, .9, .05], [-.16, .01, .9, .05]], roots: [[0, 0, -.03, 0, .175, .28, 1.25]],
      about: 'The smallest permanent tooth, narrow and almost symmetrical. Its root is flattened from side to side.',
      marks: [['Incisal edge', 'Straight, and at right angles to the long axis of the tooth.', [-.16, .01, .89], [.16, .01, .89], .1],
        ['Cingulum', 'Small and smooth compared with the upper incisors.', [0, -.26, .18]]] },
    { id: '43', arch: 'lower', name: 'Canine', size: [11, 16, 7, 7.5], H: 1.1, n: 2.1, ridge: 0, cut: 0, enamel: .09,
      X: [.275, .335, .345, .21], F: [.35, .39, .27, .09], L: [.35, .31, .13, .06],
      cusps: [[.05, .02, 1.1, .6]], roots: [[0, 0, -.07, 0, .275, .35, 1.6]],
      about: 'Narrower than the upper canine, with a crown that is as long or longer. Usually one root, though two do occur.',
      marks: [['Cusp tip', 'A single cusp, less sharp than on the upper canine.', [.05, .02, 1.08]],
        ['Cingulum', 'Less developed than on the upper canine, so the lingual surface looks flatter.', [0, -.33, .22]]] },
    { id: '44', arch: 'lower', name: 'First premolar', size: [8.5, 14, 7, 7.5], H: .85, n: 2.2, ridge: .52, cut: 0, enamel: .11,
      X: [.25, .33, .345, .25], F: [.33, .4, .33, .18], L: [.33, .37, .37, .26],
      cusps: [[0, .09, .85, .8], [.02, -.26, .57, .7]], roots: [[0, 0, -.06, 0, .25, .33, 1.4]],
      about: 'A tall buccal cusp and a very small lingual cusp, so it looks part canine and part premolar. Usually one root.',
      marks: [['Buccal cusp', 'Large and pointed, and the only cusp that meets the upper teeth.', [0, .09, .83]],
        ['Lingual cusp', 'Small and usually out of contact with the upper teeth.', [.02, -.27, .56]]] },
    { id: '46', arch: 'lower', name: 'First molar', size: [7.5, 14, 11, 10.5], H: .75, n: 2.8, ridge: .54, cut: 0, enamel: .13,
      X: [.45, .54, .555, .47], F: [.45, .53, .47, .34], L: [.45, .5, .49, .39],
      cusps: [[.3, .2, .7, .75], [-.06, .22, .69, .75], [-.37, .09, .63, .8], [.26, -.24, .75, .75], [-.2, -.24, .73, .75]],
      roots: [[0, 0, 0, 0, .45, .45, .62], [.25, 0, .22, 0, .17, .35, 1.4], [-.25, 0, -.35, 0, .17, .31, 1.3]],
      about: 'Usually the first permanent molar to appear, at about six years. It has five cusps and two roots.',
      marks: [['Mesiobuccal cusp', 'The largest of the three buccal cusps. The mesiobuccal groove lies just behind it.', [.3, .2, .69]],
        ['Distobuccal cusp', 'The middle cusp on the cheek side.', [-.06, .22, .68]],
        ['Distal cusp', 'The smallest, fifth cusp.', [-.38, .09, .61]],
        ['Mesiolingual cusp', 'The tallest cusp, on the tongue side.', [.26, -.24, .74]],
        ['Distolingual cusp', 'The rear cusp on the tongue side.', [-.2, -.24, .72]],
        ['Mesial root', 'Broad and usually holding two canals. This model draws one canal per root.', [.25, 0, -.55], [.22, 0, -1.4]],
        ['Distal root', 'Straighter and rounder than the mesial root, most often with one canal.', [-.27, 0, -.55], [-.35, 0, -1.3]]] }
  ]
  const TISSUES = [
    { id: 1, name: 'Enamel', color: '#f3eee0', text: 'The hardest tissue in the body, covering the crown. It is thickest over the cusps, thins to the neck, and cannot regrow.' },
    { id: 2, name: 'Dentine', color: '#e3bf7f', text: 'The bulk of the tooth. Tiny tubules run through it towards the pulp, which is why exposed dentine is sensitive.', inside: true },
    { id: 3, name: 'Pulp', color: '#cf5b55', text: 'Nerves, blood vessels and connective tissue, in a chamber in the crown and canals in the roots.', inside: true },
    { id: 4, name: 'Cementum', color: '#cfae86', text: 'A thin layer covering the root. Periodontal ligament fibres attach to it and hold the tooth in its socket.' }
  ]

  // ---------- shader ----------
  const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'
  const FRAG = `precision highp float;
uniform vec2 uRes;uniform mat3 uRot;uniform float uDist,uFlip,uMid,uCut,uH,uN,uRidge,uEnamel,uPick,uTissue,uMarkR;
uniform vec4 uX,uF,uL,uCusp[5],uRootA[4];uniform vec3 uRootB[4],uMarkA,uMarkB;
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
float prof(vec4 v,float t){float a=t*3.,b=a-1.,c=a-2.,d=a-3.;return dot(v,vec4(-b*c*d/6.,a*c*d*.5,-a*b*d*.5,a*b*c/6.));}
vec2 ring(vec2 q,vec2 r,float n){vec2 e=abs(q)/r+1e-4;float k=pow(pow(e.x,n)+pow(e.y,n),1./n);return vec2(k,k*(k-1.)/length(e/r));}
vec2 crownRing(vec3 p){float t=clamp(p.y/uH,0.,1.);return ring(p.xz,max(vec2(prof(uX,t),prof(p.z>0.?uF:uL,t)),.03),uN);}
float biting(vec2 q){float h=-1.;for(int i=0;i<5;i++){vec2 d=q-uCusp[i].xy;h=smax(h,uCusp[i].z-uCusp[i].w*(sqrt(dot(d,d)+.006)-.077),.035);}return h;}
float crown(vec3 p){vec2 r=crownRing(p);float h=biting(p.xz);
 if(uRidge>0.){float e=r.x-.84;h=smax(h,uRidge-7.*e*e,.06);}
 return smax(smax(r.y,(p.y-h)*.8,.07),-p.y-.08,.04);}
float root(vec3 p,vec4 a,vec3 b,float s){float t=clamp(-p.y/b.z,0.,1.),t3=t*t*t;
 float w=(1.-.58*t)*sqrt(max(1.-t3*t3*t,.0))*s+.004;
 vec2 r=ring(p.xz-mix(a.xy,a.zw,t*(.6+.4*t)),b.xy*w,2.);
 float over=max(-p.y-b.z,0.);return max(over>0.?length(vec2(max(r.y,0.),over)):r.y,p.y-.06);}
float roots(vec3 p,float s,float k){float d=9.;for(int i=0;i<4;i++)if(uRootB[i].z>0.)d=smin(d,root(p,uRootA[i],uRootB[i],s),k);return d;}
float whole(vec3 p){return smin(crown(p),roots(p,1.,.07),.05);}
float map(vec3 p){return max(whole(p),p.z-uCut);}
float neck(vec3 p){return .13*(p.x*p.x/(dot(p.xz,p.xz)+1e-4)-.25);}
bool pulp(vec3 p){bool many=uRootB[1].z>0.;
 float wide=many?crownRing(vec3(p.x*1.3,p.yz)).x-.6:crownRing(p).x-.4;
 float d=smax(wide*.35,p.y-.66*biting(p.xz/.55),.06);
 d=many?smax(d,-p.y-uRootB[0].z*.5,.1):max(d,-p.y-.02);
 for(int i=0;i<4;i++)if(uRootB[i].z>0.&&p.y<.12&&!(many&&i==0)){float s=many?.24:.19+.21*exp(5.*min(p.y,0.)/uRootB[i].z);
  d=smin(d,root(vec3(p.x,min(p.y,0.),p.z),uRootA[i],uRootB[i],s)-.006,.06);}
 return d<0.;}
float tissue(vec3 p,bool cut,float d){float up=p.y-neck(p);
 if(!cut)return up>0.?1.:4.;
 if(pulp(p))return 3.;
 if(up>0.)return d>-mix(.012,uEnamel,smoothstep(0.,uH*.6,up))?1.:2.;
 return d>-.02?4.:2.;}
vec3 toModel(vec3 v){return vec3(v.x,v.y*uFlip,v.z);}
void main(){
 vec2 uv=(2.*gl_FragCoord.xy-uRes)/min(uRes.x,uRes.y);
 vec3 ro=uRot*vec3(0.,0.,uDist),rd=normalize(uRot*vec3(uv*.27,-1.));
 ro=toModel(ro);rd=toModel(rd);ro.y+=uMid;
 vec3 oc=ro-vec3(0.,uMid,0.);float b=dot(oc,rd),h=b*b-dot(oc,oc)+2.3;
 if(h<0.){gl_FragColor=vec4(0.);return;}
 h=sqrt(h);float t=max(-b-h,0.),end=-b+h,px=.54/min(uRes.x,uRes.y),near=9.;bool hit=false;
 for(int i=0;i<110;i++){float d=map(ro+rd*t);if(d<.0008){hit=true;break;}near=min(near,d/(px*t));t+=d*.72;if(t>end)break;}
 if(!hit){gl_FragColor=vec4(0.);if(uPick<.5){float e=.5*(1.-smoothstep(0.,1.2,near));gl_FragColor=vec4(vec3(.55,.52,.45)*e,e);}return;}
 vec3 p=ro+rd*t;float d=whole(p);bool cut=p.z>uCut-.002&&d<-.003;float id=tissue(p,cut,d);
 if(uPick>.5){gl_FragColor=vec4(p*vec3(.25)+.5,id/8.);return;}
 vec2 e=vec2(1.,-1.)*.0025;
 vec3 n=cut?vec3(0.,0.,1.):normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));
 vec3 c=id<1.5?vec3(.93,.905,.835):id<2.5?vec3(.86,.69,.41):id<3.5?vec3(.76,.27,.25):vec3(.79,.66,.49);
 if(!cut){float up=p.y-neck(p);
  if(id<1.5)c=mix(mix(vec3(.9,.82,.66),c,smoothstep(0.,uH*.5,up)),vec3(.86,.9,.92),.5*smoothstep(uH*.8,uH,p.y)*(uRidge>0.?.3:1.));
  c*=1.-.3*exp(-up*up*5000.);}
 float on=0.;
 if(uTissue>.5)on=abs(uTissue-id)<.5?1.:-1.;
 if(uMarkR>0.){vec3 ab=uMarkB-uMarkA;float k=clamp(dot(p-uMarkA,ab)/max(dot(ab,ab),1e-4),0.,1.);on=1.-smoothstep(uMarkR*.8,uMarkR,length(p-uMarkA-ab*k));}
 if(uTissue>.5)c=on>0.?min(c*1.08,1.):mix(vec3(dot(c,vec3(.33))),vec3(.8,.84,.83),.55);else c=mix(c,vec3(.16,.62,.5),on*.62);
 float ao=1.;if(!cut)for(int i=1;i<4;i++){float s=float(i)*.045;ao-=(s-map(p+n*s))*2.2/float(i);}ao=clamp(ao,.35,1.);
 vec3 key=normalize(toModel(uRot*vec3(-.5,.75,.75))),fill=normalize(toModel(uRot*vec3(.8,-.1,.5)));
 float k=dot(n,key),sp=pow(max(dot(n,normalize(key-rd)),0.),id<1.5?70.:18.)*(id<1.5?.42:.08),rim=pow(1.-max(dot(n,-rd),0.),3.);
 vec3 light=vec3(1.,.98,.94)*max((k+.3)/1.3,0.)*.82+vec3(.75,.88,.9)*max(dot(n,fill),0.)*.25+vec3(.3,.31,.32);
 if(cut)light=vec3(.82)+.2*max(k,0.);
 c=c*c*light*ao+(cut?0.:sp+rim*.07);
 gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),1.);
}`

  // ---------- state ----------
  const VIEWS = { facial: [0, .12], lingual: [Math.PI, .12], mesial: [Math.PI / 2, .12], distal: [-Math.PI / 2, .12], biting: [0, 1.5] }
  const START = [-.5, .22], MAX_PITCH = 1.5, NEAR = 3.4, HOME = 6, FAR = 9, FIRST = .62, LAST = -.4
  let gl, at, buffer, canvas, ready = false, failed = false, shown = false
  let tooth = TEETH[3], pick = null, yaw = START[0], pitch = START[1], dist = HOME, cut = 0, goal = null
  let frame = 0, settle = 0, quality = 1, last = 0
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const facing = () => tooth.arch === 'upper' ? 'Palatal' : 'Lingual'
  const front = () => +tooth.id[1] < 4

  // ---------- drawing ----------
  function start() {
    gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: true, powerPreference: 'low-power' })
    if (!gl) return false
    const program = gl.createProgram()
    for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) { console.error('3D teeth:', gl.getShaderInfoLog(shader)); return false }
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false
    gl.useProgram(program)
    buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const a = gl.getAttribLocation(program, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
    const names = {}; at = name => names[name] ??= gl.getUniformLocation(program, name)
    return true
  }
  const fill = (rows, count, blank) => Array.from({ length: count }, (_, i) => rows[i] || blank).flat()
  const length = () => Math.max(...tooth.roots.map(r => r[6]))
  function draw(scale, picking) {
    const w = Math.max(1, Math.round(canvas.clientWidth * scale)), h = Math.max(1, Math.round(canvas.clientHeight * scale))
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    gl.viewport(0, 0, w, h)
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), flip = tooth.arch === 'upper' ? -1 : 1
    // Positive pitch always leans the biting surface towards the viewer, whichever way up the tooth is.
    const s = sp * flip
    gl.uniformMatrix3fv(at('uRot'), false, [cy, 0, -sy, -sy * s, cp, -cy * s, sy * cp, s, cy * cp])
    gl.uniform2f(at('uRes'), w, h)
    const one = { uDist: dist, uFlip: flip, uMid: (tooth.H - length()) / 2, uCut: cut ? FIRST - (FIRST - LAST) * cut : 9, uH: tooth.H, uN: tooth.n, uRidge: tooth.ridge, uEnamel: tooth.enamel, uPick: picking ? 1 : 0, uTissue: pick?.tissue || 0, uMarkR: pick?.mark ? pick.mark[4] : 0 }
    for (const k in one) gl.uniform1f(at(k), one[k])
    gl.uniform4fv(at('uX'), tooth.X); gl.uniform4fv(at('uF'), tooth.F); gl.uniform4fv(at('uL'), tooth.L)
    gl.uniform4fv(at('uCusp'), fill(tooth.cusps, 5, [0, 0, -2, 0]))
    gl.uniform4fv(at('uRootA'), fill(tooth.roots.map(r => r.slice(0, 4)), 4, [0, 0, 0, 0]))
    gl.uniform3fv(at('uRootB'), fill(tooth.roots.map(r => r.slice(4)), 4, [0, 0, 0]))
    gl.uniform3fv(at('uMarkA'), pick?.mark?.[2] || [0, 0, 0]); gl.uniform3fv(at('uMarkB'), pick?.mark?.[3] || [0, 0, 0])
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  const fine = () => Math.min(devicePixelRatio || 1, 2)
  // Draws only when something changes: lighter while moving, sharp once it stops.
  function redraw() {
    if (!shown || !ready) return
    clearTimeout(settle)
    settle = setTimeout(() => { last = 0; if (shown && ready) draw(fine()) }, 160)
    if (!frame) frame = requestAnimationFrame(tick)
  }
  function tick(now) {
    frame = 0
    if (!shown || !ready) return
    if (last && now - last < 400) quality = Math.min(1, Math.max(.35, quality * (now - last > 45 ? .85 : now - last < 22 ? 1.04 : 1)))
    last = now
    if (goal) {
      const step = still.matches ? 1 : .2
      yaw += (goal[0] - yaw) * step; pitch += (goal[1] - pitch) * step
      if (Math.abs(goal[0] - yaw) + Math.abs(goal[1] - pitch) < .004) { [yaw, pitch] = goal; goal = null }
    }
    draw(Math.min(fine(), 1.25) * quality)
    if (goal) redraw()
  }

  // ---------- controls ----------
  function turn(dx, dy) { goal = null; yaw -= dx; pitch = Math.min(MAX_PITCH, Math.max(-MAX_PITCH, pitch + dy * (tooth.arch === 'upper' ? -1 : 1))); redraw() }
  function zoom(by) { dist = Math.min(FAR, Math.max(NEAR, dist * by)); redraw() }
  function look(to) {
    const near = to[0] + Math.round((yaw - to[0]) / (2 * Math.PI)) * 2 * Math.PI
    goal = [near, to[1]]; redraw()
  }
  function section(v) { cut = v; $('toothcut').value = Math.round(v * 100); $('toothcut').setAttribute('aria-valuetext', v ? `${Math.round(v * 100)}% cut away` : 'Whole tooth'); redraw() }
  const halfway = () => (FIRST - tooth.cut) / (FIRST - LAST)
  function choose(next) {
    pick = next
    if (next?.tissue && TISSUES[next.tissue - 1].inside && !cut) { section(halfway()); look([-.35, .12]) }
    describe(); redraw()
  }
  function tap(x, y) {
    const box = canvas.getBoundingClientRect(), out = new Uint8Array(4)
    draw(1, true)
    gl.readPixels(Math.floor(x - box.left), Math.floor(box.bottom - y), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out)
    const tissue = Math.round(out[3] / 255 * 8)
    if (!tissue) return choose(null)
    const p = [0, 1, 2].map(i => (out[i] / 255 - .5) * 4)
    // On the outside a named landmark wins; on the cut face the tissue is what was tapped.
    const mark = tissue === 2 || tissue === 3 ? null : tooth.marks.map(m => [away(p, m), m]).filter(([d, m]) => d < m[4]).sort((a, b) => a[0] - b[0])[0]?.[1]
    choose(mark ? { mark } : { tissue })
  }
  function away(p, [, , a, b]) {
    const ab = b.map((v, i) => v - a[i]), long = ab.reduce((s, v) => s + v * v, 0)
    const k = long ? Math.min(1, Math.max(0, ab.reduce((s, v, i) => s + v * (p[i] - a[i]), 0) / long)) : 0
    return Math.hypot(...p.map((v, i) => v - a[i] - ab[i] * k))
  }

  // ---------- page ----------
  const button = (label, attrs, on) => `<button type="button" ${attrs} aria-pressed="${!!on}">${label}</button>`
  function describe() {
    const t = pick?.tissue && TISSUES[pick.tissue - 1], title = t ? t.name : pick?.mark ? pick.mark[0] : 'Tap the tooth or choose a part'
    $('toothfact').innerHTML = `<b>${title}</b><p>${t ? t.text : pick?.mark ? pick.mark[1] : 'Its name and what to remember about it appear here.'}</p>`
    document.querySelectorAll('#toothparts button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tissue ? +b.dataset.tissue === pick?.tissue : !!pick?.mark && tooth.marks[b.dataset.mark] === pick.mark)))
  }
  function render() {
    const [crown, root, wide, deep] = tooth.size
    document.querySelectorAll('#tootharch button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.arch === tooth.arch)))
    $('toothlist').innerHTML = TEETH.filter(t => t.arch === tooth.arch).map(t => button(t.name, `data-tooth="${t.id}"`, t === tooth)).join('')
    $('toothname').textContent = `${tooth.arch === 'upper' ? 'Upper' : 'Lower'} right ${tooth.name.toLowerCase()}`
    $('toothabout').textContent = tooth.about
    $('toothsize').innerHTML = [['FDI number', tooth.id], ['Crown length', crown + ' mm'], ['Root length', root + ' mm'], ['Width', wide + ' mm'], ['Depth', deep + ' mm']].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')
    $('toothviews').innerHTML = [['facial', front() ? 'Labial' : 'Buccal'], ['lingual', facing()], ['mesial', 'Mesial'], ['distal', 'Distal'], ['biting', front() ? 'Incisal' : 'Occlusal']].map(([v, label]) => `<button type="button" data-view="${v}">${label}</button>`).join('')
    $('toothparts').innerHTML = TISSUES.map(t => button(`<i style="background:${t.color}"></i>${t.name}`, `data-tissue="${t.id}"`)).join('') + tooth.marks.map((m, i) => button(m[0], `data-mark="${i}"`)).join('')
    canvas.setAttribute('aria-label', `3D model of an ${tooth.arch} right ${tooth.name.toLowerCase()}. Arrow keys turn it, plus and minus zoom.`.replace('an lower', 'a lower'))
    describe()
  }
  function open(next) {
    tooth = next; pick = null
    const seen = cut > 0
    render(); section(seen ? halfway() : 0)
  }
  // Which side of the tooth a mark is on, so choosing it from the list turns that side to the front.
  function face([, , a, b]) {
    const x = (a[0] + b[0]) / 2, z = (a[2] + b[2]) / 2, top = a[1] > tooth.H * .6
    return [Math.abs(x) + Math.abs(z) < .06 ? START[0] : Math.atan2(x, z + (z < 0 ? -.15 : .15)), top ? .75 : .12]
  }
  function bind() {
    $('page-teeth').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return
      const d = b.dataset
      if (d.arch && d.arch !== tooth.arch) open(TEETH.find(t => t.arch === d.arch && t.id[1] === tooth.id[1]))
      else if (d.tooth) { open(TEETH.find(t => t.id === d.tooth)); document.querySelector(`[data-tooth="${d.tooth}"]`).focus() }
      else if (d.view) look(VIEWS[d.view])
      else if (d.zoom) zoom(+d.zoom)
      else if (d.tissue) choose(pick?.tissue === +d.tissue ? null : { tissue: +d.tissue })
      else if (d.mark) { const mark = tooth.marks[d.mark]; if (pick?.mark === mark) choose(null); else { if (cut) section(0); choose({ mark }); look(face(mark)) } }
      else if (b.id === 'toothreset') { dist = HOME; pick = null; section(0); describe(); look(START) }
    })
    $('toothcut').addEventListener('input', e => section(e.target.value / 100))
    const held = new Map(); let moved = 0
    canvas.addEventListener('pointerdown', e => { if (!held.size) moved = 0; held.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId) })
    canvas.addEventListener('pointermove', e => {
      const was = held.get(e.pointerId); if (!was) return
      const now = [e.clientX, e.clientY], dx = now[0] - was[0], dy = now[1] - was[1]
      moved += Math.abs(dx) + Math.abs(dy)
      if (held.size === 1) { if (moved > 5) turn(dx * .009, dy * .009) }
      else {
        const other = [...held].find(([id]) => id !== e.pointerId)[1], gap = p => Math.hypot(p[0] - other[0], p[1] - other[1])
        moved = 99; zoom(gap(was) / Math.max(1, gap(now)))
      }
      held.set(e.pointerId, now)
    })
    canvas.addEventListener('pointerup', e => { if (held.delete(e.pointerId) && !held.size && moved <= 5 && ready) tap(e.clientX, e.clientY) })
    canvas.addEventListener('pointercancel', e => held.delete(e.pointerId))
    // Plain scrolling still moves the page; a trackpad pinch or Ctrl + scroll zooms.
    canvas.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(Math.exp(e.deltaY * .004)) } }, { passive: false })
    canvas.addEventListener('keydown', e => {
      const act = { ArrowLeft: () => turn(-.15, 0), ArrowRight: () => turn(.15, 0), ArrowUp: () => turn(0, -.15), ArrowDown: () => turn(0, .15), '+': () => zoom(.9), '=': () => zoom(.9), '-': () => zoom(1.1) }[e.key]
      if (act && !e.ctrlKey && !e.metaKey) { e.preventDefault(); act() }
    })
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false })
    canvas.addEventListener('webglcontextrestored', () => { ready = start(); redraw() })
    new ResizeObserver(redraw).observe(canvas)
  }
  // Marks are written [name, note, from, to?, reach?] with points as [x, z, height] like the cusps.
  // Put them in the shader's [x, y, z] order and fill in what was left out.
  for (const t of TEETH) t.marks = t.marks.map(([name, note, a, b, reach]) => [name, note, ...[a, b || a].map(([x, z, y]) => [x, y, z]), reach || (b ? .27 : .15)])

  return {
    onPage(p) {
      shown = p === 'teeth'
      if (!shown) return
      if (!canvas) { canvas = $('toothcanvas'); ready = start(); failed = !ready; bind(); render(); $('toothstage').classList.toggle('flat', failed); $('toothnogl').hidden = !failed }
      redraw()
    }
  }
})()
