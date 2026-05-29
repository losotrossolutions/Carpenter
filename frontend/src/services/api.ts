import { httpClient } from './client';
import type { Material, ModuleItem, Project, Quote, Room } from './types';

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

// ——— Quotes ———

/**
 * Calcula y persiste el presupuesto del proyecto (suma de módulos en backend).
 */
export async function getQuote(projectId: string): Promise<Quote> {
  const { data } = await httpClient.post<Quote>(`/quotes/project/${projectId}/calculate`);
  return data;
}

/** @deprecated Usar {@link getQuote} */
export const calculateQuote = getQuote;
