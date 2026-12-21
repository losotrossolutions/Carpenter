# 002 · Despiece completo y exportable

- **Estado:** Implementada
- **Prioridad:** 2 (base del optimizador multiplaca y de herrajes)
- **Implementación sugerida:** tres PRs desde la misma rama de feature, uno por parte (A, B, C).

## Objetivo

Que el despiece que genera Carpenter sirva para cortar en el taller: medidas reales de corte, trasera
de fibrofácil, tapacantos por canto con su costo, piezas iguales agrupadas y exportación a CSV y
PDF.

Hoy `buildCutList` (motor compartido) toma las medidas de `buildFurniturePanels`, que está pensado
para el 3D, y eso trae errores de taller:

| Problema | Dónde | Efecto |
|---|---|---|
| Las baldas usan factores visuales: ancho `innerCw × 0.98` y fondo `innerD × 0.95` | `geometry.ts` | La balda sale más chica que lo real, con medidas "raras" (p. ej. 0,2587 m) |
| El ancho libre de un vano se calcula como `ancho del vano − 2 × espesor` para todos los vanos | `geometry.ts` | Los tabiques están centrados en la frontera: un vano entre dos tabiques pierde `t/2` por lado, no `t`. Las baldas de los vanos interiores quedan cortas |
| La trasera tiene el mismo espesor que el cuerpo (18 mm) y va por dentro | `geometry.ts` | El costo y el consumo de placa salen mal; en la práctica es fibrofácil de 3 mm clavado o en ranura |
| No hay tapacantos | todo el motor | Ni medidas descontadas ni metros de canto en el presupuesto |
| No se agrupan piezas iguales ni se puede exportar | frontend | El operario no tiene una lista para trabajar |

## Alcance

**Incluido**

- Geometría de corte real, separada de los ajustes visuales.
- Parámetros de construcción por mueble: tipo de trasera, retranqueo y holgura de baldas.
- Catálogo de tapacantos y cantos por pieza, con descuento de espesor y costo por metro.
- Despiece del proyecto agrupado por material, con cantidades.
- Exportación a CSV (Excel en español) y a PDF imprimible.

**Fuera de alcance**

- Optimizador multiplaca (spec siguiente: va a consumir este despiece).
- Mecanizados (perforaciones, ranuras de corredera, bisagras), puertas y cajones.
- Etiquetas con código de barras y exportación a CNC.

## Decisiones de diseño

1. **Una sola geometría verdadera.** `buildFurniturePanels` pasa a devolver medidas reales (sin
   factores 0.98 / 0.95). Si el 3D necesita separar visualmente las piezas, lo hace el componente
   (`FurnitureMesh`) con un margen al dibujar, nunca el motor. Los `compartmentHit` pueden seguir
   con factores porque no se cortan.
2. **Construcción como JSON del mueble**, con valores por defecto del taller, para no agregar una
   columna por cada parámetro. `hasBackPanel` se mantiene por compatibilidad y se deriva de
   `construction.back.type !== 'none'`.
3. **Cantos nombrados por la pieza, no por el mueble.** Cada pieza tiene cuatro cantos: `L1`, `L2`
   (los dos lados largos) y `A1`, `A2` (los dos cortos). Por convención `L1` es el canto frontal
   cuando la pieza tiene uno visible. Esto es lo que entiende un operario y lo que usan los
   optimizadores comerciales.
4. **Medida final vs. medida de corte.** El despiece guarda la medida final (la del mueble armado)
   y calcula la de corte restando el espesor del tapacanto en cada canto con canto, si el
   tapacanto tiene `discount: true` (los de 0,4 mm normalmente no se descuentan; los de 2 mm sí).
5. **Exportación en el frontend.** El CSV se genera en el navegador y el PDF es una página de
   impresión (`/project/:projectId/despiece`) con CSS de impresión: el navegador la guarda como PDF
   sin agregar librerías.

