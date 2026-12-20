# 001 · Guardar el mueble paramétrico y unificar despiece y precio

- **Estado:** Implementada
- **Prioridad:** 1 (bloquea despiece exportable, optimizador multiplaca y presupuesto completo)
- **Implementación sugerida:** dos PRs, primero la parte A y después la parte B.

## Objetivo

Hoy el mueble paramétrico (`FurnitureModule`: vanos, baldas, tabiques, trasera, materiales) vive
solo en `useAppStore.furnitureModules` y se borra en `loadWorkspace`: al recargar la página se
pierde el diseño. Además hay dos cálculos de precio que no coinciden:

| Dónde | Fórmula actual | Problema |
|---|---|---|
| Backend (`quote/domain/pricing.engine.ts`) | ancho × alto × fondo × `Material.price` | Cobra volumen de la caja, no tablero; no conoce los muebles paramétricos |
| Frontend (`services/costCalculator.ts`) | 2 × área de la pieza × precio/m² | Cuenta las dos caras de cada pieza: duplica el costo |

Al terminar esta feature:

1. Todo mueble que el usuario crea o edita se guarda en la base y vuelve al recargar.
2. Backend y frontend calculan el despiece y el precio **con el mismo código**, y el presupuesto
   guardado (`Quote`) coincide con el que se ve en pantalla.
3. Los materiales de tablero salen de la base, no de una constante del frontend.

## Alcance

**Incluido**

- Modelo `Furniture` persistido por proyecto, con CRUD REST.
- Catálogo de materiales de tablero en `Material` (color, espesor, medidas de placa, precio por m²).
- Motor compartido de geometría, despiece y costo, usado por API y frontend.
- Cálculo de costo corregido: área de **una** cara × precio/m².
- Presupuesto del proyecto calculado en backend a partir de los muebles, con desglose.
- Guardado automático en el editor con indicador de estado.
- Moneda ARS en pantalla.

**Fuera de alcance** (van en especificaciones siguientes)

- Tapacantos, herrajes, mano de obra y margen.
- Trasera de espesor distinto (fibrofácil de 3 mm) y descuento de ranura.
- Optimizador multiplaca y exportación del despiece a PDF/CSV.
- Usuarios, talleres y permisos.
- Migrar o borrar el flujo de habitaciones (`Room`, `Module`, `RoomEditor…`): queda como está.

## Decisiones de diseño

1. **Modelo nuevo `Furniture`, no reutilizar `Module`.** `Module` pertenece a `Room`, tiene un
   solo material con FK `Restrict` y otro sistema de coordenadas. El editor actual trabaja por
   proyecto sobre un taller virtual de ±8 m, sin habitación. Mezclarlos rompería el flujo de
   habitaciones. `Module` y su cálculo por volumen se marcan `@deprecated`.
2. **Medidas como columnas, estructura como JSON.** `width`, `height`, `depth`, `thickness`,
   `posX`, `posZ` son columnas (se filtran, se validan y se leen fácil). Los vanos con sus
   secciones y la configuración de materiales van en columnas `Json` porque su forma es
   jerárquica y la maneja `normalizeFurnitureModule`. Un `schemaVersion` permite migrar ese JSON
   en el futuro.
3. **El id lo genera el cliente.** El frontend ya crea ids con `crypto.randomUUID()` y los usa en
   la selección y en los overrides de material. El `POST` acepta ese `id` (UUID validado) para no
   tener que reconciliar ids optimistas.
4. **Un solo motor en `shared/furniture-core/`.** TypeScript puro, sin dependencias de React, Nest
   ni Prisma. Lo importan el frontend (alias `@core`) y el backend (alias `@core` vía
   `tsconfig-paths`). Ver "Motor compartido" abajo.
5. **El backend es la fuente de verdad del presupuesto.** El frontend calcula al instante con el
   mismo motor para la vista previa; el total que se guarda y se muestra como "Presupuesto" sale
   de `POST /quotes/project/:projectId/calculate`.
6. **Precio de material por m² de placa.** `Material.price` pasa a significar precio por m² de
   una cara de tablero. Los cálculos de dinero en backend usan `Prisma.Decimal`; el motor
   compartido devuelve áreas en `number` (m²) y el backend multiplica en `Decimal`.

