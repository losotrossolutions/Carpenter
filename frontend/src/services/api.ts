import { fileNameFromDisposition } from '@/lib/fileDownload';
import { httpClient } from './client';
import { ApiError } from './errors';
import type { CutPiece } from '@core/cutList';
import type {
  BusinessProfile,
  CatalogEntity,
  CatalogTargets,
  ClientQuotePreview,
  EdgeBanding,
  EdgeBandingInput,
  Furniture,
  HardwareInput,
  IssuedQuote,
  IssuedQuoteSummary,
  QuoteSettings,
  Hardware,
  Material,
  MaterialInput,
  ModuleItem,
  Offcut,
  OffcutInput,
  PriceAdjustment,
  PriceAdjustmentChange,
  PriceAdjustmentSummary,
  PriceChange,
  Project,
  ProjectCutLayout,
  ProjectCutList,
  ProjectLabels,
  PurchaseOrderDocument,
  QuoteWithLines,
  RemnantToSave,
  Room,
  StockConsumptionResult,
  StockUndoResult,
  Supplier,
  SupplierInput,
  UndoResult,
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

/** Parche del proyecto: plan de corte, datos del cliente y ajustes del presupuesto. */
export type ProjectPatch = Partial<{
  name: string;
  sawKerfM: number;
  boardTrimM: number;
  clientName: string | null;
  clientPhone: string | null;
  clientEmail: string | null;
  clientAddress: string | null;
  /** Se reemplaza entero. */
  quoteSettings: QuoteSettings;
  /** 409 si cambia con un descuento de stock hecho. */
  useStock: boolean;
}>;

/** Cambia el proyecto (sierra y refilado, datos del cliente y ajustes del presupuesto). */
export async function updateProject(id: string, patch: ProjectPatch): Promise<Project> {
  const { data } = await httpClient.patch<Project>(`/projects/${id}`, patch);
  return data;
}

// ——— Perfil del taller ———

export async function getBusinessProfile(): Promise<BusinessProfile> {
  const { data } = await httpClient.get<BusinessProfile>('/business-profile');
  return data;
}

export type BusinessProfilePatch = Partial<
  Omit<BusinessProfile, 'id' | 'laborRatePerHour' | 'marginPct' | 'vatRate'> & {
    laborRatePerHour: number;
    marginPct: number;
    vatRate: number;
  }
>;

export async function updateBusinessProfile(patch: BusinessProfilePatch): Promise<BusinessProfile> {
  const { data } = await httpClient.patch<BusinessProfile>('/business-profile', patch);
  return data;
}

// ——— Presupuesto para el cliente ———

/** Documento y desglose interno calculados por el servidor con los datos guardados. */
export async function getClientQuotePreview(projectId: string): Promise<ClientQuotePreview> {
  const { data } = await httpClient.get<ClientQuotePreview>(
    `/projects/${projectId}/client-quote`,
  );
  return data;
}

/** Emite el presupuesto: congela el documento con un número correlativo. */
export async function issueClientQuote(projectId: string): Promise<IssuedQuote> {
  const { data } = await httpClient.post<IssuedQuote>(
    `/projects/${projectId}/client-quote/issue`,
  );
  return data;
}

export async function listIssuedQuotes(projectId: string): Promise<IssuedQuoteSummary[]> {
  const { data } = await httpClient.get<IssuedQuoteSummary[]>('/issued-quotes', {
    params: { projectId },
  });
  return data;
}

export async function getIssuedQuote(id: string): Promise<IssuedQuote> {
  const { data } = await httpClient.get<IssuedQuote>(`/issued-quotes/${id}`);
  return data;
}

/** Anula un emitido (no se borran). */
export async function voidIssuedQuote(id: string): Promise<IssuedQuote> {
  const { data } = await httpClient.post<IssuedQuote>(`/issued-quotes/${id}/void`);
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

export async function createMaterial(input: MaterialInput): Promise<Material> {
  const { data } = await httpClient.post<Material>('/materials', input);
  return data;
}

export async function updateMaterial(
  id: string,
  patch: Partial<MaterialInput>,
): Promise<Material> {
  const { data } = await httpClient.patch<Material>(`/materials/${id}`, patch);
  return data;
}

/** 409 con {@link InUseConflict} si algún mueble lo usa. */
export async function deleteMaterial(id: string): Promise<void> {
  await httpClient.delete(`/materials/${id}`);
}

// ——— Herrajes ———

export async function listHardware(): Promise<Hardware[]> {
  const { data } = await httpClient.get<Hardware[]>('/hardware');
  return data;
}

export async function createHardware(input: HardwareInput): Promise<Hardware> {
  const { data } = await httpClient.post<Hardware>('/hardware', input);
  return data;
}

export async function updateHardware(
  id: string,
  patch: Partial<HardwareInput>,
): Promise<Hardware> {
  const { data } = await httpClient.patch<Hardware>(`/hardware/${id}`, patch);
  return data;
}

/** 409 con {@link InUseConflict} si algún mueble lo usa. */
export async function deleteHardware(id: string): Promise<void> {
  await httpClient.delete(`/hardware/${id}`);
}

// ——— Tapacantos ———

export async function listEdgeBandings(): Promise<EdgeBanding[]> {
  const { data } = await httpClient.get<EdgeBanding[]>('/edge-bandings');
  return data;
}

export async function createEdgeBanding(input: EdgeBandingInput): Promise<EdgeBanding> {
  const { data } = await httpClient.post<EdgeBanding>('/edge-bandings', input);
  return data;
}

export async function updateEdgeBanding(
  id: string,
  patch: Partial<EdgeBandingInput>,
): Promise<EdgeBanding> {
  const { data } = await httpClient.patch<EdgeBanding>(`/edge-bandings/${id}`, patch);
  return data;
}

/** 409 con {@link InUseConflict} si algún mueble lo usa. */
export async function deleteEdgeBanding(id: string): Promise<void> {
  await httpClient.delete(`/edge-bandings/${id}`);
}

// ——— Stock: retazos y descuento ———

export async function listOffcuts(): Promise<Offcut[]> {
  const { data } = await httpClient.get<Offcut[]>('/offcuts');
  return data;
}

export async function createOffcut(input: OffcutInput): Promise<Offcut> {
  const { data } = await httpClient.post<Offcut>('/offcuts', input);
  return data;
}

export async function updateOffcut(id: string, patch: Partial<OffcutInput>): Promise<Offcut> {
  const { data } = await httpClient.patch<Offcut>(`/offcuts/${id}`, patch);
  return data;
}

export async function deleteOffcut(id: string): Promise<void> {
  await httpClient.delete(`/offcuts/${id}`);
}

/** Descuenta lo que usa el plan y guarda como retazos los sobrantes elegidos. */
export async function consumeProjectStock(
  projectId: string,
  remnants: readonly RemnantToSave[],
): Promise<StockConsumptionResult> {
  const { data } = await httpClient.post<StockConsumptionResult>(
    `/projects/${projectId}/stock-consumption`,
    // El API rechaza campos de más (p. ej. los de `RemnantChoice`).
    {
      remnants: remnants.map(({ materialId, lengthM, widthM }) => ({
        materialId,
        lengthM,
        widthM,
      })),
    },
  );
  return data;
}

/** Devuelve al stock lo descontado; lo que ya no se puede va en `skipped`. */
export async function undoProjectStockConsumption(projectId: string): Promise<StockUndoResult> {
  const { data } = await httpClient.delete<StockUndoResult>(
    `/projects/${projectId}/stock-consumption`,
  );
  return data;
}

// ——— Proveedores ———

export async function listSuppliers(): Promise<Supplier[]> {
  const { data } = await httpClient.get<Supplier[]>('/suppliers');
  return data;
}

export async function createSupplier(input: SupplierInput): Promise<Supplier> {
  const { data } = await httpClient.post<Supplier>('/suppliers', input);
  return data;
}

export async function updateSupplier(
  id: string,
  patch: Partial<SupplierInput>,
): Promise<Supplier> {
  const { data } = await httpClient.patch<Supplier>(`/suppliers/${id}`, patch);
  return data;
}

/** Sus artículos quedan sin proveedor. */
export async function deleteSupplier(id: string): Promise<void> {
  await httpClient.delete(`/suppliers/${id}`);
}

// ——— Ajustes masivos e historial de precios ———

export type PriceAdjustmentRequest = {
  percent: number;
  roundTo: number;
  targets: CatalogTargets;
};

/** Vista previa del ajuste: mismos cambios que el real, sin guardar nada. */
export async function previewPriceAdjustment(
  request: PriceAdjustmentRequest,
): Promise<PriceAdjustmentChange[]> {
  const { data } = await httpClient.post<{ changes: PriceAdjustmentChange[] }>(
    '/catalog/price-adjustments',
    { ...request, dryRun: true },
  );
  return data.changes;
}

export async function createPriceAdjustment(
  request: PriceAdjustmentRequest,
): Promise<{ adjustment: PriceAdjustment; changes: PriceAdjustmentChange[] }> {
  const { data } = await httpClient.post<{
    adjustment: PriceAdjustment;
    changes: PriceAdjustmentChange[];
  }>('/catalog/price-adjustments', request);
  return data;
}

/** Los últimos 50 ajustes, del más nuevo al más viejo. */
export async function listPriceAdjustments(): Promise<PriceAdjustmentSummary[]> {
  const { data } = await httpClient.get<PriceAdjustmentSummary[]>('/catalog/price-adjustments');
  return data;
}

export async function undoPriceAdjustment(id: string): Promise<UndoResult> {
  const { data } = await httpClient.post<UndoResult>(`/catalog/price-adjustments/${id}/undo`);
  return data;
}

/** Historial de un ítem, del más nuevo al más viejo. */
export async function listPriceChanges(
  entity: CatalogEntity,
  entityId: string,
): Promise<PriceChange[]> {
  const { data } = await httpClient.get<PriceChange[]>('/catalog/price-changes', {
    params: { entity, entityId },
  });
  return data;
}

/** El último cambio de cada ítem que tenga historial. */
export async function listLatestPriceChanges(): Promise<PriceChange[]> {
  const { data } = await httpClient.get<PriceChange[]>('/catalog/price-changes/latest');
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
 * (área de una cara × precio/m²), con las líneas del detalle. Es un
 * `POST /quotes/project/:id/calculate`: lo usan `loadWorkspace` y cada recálculo, así el total
 * nunca queda con precios viejos.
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

/** Pedido de materiales de los muebles guardados, agrupado por proveedor. */
export async function getProjectPurchaseOrder(projectId: string): Promise<PurchaseOrderDocument> {
  const { data } = await httpClient.get<PurchaseOrderDocument>('/furniture/purchase-order', {
    params: { projectId },
  });
  return data;
}

/** Una etiqueta por pieza de los muebles guardados, numerada como el plan de corte. */
export async function getProjectLabels(projectId: string): Promise<ProjectLabels> {
  const { data } = await httpClient.get<ProjectLabels>('/furniture/labels', {
    params: { projectId },
  });
  return data;
}

/**
 * ZIP con los DXF de los muebles guardados del proyecto. El nombre sale del header
 * `Content-Disposition`. 400 sin muebles.
 */
export async function exportProjectCnc(
  projectId: string,
): Promise<{ blob: Blob; fileName: string }> {
  try {
    const { data, headers } = await httpClient.get<Blob>('/furniture/cnc-export', {
      params: { projectId },
      responseType: 'blob',
    });
    return {
      blob: data,
      fileName: fileNameFromDisposition(headers['content-disposition'], 'proyecto-cnc.zip'),
    };
  } catch (e) {
    throw await withBlobMessage(e);
  }
}

/** Con `responseType: 'blob'` el cuerpo del error también es un Blob: se lee su mensaje. */
async function withBlobMessage(e: unknown): Promise<unknown> {
  if (!(e instanceof ApiError) || !(e.data instanceof Blob)) return e;
  try {
    const body = JSON.parse(await e.data.text()) as { message?: string | string[] };
    const message = Array.isArray(body.message) ? body.message.join(', ') : body.message;
    if (!message) return e;
    return new ApiError(message, e.status, { cause: e, data: body });
  } catch {
    return e;
  }
}

/** @deprecated Usar {@link getQuote} */
export const calculateQuote = getQuote;