## Parte A · Geometría de corte y construcción

### Modelo

`Furniture.construction Json` (migración `furniture_construction`, valor por defecto el de abajo,
y `schemaVersion` pasa a 2; `normalizeFurnitureModule` completa lo que falte en datos viejos):

```ts
export type FurnitureConstruction = {
  back: {
    /** none: sin trasera; nailed: clavada por detrás; grooved: en ranura. */
    type: 'none' | 'nailed' | 'grooved';
    /** Espesor de la trasera (m), p. ej. 0.003. */
    thickness: number;
    /** Material de la trasera (id de Material); si falta, el primero del catálogo con ese espesor. */
    materialId?: string;
    /** Solo grooved: profundidad de ranura (m) y distancia de la ranura al canto trasero (m). */
    grooveDepth: number;
    grooveOffset: number;
  };
  shelves: {
    /** Retranqueo de las baldas respecto del frente (m). */
    frontSetback: number;
    /** Holgura total en el ancho de cada balda (m), para que entre sin forzar. */
    widthClearance: number;
  };
};

export const DEFAULT_CONSTRUCTION: FurnitureConstruction = {
  back: { type: 'nailed', thickness: 0.003, grooveDepth: 0.008, grooveOffset: 0.015 },
  shelves: { frontSetback: 0.02, widthClearance: 0.001 },
};
```

El seed agrega un material "Fibrofácil blanco 3 mm" (`code: 'hdf-white-3'`, `thickness: 0.003`).

### Reglas de medidas (medida final, metros)

Con `W, H, D` del mueble, `t` el espesor del cuerpo y `tb` el de la trasera:

| Pieza | Largo × ancho | Notas |
|---|---|---|
| Laterales | `H × Dc` | `Dc` = fondo del cuerpo: `D − tb` con trasera clavada, `D` en los otros casos |
| Base y tapa | `(W − 2t) × Dc` | Entre laterales |
| Trasera `nailed` | `W × H` | Se clava por detrás del cuerpo; cuerpo + trasera = `D` |
| Trasera `grooved` | `(W − 2t + 2·grooveDepth) × (H − 2t + 2·grooveDepth)` | Laterales, base y tapa llevan ranura (anotarla en la pieza como observación) |
| Tabique | `(H − 2t) × fondo interior` | Fondo interior = `Dc` (nailed o none) o `D − grooveOffset − tb` (grooved) |
| Balda | `(ancho libre − widthClearance) × (fondo interior − frontSetback)` | Ancho libre: distancia real entre las caras de los paneles verticales que la limitan |

El **ancho libre** de cada vano se calcula con las posiciones reales: en los extremos el límite es
la cara interior del lateral (`± (W/2 − t)`), y entre vanos es la cara del tabique (`frontera ± t/2`).

### Cambios

- `shared/furniture-core/src/types.ts`: `FurnitureConstruction`, `DEFAULT_CONSTRUCTION`, campo
  `construction` en `FurnitureModule`.
- `geometry.ts`: aplicar las reglas de arriba; quitar los factores de las baldas; agregar
  `compartmentClearWidth(mod, index)` (pura, exportada y testeada).
- `cutList.ts`: la trasera usa `construction.back.thickness` y su material; cada pieza suma
  `notes?: string[]` (p. ej. "Ranura trasera 8 mm a 15 mm del canto").
- Backend: DTO `construction` validado (anidado, límites razonables: trasera 0,002–0,02 m,
  retranqueo 0–0,1 m, holgura 0–0,005 m); `FurnitureService` lo normaliza como el resto.
- Frontend: sección "Construcción" en `FurnitureConfigPanel` (tipo de trasera, espesor,
  retranqueo de baldas) y `FurnitureMesh` dibuja la trasera fina y las baldas con su retranqueo.

### Criterios de aceptación (A)