## Modelo de datos

Cambios en `prisma/schema.prisma` (una migración, por ejemplo `furniture_persistence`):

```prisma
model Project {
  id        String      @id @default(uuid())
  name      String
  createdAt DateTime    @default(now())
  rooms     Room[]
  quotes    Quote[]
  furniture Furniture[]
}

/// Mueble paramétrico del editor (taller virtual del proyecto).
model Furniture {
  /// UUID generado en el cliente (validado en el DTO).
  id             String   @id
  projectId      String
  project        Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)
  /// base_cabinet | wall_cabinet | tall_cabinet | drawer_unit
  type           String
  name           String?
  width          Float
  height         Float
  depth          Float
  thickness      Float
  hasBackPanel   Boolean  @default(true)
  /// Centro en planta del taller virtual (m).
  posX           Float    @default(0)
  posZ           Float    @default(0)
  frameColor     String
  /// FurnitureCompartment[] (vanos → sections).
  compartments   Json
  /// FurnitureMaterialConfig: defaultMaterialId + overrides (ids de Material).
  materialConfig Json
  schemaVersion  Int      @default(1)
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  @@index([projectId])
}

model Material {
  id          String      @id @default(uuid())
  /// Código estable para seeds y referencias legibles, p. ej. "melamine-white".
  code        String?     @unique
  name        String
  /// Precio por m² de una cara de tablero (ARS).
  price       Decimal     @db.Decimal(12, 2)
  /// Color de visualización (hex).
  color       String      @default("#d6d3d1")
  /// Espesor del tablero (m), p. ej. 0.018.
  thickness   Float       @default(0.018)
  /// Medidas de la placa comercial (m), para el optimizador.
  boardWidth  Float       @default(2.75)
  boardHeight Float       @default(1.83)
  modules     Module[]
}
```

**Seed** (`prisma/seed.ts` + `"prisma": { "seed": "ts-node prisma/seed.ts" }` en `package.json`):
upsert por `code` de los 4 materiales que hoy están en `FURNITURE_BOARD_MATERIALS`, con precios en
ARS de ejemplo y sus colores actuales. Idempotente.

**Datos existentes:** no hay muebles persistidos, así que no hace falta migrar datos. Los
`materialConfig` que se guarden desde ahora referencian `Material.id`.

## Motor compartido (`shared/furniture-core/`)

Mover a esta carpeta, sin cambiar su comportamiento salvo lo indicado:

| Hoy (frontend) | Destino |
|---|---|
| tipos de `store/furnitureTypes.ts` (`FurnitureModule`, `FurnitureCompartment`, `FurnitureSection`, `FurnitureMaterialConfig`, `FURNITURE_TEMPLATES`, `shelfPanelFullId`) | `shared/furniture-core/src/types.ts`, `templates.ts` |
| `lib/furnitureStructure.ts` | `shared/furniture-core/src/structure.ts` |
| `lib/furnitureGeometry.ts` (`buildFurniturePanels`, `PanelSpec`, `PanelRole`, `clampFurnitureOnFloor`, `WORKSPACE_HALF`) | `shared/furniture-core/src/geometry.ts` |
| `lib/furnitureMaterialResolve.ts` | `shared/furniture-core/src/materials.ts`, recibiendo el catálogo como parámetro en vez de importar `FURNITURE_BOARD_MATERIALS` |
| `lib/boardOptimization/extractPieces.ts` (`panelSizeToCutRectangle`) | base de `cutList.ts` |

Funciones nuevas:

```ts
/** Material mínimo que necesita el motor (el frontend lo arma desde la API). */
export type BoardMaterialRef = { id: string; name: string; pricePerM2: number };

/** Pieza del despiece (medidas de corte en m). */
export type CutPiece = {
  moduleId: string;
  panelId: string;      // id fijo: panel-left, separator-1, shelf-b0-<cid>…
  role: PanelRole;
  label: string;        // "Lateral I", "Tabique 1", "Balda"…
  lengthM: number;      // mayor de las dos dimensiones de la cara
  widthM: number;       // menor de las dos dimensiones de la cara
  thicknessM: number;
  materialId: string;
  areaM2: number;       // lengthM × widthM (UNA cara)
};

export function buildCutList(mod: FurnitureModule, catalog: BoardMaterialRef[]): CutPiece[];

export type CostLine = CutPiece & { materialName: string; unitPricePerM2: number; cost: number };
export type FurnitureCost = { lines: CostLine[]; total: number };

/** Costo en number para la vista previa del frontend. */
export function calculateFurnitureCost(
  mod: FurnitureModule,
  catalog: BoardMaterialRef[],
): FurnitureCost;
```

