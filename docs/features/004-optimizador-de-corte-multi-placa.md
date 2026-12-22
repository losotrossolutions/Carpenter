# 004 · Optimizador de corte multi-placa

- **Estado:** Implementada
- **Prioridad:** 4 (sin un plan de corte por placas el taller no puede usar el despiece para
  cortar, y el presupuesto no sabe cuántas placas se compran)
- **Implementación sugerida:** dos PRs desde la misma rama de feature (`feat/004-plan-de-corte`):
  parte A (motor y API) y parte B (página del plan de corte).

## Objetivo

Que el despiece de todo el proyecto se reparta en placas comerciales, por material, con cortes de
guillotina como los de una seccionadora, respetando la veta, el espesor de la sierra y el
refilado. El carpintero tiene que poder imprimir un plano por placa con las piezas numeradas, ver
cuántas placas compra y cuánto desperdicia.

Hoy hay un optimizador MVP (`frontend/src/lib/boardOptimization/`) que acomoda todas las piezas en
**una sola placa** de medida fija en el store (2,80 × 2,07), no usa las medidas de placa de
`Material`, no separa por material, no tiene veta, sierra ni refilado, y solo existe en el
frontend.

## Alcance

**Incluido**

- Motor de corte en `shared/furniture-core` (lo usan la API y el frontend), con varias placas por
  material y cortes de guillotina.
- Medidas de placa por material (ya existen `boardWidth` y `boardHeight` en `Material`) y veta
  (campo nuevo `hasGrain`).
- Sentido de la veta por pieza, sacado del rol.
- Espesor de sierra y refilado por proyecto.
- Piezas que no entran, con el motivo.
- Sobrantes útiles por placa (informativo).
- Resumen por material: placas, aprovechamiento y costo de placas enteras.
- Endpoint `GET /furniture/cut-layout?projectId=`.
- Página "Plan de corte" con una placa por hoja, imprimible en A4 apaisado.
- Reemplazo del optimizador MVP del editor.

**Fuera de alcance**

- Cambiar el presupuesto: sigue cobrando por m² de pieza. El costo en placas enteras se muestra al
  lado, solo como información.
- Stock de placas y de retazos entre proyectos.
- Elegir la veta pieza por pieza (sale del rol; se podrá hacer después con un override).
- Exportar a seccionadora o CNC, y etiquetas (candidata a una spec propia).
- Editor de materiales en la UI: `hasGrain` y las medidas de placa se cargan por API o seed.

## Decisiones de diseño

1. **El motor vive en el núcleo compartido**, igual que el despiece: así la API y la pantalla dan
   el mismo plan, y la página imprimible lo pide al backend como hace el despiece.
2. **Cortes de guillotina**: cada corte atraviesa de lado a lado el rectángulo que corta. Es lo
   que hace una seccionadora y lo que el carpintero puede seguir a mano. Por eso el algoritmo es
   de rectángulos libres partidos en dos, no de nesting libre.
3. **Se optimiza por material**: cada material es un grupo con su placa. La trasera de 3 mm y las
   cajas de cajón quedan en las placas de su propio material (desaparece el filtro por espesor del
   MVP).
4. **La veta corre a lo largo de la placa.** El largo de la placa es la mayor de `boardWidth` y
   `boardHeight` y va en el eje X del plano. Una pieza con veta solo se coloca con su lado de veta
   paralelo a X; sin veta, el motor puede girarla.
5. **El sentido de la veta sale del rol** de la pieza: a lo largo de su `lengthM` en todas, salvo
   puertas y trasera, que la llevan a lo largo de su `widthM` (vertical en el mueble). Con eso los
   laterales, tabiques y puertas quedan con veta vertical, y base, tapa, baldas y frentes de cajón
   con veta horizontal.
6. **Determinista**: la misma entrada da siempre el mismo plan (orden total al ordenar y al
   desempatar). Si no, el plano impreso y la pantalla podrían no coincidir.
7. **Motor intercambiable**: la API y la UI llaman a `buildCutLayout`, que usa un `SheetLayoutEngine`.
   Los criterios fijan invariantes y cantidades de placas, no posiciones, para que el algoritmo se
   pueda mejorar sin romper los tests.

## Parte A · Motor y API

### Modelo de datos

`prisma/schema.prisma`:

```prisma
model Material {
  // …
  /// Medidas de la placa comercial (m). El largo de placa es la mayor de las dos y la veta corre
  /// a lo largo.
  boardWidth  Float   @default(2.75)
  boardHeight Float   @default(1.83)
  /// Si el tablero tiene veta (madera, enchapado, melamina con dibujo): las piezas no se giran.
  hasGrain    Boolean @default(false)
}

model Project {
  // …
  /// Espesor de la sierra (m): se deja entre piezas.
  sawKerfM    Float @default(0.004)
  /// Refilado (m): franja que se descarta en cada borde de la placa.
  boardTrimM  Float @default(0.01)
}
```

- Migración nueva. Los materiales y proyectos existentes toman los valores por defecto.
- `CreateMaterialDto` suma `hasGrain` (opcional, booleano). `boardWidth` y `boardHeight` ya
  estaban; validar que sean ≥ 0,3 y ≤ 4.
- `CreateProjectDto` / `UpdateProjectDto` suman `sawKerfM` (0 a 0,01) y `boardTrimM` (0 a 0,05),
  opcionales. Los límites van en una constante del motor `CUT_LAYOUT_LIMITS`, como
  `CONSTRUCTION_LIMITS`, y los usan el DTO y la UI.
- Seed: roble y nogal con `hasGrain: true`; las melaminas lisas sin veta; las cinco con placa de
  2,75 × 1,83, salvo el fibrofácil de 3 mm, que va de 2,60 × 1,83.
- `BoardMaterialRef` del catálogo suma `boardLengthM`, `boardWidthM` (ya ordenadas: largo ≥ ancho)
  y `hasGrain`. Los convierten el mapper del backend y `selectFurnitureCatalog` del frontend.

### Veta en el despiece

`CutPiece` suma:

```ts
/** Lado de la pieza que va paralelo a la veta; null si el material no tiene veta. */
grain: 'length' | 'width' | null;
```

`'width'` para los roles `door` y `back`, `'length'` para el resto, `null` si el material de la
pieza no tiene veta. `groupCutList` lo incluye en la clave de agrupación (dos piezas iguales con
distinta veta no son la misma fila). El CSV y la tabla de despiece no cambian.

### Motor (`shared/furniture-core/src/cutLayout.ts`)

```ts
export type CutLayoutSettings = { sawKerfM: number; boardTrimM: number };

export const DEFAULT_CUT_LAYOUT_SETTINGS: CutLayoutSettings = { sawKerfM: 0.004, boardTrimM: 0.01 };
export const CUT_LAYOUT_LIMITS = {
  sawKerfM: { min: 0, max: 0.01 },
  boardTrimM: { min: 0, max: 0.05 },
};

/** Pieza a colocar. `length` y `width` son las medidas de CORTE. */
export type LayoutPiece = {
  ref: string;                 // `${moduleId}:${panelId}`
  lengthM: number;
  widthM: number;
  grain: 'length' | 'width' | null;
};

export type SheetSpec = { lengthM: number; widthM: number };

export type Placement = {
  ref: string;
  /** Esquina inferior izquierda en la placa, en metros, con el origen en la esquina de la placa
   *  (el refilado queda dentro: x ≥ boardTrimM). */
  x: number;
  y: number;
  /** Medidas ocupadas en X e Y. */
  sizeX: number;
  sizeY: number;
  /** true si el lengthM de la pieza quedó en Y. */
  rotated: boolean;
};

export type Sheet = {
  index: number;               // 1, 2, …
  placements: Placement[];
  usedAreaM2: number;          // suma de las piezas
  /** Rectángulos libres con los dos lados ≥ MIN_REMNANT_SIDE_M (0,15 m). */
  remnants: { x: number; y: number; sizeX: number; sizeY: number }[];
};

export type UnplacedPiece = { ref: string; reason: 'too-large' | 'grain' };

export type SheetLayoutEngine = (
  pieces: readonly LayoutPiece[],
  sheet: SheetSpec,
  settings: CutLayoutSettings,
) => { sheets: Sheet[]; unplaced: UnplacedPiece[] };

export const guillotineLayout: SheetLayoutEngine;
```

`buildCutLayout(modules, catalog, settings, engine = guillotineLayout)` arma el plan del proyecto:

1. `buildCutList` de cada mueble y agrupa las piezas por `materialId` (sin `compartmentHit`).
2. Por material, corre el motor con su placa y suma los datos del grupo.
3. Devuelve los grupos ordenados por nombre de material:

