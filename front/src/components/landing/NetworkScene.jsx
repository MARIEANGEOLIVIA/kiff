import { useEffect, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const COUNT = 120
const MAX_SEGMENTS = 700
const LINK_DIST = 2.1
const BOUNDS = new THREE.Vector3(9, 5.5, 4)

/*
 * Buffers partagés au niveau du module : une seule scène hero à la fois.
 * Ils survivent au changement de modèle (remontage), donc le réseau ne « saute » pas.
 */
const positions = new Float32Array(COUNT * 3)
const velocities = new Float32Array(COUNT * 3)
const linePositions = new Float32Array(MAX_SEGMENTS * 6)
for (let i = 0; i < COUNT; i++) {
  positions[i * 3] = (Math.random() * 2 - 1) * BOUNDS.x
  positions[i * 3 + 1] = (Math.random() * 2 - 1) * BOUNDS.y
  positions[i * 3 + 2] = (Math.random() * 2 - 1) * BOUNDS.z
  velocities[i * 3] = (Math.random() - 0.5) * 0.25
  velocities[i * 3 + 1] = (Math.random() - 0.5) * 0.25
  velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.12
}

/** Texture ronde et douce pour que les nœuds soient des points, pas des carrés. */
function makeDotTexture() {
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.45, 'rgba(255,255,255,0.9)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  return new THREE.CanvasTexture(canvas)
}
const dotTexture = makeDotTexture()

/** Réseau de nœuds connectés : métaphore du réseau social. */
function Network({ nodeColor, lineColor }) {
  const group = useRef(null)
  const pointsGeo = useRef(null)
  const linesGeo = useRef(null)

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const bounds = [BOUNDS.x, BOUNDS.y, BOUNDS.z]
    for (let i = 0; i < COUNT * 3; i++) {
      positions[i] += velocities[i] * dt
      const b = bounds[i % 3]
      if (positions[i] > b || positions[i] < -b) velocities[i] *= -1
    }

    let seg = 0
    for (let a = 0; a < COUNT && seg < MAX_SEGMENTS; a++) {
      for (let b = a + 1; b < COUNT && seg < MAX_SEGMENTS; b++) {
        const dx = positions[a * 3] - positions[b * 3]
        const dy = positions[a * 3 + 1] - positions[b * 3 + 1]
        const dz = positions[a * 3 + 2] - positions[b * 3 + 2]
        if (dx * dx + dy * dy + dz * dz < LINK_DIST * LINK_DIST) {
          linePositions.set(
            [
              positions[a * 3], positions[a * 3 + 1], positions[a * 3 + 2],
              positions[b * 3], positions[b * 3 + 1], positions[b * 3 + 2],
            ],
            seg * 6,
          )
          seg++
        }
      }
    }

    if (pointsGeo.current) pointsGeo.current.attributes.position.needsUpdate = true
    if (linesGeo.current) {
      linesGeo.current.setDrawRange(0, seg * 2)
      linesGeo.current.attributes.position.needsUpdate = true
    }

    // Parallaxe souris + scroll.
    if (group.current) {
      const scroll = window.scrollY / window.innerHeight
      group.current.rotation.y = THREE.MathUtils.lerp(group.current.rotation.y, state.pointer.x * 0.25, 0.04)
      group.current.rotation.x = THREE.MathUtils.lerp(group.current.rotation.x, -state.pointer.y * 0.15 + scroll * 0.2, 0.04)
      group.current.position.y = THREE.MathUtils.lerp(group.current.position.y, scroll * 2, 0.08)
    }
  })

  return (
    <group ref={group}>
      <points>
        <bufferGeometry ref={pointsGeo}>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        </bufferGeometry>
        <pointsMaterial color={nodeColor} map={dotTexture} size={0.16} sizeAttenuation transparent depthWrite={false} opacity={0.95} />
      </points>
      <lineSegments>
        <bufferGeometry ref={linesGeo}>
          <bufferAttribute attach="attributes-position" args={[linePositions, 3]} />
        </bufferGeometry>
        <lineBasicMaterial color={lineColor} transparent opacity={0.28} />
      </lineSegments>
    </group>
  )
}

export default function NetworkScene({ colors }) {
  const wrapper = useRef(null)
  const [visible, setVisible] = useState(true)

  // Rendu en pause quand le hero sort de l'écran.
  useEffect(() => {
    const el = wrapper.current
    if (!el) return undefined
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <div ref={wrapper} className="absolute inset-0" aria-hidden="true">
      <Canvas
        dpr={[1, 1.5]}
        frameloop={visible ? 'always' : 'never'}
        camera={{ position: [0, 0, 11], fov: 55 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      >
        <fog attach="fog" args={[colors.fog, 8, 18]} />
        <Network nodeColor={colors.node} lineColor={colors.line} />
      </Canvas>
    </div>
  )
}
