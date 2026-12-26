# CLAUDE.md

Carpenter: aplicación de diseño paramétrico de mobiliario (carpintería) con presupuesto. Monorepo con dos apps independientes:

- **Raíz (`/`)** — API REST `carpenter-api` (NestJS + Prisma + PostgreSQL).
- **`frontend/`** — SPA `carpenter-web` (React + Vite + Three.js).
- **`shared/furniture-core/`** — motor del mueble (TypeScript puro) que usan las dos. No es un paquete: se importa por código fuente con el alias `@core`.

Cada una tiene su propio `package.json` y `node_modules`; no hay workspaces de npm. Ejecuta los comandos desde el directorio correspondiente.

## Comandos

### Base de datos (Docker)

`docker-compose.yml` levanta solo PostgreSQL 16 (`postgres:16-alpine`, contenedor `carpenter-postgres`, puerto `5432`, BD `carpenter`, datos en el volumen `postgres_data`). La API y el frontend se ejecutan fuera de Docker.

```bash
docker compose up -d      # arrancar PostgreSQL
docker compose down       # parar (conserva datos); `down -v` borra el volumen
```

`.env` para usarlo (credenciales de desarrollo definidas en el compose):

```
DATABASE_URL="postgresql://postgres:admin@localhost:5432/carpenter?schema=public"
```

Primer arranque: `docker compose up -d` → `npm run prisma:migrate` → `npm run start:dev`.

### Backend (raíz)

```bash
npm install
npm run prisma:generate   # regenerar @prisma/client tras cambiar schema.prisma
npm run prisma:migrate    # prisma migrate dev (crea/aplica migraciones)
npm run prisma:studio
npm run prisma:seed       # prisma/seed.ts: crea por code solo lo que falta de 5 materiales, 2 tapacantos y 8 herrajes (idempotente; no pisa precios)
npm run backfill:pin-defaults # fija trasera y herrajes en los muebles guardados con el catálogo actual; informa cuántos tocó (idempotente)
npm run start:dev         # Nest en watch, puerto PORT ?? 3000
npm run build             # nest build → dist/src/main.js (y dist/shared/)
npm run start:prod        # node -r tsconfig-paths/register dist/src/main
npm test                  # jest (ts-jest), archivos *.spec.ts de src/ y shared/
npx jest src/modules/quote/domain/pricing.engine.spec.ts   # un solo test
```

- `.env` (ignorado por git) define `DATABASE_URL` (PostgreSQL). Se carga con `import 'dotenv/config'` en `src/main.ts`.
- `npm run lint` existe, pero **no hay `eslint.config.js` ni config de Prettier** en el repo (ESLint 9 la exige), así que hoy falla.

### Frontend (`frontend/`)

```bash
npm install
npm run dev       # Vite en :5173, proxy /api → http://localhost:3000 (quita el prefijo /api)
npm run build     # tsc --noEmit && vite build — el type-check es la única verificación
npm run preview
```

- `VITE_API_BASE` (opcional) fija la URL del API en producción; por defecto `/api`.
- No hay tests ni linter en el frontend; la lógica del mueble se prueba en `shared/furniture-core` con el Jest de la raíz.

## Stack

| Capa | Tecnología |
|---|---|
| API | NestJS 10, Express, class-validator / class-transformer, `@nestjs/mapped-types` |
| Datos | Prisma 6, PostgreSQL, UUIDs como id, `Decimal(12,2)` para dinero |
| Tests | Jest 29 + ts-jest (solo backend) |
| UI | React 18, React Router 6, Zustand 5, Tailwind CSS 3 |
| 3D | three 0.170, @react-three/fiber 8, @react-three/drei 9 |
| HTTP | axios (instancia única `httpClient`) |
| TS | Backend: commonjs/ES2021, `strictNullChecks` + `noImplicitAny` (no `strict` completo). Frontend: `strict`, `noUnusedLocals`, `noUnusedParameters` |

## Motor compartido: `shared/furniture-core/src`

Geometría, estructura, despiece y costo del mueble. Lo importan la API y el frontend, así que el precio y las piezas salen del mismo código. Sin dependencias de React, Nest ni Prisma; imports internos relativos; tests `*.spec.ts` al lado.

