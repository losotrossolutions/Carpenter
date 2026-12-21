import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { type ThreeEvent, useThree } from '@react-three/fiber';
import { Edges, Line } from '@react-three/drei';
import * as THREE from 'three';
import {
  buildFurniturePanels,
  compartmentBoundaryLocalX,
  compartmentInnerHalfWidth,
  type PanelSpec,
} from '@core/geometry';
import { boundaryFloorY, innerVerticalShelfBounds } from '@core/structure';
import type { FurnitureModule } from '@core/types';
import { resolveBoardColorHex } from '@core/materials';
import { selectFurnitureCatalog } from '@/lib/boardCatalog';
import { useAppStore } from '@/store/useAppStore';
import type { FurniturePick } from '@/store/useAppStore';

/** Snap opcional al arrastrar (10 mm). */
const DRAG_SNAP_M = 0.01;

const _hit = new THREE.Vector3();
const _ndc = new THREE.Vector2();

/** Piezas de la caja de un cajón (laterales, frente y trasera de caja, fondo). */
function isDrawerBoxRole(role: PanelSpec['role']): boolean {
  return role === 'drawerSide' || role === 'drawerBox' || role === 'drawerBottom';
}

/** Un poco más claro que el cuerpo, para distinguir las cajas de cajón. */
function lightenHex(hex: string): string {
  return `#${new THREE.Color(hex).offsetHSL(0, 0, 0.1).getHexString()}`;
}

function snapDeltaM(d: number): number {
  if (Math.abs(d) < 1e-10) return 0;
  return Math.round(d / DRAG_SNAP_M) * DRAG_SNAP_M;
}

function setRayFromClient(
  clientX: number,
  clientY: number,
  gl: THREE.WebGLRenderer,
  camera: THREE.Camera,
  raycaster: THREE.Raycaster,
) {
  const rect = gl.domElement.getBoundingClientRect();
  _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(_ndc, camera);
}

function emissiveProps(
  selected: boolean,
  panelHovered: boolean,
  pickHighlight: boolean,
  hoveredModule: boolean,
  ph: boolean,
): { emissive: string; emissiveIntensity: number } {
  const emissive = selected || panelHovered || pickHighlight ? '#292524' : '#000000';
  const emissiveIntensity =
    pickHighlight ? 0.35 : panelHovered ? 0.22 : selected ? 0.12 : 0;
  return {
    emissive,
    emissiveIntensity: emissiveIntensity + (hoveredModule && !ph ? 0.04 : 0),
  };
}

function pickHighlightForPanel(p: PanelSpec, selectedPick: FurniturePick | null): boolean {
  if (!selectedPick) return false;
  if (selectedPick.type === 'panel' || selectedPick.type === 'front') {
    return p.id === selectedPick.panelId;
  }
  if (p.role === 'divider' && selectedPick.type === 'divider') {
    const m = /^separator-(\d+)$/.exec(p.id);
    if (!m) return false;
    const boundaryIndex = Number(m[1]) - 1;
    return boundaryIndex === selectedPick.boundaryIndex;
  }
  if (p.role === 'shelf' && selectedPick.type === 'shelf') {
    const m = /^shelf-b(\d+)-(.+)$/.exec(p.id);
    return (
      m !== null &&
      Number(m[1]) === selectedPick.boundaryIndex &&
      m[2] === selectedPick.compartmentId
    );
  }
  if (p.role === 'compartmentHit' && selectedPick.type === 'section') {
    const m = /^comp-hit-s(\d+)-(.+)$/.exec(p.id);
    return (
      m !== null &&
      Number(m[1]) === selectedPick.sectionIndex &&
      m[2] === selectedPick.compartmentId
    );
  }
  if (p.role === 'compartmentHit' && selectedPick.type === 'compartment') {
    const m = /^comp-hit-s(\d+)-(.+)$/.exec(p.id);
    return m !== null && m[2] === selectedPick.compartmentId;
  }
  return false;
}

function panelToPick(p: PanelSpec): FurniturePick | null {
  if (p.role === 'divider') {
    const m = /^separator-(\d+)$/.exec(p.id);
    if (m) return { type: 'divider', boundaryIndex: Number(m[1]) - 1 };
  }
  if (p.role === 'shelf') {
    const m = /^shelf-b(\d+)-(.+)$/.exec(p.id);
    if (m) return { type: 'shelf', boundaryIndex: Number(m[1]), compartmentId: m[2] };
  }
  if (p.role === 'compartmentHit') {
    const m = /^comp-hit-s(\d+)-(.+)$/.exec(p.id);
    if (m) return { type: 'section', sectionIndex: Number(m[1]), compartmentId: m[2] };
  }
  if (p.role === 'door' || p.role === 'drawerFront') return { type: 'front', panelId: p.id };
  if (
    p.role === 'sideLeft' ||
    p.role === 'sideRight' ||
    p.role === 'top' ||
    p.role === 'bottom' ||
    p.role === 'back'
  ) {
    return { type: 'module' };
  }
  return null;
}

