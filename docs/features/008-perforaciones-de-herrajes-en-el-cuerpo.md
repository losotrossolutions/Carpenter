# 008 · Perforaciones de herrajes en el cuerpo

- **Estado:** Implementada
- **Prioridad:** 8 (el DXF de la spec 007 solo perfora las cazoletas de las puertas y la ranura de
  la trasera; las placas de bisagra, las correderas y los soportes de balda se siguen marcando a
  mano en los laterales y tabiques)
- **Implementación sugerida:** dos PRs desde la misma rama de feature (`feat/008-perforaciones`):
  parte A (motor y DXF con medidas por defecto) y parte B (medidas de perforación por herraje en
  el catálogo).

## Objetivo

Que el DXF de cada lateral y tabique traiga todo lo que hay que perforar para armar el mueble: las
placas de montaje de las bisagras (a la altura de cada cazoleta), los agujeros de las correderas de
cada cajón y los soportes de cada balda. Y que las medidas de perforación de cada bisagra y cada
corredera se puedan cargar en el catálogo, porque cambian según la marca.

## Alcance

**Incluido**

- Placas de bisagra en el lateral o el tabique del lado de las bisagras de cada puerta (y de cada
  hoja, en puerta doble), a la altura de cada cazoleta.
- Agujeros de la corredera de cada cajón con caja, en los dos paneles verticales del vano.
- Cuatro soportes por balda (dos por lado), en los paneles verticales del vano.
- Tabiques mecanizados en las dos caras: un archivo DXF por cara.
- Medidas de perforación por bisagra y por corredera en el catálogo (parte B), con valores por
  defecto en el motor.

**Fuera de alcance**

- Agujeros de la parte de la corredera que va en la caja del cajón (se atornilla con la corredera
  de plantilla) y agujeros de manijas en los frentes.
- Línea de agujeros de sistema 32 para baldas regulables: las baldas del mueble son fijas.
- Uniones del cuerpo (minifix, tarugos, tornillos confirmat).
- Detectar que una placa de bisagra choca con una balda, o elegir bisagras de media superposición
  cuando la puerta apoya en un tabique: el motor perfora igual y el carpintero lo ve en el dibujo.

## Decisiones de diseño

1. **Todo se ubica con la geometría real del mueble.** La altura de una placa sale de la altura de
   la cazoleta en la puerta (borde inferior de la puerta + su posición), la de una corredera, de la
   caja del cajón (`buildDrawerBoxPanels`), y la de un soporte, de la cara inferior de la balda. Así,
   si cambian la luz de los frentes, el retranqueo o la caja, la perforación los sigue.
2. **Las distancias de profundidad se miden desde el canto delantero terminado** (el `L1` del
   panel), como los 37 mm del sistema 32, y se pasan a la pieza cortada restando el tapacanto con
   `discount`, como en la spec 007.
3. **Los tabiques tienen dos caras.** La cara 1 es la que muestra la vista estándar del despiece
   (la que mira al vano de la izquierda) y la cara 2 la opuesta (la del vano de la derecha), que se
   dibuja reflejada. En la placa del plan de corte solo va la cara 1; la cara 2 sale en un archivo
   de pieza aparte, para mecanizarla después de dar vuelta la pieza.
4. **En los tabiques ninguna perforación pasa de la mitad del espesor menos 1 mm** (8 mm en 18 mm),
   para que dos agujeros de caras opuestas a la misma altura no se junten.
5. **Sin herraje no hay perforación.** Con `hingeId: null` las puertas no llevan cazoletas, placas
   ni la nota de perforación; un cajón sin caja (sin familia o sin corredera que entre) no lleva
   agujeros de corredera.
6. **Las medidas por defecto viven en el motor** (`DEFAULT_HINGE_DRILLING`,
   `DEFAULT_SLIDE_DRILLING`, `SHELF_PIN`). En la parte B cada herraje del catálogo puede cambiar
   cualquiera de ellas; lo que no carga toma el valor por defecto.

## Parte A · Motor y DXF

### Medidas por defecto (`shared/furniture-core/src/machining.ts`)

