import { memo } from 'react';
import { Canvas, type ThreeEvent } from '@react-three/fiber';
import { Edges, Grid, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { ModuleItem } from '@/services/types';
import { clampModuleOnFloor, colorForMaterialId, moduleCenterY } from '@/lib/roomGeometry';

export type RoomEditor3DProps = {
  roomWidth: number;
  roomHeight: number;
  roomDepth: number;
  modules: ModuleItem[];
  selectedModuleId: string | null;
  onSelectModule: (id: string | null) => void;
  placementPickActive: boolean;
  onFloorPick: (posX: number, posZ: number) => void;
};

function RoomShell({
  width,
  height,
  depth,
}: {
  width: number;
  height: number;
  depth: number;
}) {
  return (
    <mesh>
      <boxGeometry args={[width, height, depth]} />
      <meshStandardMaterial color="#e7e2d8" transparent opacity={0.22} depthWrite={false} />
      <Edges color="#78716c" />
    </mesh>
  );
}

function ModuleBox({
  mod,
  roomHeight,
  selected,
  onSelect,
}: {
  mod: ModuleItem;
  roomHeight: number;
  selected: boolean;
  onSelect: () => void;
}) {
  const posX = mod.posX ?? 0;
  const posZ = mod.posZ ?? 0;
  const y = moduleCenterY(roomHeight, mod.height);
  const color = colorForMaterialId(mod.materialId);
  const emissive = selected ? '#44403c' : '#000000';

  return (
    <mesh
      position={[posX, y, posZ]}
      castShadow
      receiveShadow
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      <boxGeometry args={[mod.width, mod.height, mod.depth]} />
      <meshStandardMaterial
        color={color}
        emissive={emissive}
        emissiveIntensity={selected ? 0.35 : 0}
        metalness={0.12}
        roughness={0.65}
      />
      {selected ? <Edges color="#0d9488" /> : null}
    </mesh>
  );
}

function FloorPicker({
  roomWidth,
  roomHeight,
  roomDepth,
  active,
  onPick,
}: {
  roomWidth: number;
  roomHeight: number;
  roomDepth: number;
  active: boolean;
  onPick: (x: number, z: number) => void;
}) {
  const y = -roomHeight / 2 + 0.03;

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (!active) return;
    const p = e.point;
    const { posX, posZ } = clampModuleOnFloor(p.x, p.z, roomWidth, roomDepth, 0.2, 0.2);
    onPick(posX, posZ);
  };

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]} onClick={handleClick}>
      <planeGeometry args={[roomWidth * 2, roomDepth * 2]} />
      <meshBasicMaterial transparent opacity={0} side={THREE.DoubleSide} depthWrite={false} />
    </mesh>
  );
}

function SceneContent(props: RoomEditor3DProps) {
  const {
    roomWidth,
    roomHeight,
    roomDepth,
    modules,
    selectedModuleId,
    onSelectModule,
    placementPickActive,
    onFloorPick,
  } = props;

  const floorY = -roomHeight / 2 + 0.01;

  return (
    <>
      <color attach="background" args={['#141211']} />
      <ambientLight intensity={0.55} />
      <directionalLight
        castShadow
        intensity={0.85}
        position={[roomWidth * 2, roomHeight * 3, roomDepth * 1.5]}
      />

      <group>
        <RoomShell width={roomWidth} height={roomHeight} depth={roomDepth} />
        {modules.map((mod) => (
          <ModuleBox
            key={mod.id}
            mod={mod}
            roomHeight={roomHeight}
            selected={mod.id === selectedModuleId}
            onSelect={() => onSelectModule(mod.id)}
          />
        ))}
        <FloorPicker
          roomWidth={roomWidth}
          roomHeight={roomHeight}
          roomDepth={roomDepth}
          active={placementPickActive}
          onPick={onFloorPick}
        />
      </group>

      <Grid
        position={[0, floorY, 0]}
        infiniteGrid
        cellSize={0.25}
        cellThickness={0.5}
        sectionSize={1}
        sectionThickness={1}
        fadeDistance={30}
        fadeStrength={1}
        cellColor="#4a4543"
        sectionColor="#5c5654"
      />

      <OrbitControls makeDefault minDistance={0.5} maxDistance={120} />
    </>
  );
}

function RoomEditor3DView(props: RoomEditor3DProps) {
  const { roomWidth, roomHeight, roomDepth } = props;
  const max = Math.max(roomWidth, roomHeight, roomDepth, 1);
  const camPos: [number, number, number] = [max * 1.25, max * 0.95, max * 1.45];

  return (
    <div className="relative flex min-h-[300px] w-full flex-col rounded-xl border border-surface-border bg-[#0c0b0a]">
      <Canvas
        shadows
        className="!h-[min(420px,50vh)] w-full min-h-[280px] rounded-xl"
        gl={{ antialias: true, alpha: false }}
        camera={{ position: camPos, fov: 48, near: 0.1, far: 500 }}
        onPointerMissed={() => {
          if (!props.placementPickActive) props.onSelectModule(null);
        }}
      >
        <SceneContent {...props} />
      </Canvas>
      {props.placementPickActive ? (
        <p className="pointer-events-none absolute bottom-3 left-3 right-3 rounded-md bg-black/55 px-2 py-1 text-center text-xs text-white">
          Clic en el suelo para fijar posición del próximo módulo (X / Z).
        </p>
      ) : null}
    </div>
  );
}

export const RoomEditor3D = memo(RoomEditor3DView);
