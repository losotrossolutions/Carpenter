import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import type { FurnitureModule } from '@/store/furnitureTypes';
import { useAppStore } from '@/store/useAppStore';
import type { FrontsDisplay, FurniturePick } from '@/store/useAppStore';
import { FurnitureMesh } from '@/components/FurnitureMesh';
import { DimensionLabels } from '@/components/DimensionLabels';

/** Props estáticos del Canvas: misma referencia lógica en cada render (no recrear cámara). */
const FURNITURE_VIEWPORT_INITIAL_CAMERA = {
  position: [2, 1.6, 2.8] as [number, number, number],
  fov: 38,
  near: 0.06,
  far: 120,
};

const FRONTS_DISPLAY_OPTIONS: { value: FrontsDisplay; label: string }[] = [
  { value: 'visible', label: 'visibles' },
  { value: 'transparent', label: 'transparentes' },
  { value: 'hidden', label: 'ocultos' },
];

function applyDefaultFurnitureViewportFrame(
  camera: THREE.PerspectiveCamera,
  controls: OrbitControlsImpl,
  mod: FurnitureModule,
) {
  const target = new THREE.Vector3(0, mod.height * 0.42, 0);
  const maxDim = Math.max(mod.width, mod.height, mod.depth);
  const dist = Math.max(1.0, maxDim * 2.6);
  camera.position.set(dist * 0.52, dist * 0.42, dist * 0.78);
  camera.near = 0.05;
  camera.far = Math.max(120, dist * 50);
  camera.updateProjectionMatrix();
  controls.target.copy(target);
  controls.minDistance = Math.max(0.4, maxDim * 0.35);
  controls.maxDistance = Math.max(8, maxDim * 12);
  controls.update();
}

function applyNeutralFurnitureViewportFrame(
  camera: THREE.PerspectiveCamera,
  controls: OrbitControlsImpl,
) {
  camera.position.set(2, 1.6, 2.8);
  camera.near = 0.06;
  camera.far = 120;
  camera.updateProjectionMatrix();
  controls.target.set(0, 0.85, 0);
  controls.minDistance = 0.4;
  controls.maxDistance = 24;
  controls.update();
}

