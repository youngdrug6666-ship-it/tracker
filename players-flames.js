/* The TV has one animated portrait. The same GPU surface follows it between turns. */
(() => {
  const stage = document.getElementById('stage');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', {
    alpha:true, premultipliedAlpha:true, antialias:false, depth:false, stencil:false
  });
  if (!gl) return; // The CSS halo also works on receivers with WebGL disabled.

  // Four octaves in one repeating texture. Each octave interpolates through
  // a different grid, so we can sample moving curls without hashing per pixel.
  function turbulence() {
    const n = 256, data = new Uint8Array(n*n*4);
    let seed = 92417;
    const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) >>> 24;
    const smooth = t => t*t*(3-2*t);
    for (let channel = 0; channel < 4; channel++) {
      const cells = 8 << channel, grid = Uint8Array.from({length:cells*cells}, random);
      for (let y = 0; y < n; y++) {
        const v = y*cells/n, row = Math.floor(v), fy = smooth(v-row);
        for (let x = 0; x < n; x++) {
          const u = x*cells/n, col = Math.floor(u), fx = smooth(u-col);
          const a = row*cells, b = ((row+1)%cells)*cells, right = (col+1)%cells;
          const lo = grid[a+col]*(1-fx) + grid[a+right]*fx;
          const hi = grid[b+col]*(1-fx) + grid[b+right]*fx;
          data[(y*n+x)*4+channel] = lo*(1-fy)+hi*fy;
        }
      }
    }
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,n,n,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
  }

  const fragment = `
    precision highp float;
    uniform sampler2D field;
    uniform vec2 bufferSize, viewSize, halfCard, corner;
    uniform float t, power;
    float noise(vec2 p) {
      return dot(texture2D(field,p), vec4(.53,.27,.14,.06));
    }
    // A jittered grid travels upwards. Each ember has an independent phase
    // and drifts sideways, with a bright tip and a faint tail below it.
    float embers(vec2 p, float speed) {
      vec2 uv = (p + vec2(0.,-speed*t)) / vec2(32.,44.);
      vec4 r = texture2D(field, floor(uv)*.371);
      vec2 delta = fract(uv) - .5 - (r.rg-.5)*.62;
      delta.x += sin(r.a*30.+t*4.)*.085;
      delta.x -= delta.y*(r.b-.5)*.66;
      delta *= vec2(32.,20.);
      float spark = 1./(1.+dot(delta,delta)*2.);
      return spark * (.55 + .45*sin(r.a*30.+t*5.)) * smoothstep(.1,.6,r.b);
    }
    void main() {
      vec2 p = gl_FragCoord.xy / bufferSize * viewSize - corner - halfCard;
      float radius = min(24., min(halfCard.x,halfCard.y));
      vec2 q = abs(p) - halfCard + radius;
      float d = length(max(q,0.)) + min(max(q.x,q.y),0.) - radius;
      if (d < -4.) { gl_FragColor = vec4(0.); return; }

      // Leave space for the name and badges below the portrait.
      float base = smoothstep(-halfCard.y-12.,-halfCard.y+28.,p.y);
      float side = smoothstep(halfCard.x-34., halfCard.x+6., abs(p.x));
      float ceiling = viewSize.y-2.*halfCard.y-corner.y;
      float size = mix(11.,mix(ceiling,corner.x,side),base);
      float z = max(max(d,0.) / size,(p.y-halfCard.y)/ceiling);
      if (z > 1.) { gl_FragColor = vec4(0.); return; }

      vec2 pos = p / clamp(halfCard.y*.0038,.82,1.52);
      vec2 uv = vec2(pos.x*2.15,pos.y-t*126.)/384.;
      vec2 wind = texture2D(field,uv*.56+vec2(.045*t,.067*t)).rg-.5;
      vec2 eddy = texture2D(field,uv*1.2-wind*.16-vec2(.06*t,.18*t)).gb-.5;
      vec2 curl = wind*.21+eddy*.058;
      float heat = noise(uv+curl*(.74+z*1.1));
      float jet = noise(uv*.63-curl*.68+vec2(-.04*t,.12*t));
      float streak = noise((uv+curl*.36)*vec2(1.7,.73)+eddy*.025+vec2(.02*t,-.12*t));
      float lift = .48+1.06*(heat-.5)+.36*(jet-.5)+.45*(streak-.5)-z*mix(.96,1.34,side)/power;
      float core = exp(-abs(d-.3)*.65);
      float inner = smoothstep(-3.8,-1.,d);
      float fade = 1.-smoothstep(.72,1.,z);
      float body = smoothstep(-.055,.15,lift);
      float aura = exp(-z*3.4)*(.55+.35*jet);
      float white = smoothstep(.43,.71,lift);
      vec3 color = mix(vec3(.14,.02,.69),vec3(.56,.05,1.),smoothstep(0.,.21,lift));
      color = mix(color,vec3(.95,.42,1.),smoothstep(.2,.52,lift));
      color = mix(color,vec3(1.,.91,1.),max(white,core));
      float opacity = max(core,max(body,aura));
      float strand = smoothstep(.48,.88,streak)*smoothstep(.03,.24,lift);
      vec3 rgb = (color + vec3(.27,.40,.42)*strand) * opacity;
      float spark = (embers(pos,83.) + embers(pos+45.,142.)) * smoothstep(.08,.27,z) * base;
      rgb += vec3(1.,.74,1.)*spark*2.2;
      gl_FragColor = vec4(rgb,min(1.,opacity+spark*1.6))*inner*fade;
    }`;

  let uniforms;
  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    return shader;
  }
  function setup() {
    try {
      const program = gl.createProgram();
      gl.attachShader(program, compile(gl.VERTEX_SHADER,
        'attribute vec2 point; void main(){gl_Position=vec4(point,0.,1.);}'));
      gl.attachShader(program, compile(gl.FRAGMENT_SHADER,fragment));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
      const point = gl.getAttribLocation(program,'point');
      gl.enableVertexAttribArray(point);
      gl.vertexAttribPointer(point,2,gl.FLOAT,false,0,0);
      turbulence();
      uniforms = {};
      for (const key of ['bufferSize','viewSize','halfCard','corner','t','power']) {
        uniforms[key] = gl.getUniformLocation(program,key);
      }
      return true;
    } catch (error) {
      console.warn('Эффект пламени недоступен',error.message);
      return false;
    }
  }

  let ready = setup(), host = null, frame = 0, last = 0, start = 0;
  let quality = 1, windowStart = 0, count = 0;
  function layout() {
    if (!host || !ready || !host.isConnected || document.hidden) return;
    // Layout sizes stay constant through 3D card transforms. Cap fragment
    // count even on 4K receivers, and never multiply work by devicePixelRatio.
    const art = host.parentElement;
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    windowStart = performance.now();
    count = 0;
    const limit = Math.min(1, Math.sqrt(860000/(w*h)));
    const scale = motion.matches ? limit : Math.min(limit, Math.max(Math.sqrt(140000/(w*h)),limit*quality));
    canvas.width = Math.round(w*scale);
    canvas.height = Math.round(h*scale);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.uniform2f(uniforms.bufferSize,canvas.width,canvas.height);
    gl.uniform2f(uniforms.viewSize,w,h);
    gl.uniform2f(uniforms.halfCard,art.clientWidth/2,art.clientHeight/2);
    gl.uniform2f(uniforms.corner,-host.offsetLeft,h+host.offsetTop-art.clientHeight);
    return true;
  }
  function resize() {
    cancelAnimationFrame(frame);
    if (layout()) frame = requestAnimationFrame(draw);
  }
  function draw(now) {
    if (!ready || !host?.isConnected || document.hidden) return;
    if (!motion.matches) frame = requestAnimationFrame(draw);
    if (!motion.matches && now-last < 1000/40) return;
    last = now;
    // Reduce resolution if a low-power TV cannot sustain the moving fire.
    // Wait for the card entrance to settle before looking at frame times.
    if (!motion.matches && quality > .45 && now-windowStart > 1000) {
      count++;
      if (now-windowStart > 2100) {
        if (count < 21) {
          quality *= .75;
          layout();
        }
        count = 0;
        windowStart = now;
      }
    }
    const age = (now-start)/1000;
    const flare = motion.matches ? 0 : .46*Math.exp(-((age-.6)**2)/.08);
    gl.uniform1f(uniforms.t,motion.matches ? 1 : now/1000);
    gl.uniform1f(uniforms.power,1+flare);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  const observer = new ResizeObserver(resize);
  function sync() {
    const next = stage.querySelector('.public-card.active:not(.deck-exit) .turn-flames');
    if (host === next) return;
    cancelAnimationFrame(frame);
    observer.disconnect();
    host = next;
    if (!host) { canvas.remove(); return; }
    start = performance.now();
    observer.observe(host);
    if (ready) host.append(canvas);
  }
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    ready = false;
    cancelAnimationFrame(frame);
    canvas.remove();
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    ready = setup();
    if (ready && host) { host.append(canvas); resize(); }
  });
  new MutationObserver(sync).observe(stage,{childList:true});
  document.addEventListener('visibilitychange',()=>{
    cancelAnimationFrame(frame);
    if (!document.hidden) resize();
  });
  motion.addEventListener('change',resize);
  sync();
})();
