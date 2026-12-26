import type {
  CutLayoutGroup,
  CutLayoutPieceInfo,
  CutLayoutSettings,
} from '@core/cutLayout';
import type { ClientQuoteDocumentStrings, QuoteSettings } from '@core/clientQuote';
import type { CutListRow, CutListSummary } from '@core/cutListGroup';
import type { QuoteDrawingsSetting } from '@core/furnitureDrawing';
import type { HardwareItem } from '@core/hardware';
import type { LabelFormatId, PieceLabel } from '@core/labels';
import type { PurchaseOrderDocument } from '@core/purchaseOrder';
import type { RemnantToSave, StockConsumption, StockUndoPlan } from '@core/stock';
import type {
  EdgeConfig,
  FurnitureConstruction,
  FurnitureFronts,
  HardwareConfig,
  HardwareKind,
  HardwareUnit,
  HingeDrilling,
  SlideDrilling,
} from '@core/types';
import type { CatalogEntity, CatalogTargets } from '@core/catalogLimits';

export type { CatalogEntity, CatalogTargets };

export type { CutListRow, CutListSummary };
export type {
  ClientQuoteDocumentStrings,
  ClientQuotePreview,
  FurnitureLabor,
  QuoteExtra,
  QuoteSettings,
} from '@core/clientQuote';

export type { LabelFormatId, PieceLabel };
export type { RemnantToSave, StockConsumption };

/** Retazo del stock de un tablero (medidas en metros; `lengthM` va a lo largo de la veta). */
export type Offcut = {
  id: string;
  materialId: string;
  lengthM: number;
  widthM: number;
  qty: number;
  note: string | null;
  /** Proyecto cuyo descuento lo creó; null si se cargó a mano. */
  sourceProjectId: string | null;
  createdAt: string;
};

/** Alta de un retazo (el PATCH acepta cualquier subconjunto; `note: null` la borra). */
export type OffcutInput = {
  materialId: string;
  lengthM: number;
  widthM: number;
  qty?: number;
  note?: string | null;
};

/** Resultado de descontar el stock de un proyecto. */
export type StockConsumptionResult = {
  consumption: StockConsumption;
  createdOffcuts: Offcut[];
};

/** Resultado de deshacer el descuento: lo devuelto y lo que se dejó como estaba. */
export type StockUndoResult = Pick<StockUndoPlan, 'restored' | 'skipped'>;
/** Pedido de materiales del proyecto (`GET /furniture/purchase-order`). */
export type { PurchaseOrderDocument };

/** Proveedor del catálogo de la API. */
export type Supplier = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  createdAt: string;
};

/** Alta de un proveedor (el PATCH acepta cualquier subconjunto; `null` borra el dato). */
export type SupplierInput = {
  name: string;
  phone?: string | null;
  email?: string | null;
  notes?: string | null;
};

/** Etiquetas de las piezas del proyecto (`GET /furniture/labels`). */
export type ProjectLabels = {
  projectName: string;
  labels: PieceLabel[];
};

/** Grupo del plan de corte con lo que agrega la API (`GET /furniture/cut-layout`). */
export type ProjectCutLayoutGroup = Omit<CutLayoutGroup, 'sheetsCost'> & {
  materialName: string;
  /** Piezas del material por `ref` (`${moduleId}:${panelId}`), con medidas de corte. */
  pieces: Record<string, CutLayoutPieceInfo>;
  /** Placas enteras × área × precio por m², con dos decimales. */
  sheetsCost: string;
};

export type ProjectCutLayout = {
  settings: CutLayoutSettings;
  groups: ProjectCutLayoutGroup[];
};

export type Project = {
  id: string;
  name: string;
  createdAt: string;
  /** Espesor de la sierra (m) del plan de corte. */
  sawKerfM?: number;
  /** Refilado (m) del plan de corte. */
  boardTrimM?: number;
  /** Datos del cliente del presupuesto (null = sin dato). */
  clientName?: string | null;
  clientPhone?: string | null;
  clientEmail?: string | null;
  clientAddress?: string | null;
  /** Ajustes del presupuesto; ausente o vacío = todo del taller. */
  quoteSettings?: QuoteSettings;
  /** Si el plan de corte y el pedido usan el stock del taller. */
  useStock?: boolean;
  /** Foto del stock descontado; null = sin descontar. */
  stockConsumption?: StockConsumption | null;
};

/** Perfil del taller (los importes y tasas llegan como string desde Decimal). */
export type BusinessProfile = {
  id: string;
  name: string;
  taxId: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  logoDataUrl: string | null;
  laborRatePerHour: string;
  minutesPerPiece: number;
  minutesPerEdgeMeter: number;
  minutesPerHardware: number;
  marginPct: string;
  vatRate: string;
  validityDays: number;
  paymentTerms: string | null;
  deliveryTerms: string | null;
  /** Dibujos del mueble en el presupuesto. */
  quoteDrawings: QuoteDrawingsSetting;
};