function FurnitureViewportCameraSync({
  orbitRef,
}: {
  orbitRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const { camera } = useThree();
  const setFurnitureViewport3d = useAppStore((s) => s.setFurnitureViewport3d);
  const focusGen = useAppStore((s) => s.furnitureViewportFocusGeneration);

  const didInitRef = useRef(false);
  const cam = camera as THREE.PerspectiveCamera;

  useLayoutEffect(() => {
    if (didInitRef.current) return;

    const run = () => {
      const controls = orbitRef.current;
      if (!controls) {
        requestAnimationFrame(run);
        return;
      }
      if (didInitRef.current) return;
      didInitRef.current = true;

      const pers = useAppStore.getState().furnitureViewport3d;
      const sid = useAppStore.getState().sceneSelectedModuleId;
      const mod = sid
        ? useAppStore.getState().furnitureModules.find((m) => m.id === sid) ?? null
        : null;

      if (pers) {
        cam.position.set(pers.position[0], pers.position[1], pers.position[2]);
        controls.target.set(pers.target[0], pers.target[1], pers.target[2]);
        cam.updateProjectionMatrix();
        if (mod) {
          const maxDim = Math.max(mod.width, mod.height, mod.depth);
          controls.minDistance = Math.max(0.4, maxDim * 0.35);
          controls.maxDistance = Math.max(8, maxDim * 12);
        }
        controls.update();
      } else if (mod) {
        applyDefaultFurnitureViewportFrame(cam, controls, mod);
      } else {
        applyNeutralFurnitureViewportFrame(cam, controls);
      }

      const fg = useAppStore.getState().furnitureViewportFocusGeneration;
      const modAfter = sid
        ? useAppStore.getState().furnitureModules.find((m) => m.id === sid) ?? null
        : null;
      if (fg > 0 && modAfter) {
        applyDefaultFurnitureViewportFrame(cam, controls, modAfter);
        setFurnitureViewport3d({
          position: [cam.position.x, cam.position.y, cam.position.z],
          target: [controls.target.x, controls.target.y, controls.target.z],
        });
      }
    };

    run();
  }, [cam, orbitRef, setFurnitureViewport3d]);

  useLayoutEffect(() => {
    if (focusGen === 0) return;

    const run = () => {
      const controls = orbitRef.current;
      if (!controls) {
        requestAnimationFrame(run);
        return;
      }
      const sid = useAppStore.getState().sceneSelectedModuleId;
      const mod = sid
        ? useAppStore.getState().furnitureModules.find((m) => m.id === sid) ?? null
        : null;
      if (!mod) return;
      applyDefaultFurnitureViewportFrame(cam, controls, mod);
      setFurnitureViewport3d({
        position: [cam.position.x, cam.position.y, cam.position.z],
        target: [controls.target.x, controls.target.y, controls.target.z],
      });
    };

    run();
  }, [focusGen, cam, orbitRef, setFurnitureViewport3d]);

  useEffect(() => {
    let cancelled = false;
    let pendingRaf = 0;
    let attachRaf = 0;
    let controls: OrbitControlsImpl | null = null;

    const onChange = () => {
      if (pendingRaf) return;
      pendingRaf = requestAnimationFrame(() => {
        pendingRaf = 0;
        const c = orbitRef.current;
        if (!c) return;
        setFurnitureViewport3d({
          position: [cam.position.x, cam.position.y, cam.position.z],
          target: [c.target.x, c.target.y, c.target.z],
        });
      });
    };

    const tryAttach = () => {
      if (cancelled) return;
      controls = orbitRef.current;
      if (!controls) {
        attachRaf = requestAnimationFrame(tryAttach);
        return;
      }
      controls.addEventListener('change', onChange);
    };
    tryAttach();

    return () => {
      cancelled = true;
      if (attachRaf) cancelAnimationFrame(attachRaf);
      if (pendingRaf) cancelAnimationFrame(pendingRaf);
      if (controls) controls.removeEventListener('change', onChange);
    };
  }, [cam, orbitRef, setFurnitureViewport3d]);

  return null;
}

/** Ajusta tamaño del canvas y aspect ratio al redimensionar el contenedor (p. ej. pantalla completa). */
function FurnitureViewportCanvasResize() {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const setSize = useThree((s) => s.setSize);
  const invalidate = useThree((s) => s.invalidate);
  const canvasRelayoutGen = useAppStore((s) => s.furnitureViewportCanvasRelayoutGen);

  useLayoutEffect(() => {
    const inner = gl.domElement.parentElement;
    if (!inner) return;
    /** Contenedor real del área 3D (flex-1 del editor); Chrome a veces no actualiza el div interno de R3F al salir de fullscreen. */
    const sizeHost = inner.parentElement ?? inner;
    let rafRetry = 0;
    const sync = () => {
      const rect = sizeHost.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      if (rect.width < 1 || rect.height < 1) {
        if (rafRetry < 56) {
          rafRetry += 1;
          requestAnimationFrame(sync);
        }
        return;
      }
      rafRetry = 0;
      gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      // false: no aplicar width/height en px al canvas; si no, flex usa ese ancho como mínimo y Chrome
      // deja scroll horizontal tras salir de fullscreen. El buffer sigue siendo w×h×dpr.
      setSize(w, h, false);
      const canvas = gl.domElement;
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.maxWidth = '100%';
      canvas.style.display = 'block';
      canvas.style.boxSizing = 'border-box';
      const cam = camera as THREE.PerspectiveCamera;
      if (cam.isPerspectiveCamera) {
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
      }
      invalidate();
    };
    const ro = new ResizeObserver(() => {
      rafRetry = 0;
      sync();
    });
    ro.observe(sizeHost);
    ro.observe(inner);
    const onWinResize = () => {
      rafRetry = 0;
      sync();
    };
    window.addEventListener('resize', onWinResize);
    sync();
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', onWinResize);
    };
  }, [gl, camera, setSize, invalidate, canvasRelayoutGen]);

  /**
   * R3F vuelve a llamar `configure({ size: useMeasure })` con `updateStyle: true`, dejando el canvas en
   * `NNNpx` y rompiendo el flex (min-width:auto) → scroll horizontal tras fullscreen. Cada frame
   * anulamos solo el CSS; el buffer ya lo fija `setSize(..., false)` arriba.
   */
  useFrame(() => {
    const c = gl.domElement;
    c.style.width = '100%';
    c.style.height = '100%';
    c.style.maxWidth = '100%';
  });

  return null;
}