```ts
export type CutLayoutGroup = {
  materialId: string;
  thicknessM: number;
  sheet: SheetSpec;
  hasGrain: boolean;
  sheets: Sheet[];
  unplaced: UnplacedPiece[];
  /** Número de cada pieza en el plano, 1..n dentro del grupo, en el orden de `groupCutList`. */
  pieceNumbers: Record<string, number>;
  piecesAreaM2: number;        // suma de las piezas colocadas
  sheetsAreaM2: number;        // placas × largo × ancho (placa entera, con refilado)
  yieldPct: number;            // piecesAreaM2 / sheetsAreaM2 × 100, 0 si no hay placas
  /** Placas enteras × área × precio por m², sin redondear (se redondea al mostrar). */
  sheetsCost: number;
};

export type CutLayout = { settings: CutLayoutSettings; groups: CutLayoutGroup[] };
```

#### Algoritmo `guillotineLayout`

Todas las comparaciones con tolerancia `EPS = 1e-9` m (un encaje exacto entra).

1. **Área útil**: `(sheet.lengthM − 2·trim) × (sheet.widthM − 2·trim)`, empezando en `(trim, trim)`.
2. **Orientaciones permitidas** de cada pieza: con `grain = 'length'`, solo `lengthM` en X; con
   `'width'`, solo `widthM` en X; con `null`, las dos (si la pieza es cuadrada, una).
3. **Piezas que no entran**: si ninguna orientación permitida entra en el área útil, la pieza va a
   `unplaced` con `reason: 'grain'` si girada entraría y `'too-large'` si no.
4. **Orden**: por lado mayor descendente, después lado menor descendente, después `ref` ascendente.
5. **Colocación** (best short side fit): para cada pieza se prueban todas las placas abiertas en
   orden, todos sus rectángulos libres y todas las orientaciones permitidas, y se elige la que deja
   el menor sobrante en el lado corto (`min(libre.x − pieza.x, libre.y − pieza.y)`). Empates: menor
   sobrante en el lado largo, menor índice de placa, menor `y`, menor `x`, orientación sin girar.
   Si no entra en ninguna, se abre una placa nueva.
6. **Partición**: la pieza va a la esquina inferior izquierda del rectángulo libre. Sobrantes
   `dx = libre.sizeX − pieza.sizeX − kerf` y `dy = libre.sizeY − pieza.sizeY − kerf`. Si `dx < dy`,
   corte horizontal: arriba queda un libre de ancho completo (`libre.sizeX × dy`) y a la derecha
   uno de la altura de la pieza (`dx × pieza.sizeY`). Si no, corte vertical: a la derecha uno de
   altura completa (`dx × libre.sizeY`) y arriba uno del ancho de la pieza (`pieza.sizeX × dy`).
   Se descartan los libres con un lado ≤ 0. Si la pieza toca el borde del libre en un eje (el
   sobrante es ≤ 0 contando la sierra), en ese eje no se deja sierra ni libre.
7. **Sobrantes**: al terminar, los libres de cada placa con los dos lados ≥ 0,15 m van a `remnants`.

Los rectángulos libres de la guillotina no se superponen, así que tampoco se superponen las piezas.

### API

`GET /furniture/cut-layout?projectId=` (en `FurnitureController`, declarada antes de `:id` como
`cut-list`): 404 si el proyecto no existe; responde el `CutLayout` con los ajustes del proyecto y,
en cada grupo, `materialName`, `pieces` (por `ref`: `moduleName`, `label`, medidas de corte, veta) y
`sheetsCost` como string con dos decimales (`Decimal`, redondeo al final). El resto en números.

`PATCH /projects/:id` acepta `sawKerfM` y `boardTrimM`.

### Criterios de aceptación (A)

Placa de 2,75 × 1,83, sierra 4 mm y refilado 10 mm (área útil 2,73 × 1,81), salvo que se diga otra
cosa:

- [x] Dos piezas de 1,363 × 1,81 sin veta entran en 1 placa (1,363 + 0,004 + 1,363 = 2,730).
      Con 1,364 hacen falta 2 placas. El aprovechamiento con 1,363 es 98,04 %.
- [x] Una pieza de 2,80 × 0,50 queda en `unplaced` con `'too-large'`.
- [x] Una pieza con `lengthM` 0,30, `widthM` 1,85 y `grain: 'length'` queda en `unplaced` con
      `'grain'`. La misma pieza sin veta se coloca girada (`rotated: true`).