type DragRef =
  | {
      kind: 'divider';
      boundaryIndex: number;
      planeY: number;
      lastWorldX: number;
      pointerId: number;
    }
  | {
      kind: 'shelf';
      compartmentId: string;
      boundaryIndex: number;
      planeX: number;
      lastWorldY: number;
      pointerId: number;
    };

type OrbitLike = { enabled: boolean };

export type FurnitureMeshProps = {
  mod: FurnitureModule;
  selected: boolean;
  hoveredModule: boolean;
  hoveredPanelId: string | null;
  selectedPick: FurniturePick | null;
  onSelectModule: () => void;
  onPick: (pick: FurniturePick) => void;
  onHoverPanel: (panelId: string | null) => void;
  onHoverModule?: (hovered: boolean) => void;
  onNudgeDivider?: (boundaryIndex: number, deltaW: number) => void;
  onNudgeShelf?: (compartmentId: string, boundaryIndex: number, deltaY: number) => void;
  groupRef: React.RefObject<THREE.Group> | null;
  suspendPosition: boolean;
  fixedAtOrigin?: boolean;
};

type DragGuideKind =
  | { kind: 'divider'; boundaryIndex: number }
  | { kind: 'shelf'; compartmentId: string; boundaryIndex: number };

function DragGuideLines({ mod, guide }: { mod: FurnitureModule; guide: DragGuideKind }) {
  const H = mod.height;
  const z0 = mod.depth * 0.52;
  const color = '#22d3ee';

  if (guide.kind === 'divider') {
    const x = compartmentBoundaryLocalX(mod, guide.boundaryIndex);
    const pts: [number, number, number][] = [
      [x, 0.02, z0],
      [x, H - 0.02, z0],
    ];
    return <Line points={pts} color={color} lineWidth={2} transparent opacity={0.92} />;
  }

  const comp = mod.compartments.find((c) => c.id === guide.compartmentId);
  if (!comp?.sections?.length) return null;
  const { yMin } = innerVerticalShelfBounds(mod);
  const y = boundaryFloorY(comp.sections, guide.boundaryIndex, yMin);
  const { centerX, halfInnerW } = compartmentInnerHalfWidth(mod, guide.compartmentId);
  const pts: [number, number, number][] = [
    [centerX - halfInnerW, y, z0],
    [centerX + halfInnerW, y, z0],
  ];
  return <Line points={pts} color={color} lineWidth={2} transparent opacity={0.92} />;
}

