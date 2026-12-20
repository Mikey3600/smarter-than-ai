import { usePageVisible } from '../utils/useVisible';
import { useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';

const frag = `
precision mediump float; varying vec2 vUv; uniform float t; uniform vec3 c; uniform float k;
void main(){ vec2 p=vUv*2.-1.; float v=0.;
 v+=sin(p.x*3.+t*.4)+sin(p.y*4.-t*.3)+sin((p.x+p.y)*2.+t*.5);
 float a=smoothstep(-1.5,2.5,v)*.35*(.4+k);
 float vig=1.-dot(p*.6,p*.6);
 gl_FragColor=vec4(c*a*vig,1.); }`;
const vert = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const COLORS = { idle: [0.2, 0.3, 0.9], waiting: [0.25, 0.3, 0.8], right: [0.1, 0.8, 0.5], wrong: [0.9, 0.2, 0.3], troll: [0.9, 0.7, 0.1] };

function Plane({ mood, streak }) {
  const mat = useRef();
  const u = useMemo(() => ({ t: { value: 0 }, c: { value: [0.2, 0.3, 0.9] }, k: { value: 0 } }), []);
  useFrame(({ clock }, dt) => {
    const target = COLORS[mood] || COLORS.idle; const cur = u.c.value;
    for (let i = 0; i < 3; i++) cur[i] += (target[i] - cur[i]) * Math.min(1, dt * 3);
    u.t.value = clock.elapsedTime; u.k.value = Math.min(1, streak / 8);
  });
  return (
    <mesh frustumCulled={false}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial ref={mat} vertexShader={vert} fragmentShader={frag} uniforms={u} depthTest={false} />
    </mesh>
  );
}

// Fixed full-screen shader behind the UI. Mood tints it; streak intensifies it.
export default function ShaderBG({ mood, streak }) {
  const visible = usePageVisible();
  return (
    <div className="fixed inset-0 -z-10 pointer-events-none" aria-hidden="true">
      <Canvas frameloop={visible ? 'always' : 'never'} dpr={0.5} gl={{ antialias: false, powerPreference: 'low-power' }} camera={{ position: [0, 0, 1] }}>
        <Plane mood={mood} streak={streak} />
      </Canvas>
    </div>
  );
}