| Archivo | Contenido |
|---|---|
| `types.ts`, `templates.ts` | `FurnitureModule` y afines, `FurnitureConstruction` con `DEFAULT_CONSTRUCTION` y `CONSTRUCTION_LIMITS`, `EdgeConfig`, `FurnitureFronts`, `HardwareConfig`, `HardwareRef`, `FurnitureCatalog`, plantillas de la paleta con sus frentes por defecto (`defaultFrontsForTemplate`) |
| `fronts.ts` | zonas de frente por vano: `normalizeFronts`, mutaciones (`addFrontZone`, `setFrontZoneHeight`…), `hingeCount`, `shelvesInsideFrontZone`, `furnitureWarnings` |
| `construction.ts` | `resolveConstruction` (completa y acota lo que falte), `withBackPanel`, `interiorDepth` |
| `hardwareCatalog.ts`, `hardware.ts` | herrajes: `normalizeHardwareConfig`, `slideFamilies`, `slideForDepth` (corredera de cada cajón) y `hardwareList` / `mergeHardwareLists` (bisagras, pares de correderas y manijas) |
| `structure.ts` | mutaciones de vanos y secciones, `normalizeFurnitureModule(mod, catalog)` (idempotente: el backend guarda lo mismo que ve el frontend) |
| `geometry.ts` | `buildFurniturePanels` (medidas reales), `compartmentClearWidth`, límites del taller |
| `materials.ts` | resolución de materiales |
| `edges.ts` | cantos por pieza: `normalizeEdgeConfig`, `resolvePanelEdges`, `setPanelEdge` |
| `cutList.ts` | `buildCutList` → `CutPiece[]` (medida final y de corte a 0,1 mm, cantos, `notes` con las ranuras, `grain`: lado paralelo a la veta), `edgeBandingMeters`, `labelForPanel` |
| `cutListGroup.ts` | `groupCutList` → `CutListRow[]` (piezas iguales en material, medidas, espesor, cantos, observaciones y veta, con `qty`; orden por material, largo y ancho) y `cutListSummary` (m² de corte por material y metros de canto por tapacanto). `sortedPieceGroups` es ese mismo orden, y lo usa la numeración del plan de corte |
| `cutLayout.ts`, `cutLayout.invariants.ts` | plan de corte multi-placa: `buildCutLayout(modules, catalog, settings, engine = guillotineLayout)` → un `CutLayoutGroup` por material (placas, piezas que no entran con su motivo, sobrantes, numeración, aprovechamiento y costo de placas enteras), `cutLayoutPieces`, `furnitureDisplayNames` (nombre del mueble o, si no tiene, el de su plantilla, numerado si se repite), `CUT_LAYOUT_LIMITS`, `DEFAULT_CUT_LAYOUT_SETTINGS`; `cutLayoutViolations` comprueba los invariantes en los tests. Stock (spec 011): `buildCutLayout` y `SheetLayoutEngine` aceptan como último parámetro opcional `CutLayoutStock` / `MaterialStock`; cada `Sheet` lleva `board` (su medida) y `source` (`new`, `stockSheet` u `offcut`), y cada grupo `newSheets`, `stockSheetsUsed` y `offcutsUsed` |
| `stock.ts` | stock del taller (spec 011), puro: `projectStock` (sin `useStock`, vacío; con descuento, la foto; si no, el actual), `stockConsumptionPlan` (qué descontar y qué retazos crear con los sobrantes elegidos, contados como multiconjunto), `stockUndoPlan` (qué devolver y qué va en `skipped`), `offcutSizeError`, `liveStockFromRows` (stock actual desde las filas; lo usan la API y el editor), `stockPlanKey` (huella del plan y el pedido, guardada en `StockConsumption.planKey`; los descuentos anteriores no la tienen), `remnantChoices` (sobrantes para guardar, marcados desde 0,30 × 0,30 m) y el tipo `StockConsumption` |
| `labels.ts` | etiquetas por pieza (spec 007, parte A): `buildPieceLabels(modules, catalog, layout)` → `PieceLabel[]` (código `{grupo}-{número}` del plan de corte; orden por grupo, placa y número, con las sin placa al final de su material; `sheetKind` dice de dónde sale su placa), `LABEL_FORMATS`, `paginateLabels` (A4 desde una posición inicial o rollo) y `shortLabelNotes` |
| `machining.ts` | mecanizados con coordenadas (spec 007, parte B, y spec 008): `DEFAULT_HINGE_DRILLING`, `DEFAULT_SLIDE_DRILLING`, `resolveHingeDrilling(ref)` / `resolveSlideDrilling(ref)` (completan el `drilling` del herraje con esos valores) y `moduleHingeDrilling(mod, catalog)` (la bisagra del mueble, `null` sin bisagra; la usan las cazoletas, las placas y la nota del despiece; los agujeros de corredera usan la de cada caja, `slideForDepth`), `SHELF_PIN`, `MIN_HINGE_DOOR_HEIGHT_M` (`HINGE_CUP` es un alias `@deprecated`), `slideHolesFromFrontM` (regla de sistema 32: 37 mm, el mayor `37 + 32·k ≤ L − 20 mm` y, desde 0,35 m, uno en `37 + 32·⌊k/2⌋`) y `pieceMachining(mod, piece, catalog)` → `{ ref, mirrored, ops, face2? }`: cazoletas en las puertas, placas de bisagra, agujeros de corredera (cajones con caja) y soportes de balda en laterales y tabiques, y ranura de la trasera `grooved` en laterales, base y tapa, sobre la pieza cortada vista desde la cara mecanizada (puertas, lateral izquierdo, tapa y cara 2 van reflejados en X). En tabiques la cara 1 es la del vano de la izquierda, `face2` existe solo si la cara 2 tiene operaciones y la profundidad no pasa de `t/2 − 1 mm`. Con `hingeId: null` no hay cazoletas ni placas |
| `dxf.ts` | DXF ASCII R12 en mm y CRLF: `pieceToDxf` (una pieza en su origen; con `face` 2, las operaciones de `face2`) y `sheetToDxf` (una placa del plan, solo cara 1; las piezas rotadas giran +90°; `PLACA` mide lo que `sheet.board`, también en un retazo), con las capas `PLACA`, `CONTORNO`, `TALADRO_D{ø}_P{prof}`, `RANURA_A{ancho}_P{prof}` y `TEXTO`. Se prueban leyéndolos con `dxf-parser` (devDependency) |
| `furnitureDrawing.ts` | dibujos SVG del mueble para el presupuesto (spec 009), puros y deterministas, en mm y solo con `viewBox`: `furnitureElevationSvg` (frente acotado con cotas, `Prof.`, frentes, líneas de apertura hacia las bisagras y las baldas y tabiques a la vista, sobre el hueco interior pintado con el color de la trasera; sin trasera no hay fondo), `furnitureIsometricSvg` (tres caras por pieza, sin las cajas de cajón, en el orden de `isometricPaintOrder`) y `furnitureDrawings(mod, catalog, setting)` → `FurnitureDrawings` o `undefined` con `'none'`; también `QUOTE_DRAWINGS_SETTINGS` (`none | elevation | both`). El SVG no lleva texto del usuario ni ids y solo admite colores hex (`Material.color`, que llega en `BoardMaterialRef.color`; si no, `tintForRole` y si no un gris). Las cotas del frente no bajan de `MIN_DRAWING_TEXT_MM` (2 mm) impresas en `DRAWING_BOX_MM` (45 × 40 mm), y si la medida de un vano no entra, los anchos van alternados en dos filas. Se prueban leyéndolos con `@xmldom/xmldom` (devDependency) |
| `cutListCsv.ts` | `cutListToCsv` (UTF-8 con BOM, `;`, CRLF, milímetros con coma decimal), `cutListRowCells`, `formatMm`, `CUT_LIST_COLUMNS`, `CUT_LIST_LEGEND`. Las celdas de texto que empiezan con `=`, `+`, `-`, `@`, tab o retorno de carro llevan un apóstrofo delante (inyección de fórmulas) |
| `cost.ts` | `calculateFurnitureCost`, `roundMoney` |
| `catalogLimits.ts` | editor de catálogo (spec 006): `CATALOG_LIMITS` (con `CATALOG_LIMITS.drilling`: diámetros, profundidades, distancias y hasta 10 agujeros por corredera), `DRILLING_FIELD_LIMITS` (qué campos tiene cada tipo de herraje y qué límite usa cada uno), los límites de stock (`stockSheets`, `stockQty`, `stockMeters` y `offcut`), los tipos `CatalogEntity` y `CatalogTargets`, y `pricePerM2FromBoard` / `boardPriceFromM2` (precio por placa ↔ por m², a 2 decimales) |
| `catalogSeries.ts` | `buildSlideSeries` (serie de correderas de una familia: largos y holgura en mm, precio primero + i × aumento) → `{ items }` con la forma del alta de herrajes o `{ error }` en español; hasta `SLIDE_SERIES_MAX_ITEMS` |
| `clientQuote.ts` | presupuesto para el cliente (spec 005): `QUOTE_LIMITS`, `QuoteSettings`, `estimateLaborMinutes` (piezas, metros de canto y herrajes → minutos, sin redondear), `resolveQuoteSettings` (proyecto sobre taller) y `computeClientQuote` (línea por mueble = (materiales + mano de obra) × (1 + recargo), redondeada por línea; subtotal, descuento, IVA, total y el detalle `internal`). El backend tiene la versión en `Decimal` en `quote/domain/client-quote.ts` y los totales coinciden al centavo. `buildClientQuotePreview` arma `{ document, internal, labor }` con importes en strings (misma forma que `GET /projects/:id/client-quote`) para la vista previa del frontend, y `ClientQuoteDocumentStrings` es el tipo único del documento. Cada línea lleva `drawings?` (spec 009) según `settings.drawings` |
| `fileName.ts` | `slug(text, fallback)` para nombres de archivo (ZIP de CNC y CSV del pedido): minúsculas, sin tildes, con guiones y hasta 60 caracteres |
| `purchaseOrder.ts` | pedido de materiales (spec 010): `buildPurchaseOrder(modules, catalog, layout, supplierOrder)` → un `PurchaseOrderGroup` por proveedor en el orden de `supplierOrder`, con los ítems sin proveedor (o desconocido) al final; dentro, tableros (placas del plan de corte), tapacantos (rollos o metros enteros según `rollLengthM`) y herrajes (cajas según `packQty`, o sueltos). El tipo `PurchaseOrderDocument` (importes en strings), `purchaseOrderMessage(doc, groupIndex)` (texto sin precios; omite las líneas con `buyQty` 0) `purchaseOrderLineTexts(line)` (artículo, Necesario, Comprar y Sobra de la tabla), `purchaseOrderToCsv(doc)` (convenciones de `cutListCsv.ts`) y `purchaseOrderFileName` (`<proyecto>-pedido.csv`). Con stock (spec 011) `buildPurchaseOrder` recibe además `{ edges, hardware }`; cada línea lleva `fromStockQty` (`buyQty` sale de `neededQty − fromStockQty`), la de tablero `offcutsUsed`, y «del stock» aparece en Necesario; `purchaseOrderStockTexts(line)` da Necesario y Del stock para la tabla con columna propia |

