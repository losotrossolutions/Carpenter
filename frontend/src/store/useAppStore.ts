import { create } from 'zustand';
import { snapToGrid } from '@/lib/gridSnap';
import { clampFurnitureOnFloor } from '@core/geometry';
import { clampModuleOnFloor } from '@/lib/roomGeometry';
import type {
  BusinessProfile,
  EdgeBanding,
  EdgeBandingInput,
  Hardware,
  HardwareInput,
  Supplier,
  SupplierInput,
  Material,
  MaterialInput,
  ModuleItem,
  Offcut,
  OffcutInput,
  PriceAdjustmentChange,
  Project,
  QuoteWithLines,
  RemnantToSave,
  Room,
  StockConsumptionResult,
  StockUndoResult,
  UndoResult,
} from '@/services/types';
import * as api from '@/services/api';
import { NO_MATERIALS_MESSAGE, selectFurnitureCatalog } from '@/lib/boardCatalog';
import { errMessage } from '@/lib/errMessage';
import { ApiError } from '@/services/errors';
import type { FurnitureBuilderType, FurnitureModule } from '@core/types';
import { defaultFrontsForTemplate, getFurnitureTemplate } from '@core/templates';
import { shelvesInsideFrontZone } from '@core/fronts';
import type { CutLayoutSettings } from '@core/cutLayout';
import {
  addCompartment as addCompartmentStruct,
  addShelfAtFloorY,
  addShelfMidInSection,
  defaultShelfSplitFloorY,
  makeEqualCompartments,
  normalizeFurnitureModule,
  nudgeDivider,
  nudgeSectionBoundary,
  removeCompartment as removeCompartmentStruct,
  removeShelfAtBoundary,
  setBoundaryFloorY,
  setCompartmentWidth,
  setSectionHeight,
  innerVerticalShelfBounds,
  compartmentInnerClearM,
} from '@core/structure';
import { defaultMaterialConfig } from '@core/materials';
import {
  furnitureToModule,
  moduleToCreatePayload,
  moduleToPatchPayload,
} from '@/lib/furniturePersistence';
import { createFurnitureSaveQueue, type FurnitureSaveState } from '@/lib/furnitureSaveQueue';
import { createDebouncedSave, type DebouncedSaveState } from '@/lib/debouncedSave';

export type { FurnitureModule, FurnitureBuilderType } from '@core/types';

/** Selección de sub-elemento en el mueble (vano, sección, junta de balda, tabique). */
export type FurniturePick =
  | { type: 'module' }
  | { type: 'compartment'; compartmentId: string }
  | { type: 'section'; compartmentId: string; sectionIndex: number }
  /** Junta horizontal entre secciones (balda). */
  | { type: 'shelf'; compartmentId: string; boundaryIndex: number }
  | { type: 'divider'; boundaryIndex: number }
  /** Pieza del cuerpo (lateral, base o tapa), elegible en la vista 2D. */
  | {
      type: 'panel';
      panelId: 'panel-left' | 'panel-right' | 'panel-bottom' | 'panel-top';
    }
  /** Puerta o frente de cajón (`front-{cid}-z{n}[-l|-r]`). */
  | { type: 'front'; panelId: string };

export type LoadingKey =
  | 'workspace'
  | 'creatingProject'
  | 'creatingRoom'
  | 'addingModule'
  | 'removingModule'
  | 'creatingFurniture'
  | 'removingFurniture'
  | 'updatingModule'
  | 'quote'
  | 'businessProfile'
  | 'selectingRoom'
  | 'catalog'
  | 'suppliers'
  | 'offcuts';

export type LoadingState = Record<LoadingKey, boolean>;

const initialLoading = (): LoadingState => ({
  workspace: false,
  creatingProject: false,
  creatingRoom: false,
  addingModule: false,
  removingModule: false,
  creatingFurniture: false,
  removingFurniture: false,
  updatingModule: false,
  quote: false,
  businessProfile: false,
  selectingRoom: false,
  catalog: false,
  suppliers: false,
  offcuts: false,
});

/** Operaciones en curso por clave: el flag es true mientras haya alguna. */
const pendingOps: Partial<Record<LoadingKey, number>> = {};

function trackLoading(key: LoadingKey, delta: 1 | -1): void {
  pendingOps[key] = Math.max(0, (pendingOps[key] ?? 0) + delta);
  const active = (pendingOps[key] ?? 0) > 0;
  useAppStore.setState((s) => ({ loading: { ...s.loading, [key]: active } }));
}

export type PlacementDraft = { posX: number; posZ: number };

/** Actualización parcial de un mueble paramétrico. */
export type FurnitureModuleUpdate = Partial<
  Pick<
    FurnitureModule,
    | 'width'
    | 'height'
    | 'depth'
    | 'thickness'
    | 'compartments'
    | 'construction'
    | 'posX'
    | 'posZ'
    | 'materialConfig'
    | 'edgeConfig'
    | 'fronts'
    | 'hardwareConfig'
  >
>;

/** Cómo se dibujan los frentes (puertas y cajones) en el viewport 3D. */
export type FrontsDisplay = 'visible' | 'transparent' | 'hidden';

export type WorkspaceMode = 'furniture' | 'scene';

/** Unidad de visualización en parametría de mueble y cotas 3D (el modelo sigue en metros). */
export type DimensionDisplayUnit = 'm' | 'mm';

/** Cámara del viewport 3D del editor de mueble (persistente; no se resetea al editar). */
export type FurnitureViewport3dState = {
  position: [number, number, number];
  target: [number, number, number];
};

/** Vista del editor de mueble en pantalla completa (una a la vez). */
export type FullscreenEditorView = '2D' | '3D' | 'BOARD';

/** Borrador de dimensiones de habitación (formulario) → vista 3D en vivo sin persistir aún. */
export type RoomDimensionPreview = {
  roomId: string;
  width: number;
  height: number;
  depth: number;
};

