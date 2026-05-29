import { memo } from 'react';
import { FurnitureScene } from '@/components/FurnitureScene';

/**
 * Vista 3D del taller de muebles: cuerpos paramétricos por tableros (sin caja de habitación).
 */
export const RoomSceneView = memo(function RoomSceneView() {
  return <FurnitureScene />;
});