function ViewportContent({
  mod,
  orbitRef,
}: {
  mod: FurnitureModule | null;
  orbitRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const [hoveredPanelKey, setHoveredPanelKey] = useState<string | null>(null);
  const [hoveredModule, setHoveredModule] = useState(false);
  const groupRef = useRef<THREE.Group>(null);

  const furniturePick = useAppStore((s) => s.furniturePick);
  const selectModule = useAppStore((s) => s.selectModule);
  const setFurniturePick = useAppStore((s) => s.setFurniturePick);
  const resetFurnitureSubPick = useAppStore((s) => s.resetFurnitureSubPick);
  const nudgeDividerBoundary = useAppStore((s) => s.nudgeDividerBoundary);
  const nudgeSectionBoundaryInModule = useAppStore((s) => s.nudgeSectionBoundaryInModule);

  const selectedPick =
    mod && furniturePick.moduleId === mod.id ? furniturePick.pick : null;

  const onPick = (pick: FurniturePick) => {
    if (!mod) return;
    selectModule(mod.id);
    setFurniturePick(pick);
  };

  const onNudgeShelf = (compartmentId: string, boundaryIndex: number, deltaY: number) => {
    if (!mod) return;
    nudgeSectionBoundaryInModule(mod.id, compartmentId, boundaryIndex, deltaY);
  };

  return (
    <>
      <color attach="background" args={['#e8e8e8']} />
      <ambientLight intensity={0.72} />
      <hemisphereLight intensity={0.55} color="#ffffff" groundColor="#b8b8b8" />
      <directionalLight
        castShadow
        intensity={0.85}
        position={[2.5, 6, 4]}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />

      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.001, 0]}
        receiveShadow
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          resetFurnitureSubPick();
        }}
      >
        <planeGeometry args={[12, 12]} />
        <meshStandardMaterial color="#f3f3f3" roughness={0.95} metalness={0} />
      </mesh>

      {mod ? (
        <>
          <FurnitureMesh
            mod={mod}
            selected
            hoveredModule={hoveredModule}
            hoveredPanelId={hoveredPanelKey}
            selectedPick={selectedPick}
            onSelectModule={() => selectModule(mod.id)}
            onPick={onPick}
            onHoverPanel={(id) => setHoveredPanelKey(id)}
            onHoverModule={setHoveredModule}
            onNudgeDivider={(boundaryIndex, deltaW) =>
              nudgeDividerBoundary(mod.id, boundaryIndex, deltaW)
            }
            onNudgeShelf={onNudgeShelf}
            groupRef={groupRef}
            suspendPosition={false}
            fixedAtOrigin
          />
          <DimensionLabels mod={mod} />
        </>
      ) : null}

      <OrbitControls
        ref={orbitRef as never}
        makeDefault
        enablePan
        minPolarAngle={0.15}
        maxPolarAngle={Math.PI / 2 - 0.02}
      />
      <FurnitureViewportCanvasResize />
      <FurnitureViewportCameraSync orbitRef={orbitRef} />
    </>
  );
}

type Props = { className?: string };

export function FurnitureViewport({ className = '' }: Props) {
  const orbitRef = useRef<OrbitControlsImpl>(null);
  const resetFurnitureSubPick = useAppStore((s) => s.resetFurnitureSubPick);
  const requestFurnitureViewportFocus = useAppStore((s) => s.requestFurnitureViewportFocus);
  const frontsDisplay = useAppStore((s) => s.frontsDisplay);
  const setFrontsDisplay = useAppStore((s) => s.setFrontsDisplay);

  const sceneSelectedModuleId = useAppStore((s) => s.sceneSelectedModuleId);
  const mod = useAppStore((s) =>
    sceneSelectedModuleId
      ? s.furnitureModules.find((m) => m.id === sceneSelectedModuleId) ?? null
      : null,
  );

  const onPointerMissed = useCallback(() => {
    resetFurnitureSubPick();
  }, [resetFurnitureSubPick]);

  return (
    <div
      data-furniture-editor-3d
      className={`relative flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden rounded-xl border border-stone-300/80 bg-[#f3f3f3] shadow-inner ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200/90 bg-white/90 px-3 py-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-stone-600">Vista 3D</h4>
        <div className="flex items-center gap-2">
          <div
            data-fronts-display
            role="group"
            aria-label="Frentes"
            className="flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-1 py-0.5"
          >
            <span className="px-1 text-[10px] font-medium text-stone-600">Frentes:</span>
            {FRONTS_DISPLAY_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                aria-pressed={frontsDisplay === o.value}
                onClick={() => setFrontsDisplay(o.value)}
                className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                  frontsDisplay === o.value
                    ? 'bg-accent text-white'
                    : 'text-stone-700 hover:bg-white'
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => requestFurnitureViewportFocus()}
            disabled={!mod}
            className="rounded-md border border-stone-200 bg-white px-2 py-0.5 text-[10px] font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
            title={mod ? 'Encuadrar el mueble en vista' : 'Selecciona un mueble'}
          >
            Encuadrar mueble
          </button>
          <p className="hidden text-[10px] text-stone-500 sm:block">La cámara se mantiene al editar</p>
        </div>
      </div>
      <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
        <Canvas
          shadows
          className="relative block h-full min-h-0 w-full max-w-full overflow-hidden"
          gl={{ antialias: true, alpha: false }}
          camera={FURNITURE_VIEWPORT_INITIAL_CAMERA}
          onPointerMissed={onPointerMissed}
        >
          <ViewportContent mod={mod} orbitRef={orbitRef} />
        </Canvas>
        {!mod && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-white/35">
            <p className="max-w-xs rounded-lg bg-white/90 px-3 py-2 text-center text-xs text-stone-600 shadow-sm">
              Selecciona un mueble en el catálogo o en la lista para ver el modelo.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