- **Catálogo**: todas las funciones reciben `FurnitureCatalog = { boards, edges, hardware }` como último parámetro (tableros y tapacantos ordenados por nombre, herrajes por tipo y nombre, como en la API). Cada tablero (`BoardMaterialRef`) trae su placa ya ordenada (`boardLengthM` ≥ `boardWidthM`) y `hasGrain`.
- **Costo = área de UNA cara de la medida de corte × `Material.price` (ARS por m²) + metros de canto × `EdgeBanding.pricePerMeter` + cantidad × `Hardware.price` de cada herraje de `hardwareList`**, por pieza y sin los `compartmentHit`. Las líneas se distinguen por `kind: 'board' | 'edge' | 'hardware'`. Se suma sin redondear y se redondea al centavo una sola vez, al final, tanto en la API (`Decimal`) como en pantalla (`roundMoney`): si se redondea antes, los totales dejan de coincidir.
- **Construcción** (`FurnitureModule.construction`): tipo de trasera (`none | nailed | grooved`), su espesor y material, ranura, retranqueo y holgura de las baldas, y de las cajas de cajón (`drawers`: reducción de alto y material). `hasBackPanel` se deriva de `construction.back.type !== 'none'`: no escribirlo por separado. Los límites están solo en `CONSTRUCTION_LIMITS` y los usan la normalización, el DTO y la UI.
- **Medidas reales** (`W`, `H`, `D` del mueble, `t` espesor del cuerpo, `tb` de la trasera). El motor no lleva factores visuales; si el 3D necesita separar piezas, lo hace `FurnitureMesh` al dibujar. Solo los `compartmentHit` tienen factores.

  | Pieza | Medida |
  |---|---|
  | Laterales | `H × Dc`, con `Dc = D − tb` si la trasera es clavada y `D` si no |
  | Base y tapa | `(W − 2t) × Dc` |
  | Trasera clavada / en ranura | `W × H` / `(W − 2t + 2·grooveDepth) × (H − 2t + 2·grooveDepth)` |
  | Tabique | `(H − 2t) × fondo interior` (`Dc`, o `D − grooveOffset − tb` en ranura) |
  | Balda | `(ancho libre − widthClearance) × (fondo interior − frontSetback)` |
  | Puerta simple o frente de cajón | `(ancho del vano − g) × (alto de la zona − g)`, con `g` = `construction.fronts.gap` |
  | Puerta doble (cada hoja) | `((ancho del vano − g) / 2 − g/2) × (alto de la zona − g)` |
  | Lateral de cajón (2) | `L × bh`: `L` = la corredera más larga de la familia con `L ≤ fondo interior − 0,01`; `bh` = alto del frente − `drawers.heightReduction` (mínimo 0,06) |
  | Frente interior y contrafrente | `(bw − 2·tc) × bh`, con `bw` = ancho libre − 2 × `sideClearanceM` de la corredera y `tc` el espesor del material de la caja |
  | Fondo de cajón | `bw × L`, con el material y el espesor de la trasera |

  El ancho libre (`compartmentClearWidth`) va entre caras reales: el tabique está centrado en la frontera entre vanos y le quita `t/2` a cada uno; el lateral quita `t`.
