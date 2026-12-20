import { usePageVisible } from '../utils/useVisible';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';

const MOODS = {
  idle: { color: '#9ca3af', bob: 0.06, spin: 0.35 },
  waiting: { color: '#e5e7eb', bob: 0.03, spin: 0.1 },
  right: { color: '#34d399', bob: 0.16, spin: 0 },
  wrong: { color: '#fb7185', bob: 0.02, spin: 0 },
  troll: { color: '#fbbf24', bob: 0.08, spin: 0 },
};

function Bot({ mood, streak }) {
  const g = useRef(); const eyes = useRef(); const ant = useRef();
  const m = MOODS[mood] || MOODS.idle;
  useFrame(({ clock, pointer }, dt) => {
    const t = clock.elapsedTime;
    const grp = g.current; if (!grp) return;
    grp.position.y = Math.sin(t * 2) * m.bob;
    // look toward the pointer; wobble when wrong, nod when right
    let ry = pointer.x * 0.5 + Math.sin(t * m.spin) * 0.25;
    let rx = -pointer.y * 0.3;
    if (mood === 'wrong') ry += Math.sin(t * 40) * 0.12;
    if (mood === 'right') rx += Math.sin(t * 14) * 0.15;
    if (mood === 'troll') ry += Math.sin(t * 25) * 0.25;
    grp.rotation.y += (ry - grp.rotation.y) * Math.min(1, dt * 8);
    grp.rotation.x += (rx - grp.rotation.x) * Math.min(1, dt * 8);
    if (eyes.current) eyes.current.scale.y = mood === 'right' ? 0.35 : (Math.sin(t * 1.3) > 0.985 ? 0.1 : mood === 'wrong' ? 0.6 : 1); // blink / happy squint
    if (ant.current) ant.current.rotation.z = Math.sin(t * 3) * 0.2 + (streak >= 3 ? Math.sin(t * 20) * 0.1 : 0);
  });
  const glow = Math.min(2.2, 0.8 + streak * 0.15);
  return (
    <group ref={g}>
      <mesh>
        <boxGeometry args={[1.5, 1.2, 1.2]} />
        <meshStandardMaterial color="#374151" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0, 0.61]}>
        <boxGeometry args={[1.25, 0.9, 0.02]} />
        <meshStandardMaterial color="#030712" roughness={0.2} metalness={0.4} />
      </mesh>
      <group ref={eyes} position={[0, 0.08, 0.63]}>
        {[-0.3, 0.3].map((x) => (
          <mesh key={x} position={[x, 0, 0]}>
            <boxGeometry args={[0.28, 0.28, 0.02]} />
            <meshStandardMaterial color={m.color} emissive={m.color} emissiveIntensity={glow} />
          </mesh>
        ))}
      </group>
      <mesh position={[0, -0.28, 0.63]} scale={[mood === 'wrong' ? 0.6 : 1, 1, 1]}>
        <boxGeometry args={[0.5, 0.06, 0.02]} />
        <meshStandardMaterial color={m.color} emissive={m.color} emissiveIntensity={glow * 0.8} />
      </mesh>
      <group ref={ant} position={[0, 0.6, 0]}>
        <mesh position={[0, 0.25, 0]}><cylinderGeometry args={[0.03, 0.03, 0.5]} /><meshStandardMaterial color="#6b7280" metalness={0.9} /></mesh>
        <mesh position={[0, 0.55, 0]}><sphereGeometry args={[0.1]} /><meshStandardMaterial color={m.color} emissive={m.color} emissiveIntensity={glow * 1.5} /></mesh>
      </group>
    </group>
  );
}

function CanvasLifecycle({ onReady, onError, onContextLost, onContextRestored }) {
  const gl = useThree((state) => state.gl);

  useEffect(() => {
    const canvas = gl.domElement;
    const handleContextLost = (event) => {
      event.preventDefault();
      onContextLost();
      onError?.(event);
    };
    const handleContextRestored = () => {
      onContextRestored();
      onReady?.();
    };

    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);
    onReady?.();

    return () => {
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
    };
  }, [gl, onReady, onError, onContextLost, onContextRestored]);

  return null;
}

export default function Robot3D({ mood = 'idle', streak = 0, onReady, onError }) {
  const visible = usePageVisible();
  const [contextLost, setContextLost] = useState(false);
  const handleContextLost = useCallback(() => setContextLost(true), []);
  const handleContextRestored = useCallback(() => setContextLost(false), []);
  const onCreated = useCallback(({ gl }) => gl.setClearColor(0x000000, 0), []);

  return (
    <div className="w-full h-full" style={{ visibility: contextLost ? 'hidden' : 'visible' }}>
      <Canvas frameloop={visible ? 'always' : 'never'} dpr={[1, 1.25]} camera={{ position: [0, 0.2, 4.2], fov: 38 }} gl={{ antialias: false, alpha: true, powerPreference: 'low-power' }}
        onCreated={onCreated}>
        <CanvasLifecycle
          onReady={onReady}
          onError={onError}
          onContextLost={handleContextLost}
          onContextRestored={handleContextRestored}
        />
        <ambientLight intensity={0.6} />
        <directionalLight position={[2, 3, 4]} intensity={1.6} />
        <pointLight position={[-3, -1, 2]} intensity={2.2} color="#60a5fa" />
        <pointLight position={[3, 2, -2]} intensity={2} color="#f472b6" />
        <Bot mood={mood} streak={streak} />
      </Canvas>
    </div>
  );
}