export const FurnitureMesh = memo(function FurnitureMesh({
  mod,
  selected,
  hoveredModule,
  hoveredPanelId,
  selectedPick,
  onSelectModule,
  onPick,
  onHoverPanel,
  onHoverModule,
  onNudgeDivider,
  onNudgeShelf,
  groupRef,
  suspendPosition,
  fixedAtOrigin = false,
}: FurnitureMeshProps) {
  const innerRef = useRef<THREE.Group>(null);
  const ref = groupRef ?? innerRef;
  const posX = mod.posX;
  const posZ = mod.posZ;

  const { camera, gl, controls } = useThree();
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const catalog = useAppStore(selectFurnitureCatalog);

  const dragRef = useRef<DragRef | null>(null);
  const [dragGuide, setDragGuide] = useState<DragGuideKind | null>(null);
  const prevCursor = useRef<string>('');

  const frontsDisplay = useAppStore((s) => s.frontsDisplay);

  const panels = useMemo(() => {
    const all = buildFurniturePanels(mod, catalog);
    // Las cajas de cajón están detrás del frente: solo se dibujan si el frente no las tapa.
    if (frontsDisplay === 'visible') return all.filter((p) => !isDrawerBoxRole(p.role));
    return frontsDisplay === 'hidden'
      ? all.filter((p) => p.role !== 'door' && p.role !== 'drawerFront')
      : all;
  }, [mod, catalog, frontsDisplay]);

  const setOrbitEnabled = useCallback(
    (enabled: boolean) => {
      const c = controls as OrbitLike | null | undefined;
      if (c && typeof c.enabled === 'boolean') c.enabled = enabled;
    },
    [controls],
  );

  const endDrag = useCallback(() => {
    const d = dragRef.current;
    if (d) {
      try {
        gl.domElement.releasePointerCapture(d.pointerId);
      } catch {
        /* ignore */
      }
    }
    dragRef.current = null;
    setDragGuide(null);
    setOrbitEnabled(true);
    gl.domElement.style.cursor = prevCursor.current || 'auto';
  }, [gl.domElement, setOrbitEnabled]);

  const processDividerMove = useCallback(
    (clientX: number, clientY: number) => {
      const d = dragRef.current;
      if (!d || d.kind !== 'divider' || !onNudgeDivider) return;

      setRayFromClient(clientX, clientY, gl, camera, raycaster);
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -d.planeY);
      if (!raycaster.ray.intersectPlane(plane, _hit)) return;

      const dx = _hit.x - d.lastWorldX;
      d.lastWorldX = _hit.x;
      const snapped = snapDeltaM(dx);
      if (Math.abs(snapped) < 1e-9) return;
      onNudgeDivider(d.boundaryIndex, snapped);
    },
    [camera, gl, onNudgeDivider, raycaster],
  );

  const processShelfMove = useCallback(
    (clientX: number, clientY: number) => {
      const d = dragRef.current;
      if (!d || d.kind !== 'shelf' || !onNudgeShelf) return;

      setRayFromClient(clientX, clientY, gl, camera, raycaster);
      const plane = new THREE.Plane(new THREE.Vector3(1, 0, 0), -d.planeX);
      if (!raycaster.ray.intersectPlane(plane, _hit)) return;

      const dy = _hit.y - d.lastWorldY;
      d.lastWorldY = _hit.y;
      const snapped = snapDeltaM(dy);
      if (Math.abs(snapped) < 1e-9) return;
      onNudgeShelf(d.compartmentId, d.boundaryIndex, snapped);
    },
    [camera, gl, onNudgeShelf, raycaster],
  );

  const attachWindowDrag = useCallback(
    (kind: 'divider' | 'shelf') => {
      const onMove = (ev: PointerEvent) => {
        if (kind === 'divider') processDividerMove(ev.clientX, ev.clientY);
        else processShelfMove(ev.clientX, ev.clientY);
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        endDrag();
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [endDrag, processDividerMove, processShelfMove],
  );

  const onDividerPointerDown = useCallback(
    (boundaryIndex: number) => (e: ThreeEvent<PointerEvent>) => {
      if (e.button !== 0 || !onNudgeDivider) return;
      e.stopPropagation();
      onSelectModule();
      onPick({ type: 'divider', boundaryIndex });

      prevCursor.current = gl.domElement.style.cursor;
      gl.domElement.style.cursor = 'col-resize';
      setOrbitEnabled(false);

      dragRef.current = {
        kind: 'divider',
        boundaryIndex,
        planeY: e.point.y,
        lastWorldX: e.point.x,
        pointerId: e.pointerId,
      };
      setDragGuide({ kind: 'divider', boundaryIndex });

      try {
        gl.domElement.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      attachWindowDrag('divider');
    },
    [
      attachWindowDrag,
      gl.domElement,
      onNudgeDivider,
      onPick,
      onSelectModule,
      setOrbitEnabled,
    ],
  );

  const onShelfPointerDown = useCallback(
    (compartmentId: string, boundaryIndex: number) => (e: ThreeEvent<PointerEvent>) => {
      if (e.button !== 0 || !onNudgeShelf) return;
      e.stopPropagation();
      onSelectModule();
      onPick({ type: 'shelf', compartmentId, boundaryIndex });

      prevCursor.current = gl.domElement.style.cursor;
      gl.domElement.style.cursor = 'row-resize';
      setOrbitEnabled(false);

      dragRef.current = {
        kind: 'shelf',
        compartmentId,
        boundaryIndex,
        planeX: e.point.x,
        lastWorldY: e.point.y,
        pointerId: e.pointerId,
      };
      setDragGuide({ kind: 'shelf', compartmentId, boundaryIndex });

      try {
        gl.domElement.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      attachWindowDrag('shelf');
    },
    [attachWindowDrag, gl.domElement, onNudgeShelf, onPick, onSelectModule, setOrbitEnabled],
  );

  useLayoutEffect(() => {
    const g = ref.current;
    if (!g || suspendPosition) return;
    if (fixedAtOrigin) {
      g.position.set(0, 0, 0);
      return;
    }
    g.position.set(posX, 0, posZ);
  }, [posX, posZ, suspendPosition, ref, fixedAtOrigin]);

  return (
    <group ref={ref}>
      <group
        onPointerOver={(e) => {
          e.stopPropagation();
          onHoverModule?.(true);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          onHoverModule?.(false);
        }}
      >
        {dragGuide ? <DragGuideLines mod={mod} guide={dragGuide} /> : null}

        {panels.map((p: PanelSpec) => {
          const ph = hoveredPanelId === p.id;
          const pickHl = pickHighlightForPanel(p, selectedPick);
          const baseColor = resolveBoardColorHex(mod, p, catalog);
          const em = emissiveProps(selected, ph, pickHl, hoveredModule, ph);
          const pick = panelToPick(p);
          const isHit = p.role === 'compartmentHit';
          const isDivider = p.role === 'divider';
          const isShelf = p.role === 'shelf';
          const isFront = p.role === 'door' || p.role === 'drawerFront';
          /** Frentes transparentes: no se pueden elegir, así se llega al interior. */
          const ghostFront = isFront && frontsDisplay === 'transparent';
          /** Piezas de la caja del cajón: más claras que el cuerpo y sin selección. */
          const isBox = isDrawerBoxRole(p.role);

          const sepMatch = /^separator-(\d+)$/.exec(p.id);
          const boundaryIndex = sepMatch ? Number(sepMatch[1]) - 1 : -1;
          const shelfMatch = /^shelf-b(\d+)-(.+)$/.exec(p.id);
          const shelfBoundary = shelfMatch ? Number(shelfMatch[1]) : -1;
          const shelfCompartmentId = shelfMatch ? shelfMatch[2] : '';

          const draggingDivider =
            dragGuide?.kind === 'divider' && dragGuide.boundaryIndex === boundaryIndex;
          const draggingShelf =
            dragGuide?.kind === 'shelf' &&
            Boolean(shelfMatch) &&
            dragGuide.boundaryIndex === shelfBoundary &&
            dragGuide.compartmentId === shelfCompartmentId;

          return (
            <mesh
              key={p.id}
              position={p.position}
              castShadow={!isHit && !ghostFront}
              receiveShadow={!isHit}
              userData={{ furnitureId: mod.id, panelId: p.id }}
              raycast={ghostFront || isBox ? () => null : undefined}
              onClick={(e: ThreeEvent<MouseEvent>) => {
                e.stopPropagation();
                onSelectModule();
                if (pick) onPick(pick);
              }}
              onPointerDown={
                isDivider && onNudgeDivider && boundaryIndex >= 0
                  ? onDividerPointerDown(boundaryIndex)
                  : isShelf && onNudgeShelf && shelfMatch
                    ? onShelfPointerDown(shelfCompartmentId, shelfBoundary)
                    : undefined
              }
              onPointerOver={(e) => {
                e.stopPropagation();
                onHoverPanel(p.id);
                if (dragRef.current) return;
                if (isDivider && onNudgeDivider) gl.domElement.style.cursor = 'col-resize';
                else if (isShelf && onNudgeShelf) gl.domElement.style.cursor = 'row-resize';
              }}
              onPointerOut={(e) => {
                e.stopPropagation();
                onHoverPanel(null);
                if (!dragRef.current) gl.domElement.style.cursor = 'auto';
              }}
            >
              <boxGeometry args={p.size} />
              {isHit ? (
                <meshBasicMaterial
                  transparent
                  opacity={selected ? 0.07 : 0}
                  depthWrite={false}
                  color="#14b8a6"
                />
              ) : (
                <meshStandardMaterial
                  key={ghostFront ? 'front-ghost' : 'solid'} // three no recompila al cambiar `transparent`: se recrea
                  color={isBox ? lightenHex(baseColor) : baseColor}
                  emissive={em.emissive}
                  emissiveIntensity={
                    em.emissiveIntensity + (draggingDivider || draggingShelf ? 0.12 : 0)
                  }
                  metalness={0.08}
                  roughness={0.72}
                  transparent={ghostFront}
                  opacity={ghostFront ? 0.25 : 1}
                  depthWrite={!ghostFront}
                />
              )}
              {selected &&
              (pickHl || draggingDivider || draggingShelf) &&
              (isHit || isDivider || isShelf || isFront) ? (
                <Edges color={draggingDivider || draggingShelf ? '#f472b6' : '#5eead4'} />
              ) : null}
            </mesh>
          );
        })}
        {selected && selectedPick?.type === 'module' ? (
          <mesh position={[0, mod.height / 2, 0]}>
            <boxGeometry args={[mod.width + 0.006, mod.height + 0.006, mod.depth + 0.006]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            <Edges color="#14b8a6" />
          </mesh>
        ) : null}
      </group>
    </group>
  );
});