- [x] Mueble de referencia (bajo 0,60 × 0,80 × 0,50, 18 mm, 2 vanos de 0,30, trasera clavada de
      3 mm, una balda por vano): laterales 0,800 × 0,497; base y tapa 0,564 × 0,497; tabique
      0,764 × 0,497; balda `(0,30 − 0,018 − 0,009 − 0,001) × (0,497 − 0,02)` = 0,272 × 0,477 m.
- [x] Con 3 vanos de 0,20 m, las baldas de los extremos miden 0,172 m de ancho (lateral + medio
      tabique) y la del centro 0,181 m (dos medios tabiques), descontada la holgura.
- [x] La trasera clavada mide `W × H` y tiene 3 mm; con `none` desaparece del despiece y del 3D.
- [x] Ninguna medida del despiece tiene más de 4 decimales en metros (décimas de milímetro).
- [x] Muebles guardados antes de esta parte se abren con `DEFAULT_CONSTRUCTION`.

### Notas de la implementación (A)

- **Material por defecto del cuerpo:** el catálogo se ordena por nombre y "Fibrofácil blanco 3 mm"
  queda primero. El motor recibe ahora el espesor de cada material y toma por defecto el primer
  tablero de 10 mm o más; la UI no ofrece los más finos para el cuerpo.
- **Material de la trasera:** vive solo en `construction.back.materialId`. El override
  `panels['panel-back']` se descarta al normalizar, porque elegía un tablero de 18 mm. Si el
  catálogo no tiene ningún material con el espesor de la trasera, usa el material por defecto del
  mueble. En la UI, elegir un material también fija su espesor.
- **Muebles viejos sin trasera:** se abren con `DEFAULT_CONSTRUCTION` salvo el tipo, que queda en
  `none`, para no agregarles una.
- **Límites que la spec no definía:** profundidad de ranura 0,002–0,015 m y distancia al canto
  0–0,05 m.
- **Precio del fibrofácil en el seed:** 9.000 ARS/m², de ejemplo.
- **Optimizador:** muestra por defecto solo las piezas del espesor de la placa, para no ubicar la
  trasera de 3 mm en un tablero de 18.

## Parte B · Tapacantos

### Modelo

```prisma
model EdgeBanding {
  id            String   @id @default(uuid())
  code          String?  @unique
  name          String
  /// Espesor del canto (m), p. ej. 0.0004 o 0.002.
  thickness     Float
  /// Alto del canto (m), p. ej. 0.022.
  height        Float    @default(0.022)
  color         String   @default("#d6d3d1")
  /// Si se descuenta su espesor de la medida de corte.
  discount      Boolean  @default(false)
  /// Precio por metro lineal (ARS).
  pricePerMeter Decimal  @db.Decimal(12, 2)
}
```

Seed: "PVC 0,4 mm blanco" (sin descuento) y "PVC 2 mm blanco" (con descuento). Recurso REST
`edge-bandings` con el patrón estándar; borrar uno en uso responde 409 (igual que materiales).

En `FurnitureModule` se agrega `edgeConfig` (dentro de `construction` o como JSON propio, a
elección; documentar):

```ts
export type EdgeSide = 'L1' | 'L2' | 'A1' | 'A2';
export type EdgeConfig = {
  /** Tapacanto por defecto del mueble (id de EdgeBanding) o null para ninguno. */
  defaultEdgeBandingId: string | null;
  /** Cantos por pieza: panelId → lado → id de EdgeBanding o null (sin canto). */
  overrides: Record<string, Partial<Record<EdgeSide, string | null>>>;
};
```

**Cantos por defecto** (si la pieza no tiene override, con el tapacanto por defecto del mueble):
laterales, base, tapa y tabiques `L1` (frente); baldas `L1`; trasera ninguno.

### Despiece y costo

- `CutPiece` suma `edges: Record<EdgeSide, string | null>`, `finishedLengthM`, `finishedWidthM`
  (medida final) y `lengthM`, `widthM` pasan a ser la **medida de corte** (con descuento).