- **Frentes** (`FurnitureModule.fronts`): por vano, zonas apiladas de abajo hacia arriba (`open | door | drawer`; las puertas con `hinge` `left | right | double`) cuyas alturas suman el alto del mueble, con 0,06 m como mínimo. `normalizeFurnitureModule` las reescala cuando cambia el alto. Sin zonas, el vano es abierto: los muebles viejos no tienen frentes. Son frentes superpuestos: se miden sobre la grilla de vanos (no sobre las caras interiores), van delante del cuerpo (`z = D/2 + espesor/2`) y su espesor es el de su material. Roles `door` y `drawerFront`; las puertas llevan la nota de perforación con `hingeCount` bisagras (≤ 0,90 m: 2; ≤ 1,60: 3; ≤ 2,20: 4; más: 5) y el Ø y la distancia al canto de esa bisagra, solo si el mueble tiene bisagra (`hingeId` no `null`; sin ella tampoco hay cazoletas ni placas en el DXF) y la puerta mide 100 mm o más de alto. `furnitureWarnings` avisa de puertas simples de más de 0,60 m, de puertas de menos de 100 mm de alto (sin cazoletas), de baldas dentro de zonas de cajones y de cajones sin corredera que entre (o sin familia elegida); el motor no borra baldas.
- **Cajas de cajón**: cada cajón con corredera lleva su caja (roles `drawerSide`, `drawerBox`, `drawerBottom`), centrada en el vano y detrás del frente; si no entra ninguna corredera de la familia, no hay caja. `FurnitureMesh` solo las dibuja con los frentes transparentes u ocultos.
- **Herrajes** (`FurnitureModule.hardwareConfig`): `{ hingeId, slideFamily, handleId }`. Una clave ausente toma el primero del catálogo (por eso `{}` son los herrajes por defecto) y `null` significa sin ese herraje (la manija `null` es uñero). `hardwareList` cuenta `hingeCount` bisagras por hoja, un par de correderas por caja y una manija por hoja y por cajón (dos si el frente mide más de 0,60 m).
- **Materiales**: la trasera usa `construction.back.materialId`; si falta, `normalizeFurnitureModule` lo fija con el primer tablero del catálogo con su espesor o, si no hay, el del cuerpo (también con trasera `none`), para que un tablero nuevo no cambie muebles existentes (`panel-back` no es un override válido). El material por defecto del cuerpo es el primero del catálogo con 10 mm o más (`isBodyBoard`): el catálogo se ordena por nombre y el fibrofácil de 3 mm queda primero. Los frentes usan `overrides.fronts[panelId]`, después `frontsMaterialId` y, si no, el del cuerpo. Las cajas de cajón usan `construction.drawers.boxMaterialId` o el del cuerpo; su fondo, el de la trasera.
- **Cantos** (`FurnitureModule.edgeConfig`): tapacanto por defecto del mueble (`null` = ninguno) y overrides por pieza y lado (`null` = sin canto). **Largo es la medida paralela al frente, aunque no sea la mayor**, para que cada canto quede siempre en el mismo borde: `L1` frente, `L2` atrás, `A1`/`A2` los extremos (abajo/arriba en laterales y tabiques, izquierda/derecha en base, tapa y baldas). Sin override llevan canto solo en `L1`; la trasera, en ninguno. Los frentes, en los cuatro lados: `L1` abajo, `L2` arriba, `A1` izquierda y `A2` derecha (su largo es la medida horizontal). Laterales, frente interior y contrafrente de la caja, solo en `L1` (el canto de arriba); el fondo del cajón, en ninguno. Cambiar un lado con `setPanelEdge`, que no guarda lo que ya se hereda.
- **Plan de corte**: se optimiza por material, cada uno con su placa, con cortes de guillotina (`guillotineLayout`: best short side fit, determinista, `EPS` 1e-9). El área útil descuenta el refilado (`boardTrimM`) en cada borde y entre piezas queda la sierra (`sawKerfM`); los dos son del `Project`. La veta corre a lo largo de la placa (eje X): `grain` es `'width'` en puertas y trasera, `'length'` en el resto y `null` si el material no tiene veta; una pieza con veta no se gira. El presupuesto no cambia: `sheetsCost` (placas enteras × área × precio por m²) es solo informativo.
- **Medida final y de corte**: en `CutPiece`, `finishedLengthM`/`finishedWidthM` son las del mueble armado y `lengthM`/`widthM` las de corte: se resta el espesor de cada canto cuyo tapacanto tiene `discount` (`L1`/`L2` al ancho, `A1`/`A2` al largo). Los metros de canto van sobre la medida final, más `EDGE_WASTE_PER_EDGE_M` (0,03 m) por canto.
- Alias: `@core/<archivo>`, sin índice. Está en `tsconfig.json` (raíz), `frontend/tsconfig.json`, `frontend/vite.config.ts` y `moduleNameMapper` de `jest.config.js`. `nest build` ya reescribe `@core/...` a rutas relativas en `dist/`; `start:dev` y `start:prod` registran además `tsconfig-paths`.
- Vite solo sirve archivos de fuera de `frontend/` si están en `server.fs.allow`.

## Backend: arquitectura

`src/app.module.ts` importa `PrismaModule` (global) y un módulo por recurso: `project`, `room`, `module-item`, `material`, `edge-banding`, `hardware`, `quote`, `furniture`, `business-profile`, `client-quote`, `catalog`, `supplier`, `offcut`, `stock-consumption`.

`catalog` (spec 006, parte A) opera sobre los tres recursos del catálogo: `POST /catalog/price-adjustments` con `{ percent, roundTo, targets, dryRun? }` (cálculo puro en `Decimal` en `catalog/domain/price-adjustment.ts`; con `dryRun` responde 200 `{ changes }` sin guardar, si no 201 `{ adjustment, changes }` con precios, `PriceAdjustment` y `PriceChange` en una transacción; 400 con alcance vacío o ids inexistentes; 409 si un precio cambió entre el cálculo y la escritura), `GET /catalog/price-adjustments` (últimos 50, con `changeCount` y `undoneAt`), `POST /catalog/price-adjustments/:id/undo` (200 `{ restored, skipped }`: solo vuelven los ítems que siguen con el precio del ajuste, los demás van en `skipped` como `changed` o `deleted`; decisión pura en `catalog/domain/undo-plan.ts`; 404 inexistente, 409 ya deshecho) y `GET /catalog/price-changes?entity=&entityId=` (historial de un ítem, últimos 50) y `GET /catalog/price-changes/latest` (el último cambio de cada ítem con historial, con SQL `DISTINCT ON`; importes como strings de 2 decimales). Los límites están en `@core/catalogLimits`.

Cada módulo en `src/modules/<recurso>/` sigue la misma estructura por capas (Clean / hexagonal ligera):

```
<recurso>.module.ts                       # wiring: provide: <X>Repository, useClass: Prisma<X>Repository
domain/<recurso>.repository.ts            # abstract class <X>Repository + tipos Create<X>Data / Update<X>Data
infrastructure/prisma-<recurso>.repository.ts  # @Injectable, extends <X>Repository, usa PrismaService
application/<recurso>.service.ts          # lógica de negocio, lanza NotFoundException
presentation/<recurso>.controller.ts      # rutas REST
dto/create-<recurso>.dto.ts               # class-validator
dto/update-<recurso>.dto.ts               # extends PartialType(Create<X>Dto)
```

Al añadir un recurso, replica exactamente este patrón y regístralo en `AppModule`.

Convenciones:

- **Repositorio como clase abstracta** usada como token de inyección (no interfaces + símbolos). Los servicios dependen del abstracto, nunca de `Prisma<X>Repository`.
- Servicios: `findOne` / `update` / `remove` validan existencia con un `private ensureExists(id)` y lanzan `NotFoundException(\`<Entidad> with id ${id} not found\`)`. Las FKs se validan igual (`ensureProjectExists`, etc.).
- Controladores: CRUD estándar `POST /`, `GET /`, `GET /:id`, `PATCH /:id`, `DELETE /:id` (204 con `@HttpCode(HttpStatus.NO_CONTENT)`). Los ids se parsean con `ParseUUIDPipe`. Sin lógica en el controlador.
- `ValidationPipe` global con `whitelist`, `forbidNonWhitelisted`, `transform` y conversión implícita: todo campo de entrada debe estar decorado en el DTO o la petición se rechaza.
- Lógica de dominio pura (sin Nest ni BD) en `domain/`, p. ej. `quote/domain/furniture-pricing.ts`, con su `*.spec.ts` al lado. Usar `Prisma.Decimal` para cálculos de dinero, nunca `number`.
- `findAll` en repositorios ordena por `id: 'asc'`.

Rutas (`@Controller`): `projects`, `rooms`, `modules` (módulo `module-item`, modelo Prisma `Module`), `materials`, `edge-bandings`, `hardware`, `suppliers`, `offcuts`, `projects/:projectId/stock-consumption`, `furniture`, `quotes` + `POST /quotes/project/:projectId/calculate` (suma en `Decimal` el despiece de todos los `Furniture` del proyecto con `quote/domain/furniture-pricing.ts`, hace upsert del `Quote` único por proyecto y responde `{ ...quote, lines }`; las líneas no se guardan). La fórmula por volumen de `pricing.engine.ts` está @deprecated y ya no se usa.