type AppState = {
  project: Project | null;
  rooms: Room[];
  activeRoomId: string | null;
  modules: ModuleItem[];
  materials: Material[];
  edgeBandings: EdgeBanding[];
  /** Catálogo de herrajes (bisagras, correderas, manijas). */
  hardware: Hardware[];
  /** Proveedores del catálogo. */
  suppliers: Supplier[];
  /** Retazos del stock, de todos los tableros. */
  offcuts: Offcut[];
  quote: QuoteWithLines | null;
  /**
   * Si el presupuesto guardado refleja los muebles en pantalla: 'pending' mientras haya cambios
   * sin guardar o sin recalcular, 'error' si falló el recálculo.
   */
  quoteStatus: 'fresh' | 'pending' | 'error';
  /** Posición sugerida para el siguiente alta (clic en suelo 3D). */
  pendingPlacement: PlacementDraft | null;
  /** Dimensiones en edición (RoomEditor) para sincronizar la caja 3D en tiempo real. */
  roomDimensionPreview: RoomDimensionPreview | null;
  loadState: 'idle' | 'loading' | 'error';
  loading: LoadingState;
  error: string | null;

  /** Muebles paramétricos del proyecto abierto (persistidos vía API). */
  furnitureModules: FurnitureModule[];
  /** Selección en la escena del taller (muebles). */
  sceneSelectedModuleId: string | null;
  /** Modo principal: editor de mueble aislado vs escena en habitación. */
  workspaceMode: WorkspaceMode;
  setWorkspaceMode: (mode: WorkspaceMode) => void;
  dimensionDisplayUnit: DimensionDisplayUnit;
  setDimensionDisplayUnit: (u: DimensionDisplayUnit) => void;

  /** Vista 3D del editor de mueble: posición y objetivo de órbita (persisten entre re-renders). */
  furnitureViewport3d: FurnitureViewport3dState | null;
  setFurnitureViewport3d: (state: FurnitureViewport3dState) => void;
  /** Se incrementa al pulsar «Encuadrar» para disparar un encuadre explícito (solo entonces). */
  furnitureViewportFocusGeneration: number;
  requestFurnitureViewportFocus: () => void;
  /** Chrome: tras salir del fullscreen 3D, forzar resize del canvas (sincrónico con fullscreenchange). */
  furnitureViewportCanvasRelayoutGen: number;
  requestFurnitureViewportCanvasRelayout: () => void;

  fullscreenView: FullscreenEditorView | null;
  setFullscreenView: (view: FullscreenEditorView | null) => void;
  exitFullscreen: () => void | Promise<void>;
  /** Dispara ajuste a vista en 2D (zoom/pan por defecto) sin remontar el componente. */
  furniture2DFitGeneration: number;
  requestFurniture2DFitToView: () => void;

  /** Sub-selección (vano / balda / tabique) para el mueble activo. */
  furniturePick: { moduleId: string | null; pick: FurniturePick | null };
  setFurniturePick: (pick: FurniturePick | null) => void;
  nudgeDividerBoundary: (moduleId: string, boundaryIndex: number, deltaWidthM: number) => void;
  updateCompartmentWidth: (moduleId: string, compartmentId: string, widthM: number) => void;
  addCompartmentToModule: (moduleId: string) => void;
  removeCompartmentFromModule: (moduleId: string, compartmentId: string) => void;
  addShelfToModule: (moduleId: string, compartmentId: string, heightM?: number) => void;
  /** Cota Y de la junta (suelo del mueble, m). */
  updateShelfHeightInModule: (
    moduleId: string,
    compartmentId: string,
    boundaryIndex: number,
    yFloorM: number,
  ) => void;
  removeShelfFromModule: (moduleId: string, compartmentId: string, boundaryIndex: number) => void;
  /** Quita las baldas que caen dentro de una zona de frente (de la más alta a la más baja). */
  removeShelvesInFrontZone: (moduleId: string, compartmentId: string, zoneIndex: number) => void;
  /** Cómo se ven los frentes en el viewport 3D. */
  frontsDisplay: FrontsDisplay;
  setFrontsDisplay: (mode: FrontsDisplay) => void;
  /** Inserta balda a mitad del tramo vertical indicado. */
  addShelfMidInSectionInModule: (
    moduleId: string,
    compartmentId: string,
    sectionIndex: number,
  ) => void;
  /** Elimina lo seleccionado (vano, tabique, balda o fusiona tramo). No aplica si la selección es solo el módulo. */
  deleteFurniturePickTarget: (moduleId: string) => void;
  nudgeSectionBoundaryInModule: (
    moduleId: string,
    compartmentId: string,
    boundaryIndex: number,
    deltaHeightM: number,
  ) => void;
  setSectionHeightInModule: (
    moduleId: string,
    compartmentId: string,
    sectionIndex: number,
    heightM: number,
  ) => void;

  setPendingPlacement: (value: PlacementDraft | null) => void;
  setRoomDimensionPreview: (value: RoomDimensionPreview | null) => void;
  setSceneSelectedModuleId: (id: string | null) => void;
  /** Seleccionar mueble en escena. */
  selectModule: (id: string | null) => void;
  /** Quitar mueble activo y sub-selección (p. ej. cerrar proyecto). */
  clearSelection: () => void;
  /** Solo quita vano/sección/balda/tabique; el mueble sigue seleccionado en el editor. */
  resetFurnitureSubPick: () => void;
  addFurnitureModule: (type: FurnitureBuilderType) => void;
  updateFurnitureModule: (moduleId: string, partial: FurnitureModuleUpdate) => void;
  removeFurnitureModule: (moduleId: string) => void;
  /** Estado del guardado automático del mueble. */
  furnitureSave: FurnitureSaveState;
  flushFurnitureSaves: () => Promise<void>;
  retryFurnitureSave: () => Promise<void>;
  /** Perfil del taller (null hasta cargarlo). */
  businessProfile: BusinessProfile | null;
  /** Estado del guardado automático del perfil del taller. */
  businessProfileSave: DebouncedSaveState;
  /** Estado del guardado automático de los datos del cliente y los ajustes del presupuesto. */
  projectSave: DebouncedSaveState;
  /** Minutos de mano de obra fijados a mano por id de mueble (null = la estimación). */
  furnitureLaborOverrides: Record<string, number | null>;
  /** Fija (o con null borra) los minutos de mano de obra del mueble; se guarda con el mueble. */
  setFurnitureLaborOverride: (moduleId: string, minutes: number | null) => void;
  loadBusinessProfile: () => Promise<void>;
  /** Cambio optimista del perfil del taller, guardado con debounce. */
  updateBusinessProfile: (patch: api.BusinessProfilePatch) => void;
  /** Cambio optimista de los datos del cliente o de quoteSettings (se reemplaza entero). */
  updateProjectQuote: (patch: api.ProjectPatch) => void;
  /** Envía ya los guardados del proyecto, del taller y de los muebles, y espera. */
  flushQuoteSaves: () => Promise<void>;
  /** Hay guardados del presupuesto sin enviar, en curso o fallidos. */
  hasUnsavedQuoteSaves: () => boolean;
  retryQuoteSaves: () => Promise<void>;
  /**
   * Descarta los guardados pendientes o fallidos de muebles y suelta el proyecto en memoria,
   * que tiene los cambios descartados; después hay que llamar a loadWorkspace.
   */
  discardFurnitureSaves: () => void;
  /** Proyecto que no se pudo abrir por haber guardados pendientes o fallidos del anterior. */
  blockedProjectId: string | null;
  createProject: (name: string) => Promise<Project>;
  /**
   * Guarda la sierra y el refilado (m) del proyecto y deja el proyecto del store con los valores
   * guardados. Lanza si el API rechaza el cambio.
   */
  saveProjectCutSettings: (projectId: string, settings: CutLayoutSettings) => Promise<void>;
  /**
   * Guarda si el proyecto usa el stock del taller. Lanza si el API rechaza el cambio (409 con un
   * descuento hecho). Lo espera {@link flushCutSettingsSave}.
   */
  saveProjectUseStock: (projectId: string, useStock: boolean) => Promise<void>;
  /** Espera los guardados de sierra, refilado y uso del stock en curso; no lanza si fallan. */
  flushCutSettingsSave: () => Promise<void>;
  /** Descuenta el stock del proyecto y relee catálogo y retazos. Lanza si el API lo rechaza. */
  consumeStock: (
    projectId: string,
    remnants: readonly RemnantToSave[],
  ) => Promise<StockConsumptionResult>;
  /** Deshace el descuento y relee catálogo y retazos. Lanza si el API lo rechaza. */
  undoStock: (projectId: string) => Promise<StockUndoResult>;
  selectRoom: (id: string | null) => Promise<void>;
  loadWorkspace: (projectId: string) => Promise<void>;
  createRoom: (dims: { width: number; height: number; depth: number }) => Promise<void>;
  updateRoomDimensions: (
    roomId: string,
    dims: { width: number; height: number; depth: number },
  ) => Promise<void>;
  addModule: (payload: {
    type: string;
    width: number;
    height: number;
    depth: number;
    materialId: string;
    posX?: number;
    posZ?: number;
  }) => Promise<void>;
  updateModulePosition: (moduleId: string, pos: PlacementDraft) => Promise<void>;
  removeModule: (moduleId: string) => Promise<void>;
  refreshQuote: () => Promise<void>;
  /** Carga catálogos y proveedores (la pantalla del catálogo se abre también sin proyecto). */
  loadCatalog: () => Promise<void>;
  /**
   * Relee catálogos y proveedores tras un cambio y recalcula el presupuesto del proyecto abierto. No
   * lanza: el cambio ya se guardó y un fallo acá queda en `error`.
   */
  refreshCatalog: () => Promise<void>;
  /** Las acciones del catálogo lanzan si el API rechaza el cambio. */
  createMaterial: (input: MaterialInput) => Promise<void>;
  updateMaterial: (id: string, patch: Partial<MaterialInput>) => Promise<void>;
  deleteMaterial: (id: string) => Promise<void>;
  createEdgeBanding: (input: EdgeBandingInput) => Promise<void>;
  updateEdgeBanding: (id: string, patch: Partial<EdgeBandingInput>) => Promise<void>;
  deleteEdgeBanding: (id: string) => Promise<void>;
  createHardware: (input: HardwareInput) => Promise<void>;
  updateHardware: (id: string, patch: Partial<HardwareInput>) => Promise<void>;
  deleteHardware: (id: string) => Promise<void>;
  /** Carga solo los proveedores. No lanza: un fallo queda en `error`. */
  loadSuppliers: () => Promise<void>;
  createSupplier: (input: SupplierInput) => Promise<void>;
  updateSupplier: (id: string, patch: Partial<SupplierInput>) => Promise<void>;
  /** Sus artículos quedan sin proveedor, así que relee todos los catálogos. */
  deleteSupplier: (id: string) => Promise<void>;
  /** Las acciones de retazos releen los retazos y lanzan si el API rechaza el cambio. */
  createOffcut: (input: OffcutInput) => Promise<void>;
  updateOffcut: (id: string, patch: Partial<OffcutInput>) => Promise<void>;
  deleteOffcut: (id: string) => Promise<void>;
  applyPriceAdjustment: (
    request: api.PriceAdjustmentRequest,
  ) => Promise<PriceAdjustmentChange[]>;
  undoPriceAdjustment: (id: string) => Promise<UndoResult>;
  clearError: () => void;
};