```ts
export const DEFAULT_HINGE_DRILLING = {
  cupDiameterM: 0.035,
  cupDepthM: 0.013,
  /** Del canto de las bisagras de la puerta al centro de la cazoleta. */
  cupEdgeDistanceM: 0.022,
  /** De los extremos de la puerta a la primera y la última cazoleta. */
  endOffsetM: 0.1,
  /** Del canto delantero del panel a la línea de agujeros de la placa (sistema 32). */
  plateSetbackM: 0.037,
  /** Entre los dos agujeros de la placa, centrados en la altura de la cazoleta. */
  plateHoleSpacingM: 0.032,
  plateHoleDiameterM: 0.005,
  plateHoleDepthM: 0.012,
};

export const DEFAULT_SLIDE_DRILLING = {
  /** Del borde inferior del lateral de la caja al eje de la corredera. */
  axisHeightM: 0.0225,
  /** Distancias desde el canto delantero; null = regla de sistema 32 (ver abajo). */
  holesFromFrontM: null as number[] | null,
  holeDiameterM: 0.005,
  holeDepthM: 0.012,
};

export const SHELF_PIN = {
  diameterM: 0.005,
  depthM: 0.01,
  /** Del canto delantero y del fondo interior a cada soporte. */
  setbackM: 0.037,
  /** De la cara inferior de la balda al centro del agujero. */
  belowM: 0.005,
};
```

`HINGE_CUP` queda como `@deprecated` (alias de los campos de cazoleta de
`DEFAULT_HINGE_DRILLING` más `minDoorHeightM: 0.1`, que no cambia).

**Regla de sistema 32 para correderas** (cuando `holesFromFrontM` es null), con `L` el largo de la
corredera: el primer agujero a 37 mm; el último en `37 + 32·k` mm, con el mayor `k` que cumpla
`37 + 32·k ≤ L − 20 mm`; y, si `L ≥ 0,35 m`, uno intermedio en `37 + 32·⌊k/2⌋` mm. Para 500 mm:
37, 229 y 453 mm; para 450 mm: 37, 229 y 421 mm; para 300 mm: 37 y 261 mm.

### Qué perfora cada panel

Paneles verticales de un vano `c` (índice `i`): a la izquierda el lateral I si `i = 0` o el tabique
`i` (cara 2); a la derecha el lateral D si es el último vano o el tabique `i + 1` (cara 1). La cara
que mira al vano es la interior de los laterales y la que corresponde de cada tabique.

- **Placas de bisagra.** Por cada puerta con bisagra y cada cazoleta `y_i` (la misma de la
  spec 007, ahora con `endOffsetM` del herraje): altura en el mueble `Y = borde inferior de la
  puerta + y_i`, con el borde inferior en `inicio de la zona + g/2`. En el panel del lado de las
  bisagras (izquierda si `left` o la hoja `-l`; derecha si `right` o la hoja `-r`), dos agujeros a
  `Y ± plateHoleSpacingM / 2`, a `plateSetbackM` del canto delantero.
- **Correderas.** Por cada cajón con caja: eje a `Y = borde inferior de los laterales de la caja +
  axisHeightM`, un agujero por distancia, en los dos paneles del vano.
- **Soportes de balda.** Por cada balda del vano: `Y = cara inferior de la balda − belowM`, dos
  agujeros a `setbackM` del canto delantero y a `setbackM` del fondo interior (`interiorDepth`), en
  los dos paneles del vano.

En la pieza: `x` es la altura `Y` menos lo que hay debajo del panel (0 en laterales, `t` en
tabiques) menos el descuento de `A1`; `y` es la distancia desde el frente menos el descuento de
`L1`. Después se refleja según la cara (lateral I: reflejado, como en la spec 007; lateral D: no;
tabique: cara 1 sin reflejar, cara 2 reflejada). En tabiques la profundidad es
`min(profundidad, t/2 − 0,001)`.

### Tipos

```ts
export type PieceMachining = {
  ref: string;
  mirrored: boolean;
  ops: MachiningOp[];
  /** Solo si la cara 2 tiene operaciones (tabiques); va reflejada respecto de la vista estándar. */
  face2?: { mirrored: boolean; ops: MachiningOp[] };
};
```

`pieceMachining` sigue con la misma firma: calcula lo de la pieza a partir del mueble entero. Si
conviene, puede apoyarse en una función nueva que arme todos los mecanizados del mueble de una vez.

### DXF y ZIP

- `pieceToDxf` dibuja la cara 1. Si hay `face2`, `buildCncExport` agrega
  `piezas/<material>/<nnn>-<mueble>-<pieza>-cara2.dxf` con esas operaciones, el mismo contorno y el
  rótulo con "cara 2".
- `sheetToDxf` no cambia: solo cara 1.
- `LEEME.txt` suma las capas nuevas (`TALADRO_D5_P12`, `TALADRO_D5_P10`, `TALADRO_D5_P8` con las
  medidas por defecto) y explica la cara 2 de los tabiques.

### Criterios de aceptación (A)