Presupuesto para el cliente (spec 005, parte A): `GET|PATCH /business-profile` (recurso único, fila `default` que se crea al leerla; el logo es un data URL png/jpeg de hasta 300 KB, por eso `main.ts` sube el límite del body JSON a 1 MB), `GET /projects/:id/client-quote` (`{ document, internal, labor }` de la vista previa), `POST /projects/:id/client-quote/issue` (crea el `IssuedQuote` con número correlativo y el documento congelado; 400 sin muebles ni extras), `GET /issued-quotes?projectId=`, `GET /issued-quotes/:id` y `POST /issued-quotes/:id/void` (409 si ya estaba anulado; no hay `DELETE`). `PATCH /projects/:id` acepta los datos del cliente y `quoteSettings` (reemplaza el objeto entero; `null` en un campo = el del taller) y `PATCH /furniture/:id` acepta `laborMinutesOverride` (`null` vuelve a la estimación). Los importes del documento viajan como strings con 2 decimales. Los dibujos (spec 009, parte A) van en `lines[].drawings`: el taller los elige con `quoteDrawings` (`none | elevation | both`, por defecto `both`) y el proyecto con `quoteSettings.drawings` (`null` = el del taller), otro valor responde 400; la vista previa los arma y el `issue` los congela en el `document` (los emitidos anteriores no los tienen).

### Modelo de datos (`prisma/schema.prisma`)

`Project` 1—N `Room` 1—N `Module` N—1 `Material`; `Project` 1—1 `Quote` (`projectId @unique`). Borrado en cascada desde Project/Room; `Material` es `Restrict`. Dimensiones en `Float` (metros); `Module.posX/posZ` = posición en el suelo de la habitación. `Material` lleva la placa comercial (`boardWidth`, `boardHeight`, de 0,3 a 4 m) y `hasGrain`; `Project`, `sawKerfM` y `boardTrimM` para el plan de corte (límites en `CUT_LAYOUT_LIMITS`). En los PATCH de `Material` y `Project` un `null` en un campo obligatorio responde 400 (`PartialType(…, { skipNullProperties: false })`). Tras cambiar el schema: `npm run prisma:migrate` y commitear la carpeta de migración.

`BusinessProfile` (datos del taller, tarifa, minutos por unidad y valores por defecto del presupuesto, entre ellos `quoteDrawings`, String con default `both`), `IssuedQuote` (`Project` 1—N, cascada; `number` autoincremental, `document` Json congelado, `voidedAt`), `Project.clientName|clientPhone|clientEmail|clientAddress` y `Project.quoteSettings` (Json, `{}` = todo del taller) y `Furniture.laborMinutesOverride` (Float?, `null` = estimada) componen el presupuesto para el cliente.

Historial de precios del catálogo (spec 006): `PriceChange` (`entity` = `material | edgeBanding | hardware`, `entityId` sin FK, `oldPrice`, `newPrice`, `isUndo`) queda aunque se borre el ítem. El `update` de `PrismaMaterialRepository`, `PrismaEdgeBandingRepository` y `PrismaHardwareRepository` lo registra, sin `adjustmentId`, en la misma transacción y solo si el precio cambia; el alta no registra nada. `PriceAdjustment` (`percent`, `roundTo`, `targets`, `undoneAt`) agrupa los cambios de un ajuste masivo (`PriceAdjustment` 1—N `PriceChange`, `SetNull`).

`Hardware.drilling` (Json?, spec 008) guarda las medidas de perforación de una bisagra (`HingeDrilling`) o una corredera (`SlideDrilling`), en metros y solo lo cargado; `null` = las del motor. `POST` y `PATCH /hardware` lo aceptan (reemplaza el objeto entero; `null` vuelve a los valores por defecto) y responden 400 fuera de límites, en una manija, con campos del otro tipo o con `holesFromFrontM` no creciente o no menor que el largo; el DTO (`hardware-drilling.dto.ts`) valida los límites y `HardwareService` la validación cruzada sobre la fila como va a quedar. El repositorio escribe `null` como `Prisma.DbNull`. El mapper lo pasa al motor; el ajuste de precios y el historial no lo tocan.

`Supplier` (nombre, teléfono, mail y notas; spec 010) tiene los `Material`, `EdgeBanding` y `Hardware` que lo llevan en `supplierId` (FK `SetNull`: borrar un proveedor no responde 409 y deja sus ítems sin proveedor), con `supplierCode` (código del artículo). Además, `EdgeBanding.rollLengthM` (`null` = por metro) y `Hardware.packQty` (unidades o pares por caja; `null` = suelto). Los `POST` y `PATCH` de los tres catálogos aceptan estos campos (`null` los borra; 400 con un `supplierId` inexistente o fuera de `CATALOG_LIMITS`) y el mapper los pasa al motor. El módulo `supplier` expone el CRUD `/suppliers`, ordenado por nombre.

Stock del taller (spec 011, parte A): `Material.stockSheets` (placas enteras), `EdgeBanding.stockMeters`, `Hardware.stockQty` (unidades o pares), `Offcut` (retazos: `materialId` con cascada, `lengthM` a lo largo de la veta, `widthM`, `qty`, `note`, `sourceProjectId` sin FK), `Project.useStock` (`false` por defecto) y `Project.stockConsumption` (Json: la foto `StockConsumption` de `@core/stock`; `null` = sin descontar). Con `useStock` `false` el plan, las etiquetas, el CNC y el pedido salen como sin la feature (`furniture/domain/no-stock-baseline.spec.ts`). El módulo `offcut` expone el CRUD `/offcuts` (`GET /offcuts?materialId=` por tablero, área e id; 400 si el tablero no existe o las medidas no entran en `offcutSizeError`). `POST` y `PATCH` de los tres catálogos aceptan su campo de stock, sin registrar `PriceChange`; `PATCH /projects/:id` acepta `useStock` (409 si cambia con un descuento hecho). `POST /projects/:id/stock-consumption` con `{ remnants: [{ materialId, lengthM, widthM }] }` descuenta lo que usa el plan y crea los retazos elegidos (201 `{ consumption, createdOffcuts }`; 400 sin `useStock` o sin muebles; 409 si ya hay descuento, si un sobrante no está en el plan o si el stock cambió) y `DELETE` lo deshace (200 `{ restored, skipped }`; 409 sin descuento). El módulo `stock-consumption` hace cada operación en una transacción con la fila del proyecto en `FOR UPDATE` y escrituras condicionadas al valor leído.

