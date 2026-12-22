import { httpClient } from './client';
import type { CutPiece } from '@core/cutList';
import type {
  EdgeBanding,
  Furniture,
  Hardware,
  Material,
  ModuleItem,
  Project,
  ProjectCutLayout,
  ProjectCutList,
  QuoteWithLines,
  Room,
} from './types';

/**
 * Capa de acceso al API REST (NestJS). Todas las llamadas pasan por {@link httpClient}.
 */

// ——— Projects ———

export async function createProject(name: string): Promise<Project> {
  const { data } = await httpClient.post<Project>('/projects', { name });
  return data;
}

export async function getProject(id: string): Promise<Project> {
  const { data } = await httpClient.get<Project>(`/projects/${id}`);
  return data;
}

/** Cambia la sierra y el refilado (m) del plan de corte del proyecto. */
export async function updateProject(
  id: string,
  patch: Partial<{ sawKerfM: number; boardTrimM: number }>,
): Promise<Project> {
  const { data } = await httpClient.patch<Project>(`/projects/${id}`, patch);
  return data;
}

// ——— Rooms ———

export async function listRooms(): Promise<Room[]> {
  const { data } = await httpClient.get<Room[]>('/rooms');
  return data;
}

export async function createRoom(payload: {
  projectId: string;
  width: number;
  height: number;
  depth: number;
}): Promise<Room> {
  const { data } = await httpClient.post<Room>('/rooms', payload);
  return data;
}

export async function updateRoom(
  id: string,
  payload: Partial<{ projectId: string; width: number; height: number; depth: number }>,
): Promise<Room> {
  const { data } = await httpClient.patch<Room>(`/rooms/${id}`, payload);
  return data;
}

// ——— Modules ———

export async function listModules(): Promise<ModuleItem[]> {
  const { data } = await httpClient.get<ModuleItem[]>('/modules');
  return data;
}

/** Añade un módulo a una habitación (precio derivado en backend). */
export async function addModule(payload: {
  roomId: string;
  type: string;
  width: number;
  height: number;
  depth: number;
  materialId: string;
  posX?: number;
  posZ?: number;
}): Promise<ModuleItem> {
  const { data } = await httpClient.post<ModuleItem>('/modules', payload);
  return data;
}

export async function patchModule(
  id: string,
  payload: Partial<{
    roomId: string;
    type: string;
    width: number;
    height: number;
    depth: number;
    materialId: string;
    posX: number;
    posZ: number;
  }>,
): Promise<ModuleItem> {
  const { data } = await httpClient.patch<ModuleItem>(`/modules/${id}`, payload);
  return data;
}

/** @deprecated Usar {@link addModule} */
export const createModule = addModule;

export async function deleteModule(id: string): Promise<void> {
  await httpClient.delete(`/modules/${id}`);
}

// ——— Materials ———

export async function listMaterials(): Promise<Material[]> {
  const { data } = await httpClient.get<Material[]>('/materials');
  return data;
}

// ——— Tapacantos ———

export async function listHardware(): Promise<Hardware[]> {
  const { data } = await httpClient.get<Hardware[]>('/hardware');
  return data;
}

export async function listEdgeBandings(): Promise<EdgeBanding[]> {
  const { data } = await httpClient.get<EdgeBanding[]>('/edge-bandings');
  return data;
}

// ——— Furniture ———

export type FurnitureCreatePayload = Omit<Furniture, 'name' | 'createdAt' | 'updatedAt'> & {
  name?: string;
};

export type FurniturePatchPayload = Partial<Omit<FurnitureCreatePayload, 'id' | 'projectId'>>;

export async function listFurniture(projectId: string): Promise<Furniture[]> {
  const { data } = await httpClient.get<Furniture[]>('/furniture', { params: { projectId } });
  return data;
}

export async function createFurniture(payload: FurnitureCreatePayload): Promise<Furniture> {
  const { data } = await httpClient.post<Furniture>('/furniture', payload);
  return data;
}

export async function patchFurniture(
  id: string,
  payload: FurniturePatchPayload,
): Promise<Furniture> {
  const { data } = await httpClient.patch<Furniture>(`/furniture/${id}`, payload);
  return data;
}

export async function deleteFurniture(id: string): Promise<void> {
  await httpClient.delete(`/furniture/${id}`);
}

// ——— Quotes ———

/**
 * Calcula y persiste el presupuesto del proyecto: suma de los muebles por pieza
 * (área de una cara × precio/m²), con las líneas del detalle.
 */
export async function getQuote(projectId: string): Promise<QuoteWithLines> {
  const { data } = await httpClient.post<QuoteWithLines>(
    `/quotes/project/${projectId}/calculate`,
  );
  return data;
}

/** Despiece del mueble guardado (las mismas piezas que usa el optimizador de tablero). */
export async function getFurnitureCutList(id: string): Promise<CutPiece[]> {
  const { data } = await httpClient.get<CutPiece[]>(`/furniture/${id}/cut-list`);
  return data;
}

/** Despiece agrupado de todos los muebles guardados del proyecto, con sus totales. */
export async function getProjectCutList(projectId: string): Promise<ProjectCutList> {
  const { data } = await httpClient.get<ProjectCutList>('/furniture/cut-list', {
    params: { projectId },
  });
  return data;
}

/** Plan de corte multi-placa de los muebles guardados del proyecto. */
export async function getProjectCutLayout(projectId: string): Promise<ProjectCutLayout> {
  const { data } = await httpClient.get<ProjectCutLayout>('/furniture/cut-layout', {
    params: { projectId },
  });
  return data;
}

/** @deprecated Usar {@link getQuote} */
export const calculateQuote = getQuote;
