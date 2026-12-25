# 007 · Etiquetas y exportación a CNC

- **Estado:** Implementada
- **Prioridad:** 7 (el plan de corte ya numera las piezas, pero en el taller no hay forma de saber
  qué pieza es cada una después de cortar, ni de mandar las perforaciones a una máquina)
- **Implementación sugerida:** dos PRs desde la misma rama de feature (`feat/007-etiquetas-cnc`):
  parte A (etiquetas por pieza) y parte B (mecanizados y exportación DXF).

## Objetivo

Que cada pieza cortada salga con su etiqueta: número del plan de corte, mueble, nombre de la pieza,
medidas, cantos y veta. Y que el plan de corte y las perforaciones de bisagra y las ranuras de la
trasera se puedan exportar en DXF, para una router CNC de nesting (una placa por archivo) o para
una perforadora o un centro de mecanizado (una pieza por archivo).

Hoy el despiece tiene las observaciones como texto ("Perforación bisagra Ø35 mm a 22 mm del canto
(×2), lado izquierdo", "Ranura trasera 8 mm a 15 mm del canto"), pero sin coordenadas, y el plan de
corte solo se ve en pantalla o impreso.

## Alcance

**Incluido**

- Etiquetas por pieza, en hoja A4 de 24 etiquetas (3 × 8, 70 × 37 mm) o en rollo de impresora
  térmica (100 × 50 mm). En A4 se puede empezar desde una posición, para usar una hoja ya empezada.
- Filtro de etiquetas por material y por mueble.
- Mecanizados en el motor, con coordenadas: cazoletas de bisagra en las puertas y ranura de la
  trasera en laterales, base y tapa.
- Exportación DXF en un ZIP: un archivo por placa del plan de corte y uno por pieza, más un
  `LEEME.txt` con las convenciones.

**Fuera de alcance**

- Formatos propios de cada máquina (woodWOP `.mpr`, BiesseWorks, Xilog, Cut Rite). El DXF con
  capas con nombre es lo que importan casi todos los CAM; los adaptadores pueden venir después.
- Placas de montaje de bisagras y agujeros de correderas en los laterales, agujeros de manijas,
  sistema 32 y uniones (minifix, tarugos). Dependen del modelo de cada herraje, que el catálogo
  todavía no describe.
- Código de barras o QR en la etiqueta: no hay todavía nada que lo lea.
- Recorrido de herramienta (G-code), compensación de fresa y orden de mecanizado: los hace el CAM.

## Decisiones de diseño

1. **La etiqueta usa la numeración del plan de corte** (`CutLayoutGroup.pieceNumbers`). Su código es
   `{material}-{número}`, donde `{material}` es la posición del grupo en el plan (1, 2…, en el orden
   de `buildCutLayout`). Así el número de la etiqueta es el mismo que se ve en la placa dibujada.
2. **Las etiquetas salen en el orden en que se cortan:** material, placa y número. Las piezas que no
   entran en ninguna placa van al final de su material, sin placa.
3. **Las coordenadas de los mecanizados son sobre la pieza cortada**, porque en una nesting se corta
   y se perfora antes de enchapar. Las distancias que se miden desde el canto terminado (los 22 mm
   de la cazoleta, los 15 mm de la ranura) se pasan a la pieza cortada restando el espesor del
   tapacanto de ese lado si tiene `discount`.
4. **Cada pieza se dibuja vista desde la cara que se mecaniza**, que es la que va hacia arriba en la
   máquina. La vista estándar del despiece es `A1` a la izquierda y `L1` abajo; cuando esa vista
   muestra la otra cara, el dibujo se refleja en X (`x' = largo − x`). Hoy eso pasa en las puertas,
   la tapa y el lateral izquierdo (ver la tabla). En las puertas sí importa: la hoja que bisagra a la
   izquierda tiene las cazoletas sobre el borde derecho del dibujo.
5. **Las capas del DXF llevan el mecanizado en el nombre** (`TALADRO_D35_P13`, `RANURA_A3_P8`), así
   el CAM asigna la herramienta y la profundidad por capa sin configurar nada pieza por pieza.
6. **Las medidas de la cazoleta viven en el motor** (`HINGE_CUP`), y la nota del despiece pasa a
   usarlas, para que el texto y el DXF no puedan diferir.

## Parte A · Etiquetas

### Motor (`shared/furniture-core/src/labels.ts`)

```ts
export type LabelEdge = { id: string; name: string; thicknessM: number } | null;

export type PieceLabel = {
  /** `${grupo}-${número}`, p. ej. "2-7". */
  code: string;
  /** Posición del material en el plan de corte, desde 1. */
  groupIndex: number;
  /** El de `CutLayoutGroup.pieceNumbers`. */
  pieceNumber: number;
  ref: string;
  materialId: string;
  materialName: string;
  thicknessM: number;
  /** Placa del plan donde está la pieza (1, 2…); null si no entra en ninguna. */
  sheetIndex: number | null;
  /** Placas de su material. */
  sheetCount: number;
  moduleId: string;
  moduleName: string;
  panelId: string;
  label: string;
  /** Medida de corte y medida final, como en `CutPiece`. */
  lengthM: number;
  widthM: number;
  finishedLengthM: number;
  finishedWidthM: number;
  edges: Record<EdgeSide, LabelEdge>;
  grain: 'length' | 'width' | null;
  notes: string[];
};

/** Una etiqueta por pieza del plan, en orden de grupo, placa (las sin placa al final) y número. */
export function buildPieceLabels(
  modules: readonly FurnitureModule[],
  catalog: FurnitureCatalog,
  layout: CutLayout,
): PieceLabel[];

export type LabelFormatId = 'a4-3x8' | 'roll-100x50';

export const LABEL_FORMATS: Record<
  LabelFormatId,
  { name: string; columns: number; rows: number; widthMm: number; heightMm: number;
    pageWidthMm: number; pageHeightMm: number; marginTopMm: number; marginLeftMm: number }
> = {
  'a4-3x8': { name: 'A4 · 24 etiquetas 70 × 37 mm', columns: 3, rows: 8, widthMm: 70,
    heightMm: 37, pageWidthMm: 210, pageHeightMm: 297, marginTopMm: 0.5, marginLeftMm: 0 },
  'roll-100x50': { name: 'Rollo térmico 100 × 50 mm', columns: 1, rows: 1, widthMm: 100,
    heightMm: 50, pageWidthMm: 100, pageHeightMm: 50, marginTopMm: 0, marginLeftMm: 0 },
};

/**
 * Reparte las etiquetas en páginas. `startPosition` (1..columnas × filas) es la primera posición
 * libre de la primera hoja; las anteriores quedan en null. Se recorre por filas, de izquierda a
 * derecha y de arriba abajo. En el rollo se ignora.
 */
export function paginateLabels<T>(
  items: readonly T[],
  format: LabelFormatId,
  startPosition?: number,
): (T | null)[][];
```

`buildPieceLabels` toma las piezas de `buildCutList` (sin `compartmentHit`), el nombre del mueble
de `furnitureDisplayNames` y el del material y los tapacantos del catálogo. Una pieza cuyo material
no está en el catálogo no está en el plan, así que tampoco tiene etiqueta.

### API

`GET /furniture/labels?projectId=` → `{ projectName, labels: PieceLabel[] }`. Arma el plan con la
sierra y el refilado del proyecto, igual que `cut-layout`. 404 si el proyecto no existe; un
proyecto sin muebles responde `labels: []`. Se declara antes de `:id`.

### Frontend

- Botón "Etiquetas" en el encabezado de `ProjectWorkspacePage` y en `ProjectCutLayoutPage`, que
  abre `ProjectLabelsPage` (`/project/:projectId/etiquetas`). La página espera los guardados
  pendientes (`flushFurnitureSaves`), como el despiece, y pide `GET /furniture/labels`.
- Controles (fuera de la impresión): formato, posición inicial (solo en A4, de 1 a 24), material y
  mueble ("Todos" por defecto). El formato y la posición se guardan en `localStorage`
  (`lib/labelSettings.ts`); los filtros, no. Muestra cuántas etiquetas y cuántas hojas salen.
- Cada etiqueta (`PieceLabelView`) lleva:
  - el código grande (`2-7`) y "Placa 1 de 1" (o "Sin placa");
  - el mueble y la pieza ("Mueble bajo · Puerta");
  - la medida de corte en mm ("293 × 793") y, más chica, la final si difiere ("final 297 × 797");
  - el material y su espesor;
  - un rectángulo con los lados con canto en trazo grueso, con `L1` abajo y `A1` a la izquierda,
    como en el despiece, y una flecha con la veta si la tiene;
  - las observaciones abreviadas: "Bisagras ×2 izq." y "Ranura trasera". En el rollo, que tiene
    más lugar, el texto completo y el nombre de cada tapacanto.
- Impresión: `@page labels { size: A4; margin: 0 }` y `@page labelroll { size: 100mm 50mm;
  margin: 0 }`, con las medidas de `LABEL_FORMATS` en mm, sin escalado y sin encabezado de la app.

### Criterios de aceptación (A)

Mueble de referencia: bajo de 0,60 × 0,80 × 0,50 m, 18 mm, dos vanos de 0,30 m con puerta (la
izquierda bisagra a la izquierda, la derecha a la derecha), trasera en ranura de 3 mm (8 mm de
profundidad, a 15 mm del canto), canto por defecto PVC 2 mm con `discount`, sierra y refilado por
defecto. Catálogo: "Fibrofácil blanco 3 mm" (2,60 × 1,83) y "Melamina blanca" 18 mm (2,75 × 1,83).

- [x] El proyecto de referencia da 8 etiquetas: `1-1` (el fondo) y `2-1` a `2-7` (la melamina,
      todas en la placa 1 de 1).
- [x] La puerta izquierda es `2-7` y la derecha `2-6`, los mismos números que muestra la placa en
      `/corte`. Su medida de corte es 293 × 793 mm y la final 297 × 797 mm, con canto en los cuatro
      lados.
- [x] Los laterales (`2-1` y `2-2`) miden 800 × 498 mm de corte, llevan canto solo en `L1` y la
      observación de la ranura.
- [x] Con A4 y posición inicial 20, salen 2 hojas: 5 etiquetas en las posiciones 20 a 24 de la
      primera y 3 en las posiciones 1 a 3 de la segunda. En rollo salen 8 páginas.
- [x] Una pieza que no entra en ninguna placa sale al final de su material con "Sin placa".
- [x] Con dos muebles sin nombre del mismo tipo, las etiquetas dicen "Mueble bajo 1" y
      "Mueble bajo 2", como el plan de corte.
- [x] Impresa en A4 a escala 100 %, cada etiqueta cae dentro de su recuadro de 70 × 37 mm (probarlo
      una vez en papel, o al menos en la vista previa de impresión del navegador). Verificado por el
      usuario en la vista previa de impresión de Chromium.
- [x] `GET /furniture/labels` responde 404 con un proyecto inexistente y `labels: []` sin muebles.

### Notas de la implementación (A)

- Las etiquetas siguen el orden de `layout.groups` (`groupIndex` desde 1) y, dentro de cada grupo,
  placa ascendente (las sin placa al final) y número de pieza. `sheetCount` son las placas del
  grupo.
- Un tapacanto del despiece que no está en el catálogo sale como `{ id, name: id, thicknessM: 0 }`,
  para no perder el canto. Sin canto, `null`.
- `paginateLabels` sin etiquetas devuelve `[]` (0 hojas). Una posición inicial no entera o fuera de
  1..columnas × filas se toma como 1. En el rollo cada etiqueta es una página.
- Las observaciones abreviadas salen de `shortLabelNotes`, en `@core/labels`, para probarlas con
  Jest. Una nota que no reconoce va completa.
- El backend comparte la carga de proyecto, muebles, catálogo y plan entre `cut-layout` y `labels`.
- El formato y la posición inicial se guardan en `localStorage` (`carpenter:label-settings`); un
  valor inválido vuelve al defecto.
- La impresión en A4 la verificó el usuario en la vista previa de impresión de Chromium.
- **Cómo se probó**: `GET /furniture/labels` se llamó contra una base temporal de Postgres con el
  seed y el mueble de referencia: 8 etiquetas, `1-1` el fondo, puerta izquierda `2-7` y derecha
  `2-6` (corte 293 × 793, final 297 × 797, PVC 2 mm en los cuatro lados), laterales 800 × 498 con
  canto en `L1` y la nota de la ranura; `labels: []` sin muebles y 404 con un proyecto inexistente.
  Fuera de la impresión en A4, los controles de la página (`/etiquetas`: botones, filtros,
  `localStorage`) y la vista previa del rollo no se probaron en el navegador.

## Parte B · Mecanizados y exportación DXF

### Motor (`shared/furniture-core/src/machining.ts`)

```ts
/** Cazoleta de bisagra. Las distancias son desde el canto terminado. */
export const HINGE_CUP = {
  diameterM: 0.035,
  depthM: 0.013,
  /** Del canto de las bisagras al centro de la cazoleta. */
  edgeDistanceM: 0.022,
  /** De los extremos (arriba y abajo) a la primera y la última cazoleta. */
  endOffsetM: 0.1,
  /** Puertas más bajas no llevan cazoletas (y `furnitureWarnings` avisa). */
  minDoorHeightM: 0.1,
};

export type MachiningOp =
  | { kind: 'drill'; x: number; y: number; diameterM: number; depthM: number }
  /** Rectángulo rebajado (ranura): esquina inferior izquierda y medidas. */
  | { kind: 'pocket'; x: number; y: number; sizeX: number; sizeY: number; depthM: number };

export type PieceMachining = {
  ref: string;
  /** true si el dibujo está reflejado respecto de la vista estándar del despiece. */
  mirrored: boolean;
  /** En metros, sobre la pieza CORTADA vista desde la cara mecanizada, origen en su esquina. */
  ops: MachiningOp[];
};

export function pieceMachining(
  mod: FurnitureModule,
  piece: CutPiece,
  catalog: FurnitureCatalog,
): PieceMachining;
```

Ejes: X a lo largo de la pieza (de `A1` hacia `A2`) e Y a lo ancho (de `L1` hacia `L2`), como en el
despiece; si `mirrored`, X va de `A2` hacia `A1`.

| Pieza | Cara mecanizada | Vista estándar muestra | `mirrored` |
|---|---|---|---|
| Puerta | interior | exterior | sí |
| Lateral I | interior | exterior | sí |
| Lateral D | interior | interior | no |
| Tapa | inferior | superior | sí |
| Base | superior | superior | no |
| Resto | — | — | no (sin mecanizados) |

**Cazoletas** (rol `door`, alto final `h = finishedWidthM`, `n = hingeCount(h)`):

- Si `h < minDoorHeightM`, ninguna.
- Separación de los extremos: `e = min(endOffsetM, h / 4)`. Centros en el alto final:
  `y_i = e + i × (h − 2e) / (n − 1)`, con `i = 0..n−1`; en la pieza cortada, `y_i − dL1`, donde
  `dL1` es el espesor del tapacanto de `L1` si tiene `discount` (si no, 0).
- En X, a `edgeDistanceM − dA` del canto de las bisagras en la pieza cortada (`A1` si bisagra a la
  izquierda, `A2` si a la derecha; `dA` es el descuento de ese canto). Después se refleja.

**Ranura de la trasera** (trasera `grooved`; laterales, base y tapa): un `pocket` de todo el largo
(`x` de 0 al largo de corte), de alto `tb` (el espesor de la trasera) y profundidad `grooveDepth`.
Va de `grooveOffset` a `grooveOffset + tb` del canto `L2` terminado. En la pieza cortada, con
`Wf` el ancho final: `y = Wf − grooveOffset − tb − dL1` y `sizeY = tb`. (Como la ranura ocupa todo
el largo, el reflejo en X no la mueve.)

`buildCutList` arma la nota de la bisagra con `HINGE_CUP` (el texto no cambia).
`furnitureWarnings` suma "La puerta mide menos de 100 mm de alto: no lleva bisagras." cuando
corresponde.

### DXF (`shared/furniture-core/src/dxf.ts`)

- DXF ASCII R12 (`$ACADVER AC1009`), unidades en mm (`$INSUNITS 4`), números con punto decimal y
  0,1 mm de precisión, fin de línea CRLF.
- Contornos como `POLYLINE` cerrada (`70 1`) con sus `VERTEX` y `SEQEND`; taladros como `CIRCLE`;
  ranuras como `POLYLINE` cerrada; rótulos como `TEXT`.
- Capas (los números en mm, con `p` como coma decimal: `2p5`):

  | Capa | Contenido |
  |---|---|
  | `PLACA` | contorno de la placa entera (solo en los archivos de placa) |
  | `CONTORNO` | contorno de cada pieza, de corte pasante |
  | `TALADRO_D{diámetro}_P{profundidad}` | cada taladro, p. ej. `TALADRO_D35_P13` |
  | `RANURA_A{ancho}_P{profundidad}` | cada ranura, p. ej. `RANURA_A3_P8` |
  | `TEXTO` | código de la etiqueta y nombre de la pieza; no se mecaniza |

```ts
/** Una pieza en su propio origen, vista desde la cara mecanizada. */
export function pieceToDxf(piece: CutPiece, machining: PieceMachining, code: string): string;

/** Una placa del plan con sus piezas en su posición, con origen en la esquina de la placa. */
export function sheetToDxf(
  group: CutLayoutGroup,
  sheet: Sheet,
  machiningByRef: Record<string, PieceMachining>,
  codesByRef: Record<string, string>,
): string;
```

En la placa, cada pieza se ubica con su `Placement`: sin rotar, `(x0 + px, y0 + py)`; rotada, con un
giro de +90°, `(x0 + anchoDeCorte − py, y0 + px)`. Nunca se refleja la placa entera: si una pieza va
reflejada, ya viene así de `pieceMachining`.

### API

`GET /furniture/cnc-export?projectId=` → `application/zip` con
`Content-Disposition: attachment; filename="<proyecto>-cnc.zip"` (nombre en minúsculas, sin
tildes y con guiones). El ZIP se arma en el backend con `fflate` (`zipSync`). Contenido:

```
LEEME.txt                                   # capas, cara vista, origen y unidades
placas/2-melamina-blanca-placa-1.dxf        # una por placa del plan
piezas/2-melamina-blanca/007-mueble-bajo-puerta.dxf   # una por pieza: número con 3 cifras
```

404 si el proyecto no existe; 400 `Project has no furniture` si no tiene muebles. Las piezas sin
placa tienen su archivo de pieza pero no aparecen en ninguna placa. Se declara antes de `:id`.

### Frontend

Botón "Exportar CNC (DXF)" en `ProjectCutLayoutPage`: espera los guardados, pide el ZIP con
`responseType: 'blob'` (función nueva en `services/api.ts`) y lo descarga. Mientras tanto el botón
se deshabilita; un error se muestra como los demás de la página.

### Criterios de aceptación (B)

Con el mueble de referencia de la parte A (todo en mm, sobre la pieza cortada):

- [x] Puerta izquierda (`2-7`, 293 × 793): `mirrored`, dos taladros Ø35 de 13 mm en (273; 98) y
      (273; 695).
- [x] Puerta derecha (`2-6`): taladros en (20; 98) y (20; 695).
- [x] Laterales, base y tapa: una ranura de `y` 480 a 483 en todo el largo (800 en laterales, 564 en
      base y tapa), en la capa `RANURA_A3_P8`. El tabique y el fondo no tienen mecanizados.
- [x] En `placas/2-melamina-blanca-placa-1.dxf`, la puerta izquierda (colocada en 512; 10 sin rotar)
      tiene sus taladros en (785; 108) y (785; 705), y la ranura del lateral izquierdo (colocado en
      10; 10 y rotado) va de x 25 a 28 y de y 10 a 810.
- [x] Una puerta de 1,20 m de alto final lleva 3 cazoletas, a 100, 600 y 1100 mm del borde inferior
      terminado; una de 0,30 m, 2 cazoletas a 75 y 225 mm; una de menos de 100 mm, ninguna y el
      aviso.
- [x] Con trasera clavada no hay ranuras; con PVC 0,4 mm sin `discount`, la cazoleta queda a 22 mm
      del canto de la pieza cortada.
- [ ] Cada DXF se lee sin errores con `dxf-parser` (en los tests) y en un visor (LibreCAD o el CAM
      del taller), con las medidas correctas; probarlo una vez a mano.
- [x] `GET /furniture/cnc-export` responde 404 con un proyecto inexistente y 400 sin muebles; el
      ZIP tiene `LEEME.txt`, una placa por placa del plan y una pieza por pieza.
- [x] La nota "Perforación bisagra Ø35 mm a 22 mm del canto (×2), lado izquierdo" del despiece no
      cambia.

### Notas de la implementación (B)

- El lado de la bisagra (hoja `-l`/`-r` o `zone.hinge`) sale de `doorHingeSide`, en `fronts.ts`: lo
  usan la nota del despiece y la X de las cazoletas.
- Por debajo de 100 mm la puerta (simple o doble) no lleva cazoletas en el DXF y sale el aviso
  `short-door`. La nota del despiece y `hardwareList` no cambian.
- El DXF lleva `HEADER`, `TABLES` (tabla `LAYER` con las capas usadas), `ENTITIES` y `EOF`. Los
  `TEXT` miden 10 mm y van a 10 mm de la esquina de la pieza: código y rótulo en el archivo de
  pieza, solo el código en el de placa (`sheetToDxf` no recibe nombres). Van sin tildes.
- El ZIP (nombres, `LEEME.txt` y `zipSync`) se arma en `furniture/domain/cnc-export.ts`. `main.ts`
  expone `Content-Disposition` en CORS para que el frontend lea el nombre.
- En el frontend, `lib/fileDownload.ts` descarga el archivo (también el CSV) y, si la API responde
  un error como `Blob`, se muestra su mensaje.
- El criterio de leer cada DXF queda sin marcar: con `dxf-parser` se prueba en Jest, pero falta
  abrir una placa y una pieza en LibreCAD o en el CAM del taller.
- **Cómo se probó**: `npm test` (mecanizados, DXF leídos con `dxf-parser`, ZIP abierto con
  `unzipSync`, 404, 400 y cabeceras), `npm run build` en la raíz y en `frontend/`. El botón
  "Exportar CNC (DXF)" no se probó en el navegador.

## Tests

- Motor: `buildPieceLabels` (orden, códigos, sin placa, nombres de mueble), `paginateLabels`
  (posición inicial, varias hojas, rollo), `pieceMachining` (los casos de los criterios, reflejo por
  rol, descuento de cantos, puertas bajas), `pieceToDxf` y `sheetToDxf` leídos de vuelta con
  `dxf-parser` (devDependency): capas, cantidad de entidades y coordenadas.
- Backend: `GET /furniture/labels` y `GET /furniture/cnc-export` (404, 400, cabeceras y nombres de
  archivo dentro del ZIP, leído con `unzipSync` de `fflate`).

## Orden de implementación

1. **Parte A:** `labels.ts` (etiquetas y paginado) → `GET /furniture/labels` → página y CSS de
   impresión.
2. **Parte B:** `HINGE_CUP` y `pieceMachining` (y la nota del despiece con las constantes) →
   `dxf.ts` → `GET /furniture/cnc-export` con el ZIP → botón en el plan de corte.