`Furniture` (módulo `src/modules/furniture`): mueble paramétrico persistido por `Project` (cascada). El `id` lo genera el cliente (UUID). `compartments`, `materialConfig`, `construction`, `edgeConfig`, `fronts` y `hardwareConfig` son `Json` (`schemaVersion` 2 = con `construction`, 3 = con `fronts`, 4 = con `hardwareConfig`). API: `POST /furniture` (201; 404 proyecto inexistente, 400 material o tapacanto inexistente en `materialConfig` (incluidos `frontsMaterialId` y `overrides.fronts`), `construction.back`, `construction.drawers.boxMaterialId` o `edgeConfig`, 400 si un herraje de `hardwareConfig` no existe o es de otro tipo, o si ninguna corredera tiene esa familia, 409 id repetido), `GET /furniture?projectId=` (ordenado por `createdAt`), `GET|PATCH /furniture/:id` (404 si no existe; un `null` en una medida del PATCH, 400), `GET /furniture/:id/cut-list` (`CutPiece[]`), `GET /furniture/cut-list?projectId=` (`{ rows, summary, hardware }` de todo el proyecto con `groupCutList`, `cutListSummary` y `mergeHardwareLists`; 404 proyecto inexistente; declarada antes de `:id` en el controlador para que Nest no la tome como un id), `GET /furniture/cut-layout?projectId=` (el `CutLayout` con la sierra y el refilado del proyecto; cada grupo suma `materialName`, `pieces` por ref (`${moduleId}:${panelId}`, con mueble, rótulo, medidas de corte y veta) y `sheetsCost` como string calculado en `Decimal` con `furniture/domain/sheets-cost.ts`; 404 proyecto inexistente; declarada antes de `:id`), `GET /furniture/labels?projectId=` (`{ projectName, labels }`: una `PieceLabel` por pieza del mismo plan de corte, con `buildPieceLabels` de `@core/labels`; `labels: []` sin muebles; 404 proyecto inexistente; declarada antes de `:id`), `GET /furniture/cnc-export?projectId=` (ZIP `<proyecto>-cnc.zip` armado con `fflate` en `furniture/domain/cnc-export.ts`: `LEEME.txt`, `placas/` con un DXF por placa del plan y `piezas/` con uno por pieza, más `…-cara2.dxf` en los tabiques con operaciones en la cara 2; `Content-Disposition` expuesto en CORS; 404 proyecto inexistente, 400 sin muebles; declarada antes de `:id`), `DELETE /furniture/:id` (204). `create` y `update` guardan siempre el mueble normalizado, con `construction` y `hasBackPanel` juntos (un cliente que solo manda `hasBackPanel` sigue funcionando); las filas se pasan al motor con `furniture/domain/furniture-core.mapper.ts`, que también pone `name` en el `FurnitureModule` (la normalización no lo lleva). La validación cruzada vive en `FurnitureService` vía `PrismaService`; la persistencia, en `FurnitureRepository`.

`cut-layout`, `purchase-order`, `labels` y `cnc-export` arman el mismo plan con `furniture/domain/project-layout.ts` (función pura sobre las filas, con `projectStock`), que también usa el descuento. En el CNC, la placa que es un retazo se llama `…-retazo-{n}.dxf` y `LEEME.txt` suma una línea solo si hay alguno; `sheetsCost` y lo que se compra cuentan solo las placas nuevas.

Pedido de materiales (spec 010): `GET /furniture/purchase-order?projectId=` responde un `PurchaseOrderDocument` calculado al vuelo (no se guarda) con el mismo plan de corte que `GET /furniture/cut-layout` y los proveedores ordenados por nombre; 404 proyecto inexistente; sin muebles, `groups: []`; declarada antes de `:id`. Los importes salen en `Decimal` de `furniture/domain/purchase-order-amounts.ts`: el precio de cada unidad de compra (placa, rollo, metro, caja, unidad o par) se redondea al centavo antes de multiplicar.

`materialConfig` referencia `Material` sin FK: los ids salen de `collectMaterialIds` (`furniture/domain`) y `DELETE /materials/:id` responde 409 si `FurnitureRepository.countReferencingMaterial` encuentra muebles que lo usan (también como `construction.back.materialId` y `construction.drawers.boxMaterialId`) (por eso `MaterialModule` importa `FurnitureModule`). `EdgeBanding` (tapacanto: espesor, `discount`, precio por metro) funciona igual con `edgeConfig`: `collectEdgeBandingIds` y `countReferencingEdgeBanding`. `Hardware` (bisagra, corredera o manija; precio por unidad o por par; las correderas con largo, familia y holgura lateral), con `hardwareConfig`: `countReferencingHardware` cuenta los muebles que usan su id y, si es una corredera, su familia (por eso `HardwareModule` importa `FurnitureModule`). El 409 de los tres `DELETE` es `{ message, total, usedBy: [{ projectId, projectName, furnitureId, furnitureName }] }` (`furniture/application/in-use-conflict.ts`): `findReferencingMaterial`, `findReferencingEdgeBanding` y `findReferencingHardware` usan el mismo `WHERE` que su `countReferencing…` y devuelven hasta 20, por nombre de proyecto y antigüedad del mueble, con el nombre que da `furnitureDisplayNames` (`furniture/domain/used-by.ts`).

## Frontend: arquitectura

```
src/
  main.tsx, App.tsx      # rutas: "/" (ProjectCreatePage), "/project/:projectId" (ProjectWorkspacePage), "/project/:projectId/despiece" (ProjectCutListPage), "/project/:projectId/corte" (ProjectCutLayoutPage), "/project/:projectId/etiquetas" (ProjectLabelsPage), "/project/:projectId/presupuesto" (ProjectQuotePage), "/project/:projectId/pedido" (ProjectPurchaseOrderPage), "/presupuestos/:issuedQuoteId" (IssuedQuotePage), "/taller" (BusinessProfilePage), "/catalogo" (CatalogPage), "/stock" (StockPage)
  pages/                 # páginas de ruta
  components/            # componentes React (named exports, un componente por archivo, PascalCase)
  components/three/      # escenas 3D de habitación
  store/useAppStore.ts   # store Zustand único (estado + acciones async contra el API)
  services/              # client.ts (axios + ApiError), api.ts (funciones REST), types.ts (DTOs del API)
  lib/                   # lógica pura: catálogo de tableros, cola de guardado, persistencia, snap, optimización
  hooks/                 # hooks (useFurnitureCost)
```

Hay dos dominios separados — no mezclarlos:

1. **Persistido en API**: `Project`, `Room`, `ModuleItem`, `Material`, `EdgeBanding`, `Hardware`, `Supplier`, `QuoteWithLines` (tipos en `services/types.ts`; los `Decimal` llegan como `string`).
2. **Mueble paramétrico persistido**: `FurnitureModule` (vanos `compartments` → `sections`, baldas = fronteras entre secciones, tabiques, trasera) en `store.furnitureModules`. Se carga en `loadWorkspace` (`listFurniture`), el alta y la baja son optimistas y la edición se guarda con debounce de 600 ms por mueble (`lib/furnitureSaveQueue.ts`). Si al cambiar de proyecto queda algo sin guardar, `loadWorkspace` no abre el nuevo: pone `blockedProjectId` y `ProjectWorkspacePage` ofrece reintentar o descartar (`discardFurnitureSaves`). Sus catálogos vienen de `store.materials`, `store.edgeBandings` y `store.hardware`, convertidos a `FurnitureCatalog` con el selector memoizado `selectFurnitureCatalog` (`lib/boardCatalog.ts`). `FurnitureBudgetPanel` muestra la vista previa (`calculateFurnitureCost`) y el total guardado del backend; después de cada guardado, alta o baja el store recalcula el `Quote` con debounce de 300 ms por proyecto y `quoteStatus` (`fresh | pending | error`) dice si está al día.