- [x] 30 piezas de 0,60 × 0,40 sin veta ocupan 2 placas.
- [x] Invariantes, comprobados en esos casos y en el proyecto de referencia: ninguna pieza se
      superpone con otra ni con la franja de refilado; entre dos piezas vecinas hay al menos
      la sierra; las piezas con veta nunca están giradas respecto de su veta; cada pieza aparece
      una sola vez, colocada o en `unplaced`.
- [x] Proyecto con el mueble bajo de referencia (0,60 × 0,80 × 0,50, melamina blanca 18 mm,
      trasera clavada de 3 mm, con sus dos puertas) y la cajonera de la spec 003: un grupo por
      material (melamina blanca y fibrofácil de 3 mm); la melamina ocupa 2 placas (sus piezas
      llenan el 98 % del área útil de una) y el fibrofácil 1 placa de 2,60 × 1,83.
- [x] Una placa de melamina blanca (24.000 ARS/m²) cuesta 120.780,00 ARS en `sheetsCost`
      redondeado al centavo (2,75 × 1,83 × 24.000; en el motor, comparar con `toBeCloseTo`).
- [x] Dos llamadas con la misma entrada devuelven el mismo plan.
- [x] Laterales y puertas de roble tienen veta (`'length'` y `'width'`); las de melamina blanca,
      `null`.
- [x] `GET /furniture/cut-layout?projectId=` responde 404 con un proyecto inexistente, y
      `PATCH /projects/:id` con `sawKerfM: 0.02` responde 400.

### Notas de la implementación (A)

- **Criterio del proyecto de referencia ajustado**: decía "cada material en 1 placa", pero no se
  puede. Con las dos puertas del mueble bajo de referencia, las piezas de melamina suman 4,84 m²
  contra 4,94 m² útiles de una placa (98 %). Sin puertas son 4,37 m² (88 %) y el algoritmo deja
  una pieza en una segunda placa. El usuario eligió fijar lo que da: melamina en 2 placas y
  fibrofácil en 1.
- **Invariantes**: los comprueba `cutLayoutViolations` (`cutLayout.invariants.ts`) en los
  criterios, en el proyecto de referencia, en 200 juegos aleatorios con y sin veta y en los bordes
  de la partición (encaje exacto en X y en Y, sobrante menor que la sierra, sierra 0).
- **Empates y orden**: el motor ordena las piezas, así que el orden de entrada no cambia el plan.
  Dos candidatos que difieren en menos de `EPS` empatan y se desempata como dice el algoritmo;
  `unplaced` va por `ref`. Una pieza cuadrada con veta tiene una sola orientación, sin girar.
- **Numeración**: `pieceNumbers` sigue el orden de filas de `groupCutList` (exportado como
  `sortedPieceGroups`) y desempata por `ref`.
- **Grupos**: se ordenan por nombre de material (`localeCompare('es')`) y después por id. Un
  material que no está en el catálogo se omite, porque no hay medidas de placa. El `thicknessM`
  del grupo es el del tablero.
- **Nombre del mueble**: `FurnitureModule` suma `name?`. Lo pone el mapper del backend desde la
  fila, porque la normalización no lo lleva. `cutLayoutPieces` usa `name` o, si falta, el id.
- **`sheetsCost` en la API**: se calcula en `Decimal` (`furniture/domain/sheets-cost.ts`) con el
  precio del catálogo, y se redondea una sola vez al final.
- **PATCH con `null`**: `UpdateMaterialDto` y `UpdateProjectDto` usan
  `PartialType(…, { skipNullProperties: false })`, como `UpdateFurnitureDto`. Un `null` en
  `sawKerfM`, `boardTrimM`, `hasGrain`, las medidas de placa o el nombre responde 400. `code: null`
  sigue borrando el código.
- **`hasGrain` no booleano**: la conversión implícita del `ValidationPipe` global convierte un
  texto en `true`, igual que en el resto de los booleanos de la API.
- **Optimizador del editor**: `lib/boardOptimization/` no cambia hasta la parte B.

## Parte B · Página del plan de corte

- **Ruta** `/project/:projectId/corte` (`ProjectCutLayoutPage`), con un botón "Plan de corte" en
  el encabezado de `ProjectWorkspacePage`, al lado de "Despiece". Igual que el despiece, espera
  los guardados pendientes (`flushFurnitureSaves`) y pide `GET /furniture/cut-layout?projectId=`.
- **Encabezado**: proyecto, fecha, sierra y refilado editables (`TextField` en mm, límites de
  `CUT_LAYOUT_LIMITS`; al cambiar guardan el proyecto y vuelven a pedir el plan).