- `buildCutList` excluye los paneles `compartmentHit` (como hoy).
- `calculateFurnitureCost` reemplaza a `services/costCalculator.ts`: `cost = areaM2 × pricePerM2`
  (una cara). `boardDoubleFaceAreaM2` se elimina.
- `labelForPanel` reemplaza a `humanLabelForPanel` y se usa en despiece, costo y UI.

**Configuración:**

- `shared/furniture-core/tsconfig.json` con `strict: true`, sin `lib: dom`.
- Frontend: alias `@core` → `../shared/furniture-core/src` en `vite.config.ts` y en `paths` de
  `frontend/tsconfig.json` (agregar la carpeta a `include`).
- Backend: alias `@core/*` en `paths` de `tsconfig.json`, registrar `tsconfig-paths` en
  `start:dev`/`start:prod`, e incluir `shared/**` en `tsconfig.build.json`. Si al incluir `shared/`
  la salida pasa a `dist/src/main.js`, actualizar `start:prod` a `node dist/src/main`. Jest: hoy
  `rootDir` es `src`; cambiar a `roots: ['<rootDir>/src', '<rootDir>/shared']` y agregar
  `moduleNameMapper` para `^@core/(.*)$`.
- Los archivos del frontend que se mueven quedan como reexportaciones con
  `/** @deprecated Usar @core/... */` durante esta feature, para no romper imports de golpe.

Si la configuración del alias en Nest resulta más costosa de lo previsto, alternativa aceptable:
`shared/furniture-core` como paquete local con su propio `package.json` instalado con
`npm install ../shared/furniture-core` en ambas apps. Documentar la opción elegida en `CLAUDE.md`.

## API

### Recurso `furniture` (módulo `src/modules/furniture/`, patrón estándar del `CLAUDE.md`)

| Método y ruta | Cuerpo / query | Respuesta |
|---|---|---|
| `POST /furniture` | `CreateFurnitureDto` (incluye `id` UUID generado en cliente y `projectId`) | 201, `Furniture` |
| `GET /furniture?projectId=<uuid>` | `projectId` obligatorio (`ParseUUIDPipe`) | 200, `Furniture[]` ordenado por `createdAt` (excepción al `id: 'asc'` habitual: los ids son aleatorios y el orden de creación es el que ve el usuario) |
| `GET /furniture/:id` | | 200, `Furniture` |
| `PATCH /furniture/:id` | `UpdateFurnitureDto` (`PartialType`, sin `id` ni `projectId`) | 200, `Furniture` |
| `DELETE /furniture/:id` | | 204 |
| `GET /furniture/:id/cut-list` | | 200, `CutPiece[]` |

`CreateFurnitureDto`:

- Escalares con `class-validator`: medidas `@IsNumber() @IsPositive()` con máximos razonables
  (ancho y alto ≤ 4 m, fondo ≤ 1,2 m, espesor entre 0,008 y 0,05 m), `type` con `@IsIn` de los
  4 tipos, `frameColor` hex con `@Matches`.
- `compartments`: `@IsArray() @ArrayMinSize(1) @ValidateNested({ each: true })` con
  `FurnitureCompartmentDto { id: string; width: number; sections: FurnitureSectionDto[] }` y
  `FurnitureSectionDto { id: string; height: number }`, usando `@Type(() => …)`.
- `materialConfig`: `@ValidateNested()` con `FurnitureMaterialConfigDto { defaultMaterialId: UUID;
  overrides: { panels, shelves, compartments } }`. Los tres `overrides` son `@IsObject()`; sus
  valores se validan en el servicio.

`FurnitureService` (lógica, no en el controlador):

- `ensureProjectExists(projectId)` en `create` y `findAll`.
- Valida que cada material referenciado en `materialConfig` exista; si no:
  `BadRequestException('Material with id <id> not found')`.