La UI actual del workspace es `FurnitureEditor` (paleta, vista 2D, viewport 3D, panel de configuración, presupuesto y la pestaña "Plan de corte"). Desde el encabezado de `ProjectWorkspacePage`, "Exportar CSV" arma el despiece agrupado con el estado del store (`lib/cutListExport.ts`) y "Despiece" abre `ProjectCutListPage`, que espera los guardados pendientes (`flushFurnitureSaves`), pide `GET /furniture/cut-list?projectId=` y muestra una tabla por material con las mismas celdas que el CSV (`cutListRowCells`) y la tabla de herrajes del proyecto; se imprime en A4 con el CSS `@media print` de `index.css`. "Plan de corte" abre `ProjectCutLayoutPage`, que también espera los guardados y pide `GET /furniture/cut-layout?projectId=`. Muestra la sierra y el refilado editables en mm (`lib/cutLayoutSettings.ts`; al cambiarlos, `saveProjectCutSettings` guarda el proyecto y actualiza `store.project`) y el resumen por material, con el costo de placas enteras al lado del costo por m² de pieza del presupuesto (`lib/cutLayoutBudget.ts`). Debajo va una placa por bloque (`CutSheetSvg` y la lista de sus piezas) y arriba el aviso de piezas que no entran. "Exportar CNC (DXF)" (spec 007, parte B) espera los guardados, pide `GET /furniture/cnc-export` como `Blob` (`exportProjectCnc`) y lo descarga con `lib/fileDownload.ts`. Se imprime en A4 apaisado con la página con nombre `@page cutlayout`, una placa por hoja. **Etiquetas** (spec 007, parte A): "Etiquetas", en `ProjectWorkspacePage` y en `ProjectCutLayoutPage`, abre `ProjectLabelsPage`, que espera los guardados y pide `GET /furniture/labels?projectId=`. Formato (A4 3 × 8 o rollo 100 × 50 mm) y posición inicial (solo A4) se guardan en `localStorage` (`lib/labelSettings.ts`); los filtros por material y mueble, no. Las hojas salen de `paginateLabels` con las medidas en mm de `LABEL_FORMATS` y cada etiqueta es `PieceLabelView`. Se imprime sin márgenes con las páginas con nombre `@page labels` y `@page labelroll`. **Presupuesto para el cliente** (spec 005): "Presupuesto" abre `ProjectQuotePage` (formulario con `ClientQuoteForm` y `QuoteLaborTable`, documento `ClientQuoteDocumentView` con la vista previa de `buildClientQuotePreview`, `QuoteInternalPanel` fuera de la impresión y `IssuedQuoteList`); "Emitir" pide confirmación, espera los guardados (`flushQuoteSaves`), llama a `issueClientQuote` y abre `IssuedQuotePage` (`/presupuestos/:id`), que muestra el documento congelado con "Imprimir / Guardar PDF" y "Anular" (A4 vertical, `@page clientquote`, en las hojas que haga falta sin partir filas, marca ANULADO). `ClientQuoteDocumentView` muestra los `drawings` de cada línea (spec 009, parte B) solo como `<img>` con data URL (`lib/svgDataUrl.ts`: `svgDataUrl` y `svgFitMm`, que ajusta a 45 × 40 mm según el `viewBox`), nunca con `innerHTML` ni `dangerouslySetInnerHTML`. Qué dibujos van se elige en "Dibujos en el presupuesto" de `ClientQuoteForm` (con "Como el taller" = `null`) y de `BusinessProfilePage`, con las opciones `DRAWINGS_OPTIONS` de `lib/quoteForm.ts`. `/taller` (`BusinessProfilePage`) edita el perfil del taller. Estado nuevo del store: `businessProfile`, `furnitureLaborOverrides` (se manda en el PATCH del mueble por `furnitureSaveQueue`) y los guardadores con debounce de 600 ms de `lib/debouncedSave.ts` (`projectSave`, `businessProfileSave`; `updateProjectQuote`, `setFurnitureLaborOverride`, `flushQuoteSaves`, `retryQuoteSaves`). La lista de emitidos y el emitido usan estado local de la página. `RoomEditor`, `RoomEditor3D`, `RoomSceneView`, `QuotePanel`, `ModuleListPanel` y `ModulePositionControls` corresponden al flujo de habitaciones y no se importan desde la UI actual.

**Catálogo** (spec 006): el enlace "Catálogo", junto a "Taller" en `ProjectWorkspacePage` y `ProjectCreatePage`, abre `CatalogPage` (`/catalogo`), con las pestañas Tableros, Tapacantos, Herrajes y Proveedores (`CatalogBoardsTable`, `CatalogEdgesTable`, `CatalogHardwareTable`, en el orden de la API; herrajes agrupados por tipo y familia). Cada `CatalogCell` guarda al salir o con Enter (casillas y listas, al cambiar), valida con `lib/catalogEditor.ts` (límites de `CATALOG_LIMITS`, medidas en mm) y muestra el error en la celda; el precio de tablero se edita por m² o por placa. "Nuevo" (`hooks/useDraftRow.ts`) crea la fila con Enter o al salir de ella cuando están los obligatorios. En Herrajes, las bisagras y las correderas tienen un botón "Perforación" que abre `HardwareDrillingDialog` (campos en mm con el valor por defecto como ayuda; vacío = por defecto; "Restablecer" guarda `null`; los agujeros de corredera, separados por comas, y vacío = sistema 32); la validación es pura en `lib/hardwareDrilling.ts` y guarda con `updateHardware`. `CatalogDeleteButton` pide confirmación y ante un 409 lista `usedBy` con enlace al proyecto. La columna "Último cambio" sale de `GET /catalog/price-changes/latest` (estado local de la página, releído cuando cambian las listas) y abre `PriceHistoryDialog`. Acciones del store: `loadCatalog`, `refreshCatalog`, `create|update|delete` de `Material`, `EdgeBanding` y `Hardware`, `applyPriceAdjustment` y `undoPriceAdjustment` (los usan `PriceAdjustmentPanel`, que antes de aplicar repite el `dryRun` y no aplica si difiere de la vista previa, y `PriceAdjustmentList`, detrás de "Actualizar precios"); después de cada cambio releen los tres catálogos y, con un proyecto abierto, recalculan su `Quote`. **Proveedores** (spec 010): `CatalogSuppliersTable` (al borrar, la confirmación dice cuántos ítems quedan sin proveedor, contados con los catálogos del store); las otras tres tablas tienen "Proveedor" (con "Sin proveedor") y "Cód. proveedor", Tapacantos además "Rollo (m)" y Herrajes "Caja" (vacío = `null`). Acciones `loadSuppliers` y `create|update|deleteSupplier` (`loadCatalog` también los trae; borrar relee los cuatro catálogos). `loadWorkspace` pide `POST /quotes/project/:projectId/calculate` en lugar de leer el `Quote` guardado.