function getEffectiveRoom(get: () => AppState): Room | null {
  const s = get();
  const roomId = s.activeRoomId;
  if (!roomId) return null;
  const room = s.rooms.find((r) => r.id === roomId);
  if (!room) return null;
  const preview = s.roomDimensionPreview;
  if (preview && preview.roomId === room.id) {
    return { ...room, width: preview.width, height: preview.height, depth: preview.depth };
  }
  return room;
}

/**
 * Proyecto de cada mueble editado. El store puede haber cambiado de proyecto cuando la cola
 * termina un PATCH, así que el proyecto se captura al programar el cambio.
 */
const furnitureProjectIds = new Map<string, string>();

const furnitureSaveQueue = createFurnitureSaveQueue({
  patch: (id, payload) => api.patchFurniture(id, payload),
  onState: (state) => useAppStore.setState({ furnitureSave: state }),
  errorMessage: errMessage,
  onSaved: (id) => {
    const projectId = furnitureProjectIds.get(id);
    if (projectId) scheduleQuoteRefresh(projectId);
  },
});

/** Proyecto al que va el parche pendiente de `projectSaver` (se fija al programarlo). */
let projectSaverProjectId: string | null = null;
/** Guardados de sierra y refilado en curso; la página de corte puede desmontarse antes. */
let cutSettingsSave: Promise<unknown> = Promise.resolve();

/** Datos del cliente y quoteSettings del proyecto abierto (PATCH con debounce). */
const projectSaver = createDebouncedSave<api.ProjectPatch>({
  save: (patch) => {
    if (!projectSaverProjectId) return Promise.resolve();
    return api.updateProject(projectSaverProjectId, patch);
  },
  onState: (state) => useAppStore.setState({ projectSave: state }),
  errorMessage: errMessage,
});

/** Perfil del taller (PATCH con debounce). */
const businessProfileSaver = createDebouncedSave<api.BusinessProfilePatch>({
  save: (patch) => api.updateBusinessProfile(patch),
  onState: (state) => useAppStore.setState({ businessProfileSave: state }),
  errorMessage: errMessage,
});

/** Solo la última carga del workspace puede escribir en el store. */
let workspaceLoadSeq = 0;

/** Secuencia de lecturas del catálogo: solo la más reciente escribe en el store. */
let catalogReadSeq = 0;

/** Veces que se escribió una relectura del catálogo (loadWorkspace no la pisa con datos viejos). */
let catalogVersion = 0;

/** Secuencia de lecturas de proveedores: solo la más reciente los escribe en el store. */
let supplierReadSeq = 0;

/** Secuencia de lecturas de retazos: solo la más reciente los escribe en el store. */
let offcutReadSeq = 0;

/** Veces que se escribió una relectura de retazos (loadWorkspace no la pisa con datos viejos). */
let offcutVersion = 0;

/** Lee los catálogos, los proveedores y los retazos y los deja en el store. */
async function readCatalog(): Promise<void> {
  const seq = ++catalogReadSeq;
  const supplierSeq = ++supplierReadSeq;
  const offcutSeq = ++offcutReadSeq;
  trackLoading('catalog', 1);
  try {
    const [materials, edgeBandings, hardware, suppliers, offcuts] = await Promise.all([
      api.listMaterials(),
      api.listEdgeBandings(),
      api.listHardware(),
      api.listSuppliers(),
      api.listOffcuts(),
    ]);
    if (seq !== catalogReadSeq) return;
    catalogVersion += 1;
    if (offcutSeq === offcutReadSeq) offcutVersion += 1;
    useAppStore.setState({
      materials,
      edgeBandings,
      hardware,
      // Una lectura de proveedores o de retazos posterior es más nueva que esta.
      ...(supplierSeq === supplierReadSeq ? { suppliers } : {}),
      ...(offcutSeq === offcutReadSeq ? { offcuts } : {}),
    });
  } catch (e) {
    if (seq === catalogReadSeq) useAppStore.setState({ error: errMessage(e) });
  } finally {
    trackLoading('catalog', -1);
  }
}

/** Lee solo los proveedores y los deja en el store. */
async function readSuppliers(): Promise<void> {
  const seq = ++supplierReadSeq;
  trackLoading('suppliers', 1);
  try {
    const suppliers = await api.listSuppliers();
    if (seq === supplierReadSeq) useAppStore.setState({ suppliers });
  } catch (e) {
    if (seq === supplierReadSeq) useAppStore.setState({ error: errMessage(e) });
  } finally {
    trackLoading('suppliers', -1);
  }
}

