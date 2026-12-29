import { reducedMotion } from './html';

const FRAG = `
precision mediump float;
uniform vec2 res, mouse; uniform float t;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<4;i++){ v+=a*n(p); p*=2.03; a*=.5; } return v; }
void main(){
  vec2 uv = gl_FragCoord.xy/res; vec2 p = uv*vec2(res.x/res.y,1.);
  vec2 m = mouse*vec2(res.x/res.y,1.);
  float pull = exp(-4.*distance(p,m));
  vec2 q = vec2(fbm(p*1.6+t*.05), fbm(p*1.6-t*.04+4.));
  float f = fbm(p*1.4 + q*1.8 + pull*.9);
  float lines = smoothstep(.0,.08,abs(fract(f*9.)-.5)-.38);
  vec3 col = mix(vec3(0.), vec3(.62,.13,0.), smoothstep(.34,.66,f));
  col = mix(col, vec3(1.,.36,.05), smoothstep(.55,.82,f+pull*.25));
  col += lines*vec3(.5,.18,.02)*smoothstep(.3,.7,f);
  col *= .35 + .65*smoothstep(.0,.9,uv.x*.6+uv.y*.5);
  col += (h(gl_FragCoord.xy+fract(t))-.5)*.11;
  gl_FragColor = vec4(col,1.);
}`;

/** Latar "tekanan panas" yang mengikuti kursor. Berhenti saat tak terlihat. */
export function startShader(canvas: HTMLCanvasElement): () => void {
  const gl = canvas.getContext('webgl', { antialias: false });
  if (!gl) return () => undefined;
  const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(prog, 'a');
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  const [uRes, uMouse, uT] = ['res', 'mouse', 't'].map((n) => gl.getUniformLocation(prog, n));

  const target = [0.7, 0.55], cur = [0.7, 0.55];
  const move = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    target[0] = (e.clientX - r.left) / r.width;
    target[1] = 1 - (e.clientY - r.top) / r.height;
  };
  addEventListener('pointermove', move, { passive: true });
  let raf = 0, visible = true;
  const still = reducedMotion();
  const draw = (ms: number) => {
    const scale = 0.6;
    const w = Math.round(canvas.clientWidth * scale), h = Math.round(canvas.clientHeight * scale);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
    cur[0]! += (target[0]! - cur[0]!) * 0.05;
    cur[1]! += (target[1]! - cur[1]!) * 0.05;
    gl.uniform2f(uRes!, w, h);
    gl.uniform2f(uMouse!, cur[0]!, cur[1]!);
    gl.uniform1f(uT!, still ? 8 : ms / 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    raf = !still && visible ? requestAnimationFrame(draw) : 0;
  };
  const io = new IntersectionObserver(([e]) => {
    visible = e!.isIntersecting;
    if (visible && !raf) raf = requestAnimationFrame(draw);
  });
  io.observe(canvas);
  return () => { cancelAnimationFrame(raf); io.disconnect(); removeEventListener('pointermove', move); gl.getExtension('WEBGL_lose_context')?.loseContext(); };
}