/** Presupuesto emitido sin el documento congelado (listado). */
export type IssuedQuoteSummary = {
  id: string;
  number: number;
  projectId: string;
  issuedAt: string;
  validUntil: string;
  total: string;
  voidedAt: string | null;
};

/** Presupuesto emitido con su documento congelado. */
export type IssuedQuote = IssuedQuoteSummary & { document: ClientQuoteDocumentStrings };

export type Room = {
  id: string;
  projectId: string;
  width: number;
  height: number;
  depth: number;
};

export type Material = {
  id: string;
  name: string;
  price: string;
  code: string | null;
  color: string;
  /** Espesor del tablero (m). */
  thickness: number;
  /** Medidas de la placa comercial (m). */
  boardWidth: number;
  boardHeight: number;
  /** Si el tablero tiene veta (las piezas no se giran en el plan de corte). */
  hasGrain?: boolean;
  /** Placas enteras en el stock. */
  stockSheets: number;
  /** Proveedor del artículo (null = sin proveedor). */
  supplierId: string | null;
  /** Código del artículo en el proveedor. */
  supplierCode: string | null;
};

/** Tapacanto del catálogo de la API (medidas en metros; el precio llega como string). */
export type EdgeBanding = {
  id: string;
  code: string | null;
  name: string;
  /** Espesor del tapacanto (m). */
  thickness: number;
  /** Alto del rollo (m). */
  height: number;
  color: string;
  /** Si true, su espesor se descuenta de la medida de corte. */
  discount: boolean;
  /** Precio por metro lineal (ARS). */
  pricePerMeter: string;
  /** Metros por rollo; null = se compra por metro. */
  rollLengthM: number | null;
  /** Metros en el stock. */
  stockMeters: number;
  /** Proveedor del artículo (null = sin proveedor). */
  supplierId: string | null;
  /** Código del artículo en el proveedor. */
  supplierCode: string | null;
};

/** Herraje del catálogo de la API (el precio llega como string). */
export type Hardware = {
  id: string;
  code: string | null;
  name: string;
  /** hinge | slide | handle */
  kind: string;
  /** Precio por unidad de venta (ARS). */
  price: string;
  /** unit | pair */
  unit: string;
  /** Solo correderas: largo (m) y familia. */
  lengthM: number | null;
  family: string | null;
  /** Solo correderas: holgura por lado entre caja y cuerpo (m). */
  sideClearanceM: number | null;
  /** Solo bisagras y correderas: medidas de perforación; null = las del motor. */
  drilling: HingeDrilling | SlideDrilling | null;
  /** Unidades o pares por caja; null = suelto. */
  packQty: number | null;
  /** Unidades o pares en el stock. */
  stockQty: number;
  /** Proveedor del artículo (null = sin proveedor). */
  supplierId: string | null;
  /** Código del artículo en el proveedor. */
  supplierCode: string | null;
};

/** Alta de un tablero (el PATCH acepta cualquier subconjunto; `code: null` lo borra). */
export type MaterialInput = {
  name: string;
  /** Precio por m² (ARS). */
  price: number;
  code?: string | null;
  color?: string;
  thickness?: number;
  boardWidth?: number;
  boardHeight?: number;
  hasGrain?: boolean;
  stockSheets?: number;
  supplierId?: string | null;
  supplierCode?: string | null;
};

export type EdgeBandingInput = {
  name: string;
  thickness: number;
  pricePerMeter: number;
  code?: string | null;
  height?: number;
  color?: string;
  discount?: boolean;
  rollLengthM?: number | null;
  stockMeters?: number;
  supplierId?: string | null;
  supplierCode?: string | null;
};

export type HardwareInput = {
  name: string;
  kind: HardwareKind;
  price: number;
  code?: string | null;
  unit?: HardwareUnit;
  /** Los tres, solo en correderas; `null` al pasar una corredera a otro tipo. */
  lengthM?: number | null;
  family?: string | null;
  sideClearanceM?: number | null;
  /** Solo bisagras y correderas; reemplaza el objeto entero y `null` vuelve a las del motor. */
  drilling?: HingeDrilling | SlideDrilling | null;
  packQty?: number | null;
  stockQty?: number;
  supplierId?: string | null;
  supplierCode?: string | null;
};

/** Cambio de precio calculado o aplicado por un ajuste masivo (importes con 2 decimales). */
export type PriceAdjustmentChange = {
  entity: CatalogEntity;
  entityId: string;
  name: string;
  oldPrice: string;
  newPrice: string;
};

export type PriceAdjustment = {
  id: string;
  createdAt: string;
  percent: string;
  roundTo: string;
  targets: CatalogTargets;
  undoneAt: string | null;
};

