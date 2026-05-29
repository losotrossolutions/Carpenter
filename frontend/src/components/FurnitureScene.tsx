import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Grid, OrbitControls, TransformControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { TransformControls as TransformControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { GRID_STEP } from '@/lib/gridSnap';
import { WORKSPACE_HALF } from '@/lib/furnitureGeometry';
import { useAppStore } from '@/store/useAppStore';
import type { FurniturePick } from '@/store/useAppStore';
import { FurnitureMesh } from '@/components/FurnitureMesh';

function WorkshopFloor() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
      <planeGeometry args={[WORKSPACE_HALF * 2.5, WORKSPACE_HALF * 2.5]} />
      <meshStandardMaterial color="#1c1917" roughness={0.88} metalness={0.04} />
    </mesh>
  );
}

function FurnitureSceneContent() {
  const furnitureModules = useAppStore((s) => s.furnitureModules);
  const selectedId = useAppStore((s) => s.sceneSelectedModuleId);
  const furniturePick = useAppStore((s) => s.furniturePick);
  const selectModule = useAppStore((s) => s.selectModule);
  const setFurniturePick = useAppStore((s) => s.setFurniturePick);
  const updateFurnitureModule = useAppStore((s) => s.updateFurnitureModule);
  const nudgeDividerBoundary = useAppStore((s) => s.nudgeDividerBoundary);
  const nudgeSectionBoundaryInModule = useAppStore((s) => s.nudgeSectionBoundaryInModule);

  const [hoveredModuleId, setHoveredModuleId] = useState<string | null>(null);
  const [hoveredPanelKey, setHoveredPanelKey] = useState<string | null>(null);
  const [tcDragging, setTcDragging] = useState(false);
  const selectedGroupRef = useRef<THREE.Group>(null);
  const transformRef = useRef<TransformControlsImpl>(null);
  const orbitRef = useRef<OrbitControlsImpl>(null);

  useEffect(() => {
    const tc = transformRef.current;
    if (!tc) return;
    const onDragging = (e: { value?: boolean }) => {
      const v = Boolean(e?.value);
      setTcDragging(v);
      if (orbitRef.current) orbitRef.current.enabled = !v;
      if (!v && selectedGroupRef.current && selectedId) {
        const p = selectedGroupRef.current.position;
        updateFurnitureModule(selectedId, { posX: p.x, posZ: p.z });
      }
    };
    const withDrag = tc as unknown as {
      addEventListener: (n: string, fn: (e: { value?: boolean }) => void) => void;
      removeEventListener: (n: string, fn: (e: { value?: boolean }) => void) => void;
    };
    withDrag.addEventListener('dragging-changed', onDragging);
    return () => withDrag.removeEventListener('dragging-changed', onDragging);
  }, [selectedId, updateFurnitureModule]);

  useLayoutEffect(() => {
    if (!selectedId || !selectedGroupRef.current || tcDragging) return;
    const mod = furnitureModules.find((m) => m.id === selectedId);
    if (!mod) return;
    selectedGroupRef.current.position.set(mod.posX, 0, mod.posZ);
  }, [furnitureModules, selectedId, tcDragging]);

  const onHoverPanelFor = useCallback((fid: string) => {
    return (panelId: string | null) => {
      setHoveredPanelKey(panelId ? `${fid}:${panelId}` : null);
    };
  }, []);

  const panelIdFor = (fid: string) => {
    const prefix = `${fid}:`;
    if (!hoveredPanelKey?.startsWith(prefix)) return null;
    return hoveredPanelKey.slice(prefix.length);
  };

  const onPickFor = useCallback(
    (modId: string) => (pick: FurniturePick) => {
      selectModule(modId);
      setFurniturePick(pick);
    },
    [selectModule, setFurniturePick],
  );

  const onNudgeShelfFor = useCallback(
    (modId: string) => (compartmentId: string, boundaryIndex: number, deltaY: number) => {
      nudgeSectionBoundaryInModule(modId, compartmentId, boundaryIndex, deltaY);
    },
    [nudgeSectionBoundaryInModule],
  );

  return (
    <>
      <color attach="background" args={['#0c0a09']} />
      <ambientLight intensity={0.45} />
      <hemisphereLight intensity={0.38} color="#fafaf9" groundColor="#292524" />
      <directionalLight
        castShadow
        intensity={0.95}
        position={[WORKSPACE_HALF, WORKSPACE_HALF * 2.2, WORKSPACE_HALF * 0.9]}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
      />

      <WorkshopFloor />

      <Grid
        position={[0, 0.003, 0]}
        infiniteGrid
        cellSize={GRID_STEP}
        cellThickness={0.55}
        sectionSize={5}
        sectionThickness={1.1}
        fadeDistance={55}
        fadeStrength={1}
        cellColor="#3f3a36"
        sectionColor="#57534e"
      />

      {furnitureModules.map((mod) => {
        const selectedPick =
          furniturePick.moduleId === mod.id ? furniturePick.pick : null;
        return (
          <FurnitureMesh
            key={mod.id}
            mod={mod}
            selected={mod.id === selectedId}
            hoveredModule={mod.id === hoveredModuleId}
            hoveredPanelId={panelIdFor(mod.id)}
            selectedPick={selectedPick}
            onSelectModule={() => selectModule(mod.id)}
            onPick={onPickFor(mod.id)}
            onHoverPanel={onHoverPanelFor(mod.id)}
            onHoverModule={(h) => {
              setHoveredModuleId((cur) => {
                if (h) return mod.id;
                return cur === mod.id ? null : cur;
              });
            }}
            onNudgeDivider={(boundaryIndex, deltaW) =>
              nudgeDividerBoundary(mod.id, boundaryIndex, deltaW)
            }
            onNudgeShelf={onNudgeShelfFor(mod.id)}
            groupRef={mod.id === selectedId ? selectedGroupRef : null}
            suspendPosition={tcDragging && mod.id === selectedId}
          />
        );
      })}

      {selectedId ? (
        <TransformControls
          ref={transformRef}
          object={selectedGroupRef as React.MutableRefObject<THREE.Object3D>}
          mode="translate"
          showY={false}
          translationSnap={GRID_STEP}
          size={0.9}
        />
      ) : null}

      <OrbitControls
        ref={orbitRef}
        makeDefault
        minDistance={0.9}
        maxDistance={36}
        maxPolarAngle={Math.PI / 2 - 0.06}
      />
    </>
  );
}

export function FurnitureScene() {
  const resetFurnitureSubPick = useAppStore((s) => s.resetFurnitureSubPick);

  return (
    <div className="relative h-[min(520px,62vh)] min-h-[320px] w-full overflow-hidden rounded-xl border border-surface-border bg-[#0c0b0a]">
      <Canvas
        shadows
        className="h-full w-full"
        gl={{ antialias: true, alpha: false }}
        camera={{ position: [4.2, 2.8, 5.2], fov: 42, near: 0.08, far: 200 }}
        onPointerMissed={() => resetFurnitureSubPick()}
      >
        <FurnitureSceneContent />
      </Canvas>
      <p className="pointer-events-none absolute left-3 top-2 max-w-[14rem] rounded-md bg-black/50 px-2 py-1 text-[10px] leading-snug text-stone-200/95">
        Taller · Clic vano / tabique / balda · Arrastra tabique (ancho) o balda (altura) · Gizmo X/Z
      </p>
    </div>
  );
}