Mueble A: el de referencia de la spec 007 (bajo 0,60 × 0,80 × 0,50, dos vanos con puerta izquierda
y derecha, trasera en ranura, PVC 2 mm con `discount`) con una balda en el medio del vano 1
(cara inferior a 391 mm del piso). Mueble B: cajonera de 0,50 × 0,72 × 0,56 con los 3 cajones de la
plantilla, correderas telescópicas 45 de 300 a 550 mm (holgura 12,5 mm), trasera en ranura igual
que A y PVC 2 mm. Medidas en mm sobre la pieza cortada.

- [x] A, lateral I (reflejado): placas Ø5 × 12 en x 714,5; 682,5; 117,5 y 85,5, todas en y 35;
      soportes Ø5 × 10 en (414; 35) y (414; 443). Sigue la ranura de la spec 007.
- [x] A, lateral D: placas en x 85,5; 117,5; 682,5 y 714,5, y 35. Sin soportes.
- [x] A, tabique 1: cara 1 con soportes Ø5 de 8 mm de profundidad en (368; 35) y (368; 443); sin
      cara 2 y sin archivo `-cara2`.
- [x] A, las cazoletas de las puertas no cambian: (273; 98) y (273; 695) en la izquierda.
- [x] B, corredera de 500 mm en los tres cajones (fondo interior 542 mm): agujeros a 37, 229 y 453
      mm del frente (y 35, 227 y 451). Lateral D en x 48,5; 270,5 y 510,5; lateral I (reflejado) en
      x 671,5; 449,5 y 209,5. Nueve agujeros por lateral.
- [x] Columna de 0,60 × 2,00 × 0,60 con 3 vanos (puertas izquierda, derecha y derecha): las placas
      de la puerta del vano 2 van en la cara 1 del tabique 2, en x 67,5 y 99,5; 666,5 y 698,5;
      1265,5 y 1297,5; 1864,5 y 1896,5, con 8 mm de profundidad. El tabique 1 no tiene placas.
- [x] Una balda en el vano 2 de un mueble de dos vanos pone sus soportes en la cara 2 del tabique,
      que sale en su archivo `-cara2.dxf` y no en la placa.
- [x] Con `hingeId: null`, las puertas no tienen cazoletas ni nota de perforación y los laterales no
      tienen placas; un cajón sin caja no tiene agujeros de corredera.
- [x] Todos los DXF se leen con `dxf-parser` en los tests.

### Notas de la implementación (A)

- Hay bisagra si `normalizeHardwareConfig(mod.hardwareConfig, catalog).hingeId` no es `null` (el
  mismo criterio que `hardwareList`). Con un catálogo sin bisagras tampoco hay cazoletas, placas ni
  nota de perforación.
- El alto mínimo de puerta con cazoletas es `MIN_HINGE_DOOR_HEIGHT_M` (0,1 m), que usa
  `furnitureWarnings`. `HINGE_CUP` queda solo como alias `@deprecated`.
- La regla de sistema 32 es `slideHolesFromFrontM(largo)`, calculada en décimas de milímetro. Una
  corredera en la que no entra ni el primer agujero (menos de 57 mm) no lleva ninguno.
- `pieceMachining` saca las posiciones de `buildFurniturePanels`: el borde inferior de la puerta,
  el del lateral de la caja y la cara inferior de la balda.
- Un agujero del cuerpo que cae fuera de la pieza se omite, sin aviso. Pasa con una puerta de 100 a
  130 mm al pie o al tope de un tabique: la placa de bisagra queda por debajo de su borde.
- `pieceToDxf` suma el parámetro `face` (1 por defecto). La cara 2 usa el mismo contorno y el
  rótulo termina en "cara 2".
- El fixture de referencia (`referenceCabinet.fixture.ts`) suma una bisagra y las telescópicas 45
  al catálogo y exporta los muebles A y B. Las coordenadas de la spec 007 no cambian.
- **Cómo se probó**: `npm test` (mecanizados, DXF leídos con `dxf-parser` y ZIP abierto con
  `unzipSync`), `npm run build` en la raíz y en `frontend/`. Los DXF no se abrieron en un visor ni
  en el CAM del taller.

## Parte B · Medidas de perforación en el catálogo

### Modelo de datos

```prisma
model Hardware {
  // …
  /// Medidas de perforación (bisagras y correderas); null = las del motor.
  drilling Json?
}
```

```ts
// shared/furniture-core/src/types.ts
export type HingeDrilling = Partial<typeof DEFAULT_HINGE_DRILLING>;
export type SlideDrilling = Partial<Omit<typeof DEFAULT_SLIDE_DRILLING, 'holesFromFrontM'>> & {
  holesFromFrontM?: number[] | null;
};
// HardwareRef suma: drilling: HingeDrilling | SlideDrilling | null
```