- **Resumen por material**: placas, medidas de placa, m² de piezas, aprovechamiento %, costo de
  placas enteras (`formatArs`) y, al lado, el costo por m² de pieza del presupuesto, para
  compararlos.
- **Una placa por bloque** (y por hoja A4 apaisada al imprimir): SVG a escala con el contorno de la
  placa, la franja de refilado sombreada, las piezas con su número (y la medida si el rectángulo
  da), los sobrantes útiles rayados y una flecha de veta si el material tiene veta. Debajo, la
  lista de piezas de la placa: número, mueble, pieza, largo × ancho de corte, girada sí/no.
- **Piezas que no entran**: aviso arriba de todo con las piezas y el motivo ("más grande que la
  placa" / "no entra con la veta").
- **Impresión**: reglas `@media print` en `index.css` como en el despiece; un salto de página por
  placa.
- **Editor**: `BoardLayoutView` muestra la primera placa del material del mueble seleccionado (con
  un selector de material y de placa) usando `buildCutLayout` en el frontend, y un enlace a la
  página. Se quitan `boardSpec`, `boardProjectMode` y el filtro por espesor del store.
  `lib/boardOptimization/` queda como reexportación `@deprecated` del motor nuevo.

### Criterios de aceptación (B)

- [x] La página muestra una placa por bloque con piezas numeradas que coinciden con la lista, y la
      impresión sale con una placa por hoja.
- [x] Cambiar la sierra o el refilado guarda el proyecto y redibuja el plan.
- [x] El total de placas por material de la página coincide con el de la API (es el mismo
      endpoint) y con la vista del editor.
- [x] Con una pieza más grande que la placa se ve el aviso con su nombre y el motivo.
- [x] El editor ya no usa la medida de placa fija del store.

### Notas de la implementación (B)

- **Impresión**: la página usa una página CSS con nombre (`@page cutlayout`, A4 apaisado), así
  que el despiece sigue en A4 vertical. Cada placa va en su hoja, con el SVG a la izquierda y la
  lista en letra chica a la derecha; entran unas 35 piezas por hoja, y con más la lista sigue en
  la hoja siguiente. El resumen y el aviso van en la primera hoja.
- **Ajustes**: sierra y refilado se guardan al salir del campo o con Enter, no en cada tecla. Un
  valor fuera de rango muestra el error en el campo y no se guarda. Al guardar se actualiza
  `store.project`, que es lo que usa el editor.
- **Costo por m² de pieza**: área de corte de todas las piezas del grupo (colocadas y las que no
  entran) × precio del material, redondeado una vez. Es lo mismo que cobra el presupuesto por esos
  tableros. La página pide los materiales a la API, así que funciona aunque se abra directo.
- **Nombres de los muebles**: los muebles creados desde la paleta no tienen nombre y el plan
  mostraba su id. `furnitureDisplayNames` usa el nombre de la plantilla ("Mueble bajo", "Cajonera")
  y numera los que se repiten, en el orden de creación.
- **Editor**:
  - La pestaña "Optimización de tablero" pasa a llamarse "Plan de corte" y siempre está
    disponible.
  - Se quitaron `boardSpec`, `boardProjectMode`, `showBoardOptimizationView` y
    `BoardOptimizationToolbar`. El filtro por espesor era estado local de la vista.
  - El dibujo de la placa del editor es más simple que `CutSheetSvg`: no lleva medidas en las
    piezas.
- **`lib/boardOptimization/`**: nadie lo importaba. Se borró la implementación del MVP y su
  `index.ts` solo reexporta `@core/cutLayout`, marcado `@deprecated`.

## Tests

- Motor: los criterios A con piezas sintéticas (`guillotineLayout`) y con muebles
  (`buildCutLayout`); un helper de test que verifique los invariantes en cada plan. Veta por rol en
  `buildCutList`; `groupCutList` separa piezas con distinta veta.
- Backend: DTOs de `Material` y `Project` con los límites nuevos; endpoint `cut-layout` (404 y
  forma de la respuesta); `sheetsCost` en `Decimal`.

## Orden de implementación

1. **Parte A:** migración y seed → veta en `CutPiece` y catálogo → `guillotineLayout` con sus
   tests de invariantes → `buildCutLayout` → endpoint y DTOs.
2. **Parte B:** página y ruta → ajustes de sierra y refilado → impresión → reemplazo del
   optimizador del editor.