/** Lee solo los retazos y los deja en el store. */
async function readOffcuts(): Promise<void> {
  const seq = ++offcutReadSeq;
  trackLoading('offcuts', 1);
  try {
    const offcuts = await api.listOffcuts();
    if (seq === offcutReadSeq) {
      offcutVersion += 1;
      useAppStore.setState({ offcuts });
    }
  } catch (e) {
    if (seq === offcutReadSeq) useAppStore.setState({ error: errMessage(e) });
  } finally {
    trackLoading('offcuts', -1);
  }
}

/** Ejecuta un cambio del catálogo (lanza si falla) y después relee. */
async function changeCatalog<T>(change: () => Promise<T>): Promise<T> {
  const result = await change();
  await useAppStore.getState().refreshCatalog();
  return result;
}

/** Debounce del recálculo del presupuesto (ms). */
const QUOTE_REFRESH_DEBOUNCE_MS = 300;

/** Un timer por proyecto: no se cancela al cambiar de proyecto, el Quote de la base igual se recalcula. */
const quoteTimers = new Map<string, ReturnType<typeof setTimeout>>();

/**
 * Secuencia por proyecto: solo la respuesta más reciente del presupuesto de un proyecto puede
 * escribir en el store (por proyecto, para que el refresco de otro proyecto no descarte la actual).
 */
const quoteSeqs = new Map<string, number>();

function bumpQuoteSeq(projectId: string): number {
  const n = (quoteSeqs.get(projectId) ?? 0) + 1;
  quoteSeqs.set(projectId, n);
  return n;
}

/** Programa (con debounce) el recálculo del presupuesto del proyecto. */
function scheduleQuoteRefresh(projectId: string): void {
  const prev = quoteTimers.get(projectId);
  if (prev) clearTimeout(prev);
  quoteTimers.set(
    projectId,
    setTimeout(() => {
      quoteTimers.delete(projectId);
      void runQuoteRefresh(projectId);
    }, QUOTE_REFRESH_DEBOUNCE_MS),
  );
}

/** Hay cambios del mueble sin reflejar en el presupuesto guardado de ese proyecto. */
function hasUnsyncedFurniture(projectId: string): boolean {
  return (
    furnitureSaveQueue.hasUnsaved() ||
    (pendingOps.creatingFurniture ?? 0) > 0 ||
    (pendingOps.removingFurniture ?? 0) > 0 ||
    quoteTimers.has(projectId)
  );
}

/**
 * Recalcula el presupuesto en el servidor. Solo escribe en el store si el proyecto sigue siendo
 * el actual y la respuesta es la más reciente. Devuelve el error si falló.
 */