- `resolveHingeDrilling(ref)` y `resolveSlideDrilling(ref)` (en `machining.ts`) completan con los
  valores por defecto; `pieceMachining` usa la bisagra del mueble y la corredera de cada caja.
- Límites en `CATALOG_LIMITS.drilling` (diámetros de 0,002 a 0,04 m, profundidades de 0,002 a
  0,03, distancias de 0 a 0,2; `holesFromFrontM` hasta 10 valores crecientes, cada uno menor que el
  largo de la corredera). Las manijas no aceptan `drilling` (400), y una bisagra no acepta los
  campos de corredera ni al revés.
- El mapper y `toFurnitureCatalog` pasan `drilling`. El ajuste de precios y el historial no lo
  tocan.

### Frontend

En la pestaña Herrajes, bisagras y correderas tienen un botón "Perforación" que abre un diálogo con
los campos en mm. Cada campo muestra el valor por defecto como texto de ayuda y vacío significa
"por defecto"; "Restablecer" guarda `null`. En correderas, los agujeros se cargan como una lista
separada por comas ("37, 229, 453"), y vacío es la regla de sistema 32. Valida con `CATALOG_LIMITS`
como las demás celdas.

### Criterios de aceptación (B)

- [x] Una bisagra con `plateSetbackM: 0.045` y `cupEdgeDistanceM: 0.0225` mueve las placas del
      mueble A a y 43 y las cazoletas a x 272,5, sin tocar nada más.
- [x] Una corredera con `holesFromFrontM: [0.037, 0.261]` deja dos agujeros por cajón en el mueble
      B (y 35 y 259).
- [x] `PATCH /hardware/:id` con `drilling` fuera de límites, en una manija o con campos del otro
      tipo responde 400; con `drilling: null` vuelve a los valores por defecto.
- [x] Cambiar `drilling` no registra un `PriceChange`.

### Notas de la implementación (B)

- `HardwareRef.drilling` es opcional (`drilling?: HingeDrilling | SlideDrilling | null`; ausente =
  `null`), para no tocar cada fixture de herrajes.
- Prisma no acepta un `null` simple en una columna `Json`: `PrismaHardwareRepository` lo convierte
  en `Prisma.DbNull`.
- El DTO (`HardwareDrillingDto`) valida tipos y límites. Qué campos admite cada tipo y los agujeros
  contra el largo los valida `HardwareService` sobre la fila como va a quedar, porque en un PATCH el
  tipo y el largo pueden venir de la fila guardada. Por eso también responde 400 un PATCH que cambia
  el tipo o acorta el largo y deja inválido el `drilling` guardado.
- `drilling` se reemplaza entero: lo que no viaja vuelve al valor por defecto.
- `holesFromFrontM` no usa el límite de distancias (0,2 m): lo acota el largo de la corredera, y con
  200 mm no entraría la propia regla de sistema 32.
- La nota de perforación del despiece usa el Ø y la distancia al canto de la bisagra del mueble; sin
  `drilling` el texto no cambia. Las puertas de menos de 100 mm de alto ya no llevan la nota, porque
  no llevan cazoletas.
- El `LEEME.txt` del ZIP sigue nombrando las capas de las medidas por defecto; con otras medidas,
  las capas cambian de nombre según `TALADRO_D*_P*`.
- En el diálogo, la lista de agujeros se separa con coma y espacio ("37, 229, 453"), así que sus
  decimales van con punto ("37.5"); "37,50" da error en lugar de leerse como dos agujeros.
- **Cómo se probó**: `npm test` (motor, DTO, servicio, repositorio y mapper), `npm run build` en la
  raíz y en `frontend/`. El diálogo "Perforación" no tiene tests (el frontend no tiene): solo pasa
  el type-check y el build.

## Tests

- Motor: cada criterio de las dos partes, la regla de sistema 32 (300, 450 y 500 mm), el límite de
  profundidad en tabiques, `face2` y el reflejo por cara, `hingeId: null`, `resolveHingeDrilling` y
  `resolveSlideDrilling`.
- Backend: DTO de `drilling` (límites, tipo de herraje, `null`), el mapper y el ZIP con los
  archivos `-cara2`.

## Orden de implementación

1. **Parte A:** medidas por defecto y regla de sistema 32 → placas, correderas y soportes en
   `pieceMachining` (con `face2`) → `hingeId: null` → archivos `-cara2` y `LEEME.txt`.
2. **Parte B:** migración y tipos → DTO con `CATALOG_LIMITS.drilling` → `resolve*Drilling` en el
   motor → diálogo "Perforación" en el catálogo.
