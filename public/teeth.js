// Interactive 3D teeth. Each tooth is a list of measurements that one WebGL shader turns into a solid, so there
// are no model files or 3D library. Part of Student Plus: the measurements (netlify/lab/teeth.ts) come from
// /api/lab through plus.js, which also shows the locked page.
// Model space: 1 unit = 1 cm, y = 0 at the neck, +y towards the biting edge, +x mesial, +z facial.
window.Teeth = (() => {
  const $ = id => document.getElementById(id)

  // ---------- teeth ----------
  let TEETH = [] // from the server, once it has checked the plan; see start()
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
  let tooth = null, pick = null, yaw = START[0], pitch = START[1], dist = HOME, cut = 0, goal = null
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
    if (!shown || !ready || !tooth) return
    clearTimeout(settle)
    settle = setTimeout(() => { last = 0; if (shown && ready) draw(fine()) }, 160)
    if (!frame) frame = requestAnimationFrame(tick)
  }
  function tick(now) {
    frame = 0
    if (!shown || !ready || !tooth) return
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
  const prepare = teeth => teeth.map(t => ({ ...t, marks: t.marks.map(([name, note, a, b, reach]) => [name, note, ...[a, b || a].map(([x, z, y]) => [x, y, z]), reach || (b ? .27 : .15)]) }))

  return {
    /** The server has checked the plan and sent the content. */
    start(content) { TEETH = prepare(content.teeth); tooth = TEETH[3]; pick = null; if (canvas) open(tooth); this.onPage(shown ? 'teeth' : '') },
    /** Signed out, or no longer on Student Plus: forget the content. */
    stop() { TEETH = []; tooth = null; pick = null; goal = null; clearTimeout(settle); cancelAnimationFrame(frame); frame = 0 },
    onPage(p) {
      shown = p === 'teeth'
      if (!shown || !tooth) return
      if (!canvas) { canvas = $('toothcanvas'); ready = start(); failed = !ready; bind(); render(); $('toothstage').classList.toggle('flat', failed); $('toothnogl').hidden = !failed }
      redraw()
    }
  }
})()