async function runQuoteRefresh(projectId: string): Promise<{ error: unknown } | null> {
  const seq = bumpQuoteSeq(projectId);
  const isLatest = () =>
    seq === quoteSeqs.get(projectId) && useAppStore.getState().project?.id === projectId;
  try {
    const quote = await api.getQuote(projectId);
    if (isLatest()) {
      useAppStore.setState({
        quote,
        quoteStatus: hasUnsyncedFurniture(projectId) ? 'pending' : 'fresh',
      });
    }
    return null;
  } catch (e) {
    if (isLatest()) {
      useAppStore.setState({ quoteStatus: 'error' });
    }
    return { error: e };
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  blockedProjectId: null,
  project: null,
  rooms: [],
  activeRoomId: null,
  modules: [],
  materials: [],
  edgeBandings: [],
  hardware: [],
  suppliers: [],
  offcuts: [],
  quote: null,
  quoteStatus: 'fresh',
  pendingPlacement: null,
  roomDimensionPreview: null,
  loadState: 'idle',
  loading: initialLoading(),
  error: null,

  furnitureModules: [],
  furnitureSave: { status: 'idle' },
  businessProfile: null,
  businessProfileSave: { status: 'idle' },
  projectSave: { status: 'idle' },
  furnitureLaborOverrides: {},
  sceneSelectedModuleId: null,
  workspaceMode: 'furniture',
  setWorkspaceMode: (mode) => set({ workspaceMode: mode }),
  dimensionDisplayUnit: 'm',
  setDimensionDisplayUnit: (u) => set({ dimensionDisplayUnit: u }),

  furnitureViewport3d: null,
  setFurnitureViewport3d: (state) => set({ furnitureViewport3d: state }),
  furnitureViewportFocusGeneration: 0,
  requestFurnitureViewportFocus: () =>
    set((s) => ({ furnitureViewportFocusGeneration: s.furnitureViewportFocusGeneration + 1 })),

  furnitureViewportCanvasRelayoutGen: 0,
  requestFurnitureViewportCanvasRelayout: () =>
    set((s) => ({
      furnitureViewportCanvasRelayoutGen: s.furnitureViewportCanvasRelayoutGen + 1,
    })),

  fullscreenView: null,
  setFullscreenView: (view) => set({ fullscreenView: view }),
  exitFullscreen: () => {
    if (document.fullscreenElement) {
      return document.exitFullscreen();
    }
  },
  furniture2DFitGeneration: 0,
  requestFurniture2DFitToView: () =>
    set((s) => ({ furniture2DFitGeneration: s.furniture2DFitGeneration + 1 })),

  furniturePick: { moduleId: null, pick: null },
  setFurniturePick: (pick) =>
    set((s) =>
      s.sceneSelectedModuleId
        ? { furniturePick: { moduleId: s.sceneSelectedModuleId, pick: pick ?? null } }
        : {},
    ),

  nudgeDividerBoundary: (moduleId, boundaryIndex, deltaWidthM) => {
    const m = get().furnitureModules.find((x) => x.id === moduleId);
    if (!m) return;
    const next = nudgeDivider(m.compartments, boundaryIndex, deltaWidthM);
    if (!next) return;
    get().updateFurnitureModule(moduleId, { compartments: next });
  },

  updateCompartmentWidth: (moduleId, compartmentId, widthM) => {
    const m = get().furnitureModules.find((x) => x.id === moduleId);
    if (!m) return;
    const next = setCompartmentWidth(m.compartments, compartmentId, widthM, m.width);
    get().updateFurnitureModule(moduleId, { compartments: next });
  },

  addCompartmentToModule: (moduleId) => {
    const m = get().furnitureModules.find((x) => x.id === moduleId);
    if (!m) return;
    const next = addCompartmentStruct(m.compartments);
    get().updateFurnitureModule(moduleId, { compartments: next });
  },

  removeCompartmentFromModule: (moduleId, compartmentId) => {
    const m = get().furnitureModules.find((x) => x.id === moduleId);
    if (!m) return;
    const comps = removeCompartmentStruct(m.compartments, compartmentId);
    get().updateFurnitureModule(moduleId, { compartments: comps });
  },

  addShelfToModule: (moduleId, compartmentId, heightM) => {
    const m = get().furnitureModules.find((x) => x.id === moduleId);
    if (!m) return;
    if (!m.compartments.some((c) => c.id === compartmentId)) return;
    const y = heightM ?? defaultShelfSplitFloorY(m, compartmentId);
    const next = addShelfAtFloorY(m.compartments, compartmentId, y, m);
    get().updateFurnitureModule(moduleId, { compartments: next });
  },

  updateShelfHeightInModule: (moduleId, compartmentId, boundaryIndex, yFloorM) => {
    const m = get().furnitureModules.find((x) => x.id === moduleId);
    if (!m) return;
    const { yMin } = innerVerticalShelfBounds(m);
    const next = setBoundaryFloorY(m.compartments, compartmentId, boundaryIndex, yFloorM, yMin);
    get().updateFurnitureModule(moduleId, { compartments: next });
  },

  removeShelfFromModule: (moduleId, compartmentId, boundaryIndex) => {
    const m = get().furnitureModules.find((x) => x.id === moduleId);
    if (!m) return;
    const innerClear = compartmentInnerClearM(m);
    const next = removeShelfAtBoundary(m.compartments, compartmentId, boundaryIndex, innerClear);
    get().updateFurnitureModule(moduleId, { compartments: next });
  },

  frontsDisplay: 'visible',
  setFrontsDisplay: (mode) => set({ frontsDisplay: mode }),

  removeShelvesInFrontZone: (moduleId, compartmentId, zoneIndex) => {
    const m = get().furnitureModules.find((x) => x.id === moduleId);
    if (!m) return;
    // De la junta más alta a la más baja: quitar una no cambia el índice de las de abajo.
    const boundaries = shelvesInsideFrontZone(m, compartmentId, zoneIndex).sort((a, b) => b - a);
    if (boundaries.length === 0) return;
    const innerClear = compartmentInnerClearM(m);
    let comps = m.compartments;
    for (const b of boundaries) {
      comps = removeShelfAtBoundary(comps, compartmentId, b, innerClear);
    }
    get().updateFurnitureModule(moduleId, { compartments: comps });
  },

  addShelfMidInSectionInModule: (moduleId, compartmentId, sectionIndex) => {
    const m = get().furnitureModules.find((x) => x.id === moduleId);
    if (!m) return;
    const next = addShelfMidInSection(m.compartments, compartmentId, sectionIndex, m);
    get().updateFurnitureModule(moduleId, { compartments: next });
  },

  deleteFurniturePickTarget: (moduleId) => {
    const fp = get().furniturePick;
    if (
      fp.moduleId !== moduleId ||
      !fp.pick ||
      fp.pick.type === 'module' ||
      fp.pick.type === 'panel' ||
      fp.pick.type === 'front'
    )
      return;
    const m = get().furnitureModules.find((x) => x.id === moduleId);
    if (!m) return;
    const pick = fp.pick;

    if (pick.type === 'compartment') {
      if (m.compartments.length <= 1) return;
      get().removeCompartmentFromModule(moduleId, pick.compartmentId);
      get().resetFurnitureSubPick();
      return;
    }

    if (pick.type === 'divider') {
      const r = pick.boundaryIndex + 1;
      if (m.compartments.length <= 1 || r >= m.compartments.length) return;
      const leftId = m.compartments[pick.boundaryIndex].id;
      const rightId = m.compartments[r].id;
      get().removeCompartmentFromModule(moduleId, rightId);
      get().setFurniturePick({ type: 'compartment', compartmentId: leftId });
      return;
    }

    if (pick.type === 'shelf') {
      get().removeShelfFromModule(moduleId, pick.compartmentId, pick.boundaryIndex);
      get().setFurniturePick({ type: 'compartment', compartmentId: pick.compartmentId });
      return;
    }

    if (pick.type === 'section') {
      const c = m.compartments.find((x) => x.id === pick.compartmentId);
      if (!c?.sections || c.sections.length <= 1) return;
      const si = pick.sectionIndex;
      const removedB = si < c.sections.length - 1 ? si : si - 1;
      get().removeShelfFromModule(moduleId, pick.compartmentId, removedB);
      const m2 = get().furnitureModules.find((x) => x.id === moduleId);
      const c2 = m2?.compartments.find((x) => x.id === pick.compartmentId);
      if (c2?.sections?.length) {
        let newSi = si;
        if (si < removedB) newSi = si;
        else if (si > removedB + 1) newSi = si - 1;
        else newSi = removedB;
        newSi = Math.max(0, Math.min(newSi, c2.sections.length - 1));
        get().setFurniturePick({
          type: 'section',
          compartmentId: pick.compartmentId,
          sectionIndex: newSi,
        });
      } else {
        get().setFurniturePick({ type: 'compartment', compartmentId: pick.compartmentId });
      }
    }
  },

  nudgeSectionBoundaryInModule: (moduleId, compartmentId, boundaryIndex, deltaHeightM) => {
    const m = get().furnitureModules.find((x) => x.id === moduleId);
    if (!m) return;
    const next = nudgeSectionBoundary(m.compartments, compartmentId, boundaryIndex, deltaHeightM);
    get().updateFurnitureModule(moduleId, { compartments: next });
  },

  setSectionHeightInModule: (moduleId, compartmentId, sectionIndex, heightM) => {
    const m = get().furnitureModules.find((x) => x.id === moduleId);
    if (!m) return;
    const innerClear = compartmentInnerClearM(m);
    const next = setSectionHeight(m.compartments, compartmentId, sectionIndex, heightM, innerClear);
    get().updateFurnitureModule(moduleId, { compartments: next });
  },

  setPendingPlacement: (value) => set({ pendingPlacement: value }),
  setRoomDimensionPreview: (value) => set({ roomDimensionPreview: value }),
  setSceneSelectedModuleId: (id) => set({ sceneSelectedModuleId: id }),
  selectModule: (id) =>
    set({
      sceneSelectedModuleId: id,
      furniturePick:
        id === null ? { moduleId: null, pick: null } : { moduleId: id, pick: { type: 'module' } },
    }),

  clearSelection: () =>
    set({
      sceneSelectedModuleId: null,
      furniturePick: { moduleId: null, pick: null },
    }),

  resetFurnitureSubPick: () =>
    set((s) =>
      s.sceneSelectedModuleId
        ? {
            furniturePick: {
              moduleId: s.sceneSelectedModuleId,
              pick: { type: 'module' },
            },
          }
        : {},
    ),

  addFurnitureModule: (type) => {
    if (get().materials.length === 0) {
      set({ error: NO_MATERIALS_MESSAGE });
      return;
    }
    const tpl = getFurnitureTemplate(type);
    const id = crypto.randomUUID();
    const index = get().furnitureModules.length;
    const rawX = snapToGrid((index % 6) * 0.75 - 1.875);
    const rawZ = snapToGrid(Math.floor(index / 6) * 0.65);
    const clamped = clampFurnitureOnFloor(rawX, rawZ, tpl.defaultWidth, tpl.defaultDepth);
    const compartments = makeEqualCompartments(tpl.defaultWidth, tpl.defaultCompartmentCount);
    const catalog = selectFurnitureCatalog(get());
    const mod = normalizeFurnitureModule(
      {
        id,
        type,
        width: tpl.defaultWidth,
        height: tpl.defaultHeight,
        depth: tpl.defaultDepth,
        thickness: tpl.defaultThickness,
        compartments,
        hasBackPanel: tpl.defaultHasBackPanel,
        posX: snapToGrid(clamped.posX),
        posZ: snapToGrid(clamped.posZ),
        frameColor: tpl.frameColor,
        materialConfig: defaultMaterialConfig(catalog),
        fronts: defaultFrontsForTemplate(type, compartments, tpl.defaultHeight),
      },
      catalog,
    );
    const projectId = get().project?.id;
    if (!projectId) {
      set({ error: 'Abre un proyecto antes de añadir un mueble.' });
      return;
    }
    set((s) => ({
      furnitureModules: [...s.furnitureModules, mod],
      sceneSelectedModuleId: id,
      furniturePick: { moduleId: id, pick: { type: 'module' } },
      quoteStatus: 'pending',
      error: null,
    }));
    furnitureProjectIds.set(id, projectId);
    trackLoading('creatingFurniture', 1);
    const create = api.createFurniture(moduleToCreatePayload(mod, projectId));
    furnitureSaveQueue.trackCreate(id, create);
    create.then(
      () => {
        trackLoading('creatingFurniture', -1);
        scheduleQuoteRefresh(projectId);
      },
      (e) => {
        trackLoading('creatingFurniture', -1);
        furnitureSaveQueue.cancel(id);
        scheduleQuoteRefresh(projectId);
        set((s) => ({
          furnitureModules: s.furnitureModules.filter((m) => m.id !== id),
          sceneSelectedModuleId: s.sceneSelectedModuleId === id ? null : s.sceneSelectedModuleId,
          furniturePick:
            s.furniturePick.moduleId === id ? { moduleId: null, pick: null } : s.furniturePick,
          error: errMessage(e),
        }));
      },
    );
  },

  updateFurnitureModule: (moduleId, partial) => {
    const idx = get().furnitureModules.findIndex((m) => m.id === moduleId);
    if (idx < 0) return;
    const prev = get().furnitureModules[idx];
    let next: FurnitureModule = { ...prev, ...partial };
    next = normalizeFurnitureModule(next, selectFurnitureCatalog(get()));
    // La normalización no lleva el nombre.
    if (prev.name) next.name = prev.name;

    const c = clampFurnitureOnFloor(next.posX, next.posZ, next.width, next.depth);
    next.posX = snapToGrid(c.posX);
    next.posZ = snapToGrid(c.posZ);

    const projectId = get().project?.id;
    if (projectId) furnitureProjectIds.set(moduleId, projectId);
    set((s) => ({
      furnitureModules: s.furnitureModules.map((m) => (m.id === moduleId ? next : m)),
      quoteStatus: 'pending',
    }));
    furnitureSaveQueue.schedule(
      moduleId,
      moduleToPatchPayload(next, get().furnitureLaborOverrides[moduleId]),
    );
  },

  setFurnitureLaborOverride: (moduleId, minutes) => {
    const mod = get().furnitureModules.find((m) => m.id === moduleId);
    if (!mod) return;
    const projectId = get().project?.id;
    if (projectId) furnitureProjectIds.set(moduleId, projectId);
    set((s) => ({ furnitureLaborOverrides: { ...s.furnitureLaborOverrides, [moduleId]: minutes } }));
    furnitureSaveQueue.schedule(moduleId, moduleToPatchPayload(mod, minutes));
  },

  removeFurnitureModule: (moduleId) => {
    const prevState = get();
    const index = prevState.furnitureModules.findIndex((m) => m.id === moduleId);
    if (index < 0) return;
    const removed = prevState.furnitureModules[index];
    const prevSelected = prevState.sceneSelectedModuleId;
    const prevPick = prevState.furniturePick;
    furnitureSaveQueue.cancel(moduleId);
    const projectId = furnitureProjectIds.get(moduleId) ?? prevState.project?.id;
    furnitureProjectIds.delete(moduleId);
    set((s) => ({
      quoteStatus: 'pending',
      furnitureModules: s.furnitureModules.filter((m) => m.id !== moduleId),
      sceneSelectedModuleId:
        s.sceneSelectedModuleId === moduleId ? null : s.sceneSelectedModuleId,
      furniturePick:
        s.furniturePick?.moduleId === moduleId ? { moduleId: null, pick: null } : s.furniturePick,
      error: null,
    }));
    trackLoading('removingFurniture', 1);
    void (async () => {
      try {
        await furnitureSaveQueue.settled(moduleId);
        // Si el alta falló, el mueble nunca existió en el servidor: no hay nada que borrar.
        if (!furnitureSaveQueue.createFailed(moduleId)) {
          await api.deleteFurniture(moduleId);
        }
        trackLoading('removingFurniture', -1);
        if (projectId) scheduleQuoteRefresh(projectId);
      } catch (e) {
        trackLoading('removingFurniture', -1);
        if (projectId) scheduleQuoteRefresh(projectId);
        // Ya no existe en el servidor (alta fallida o 404): no restaurar un fantasma.
        if (furnitureSaveQueue.createFailed(moduleId) || (e instanceof ApiError && e.status === 404)) {
          return;
        }
        set((s) => {
          const list = s.furnitureModules.filter((m) => m.id !== moduleId);
          list.splice(Math.min(index, list.length), 0, removed);
          return {
            furnitureModules: list,
            sceneSelectedModuleId: prevSelected === moduleId ? moduleId : s.sceneSelectedModuleId,
            furniturePick: prevPick.moduleId === moduleId ? prevPick : s.furniturePick,
            error: errMessage(e),
          };
        });
      }
    })();
  },

  flushFurnitureSaves: () => furnitureSaveQueue.flush(),
  retryFurnitureSave: () => furnitureSaveQueue.retry(),
  loadBusinessProfile: async () => {
    trackLoading('businessProfile', 1);
    try {
      const profile = await api.getBusinessProfile();
      // Si el usuario ya editó el perfil, no pisar sus cambios con la respuesta.
      if (!businessProfileSaver.hasUnsaved()) set({ businessProfile: profile });
    } catch (e) {
      set({ error: errMessage(e) });
    } finally {
      trackLoading('businessProfile', -1);
    }
  },

  updateBusinessProfile: (patch) => {
    set((s) =>
      s.businessProfile
        ? { businessProfile: { ...s.businessProfile, ...patch } as BusinessProfile }
        : {},
    );
    businessProfileSaver.schedule(patch);
  },

  updateProjectQuote: (patch) => {
    const project = get().project;
    if (!project) return;
    // loadWorkspace envía lo pendiente antes de abrir otro proyecto, así que no se mezclan.
    projectSaverProjectId = project.id;
    set({ project: { ...project, ...patch } });
    projectSaver.schedule(patch);
  },

  flushQuoteSaves: async () => {
    await Promise.all([
      projectSaver.flush(),
      businessProfileSaver.flush(),
      furnitureSaveQueue.flush(),
    ]);
  },

  hasUnsavedQuoteSaves: () =>
    projectSaver.hasUnsaved() ||
    businessProfileSaver.hasUnsaved() ||
    furnitureSaveQueue.hasUnsaved(),

  retryQuoteSaves: async () => {
    await Promise.all([
      projectSaver.retry(),
      businessProfileSaver.retry(),
      furnitureSaveQueue.retry(),
    ]);
  },

  discardFurnitureSaves: () => {
    furnitureSaveQueue.reset();
    projectSaver.reset();
    set({
      project: null,
      furnitureLaborOverrides: {},
      furnitureModules: [],
      quote: null,
      quoteStatus: 'fresh',
      sceneSelectedModuleId: null,
      furniturePick: { moduleId: null, pick: null },
    });
  },

  saveProjectCutSettings: (projectId, settings) => {
    const save = (async () => {
      const saved = await api.updateProject(projectId, settings);
      set((s) =>
        s.project?.id === projectId
          ? {
              project: {
                ...s.project,
                sawKerfM: saved.sawKerfM ?? settings.sawKerfM,
                boardTrimM: saved.boardTrimM ?? settings.boardTrimM,
              },
            }
          : {},
      );
    })();
    // El error lo recibe quien guarda; quien solo espera sigue con lo que haya en el servidor.
    cutSettingsSave = Promise.allSettled([cutSettingsSave, save]);
    return save;
  },

  saveProjectUseStock: (projectId, useStock) => {
    const save = (async () => {
      const saved = await api.updateProject(projectId, { useStock });
      set((s) =>
        s.project?.id === projectId
          ? { project: { ...s.project, useStock: saved.useStock ?? useStock } }
          : {},
      );
    })();
    cutSettingsSave = Promise.allSettled([cutSettingsSave, save]);
    return save;
  },

  flushCutSettingsSave: async () => {
    await cutSettingsSave;
  },

  consumeStock: async (projectId, remnants) => {
    const result = await api.consumeProjectStock(projectId, remnants);
    set((s) =>
      s.project?.id === projectId
        ? { project: { ...s.project, stockConsumption: result.consumption } }
        : {},
    );
    await readCatalog();
    return result;
  },

  undoStock: async (projectId) => {
    const result = await api.undoProjectStockConsumption(projectId);
    set((s) =>
      s.project?.id === projectId
        ? { project: { ...s.project, stockConsumption: null } }
        : {},
    );
    await readCatalog();
    return result;
  },

  createProject: async (name) => {
    set((s) => ({
      loading: { ...s.loading, creatingProject: true },
      error: null,
    }));
    try {
      const project = await api.createProject(name);
      set((s) => ({
        loading: { ...s.loading, creatingProject: false },
      }));
      return project;
    } catch (e) {
      set((s) => ({
        loading: { ...s.loading, creatingProject: false },
        error: errMessage(e),
      }));
      throw e;
    }
  },

  selectRoom: async (id) => {
    if (!id) {
      set((s) => ({
        activeRoomId: null,
        modules: [],
        pendingPlacement: null,
        roomDimensionPreview: null,
        sceneSelectedModuleId: null,
        furniturePick: { moduleId: null, pick: null },
        error: null,
        loading: { ...s.loading, selectingRoom: false },
      }));
      return;
    }
    set((s) => ({
      activeRoomId: id,
      error: null,
      roomDimensionPreview: null,
      sceneSelectedModuleId: null,
      furniturePick: { moduleId: null, pick: null },
      loading: { ...s.loading, selectingRoom: true },
    }));
    try {
      const all = await api.listModules();
      set((s) => ({
        modules: all.filter((m) => m.roomId === id),
        pendingPlacement: null,
        roomDimensionPreview: null,
        loading: { ...s.loading, selectingRoom: false },
      }));
    } catch (e) {
      set((s) => ({
        loading: { ...s.loading, selectingRoom: false },
        error: errMessage(e),
      }));
    }
  },

  loadWorkspace: async (projectId) => {
    const seq = ++workspaceLoadSeq;
    set((s) => ({
      loadState: 'loading',
      error: null,
      blockedProjectId: null,
      loading: { ...s.loading, workspace: true },
    }));
    try {
      await Promise.all([furnitureSaveQueue.flush(), projectSaver.flush()]);
      if (seq !== workspaceLoadSeq) return;
      if (furnitureSaveQueue.hasUnsaved() || projectSaver.hasUnsaved()) {
        set((s) => ({
          loadState: 'error',
          blockedProjectId: projectId,
          error:
            'Hay cambios de muebles sin guardar. Reintenta el guardado antes de cambiar de proyecto.',
          loading: { ...s.loading, workspace: false },
        }));
        return;
      }
      furnitureSaveQueue.reset();
      projectSaver.reset();
      const catalogVersionAtStart = catalogVersion;
      const offcutVersionAtStart = offcutVersion;
      const [
        project,
        roomsAll,
        modulesAll,
        materials,
        edgeBandings,
        hardware,
        furnitureAll,
        offcuts,
      ] = await Promise.all([
        api.getProject(projectId),
        api.listRooms(),
        api.listModules(),
        api.listMaterials(),
        api.listEdgeBandings(),
        api.listHardware(),
        api.listFurniture(projectId),
        api.listOffcuts(),
      ]);
      if (seq !== workspaceLoadSeq) return;
      const catalog = selectFurnitureCatalog({ materials, edgeBandings, hardware });
      const furnitureModules = furnitureAll.map((f) => furnitureToModule(f, catalog));
      const furnitureLaborOverrides: Record<string, number | null> = {};
      for (const f of furnitureAll) {
        if (typeof f.laborMinutesOverride === 'number') {
          furnitureLaborOverrides[f.id] = f.laborMinutesOverride;
        }
      }
      const rooms = roomsAll.filter((r) => r.projectId === projectId);
      let activeRoomId = get().activeRoomId;
      if (activeRoomId && !rooms.some((r) => r.id === activeRoomId)) {
        activeRoomId = null;
      }
      if (!activeRoomId && rooms.length > 0) {
        activeRoomId = rooms[0].id;
      }
      const modules = activeRoomId
        ? modulesAll.filter((m) => m.roomId === activeRoomId)
        : [];
      let quote: QuoteWithLines | null = null;
      let quoteStatus: 'fresh' | 'error' = 'fresh';
      try {
        quote = await api.getQuote(projectId);
      } catch {
        quote = null;
        quoteStatus = 'error';
      }
      if (seq !== workspaceLoadSeq) return;
      // Invalida los recálculos en vuelo de este proyecto: esta respuesta es más nueva.
      bumpQuoteSeq(projectId);
      set((s) => ({
        quoteStatus,
        project,
        rooms,
        activeRoomId,
        modules,
        // Si mientras cargaba se releyó el catálogo, lo del store es más nuevo.
        ...(catalogVersion === catalogVersionAtStart
          ? { materials, edgeBandings, hardware }
          : {}),
        ...(offcutVersion === offcutVersionAtStart ? { offcuts } : {}),
        quote,
        pendingPlacement: null,
        roomDimensionPreview: null,
        furnitureModules,
        furnitureLaborOverrides,
        sceneSelectedModuleId: null,
        furniturePick: { moduleId: null, pick: null },
        loadState: 'idle',
        loading: { ...s.loading, workspace: false },
      }));
    } catch (e) {
      if (seq !== workspaceLoadSeq) return;
      set((s) => ({
        loadState: 'error',
        error: errMessage(e),
        loading: { ...s.loading, workspace: false },
      }));
    }
  },

  createRoom: async (dims) => {
    const project = get().project;
    if (!project) return;
    set((s) => ({
      loading: { ...s.loading, creatingRoom: true },
      error: null,
    }));
    try {
      const room = await api.createRoom({ projectId: project.id, ...dims });
      const rooms = [...get().rooms, room].sort((a, b) => a.id.localeCompare(b.id));
      set((s) => ({
        rooms,
        activeRoomId: room.id,
        modules: [],
        pendingPlacement: null,
        roomDimensionPreview: null,
        sceneSelectedModuleId: null,
        loading: { ...s.loading, creatingRoom: false },
      }));
      await get().refreshQuote();
    } catch (e) {
      set((s) => ({
        loading: { ...s.loading, creatingRoom: false },
        error: errMessage(e),
      }));
    }
  },

  updateRoomDimensions: async (roomId, dims) => {
    const prevRooms = get().rooms;
    set((s) => ({
      error: null,
      rooms: s.rooms.map((r) => (r.id === roomId ? { ...r, ...dims } : r)),
      roomDimensionPreview: null,
    }));
    try {
      await api.updateRoom(roomId, dims);
    } catch (e) {
      set({ rooms: prevRooms, error: errMessage(e) });
    }
  },

  addModule: async (payload) => {
    const roomId = get().activeRoomId;
    if (!roomId) {
      set({ error: 'Selecciona o crea una habitación primero.' });
      return;
    }
    const effectiveRoom = getEffectiveRoom(get);
    if (!effectiveRoom) {
      set({ error: 'Habitación no encontrada' });
      return;
    }
    const clamped = clampModuleOnFloor(
      payload.posX ?? 0,
      payload.posZ ?? 0,
      effectiveRoom.width,
      effectiveRoom.depth,
      payload.width,
      payload.depth,
    );
    const optimisticId = `optimistic-${crypto.randomUUID()}`;
    const optimisticModule: ModuleItem = {
      id: optimisticId,
      roomId,
      type: payload.type,
      width: payload.width,
      height: payload.height,
      depth: payload.depth,
      materialId: payload.materialId,
      posX: clamped.posX,
      posZ: clamped.posZ,
    };
    set((s) => ({
      modules: [...s.modules, optimisticModule],
      loading: { ...s.loading, addingModule: true },
      error: null,
    }));
    try {
      const created = await api.addModule({
        roomId,
        ...payload,
        posX: clamped.posX,
        posZ: clamped.posZ,
      });
      set((s) => ({
        modules: s.modules.map((m) => (m.id === optimisticId ? created : m)),
        pendingPlacement: null,
        loading: { ...s.loading, addingModule: false },
      }));
      void get().refreshQuote();
    } catch (e) {
      set((s) => ({
        modules: s.modules.filter((m) => m.id !== optimisticId),
        loading: { ...s.loading, addingModule: false },
        error: errMessage(e),
      }));
    }
  },

  updateModulePosition: async (moduleId, pos) => {
    const fm = get().furnitureModules.find((m) => m.id === moduleId);
    if (fm) {
      const clamped = clampFurnitureOnFloor(pos.posX, pos.posZ, fm.width, fm.depth);
      get().updateFurnitureModule(moduleId, {
        posX: snapToGrid(clamped.posX),
        posZ: snapToGrid(clamped.posZ),
      });
      return;
    }

    const effectiveRoom = getEffectiveRoom(get);
    if (!effectiveRoom) return;

    const mod = get().modules.find((m) => m.id === moduleId);
    if (!mod) return;
    const clamped = clampModuleOnFloor(
      pos.posX,
      pos.posZ,
      effectiveRoom.width,
      effectiveRoom.depth,
      mod.width,
      mod.depth,
    );
    const posX = snapToGrid(clamped.posX);
    const posZ = snapToGrid(clamped.posZ);
    const snapshot = get().modules;
    set((s) => ({
      modules: s.modules.map((m) =>
        m.id === moduleId ? { ...m, posX, posZ } : m,
      ),
      loading: { ...s.loading, updatingModule: true },
      error: null,
    }));
    try {
      await api.patchModule(moduleId, { posX, posZ });
      set((s) => ({ loading: { ...s.loading, updatingModule: false } }));
      void get().refreshQuote();
    } catch (e) {
      set((s) => ({
        modules: snapshot,
        loading: { ...s.loading, updatingModule: false },
        error: errMessage(e),
      }));
    }
  },

  removeModule: async (moduleId) => {
    if (get().furnitureModules.some((m) => m.id === moduleId)) {
      get().removeFurnitureModule(moduleId);
      return;
    }

    const snapshot = get().modules;
    set((s) => ({
      modules: s.modules.filter((m) => m.id !== moduleId),
      loading: { ...s.loading, removingModule: true },
      error: null,
    }));
    try {
      await api.deleteModule(moduleId);
      set((s) => ({ loading: { ...s.loading, removingModule: false } }));
      void get().refreshQuote();
    } catch (e) {
      set((s) => ({
        modules: snapshot,
        loading: { ...s.loading, removingModule: false },
        error: errMessage(e),
      }));
    }
  },

  refreshQuote: async () => {
    const project = get().project;
    if (!project) return;
    // Operación de fondo: no borra `error` al empezar (taparía otro aviso).
    trackLoading('quote', 1);
    const failure = await runQuoteRefresh(project.id);
    trackLoading('quote', -1);
    if (failure && get().project?.id === project.id) {
      set({ error: errMessage(failure.error) });
    }
  },

  loadCatalog: () => readCatalog(),

  refreshCatalog: async () => {
    await readCatalog();
    const projectId = get().project?.id;
    if (!projectId) return;
    set({ quoteStatus: 'pending' });
    scheduleQuoteRefresh(projectId);
  },

  createMaterial: async (input) => {
    await changeCatalog(() => api.createMaterial(input));
  },
  updateMaterial: async (id, patch) => {
    await changeCatalog(() => api.updateMaterial(id, patch));
  },
  deleteMaterial: (id) => changeCatalog(() => api.deleteMaterial(id)),
  createEdgeBanding: async (input) => {
    await changeCatalog(() => api.createEdgeBanding(input));
  },
  updateEdgeBanding: async (id, patch) => {
    await changeCatalog(() => api.updateEdgeBanding(id, patch));
  },
  deleteEdgeBanding: (id) => changeCatalog(() => api.deleteEdgeBanding(id)),
  createHardware: async (input) => {
    await changeCatalog(() => api.createHardware(input));
  },
  updateHardware: async (id, patch) => {
    await changeCatalog(() => api.updateHardware(id, patch));
  },
  deleteHardware: (id) => changeCatalog(() => api.deleteHardware(id)),

  loadSuppliers: () => readSuppliers(),
  createSupplier: async (input) => {
    await api.createSupplier(input);
    await readSuppliers();
  },
  updateSupplier: async (id, patch) => {
    await api.updateSupplier(id, patch);
    await readSuppliers();
  },
  deleteSupplier: (id) => changeCatalog(() => api.deleteSupplier(id)),

  createOffcut: async (input) => {
    await api.createOffcut(input);
    await readOffcuts();
  },
  updateOffcut: async (id, patch) => {
    await api.updateOffcut(id, patch);
    await readOffcuts();
  },
  deleteOffcut: async (id) => {
    await api.deleteOffcut(id);
    await readOffcuts();
  },

  applyPriceAdjustment: async (request) => {
    const { changes } = await changeCatalog(() => api.createPriceAdjustment(request));
    return changes;
  },
  undoPriceAdjustment: (id) => changeCatalog(() => api.undoPriceAdjustment(id)),

  clearError: () => set({ error: null }),
}));