/** Ajuste del historial, con su cantidad de cambios. */
export type PriceAdjustmentSummary = PriceAdjustment & { changeCount: number };

/** Resultado de deshacer: lo restaurado y lo que se dejó como estaba. */
export type UndoResult = {
  restored: PriceAdjustmentChange[];
  skipped: {
    entity: CatalogEntity;
    entityId: string;
    /** null si el ítem se borró. */
    name: string | null;
    reason: 'changed' | 'deleted';
  }[];
};

/** Cambio de precio del historial de un ítem (`GET /catalog/price-changes`). */
export type PriceChange = {
  id: string;
  createdAt: string;
  entity: CatalogEntity;
  entityId: string;
  oldPrice: string;
  newPrice: string;
  /** null en una edición suelta. */
  adjustmentId: string | null;
  isUndo: boolean;
};

/** Mueble que usa un ítem del catálogo. */
export type UsedBy = {
  projectId: string;
  projectName: string;
  furnitureId: string;
  furnitureName: string;
};

/** Cuerpo del 409 al borrar un ítem en uso; `usedBy` trae hasta 20 muebles. */
export type InUseConflict = {
  message: string;
  total: number;
  usedBy: UsedBy[];
};

/** Mueble persistido en la API (medidas en metros). */
export type Furniture = {
  id: string;
  projectId: string;
  type: string;
  name: string | null;
  width: number;
  height: number;
  depth: number;
  thickness: number;
  hasBackPanel: boolean;
  /** Construcción (trasera, baldas); ausente en datos viejos. */
  construction?: FurnitureConstruction;
  /** Tapacantos por pieza; ausente en datos viejos. */
  edgeConfig?: EdgeConfig;
  /** Zonas de frente (puertas y cajones) por vano; ausente en datos viejos. */
  fronts?: FurnitureFronts;
  /** Herrajes elegidos; ausente en datos viejos. */
  hardwareConfig?: HardwareConfig;
  /** Minutos de mano de obra fijados a mano; null o ausente = la estimación. */
  laborMinutesOverride?: number | null;
  posX: number;
  posZ: number;
  frameColor: string;
  compartments: { id: string; width: number; sections: { id: string; height: number }[] }[];
  materialConfig: {
    defaultMaterialId: string;
    /** Acabado de los frentes; si falta, el del cuerpo. */
    frontsMaterialId?: string;
    overrides: {
      panels: Record<string, string>;
      shelves: Record<string, string>;
      compartments: Record<string, string>;
      /** Por id de pieza de frente; ausente en datos viejos. */
      fronts?: Record<string, string>;
    };
  };
  createdAt?: string;
  updatedAt?: string;
};

export type ModuleItem = {
  id: string;
  roomId: string;
  type: string;
  width: number;
  height: number;
  depth: number;
  /** Centro del módulo en el eje X (ancho de la habitación), origen en el centro. */
  posX?: number;
  /** Centro del módulo en el eje Z (fondo de la habitación). */
  posZ?: number;
  materialId: string;
  material?: Material;
};

export type Quote = {
  id: string;
  projectId: string;
  totalPrice: string;
};

type QuoteLineBase = {
  furnitureId: string;
  panelId: string;
  label: string;
  /** Id del material de tablero; en líneas 'edge', el id del tapacanto. */
  materialId: string;
  /** Nombre del material de tablero; en líneas 'edge', el del tapacanto. */
  materialName: string;
  /** Precio por m² en 'board'; precio por metro en 'edge'. */
  unitPrice: string;
  cost: string;
};

/** Línea de tablero: una pieza de un mueble (área de corte de una cara × precio/m²). */
export type BoardQuoteLine = QuoteLineBase & { kind: 'board'; areaM2: number };

/** Línea de tapacanto: los metros de un tipo de tapacanto en una pieza (× precio/metro). */
export type EdgeQuoteLine = QuoteLineBase & { kind: 'edge'; meters: number };

/** Línea de herraje: la cantidad de un herraje de un mueble × su precio por unidad de venta. */
export type HardwareQuoteLine = {
  kind: 'hardware';
  furnitureId: string;
  hardwareId: string;
  name: string;
  hardwareKind: 'hinge' | 'slide' | 'handle';
  qty: number;
  unit: 'unit' | 'pair';
  unitPrice: string;
  cost: string;
};

export type QuoteLine = BoardQuoteLine | EdgeQuoteLine | HardwareQuoteLine;

/** Presupuesto con el detalle por pieza (las líneas no se guardan en la base). */
export type QuoteWithLines = Quote & { lines: QuoteLine[] };

/** Despiece agrupado de todo el proyecto, con sus totales (`GET /furniture/cut-list`). */
export type ProjectCutList = {
  rows: CutListRow[];
  summary: CutListSummary;
  /** Herrajes del proyecto sumados por herraje. */
  hardware: HardwareItem[];
};