- Nueva `edgeBandingMeters(piece)`: suma de las longitudes de los cantos con canto, más 0,03 m de
  sobrante por canto (constante exportada `EDGE_WASTE_PER_EDGE_M`).
- `calculateFurnitureCost` suma líneas de tapacanto: metros × `pricePerMeter`. El catálogo del
  motor pasa a ser `{ boards: BoardMaterialRef[]; edges: EdgeBandingRef[] }`.
- Backend: `computeFurniturePricing` suma lo mismo en `Decimal`; `QuoteLine` gana
  `kind: 'board' | 'edge'`.

### UI

- Selector "Tapacanto por defecto" en `FurnitureConfigPanel`.
- Al seleccionar una pieza en la vista 2D, cuatro casillas (L1, L2, A1, A2) para activar o
  desactivar cada canto y un selector de tipo.
- `FurnitureBudgetPanel` muestra un subtotal "Tapacantos" además de paneles y baldas.

### Criterios de aceptación (B)

- [x] El lateral del mueble de referencia con PVC 2 mm en `L1` se corta a 0,800 × 0,495 m
      (final 0,800 × 0,497) y suma 0,83 m de canto (0,80 + 0,03).
- [x] Con PVC 0,4 mm (sin descuento) la medida de corte es igual a la final.
- [x] El total del panel y el del presupuesto del backend siguen coincidiendo al centavo con
      tapacantos incluidos.
- [x] Borrar un tapacanto que usa un mueble responde 409.

### Notas de la implementación (B)

- **`edgeConfig` es una columna Json propia de `Furniture`**, no parte de `construction`:
  `construction` guarda parámetros del taller que cambian las medidas finales y casi no se editan,
  mientras que los cantos se eligen pieza por pieza y apuntan a otro catálogo. Separados, cada uno
  se valida, se normaliza y se busca por su cuenta (el 409 al borrar un tapacanto solo mira
  `edgeConfig`).
- **Largo es la medida paralela al frente**, aunque no sea la mayor. La spec pedía a la vez que
  `L1` y `L2` fueran los lados largos y que `L1` fuera el frente de las baldas, pero en una balda
  de 0,272 × 0,477 el frente es el lado corto. Con esta regla, que es la de la tabla de medidas de
  la parte A, `L1` es siempre el frente y un canto elegido no cambia de borde al redimensionar el
  mueble. `L2` es el de atrás; `A1`/`A2` son abajo/arriba en laterales y tabiques e
  izquierda/derecha en base, tapa y baldas.
- **Sin tapacanto por defecto** (`defaultEdgeBandingId: null`) en los muebles nuevos y en los ya
  guardados: no cambia ningún presupuesto hasta que se elige uno.
- **El área que se cobra es la de corte**, y los metros de canto se miden sobre la medida final.
- **Selección en 2D**: los laterales, la base y la tapa no se podían seleccionar; ahora sí, con un
  clic sobre su borde.
- **Precios del seed**, de ejemplo: 450 ARS/m el de 0,4 mm y 1.200 ARS/m el de 2 mm.

## Parte C · Despiece del proyecto y exportación

### Agrupado

Nueva función pura `groupCutList(pieces)` en el motor: agrupa piezas con el mismo material,
medidas de corte, espesor y cantos, y devuelve `CutListRow = { qty, label(s), material, lengthM,
widthM, thicknessM, edges, notes, moduleIds }`. Orden: por material, luego por largo descendente.

Endpoint `GET /furniture/cut-list?projectId=` con el despiece agrupado de todo el proyecto (el
existente `GET /furniture/:id/cut-list` se mantiene).

### CSV

Botón "Exportar CSV" en el editor. Archivo `despiece-<proyecto>-<aaaa-mm-dd>.csv`, UTF-8 con BOM,
separador `;` y coma decimal (abre bien en Excel en español). Columnas, en **milímetros** enteros:

`Cant; Pieza; Material; Espesor; Largo; Ancho; Canto L1; Canto L2; Canto A1; Canto A2; Observaciones`

Generado por una función pura `cutListToCsv(rows, catalog)` en `frontend/src/lib/` (o en el motor,
si se quiere reutilizar en el backend).

### PDF imprimible

Ruta `/project/:projectId/despiece` con:

- Encabezado: proyecto, fecha, cantidad de muebles.
- Una tabla por material con las mismas columnas del CSV y el total de m² y metros de canto.
- Resumen final: m² por material, metros por tapacanto y total del presupuesto.
- CSS `@media print`: A4, sin barra de navegación, tablas que no se cortan a mitad de fila.
- Botón "Imprimir / Guardar PDF" que llama a `window.print()`.

### Criterios de aceptación (C)

- [x] Dos muebles iguales producen filas con `Cant` 2 (no filas duplicadas).
- [x] El CSV abre en Excel en español con columnas separadas y sin caracteres raros en "Balda" o
      "Tabique".
- [x] La página de despiece se imprime en A4 sin cortar filas y coincide con el CSV.
- [x] `npm test` y `npm run build` (raíz y `frontend/`) pasan.
- [x] `CLAUDE.md` actualizado con construcción, cantos, `EdgeBanding` y la exportación.

### Notas de la implementación (C)

- **Agrupado**: además de material, medidas de corte, espesor y cantos, la clave incluye la medida
  final y las observaciones, para que una pieza con ranura no se junte con otra igual sin ranura.
  El rol no cuenta: un lateral y un tabique iguales van en la misma fila ("Lateral I, Tabique 1").
  Orden: material por nombre, largo y ancho descendentes, espesor descendente y un desempate fijo,
  así el resultado no depende del orden de entrada.
- **`cutListToCsv` vive en el motor** (`cutListCsv.ts`), con test en Jest. La página imprimible usa
  sus mismas celdas (`cutListRowCells`), así que el texto es idéntico al del CSV.
- **Milímetros**: enteros, o con un decimal cuando la medida tiene décimas (un canto de 0,4 mm con
  descuento deja medidas como 496,6). La spec decía "enteros", pero redondear cambiaría la medida
  de corte.
- **Cantos en el CSV**: llevan el nombre del tapacanto, porque `EdgeBanding` no tiene un campo de
  nombre corto.
- **Leyenda**: la primera línea del CSV es "Largo = medida paralela al frente; L1 = frente, L2 =
  atrás", entre comillas para que quede en una sola celda.
- **Fuentes de datos**: el CSV se arma en el navegador con el estado del editor; la página pide el
  despiece al backend después de esperar los guardados pendientes. Las dos salen de
  `groupCutList`, así que coinciden.
- **Impresión**: A4 con márgenes de 12 mm, encabezados de tabla repetidos en cada página y filas que
  no se cortan. La app no tiene barra de navegación global; se ocultan los botones.

## Tests

- Motor (`shared/furniture-core`): reglas de medidas por tipo de trasera; ancho libre con 1, 2 y 3
  vanos; descuento de tapacanto; metros de canto; `groupCutList`; datos viejos sin `construction`.
- Backend: DTO de `construction` y `edgeConfig`; `EdgeBandingService` (409 en uso);
  `computeFurniturePricing` con tapacantos.
- `cutListToCsv`: si queda en el motor, test en Jest; si queda en el frontend, dejar un caso de
  ejemplo documentado.

## Orden de implementación

1. **Parte A:** tipos y defaults → geometría y tests → migración y DTO → UI de construcción y 3D.
2. **Parte B:** modelo y seed de tapacantos → recurso REST → `edgeConfig` en motor y despiece →
   costo en ambos lados → UI de cantos.
3. **Parte C:** `groupCutList` → endpoint del proyecto → CSV → página imprimible.