- Pasa la entidad por `normalizeFurnitureModule` (motor compartido) antes de guardar, para que lo
  persistido siempre sea coherente (suma de vanos = ancho, suma de secciones = alto útil).
- Si el `id` ya existe en `POST`: `ConflictException`.

### Materiales

- `CreateMaterialDto` / `UpdateMaterialDto` suman `code?`, `color?`, `thickness?`,
  `boardWidth?`, `boardHeight?` con validación.
- `GET /materials` sin cambios de ruta.

### Presupuesto

`POST /quotes/project/:projectId/calculate`:

- Calcula con el motor compartido el despiece de todos los `Furniture` del proyecto y suma
  `Decimal(areaM2) × Material.price` por pieza.
- Hace upsert del `Quote` con ese total (como hoy).
- Responde `{ ...quote, lines: QuoteLine[] }`, donde `QuoteLine = { furnitureId, panelId, label,
  materialId, materialName, areaM2, unitPrice: string, cost: string }`. Las líneas no se guardan.
- La fórmula por volumen (`computeModuleLineTotal`, `computeProjectTotalFromModules`) queda
  `@deprecated` y ya no se usa en el cálculo.

Lógica pura en `quote/domain/furniture-pricing.ts`, con su `furniture-pricing.spec.ts`.

## Frontend

### Servicios

- `services/types.ts`: tipo `Furniture` (respuesta de la API), `Material` ampliado,
  `QuoteWithLines`.
- `services/api.ts`: `listFurniture(projectId)`, `createFurniture(payload)`,
  `patchFurniture(id, payload)`, `deleteFurniture(id)`, `getFurnitureCutList(id)`; `getQuote`
  devuelve `QuoteWithLines`.
- Mapeo `Furniture` ⇄ `FurnitureModule` en `lib/furniturePersistence.ts` (puro), aplicando
  `normalizeFurnitureModule` al cargar.
- `services/furnitureMaterials.ts` y `FURNITURE_BOARD_MATERIALS` quedan `@deprecated`; el
  catálogo sale de `store.materials`, convertido a `BoardMaterialRef[]` con un selector.

### Store (`useAppStore`)

- `loadWorkspace`: además de lo actual, `api.listFurniture(projectId)` → `furnitureModules`
  (ya no se reinicia a `[]`).
- `addFurnitureModule`: actualización optimista + `api.createFurniture`. Si falla, revertir y
  mostrar `error`. El material por defecto pasa a ser el primero del catálogo de la API.
- `updateFurnitureModule` y todas las acciones de estructura (vanos, baldas, tabiques, material,
  posición): actualizan el estado al instante y programan un guardado **con debounce de 600 ms por
  mueble** (`PATCH` con el mueble completo normalizado). Un arrastre continuo genera un solo
  `PATCH` al soltar o al quedar quieto.
- `removeFurnitureModule`: optimista + `api.deleteFurniture`; si falla, se restaura.
- Después de cada guardado exitoso, `refreshQuote()` (también con debounce).
- Nuevo estado `furnitureSave: { status: 'idle' | 'saving' | 'saved' | 'error'; error?: string }`
  y nuevas claves de `LoadingKey` según el patrón del `CLAUDE.md`.
- Al salir del proyecto o cerrar la pestaña con guardados pendientes: forzar el envío (flush) y,
  si hay error sin guardar, `beforeunload` con aviso.

### UI

- **Indicador de guardado** en el encabezado de `ProjectWorkspacePage`: "Guardando…", "Guardado",
  o "No se pudo guardar · Reintentar" (botón `ghost` que reenvía).
- **`FurnitureBudgetPanel`**: usa `calculateFurnitureCost` del motor con el catálogo de la API;
  formato `Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' })`. Muestra el total
  del presupuesto guardado (backend) y, si difiere de la vista previa porque hay cambios sin
  guardar, la etiqueta "Actualizando…".
- **Selector de material** en `FurnitureConfigPanel`: lista `store.materials` con su color.
- Todos los textos nuevos en español.

## Criterios de aceptación

- [x] Crear un proyecto, agregar 3 muebles, cambiar vanos, baldas, tabiques, materiales y
      posiciones, recargar la página: todo aparece igual.