**Pedido de materiales** (spec 010): "Pedido", en `ProjectWorkspacePage` y en `ProjectCutLayoutPage`, abre `ProjectPurchaseOrderPage`, que espera los guardados de muebles y de sierra y refilado (`flushFurnitureSaves` y `flushCutSettingsSave`; no sigue si `furnitureSave.status` queda en `error`), pide `GET /furniture/purchase-order?projectId=` y usa estado local. Muestra una `PurchaseOrderSupplierCard` por proveedor y el total; "Copiar mensaje" (`PurchaseOrderCopyButton`, no se ofrece si el mensaje es `''`; si el portapapeles falla, el texto en un cuadro), "Exportar CSV" e "Imprimir" (A4 vertical, `@page purchaseorder`, un proveedor por hoja). Sin muebles solo el aviso y "Volver al editor". Los textos del usuario van como texto de React, nunca como HTML.

**Stock** (spec 011): el enlace "Stock", junto a "Catálogo", abre `StockPage` (`/stock`), con las pestañas Tableros (`StockBoardsTable`, con los retazos en `StockOffcutList`), Tapacantos y Herrajes (`StockEdgesTable`, `StockHardwareTable`); se edita con `CatalogCell` y se valida en `lib/stockEditor.ts`. Los metros se muestran con el valor exacto. Al borrar un tablero, el catálogo dice cuántos retazos se borran. Estado del store: `offcuts` (los traen `loadWorkspace` y `loadCatalog`) y las acciones `create|update|deleteOffcut`, `saveProjectUseStock` (lo espera `flushCutSettingsSave`), `consumeStock` y `undoStock`. En el plan de corte y el pedido, `ProjectStockToggle` cambia `useStock` (deshabilitado con un descuento hecho). El plan rotula cada placa (`lib/projectStock.ts`), la dibuja con `sheet.board` (los retazos sin refilado) y con `StockConsumptionPanel` descuenta (`StockConsumptionDialog`, que antes vuelve a pedir plan y pedido), deshace y avisa si el plan cambió (`lib/stockConsumption.ts`). El pedido suma la columna "Del stock" solo con `useStock`, `BoardLayoutView` usa el mismo stock que la API (`projectCutStock`) y la etiqueta lleva "R" en las placas que son retazo.

Convenciones:

- Imports con alias `@/` → `src/` (configurado en `vite.config.ts` y `tsconfig.json`). `import type` para tipos.
- **Estado**: todo en `useAppStore`; leer con selectores individuales `useAppStore((s) => s.x)`. Las acciones async siguen el patrón `set loading[key]=true, error=null` → `try` llamada `api.*` → `catch` `error: errMessage(e)` → `finally` limpiar loading. Añadir nuevas claves a `LoadingKey`.
- **API**: nunca usar axios directamente; añadir funciones a `services/api.ts` que usen `httpClient` y devuelvan `data`. Los errores llegan normalizados como `ApiError` (`status`, `isNetworkError`).
- **Lógica pura en `lib/`**, no en componentes. Las mutaciones del mueble (añadir/quitar vano, balda, mover tabique…) viven en `@core/structure` y se invocan desde acciones del store; pasar por `normalizeFurnitureModule` al cargar datos. `lib/furnitureStructure.ts`, `lib/furnitureGeometry.ts`, `lib/furnitureMaterialResolve.ts`, `store/furnitureTypes.ts`, `services/costCalculator.ts` y `services/furnitureMaterials.ts` son reexportaciones @deprecated: en código nuevo importar de `@core/...` o `@/lib/boardCatalog`.
- **Dinero**: en pantalla siempre ARS con `formatArs` (`lib/formatMoney.ts`).
- **Unidades**: el modelo siempre en **metros** (espesor típico 0.018). `dimensionDisplayUnit` (`'m' | 'mm'`) solo afecta a la visualización.
- **Coordenadas 3D**: Y hacia arriba; posiciones de mueble = centro en planta (`posX`, `posZ`), limitadas con `clampFurnitureOnFloor` (taller de ±`WORKSPACE_HALF` = 8 m) y `snapToGrid` (paso 1 m). `PanelSpec.position` es el centro del panel en espacio local del mueble (origen en el centro del suelo del mueble).
- Ids de panel con formato fijo (`panel-left`, `separator-{n}`, `shelf-b{n}-{compartmentId}`, `front-{cid}-z{n}` y `front-{cid}-z{n}-l|-r` en puerta doble, `drawer-{cid}-z{n}-side-l|side-r|front|back|bottom`, `comp-hit-s{idx}-{cid}`): se usan como claves de overrides de material, no cambiarlos a la ligera. Los paneles `compartmentHit` son solo volúmenes de picking y se excluyen de costes y despiece.
- **Plan de corte del editor**: `BoardLayoutView` calcula `buildCutLayout` en el frontend con los muebles del store, `selectFurnitureCatalog` y la sierra y el refilado de `store.project`, así que da las mismas placas que la página y la API. Muestra una placa por vez, con selector de material y de placa; por defecto, el material del cuerpo del mueble seleccionado (`resolveBoardMaterialId`). `lib/boardOptimization/` es solo una reexportación `@deprecated` de `@core/cutLayout`: no usarla en código nuevo.
- **Estilos**: Tailwind con tokens propios (`surface`, `surface-card`, `surface-border`, `ink`, `ink-muted`, `accent`, `accent-hover`; fuente DM Sans). Preferirlos a colores arbitrarios. Componentes base: `Button` (`variant: primary | ghost | danger`), `Card`, `TextField`.

## Estilo de código (ambas apps)

- TypeScript, 2 espacios, comillas simples, punto y coma, trailing commas, ~100 columnas.
- Archivos: backend en kebab-case con sufijo de rol (`*.service.ts`, `*.controller.ts`, `*.dto.ts`, `prisma-*.repository.ts`); frontend `PascalCase.tsx` para componentes y `camelCase.ts` para lógica.
- Exports con nombre (sin `export default`, salvo archivos de config).
- `type` en lugar de `interface` para tipos de datos.
- Idioma: textos de UI, comentarios del frontend y descripciones de tests en **español**; mensajes de excepción del backend en inglés. Comentarios JSDoc `/** … */` breves sobre campos y funciones no obvias.
- Números grandes con separador `_` (`1_000_000`, `30_000`).
- Marcar APIs obsoletas con `/** @deprecated Usar {@link nueva} */` en vez de borrarlas de golpe.

## Git

- Ramas: `develop` (trabajo diario y destino de los PRs) y `main` (principal). Las ramas de feature salen de `develop` y vuelven a `develop` por PR.
- Commits en español con prefijo tipo Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`).

## Especificaciones de features

Las features nuevas se especifican antes de implementarse en `docs/features/` (índice y formato en `docs/features/README.md`). Para implementar una:

- Leé la especificación completa y respetá sus decisiones de diseño; si algo no se puede hacer como dice, explicá por qué y proponé la alternativa antes de desviarte.
- Si la especificación divide el trabajo en partes, implementá una parte por PR.
- Al terminar, marcá los criterios de aceptación cumplidos, cambiá su estado a **Implementada** en el archivo y en el índice, y actualizá este `CLAUDE.md` si cambió la arquitectura o una convención.