- [x] Borrar un mueble y recargar: no vuelve.
- [x] Un arrastre de tabique genera como máximo un `PATCH` (verificable en la pestaña Red).
- [x] Con la API caída, editar un mueble muestra "No se pudo guardar · Reintentar"; al volver la
      API y reintentar, se guarda.
- [x] Mueble bajo de 0,60 × 0,80 × 0,50 m, 18 mm, 2 vanos, con fondo, todo en un material de
      precio P: el costo es la suma de áreas de una cara × P (ver test de referencia), no el doble.
- [x] El total de `FurnitureBudgetPanel` y el `totalPrice` de `POST /quotes/.../calculate`
      coinciden al centavo para el mismo proyecto guardado.
- [x] `GET /furniture/:id/cut-list` devuelve las mismas piezas (ids, medidas, material) que usa
      el optimizador de tablero del frontend.
- [x] `POST /furniture` con un `materialId` inexistente responde 400; con un `projectId`
      inexistente, 404; con un campo no declarado, 400.
- [x] `npx prisma db seed` carga los 4 materiales iniciales y se puede correr dos veces sin
      duplicar.
- [x] Los materiales se ven y eligen desde la base.
- [x] La UI muestra precios en pesos argentinos.
- [x] `npm test` (raíz) y `npm run build` (raíz y `frontend/`) pasan.
- [x] `CLAUDE.md` actualizado: el mueble ya no es "solo frontend", existe `shared/furniture-core`,
      el recurso `furniture` y el seed.

## Tests

Backend (Jest, al lado del código):

- `shared/furniture-core`: `buildCutList` para el mueble de referencia (piezas esperadas con
  medidas exactas), overrides de material por panel, balda y vano; exclusión de
  `compartmentHit`; `calculateFurnitureCost` con una cara.
- `quote/domain/furniture-pricing.spec.ts`: suma en `Decimal` sin errores de redondeo con varios
  muebles y materiales.
- `furniture.service`: proyecto inexistente, material inexistente, id duplicado, normalización
  aplicada al guardar.

Frontend: no hay runner de tests. El motor compartido se prueba desde Jest del backend, así que
la lógica queda cubierta sin agregar dependencias al frontend.

## Orden de implementación

**Parte A · Persistencia (PR 1)**

1. Schema + migración + seed de materiales.
2. Módulo `furniture` (CRUD + validación).
3. `api.ts`, mapeo, store con guardado con debounce, indicador de guardado.
4. Selector de materiales desde la API (mantener el costo actual hasta la parte B).

Bugs corregidos después de la parte A (PR #3): alta de muebles con la base sin materiales, cambio de
proyecto con un guardado fallido y borrado de un material en uso.

**Parte B · Motor compartido y precio (PR 2)**

Pendientes movidos desde la parte A: `normalizeFurnitureModule` en backend al guardar,
`GET /furniture/:id/cut-list` y `refreshQuote()` tras cada guardado exitoso (hasta entonces el
`Quote` del backend ignora `Furniture`). La UI en ARS y la fórmula de una cara también son de B.

1. Crear `shared/furniture-core`, mover tipos, estructura y geometría, configurar alias.
2. `buildCutList` + `calculateFurnitureCost` (una cara) + tests.
3. `furniture-pricing` en backend y nuevo `calculate` con líneas.
4. `FurnitureBudgetPanel` en ARS con el motor compartido; optimizador consumiendo `buildCutList`.
5. Actualizar `CLAUDE.md`.

Notas de la implementación de la parte B:

- `nest build` ya reescribe `@core/...` a rutas relativas, así que `tsconfig-paths` en
  `start:dev` y `start:prod` queda registrado como pide esta spec pero no es lo que resuelve el
  alias. No hizo falta la alternativa del paquete local.
- `normalizeFurnitureModule` no era idempotente cuando un vano o una sección quedaba en la medida
  mínima; se corrigió, porque ahora el backend vuelve a normalizar lo que manda el frontend.
- El override de material de un vano solo cambia el color del interior en la vista 3D: no hay una
  pieza cortable que le corresponda, así que no aparece en el despiece ni en el costo.
- Los límites de medidas del DTO siguen siendo más amplios que los de esta spec.
