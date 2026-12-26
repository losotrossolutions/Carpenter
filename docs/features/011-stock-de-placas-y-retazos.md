# 011 · Stock de placas y retazos

- **Estado:** Implementada
- **Prioridad:** 11 (el pedido compra todo como si el depósito estuviera vacío, y los retazos que
  sobran de un trabajo no se vuelven a usar)
- **Implementación sugerida:** dos PRs desde la misma rama de feature (`feat/011-stock`):
  parte A (datos, motor y API) y parte B (pantallas).

## Objetivo

Que el taller lleve su stock en la aplicación: placas enteras, retazos de cada tablero, metros de
cada tapacanto y unidades de cada herraje. Un proyecto puede usar ese stock:

- el plan de corte coloca primero las piezas en los retazos y en las placas del depósito, y solo
  después abre placas nuevas;
- el pedido de materiales compra solo lo que falta.

Al cortar, el taller descuenta del stock lo que usó el proyecto y guarda como retazos nuevos los
sobrantes que le sirven.

## Alcance

**Incluido**

- Stock de placas enteras por tablero, de metros por tapacanto y de unidades por herraje.
- Retazos por tablero, con sus medidas y cantidad.
- Usar el stock en el plan de corte y en el pedido de un proyecto, con un interruptor por proyecto.
- Descontar el stock al cortar, guardar retazos nuevos con los sobrantes del plan y deshacer el
  descuento.
- Pantalla de stock y cambios en el plan de corte, el pedido y las etiquetas.

**Fuera de alcance**

- Reservas: hasta que se descuenta, dos proyectos abiertos pueden contar con el mismo stock. Lo
  dice un aviso en el plan.
- Historial de movimientos de stock (entradas, salidas, ajustes) y recepción de pedidos.
- Retazos con forma que no sea un rectángulo.
- Varios depósitos.
- Ubicación del retazo en el depósito: queda en la nota.
- Valuación del stock (cuánta plata hay en el depósito).

## Decisiones de diseño

1. **El stock de placas enteras, metros y unidades es un número en el ítem del catálogo**:
   - `Material.stockSheets` (placas enteras);
   - `EdgeBanding.stockMeters`;
   - `Hardware.stockQty` (en la unidad del herraje: unidades o pares).

   Los retazos son filas propias (`Offcut`), porque cada uno tiene sus medidas.
2. **El proyecto elige si usa el stock** (`Project.useStock`, por defecto `false`). Con `false`, o
   sin stock, el plan de corte y el pedido salen **idénticos a los de hoy**: placas, números,
   etiquetas, DXF e importes. Es el criterio más importante de la spec.
3. **Los retazos no se refilan**: ya tienen los cantos cortados a escuadra. Las placas enteras del
   stock sí se refilan, como las nuevas. La sierra se aplica igual en todas.
4. **El largo del retazo corre a lo largo de la veta**: `lengthM` es la medida en X (la veta, igual
   que en la placa) y puede ser menor que `widthM`. En un tablero sin veta da igual, porque las
   piezas se pueden girar.
5. **El plan abre primero todo el stock y después placas nuevas**. Para cada material, antes de
   colocar la primera pieza, quedan abiertos en este orden:
   1. cada retazo (uno por unidad de `qty`), del de menor área al de mayor;
   2. las placas enteras del stock;
   3. las placas nuevas, que se abren solo cuando una pieza no entra en nada de lo abierto.

   El algoritmo de colocación no cambia: «best short side fit» sobre todo lo abierto. Al final
   se quitan los tableros del stock que quedaron sin piezas y se numera 1..n en ese mismo orden.
   Así la pieza va al hueco más justo, sea retazo o placa.
6. **Una placa del plan dice de dónde sale**: `source` es `new`, `stockSheet` u `offcut` (con el id
   del retazo), y `board` trae su medida. El costo informativo (`sheetsCost`) y lo que compra el
   pedido cuentan solo las placas nuevas. El aprovechamiento (`yieldPct`) cuenta todo lo usado.
7. **El stock se descuenta a mano, al cortar** ("Descontar del stock"). El descuento guarda en el
   proyecto una foto del stock que usó el plan (`Project.stockConsumption`). Desde entonces el plan
   de ese proyecto se arma con esa foto y no con el stock actual, así las etiquetas y los DXF ya
   impresos no cambian aunque el stock se mueva.
8. **Al descontar se pueden guardar sobrantes del plan como retazos nuevos**: el taller elige
   cuáles de los `remnants` de las placas usadas (los de lados de 150 mm o más, como hoy). Por
   defecto quedan marcados los de 300 × 300 mm o más.
9. **Deshacer el descuento devuelve lo descontado**:
   - suma de nuevo las placas, los metros y las unidades;
   - suma la cantidad a cada retazo usado o, si se borró, lo vuelve a crear con sus medidas;
   - quita los retazos creados por ese descuento solo si siguen con la cantidad que se creó;
     si no, los informa en `skipped`.

   La decisión es pura y se prueba sola, como `undo-plan.ts` del catálogo.
10. **Tapacantos y herrajes en el pedido**: del stock se toma lo que alcance, `min(stock,
    necesario)`, y se compra el resto con las reglas de la spec 010 (rollos, metros enteros y
    cajas). Una línea que el stock cubre entera queda en el documento con `buyQty` 0 e importe 0.
    El mensaje ya omite esas líneas.

## Parte A · Datos, motor y API

### Modelo de datos

```prisma
model Offcut {
  id              String   @id @default(uuid())
  materialId      String
  material        Material @relation(fields: [materialId], references: [id], onDelete: Cascade)
  /** Medida a lo largo de la veta (eje X de la placa), en m. */
  lengthM         Float
  widthM          Float
  qty             Int      @default(1)
  note            String?
  /** Proyecto cuyo descuento lo creó; sin FK (el retazo queda si se borra el proyecto). */
  sourceProjectId String?
  createdAt       DateTime @default(now())
}
```

Además:

- `Material.stockSheets Int @default(0)`;
- `EdgeBanding.stockMeters Float @default(0)`;
- `Hardware.stockQty Int @default(0)`;
- `Project.useStock Boolean @default(false)`;
- `Project.stockConsumption Json?` (`null` = sin descontar).

Una sola migración.

Borrar un tablero borra sus retazos (`Cascade`). La confirmación de la parte B lo avisa. El 409 de
la spec 006 (tablero usado por muebles) sigue igual.

### Límites (`@core/catalogLimits`)

Agregar a `CATALOG_LIMITS`:

- `stockSheets` y `stockQty`: enteros de 0 a 99_999;
- `stockMeters`: de 0 a 99_999, con hasta 2 decimales;
- `offcut`: `qty` entero de 1 a 999, `note` hasta 255 caracteres.

Los lados del retazo van de `MIN_REMNANT_SIDE_M` (0,15 m) a la medida de la placa de su tablero:
`lengthM ≤ boardLengthM` y `widthM ≤ boardLengthM`, y, si el tablero tiene veta,
`widthM ≤ boardWidthM`. Si no, 400.

### Motor

En `cutLayout.ts`:

```ts
export type SheetSource =
  | { kind: 'new' }
  | { kind: 'stockSheet' }
  | { kind: 'offcut'; offcutId: string };

export type Sheet = {
  index: number;
  /** Medida del tablero en el que se corta: la placa del material o la del retazo. */
  board: SheetSpec;
  source: SheetSource;
  placements: Placement[];
  usedAreaM2: number;
  remnants: Remnant[];
};

/** Stock de un material para el plan. Un retazo con qty 3 abre 3 tableros iguales. */
export type MaterialStock = {
  sheets: number;
  offcuts: { id: string; lengthM: number; widthM: number; qty: number }[];
};

/** Stock por id de material; los ausentes no tienen stock. */
export type CutLayoutStock = Record<string, MaterialStock>;
```

- El motor recibe el stock del material: `SheetLayoutEngine` suma un cuarto parámetro opcional,
  `stock?: MaterialStock`. `buildCutLayout` suma el quinto parámetro opcional `stock?:
  CutLayoutStock` y le pasa a cada grupo el suyo.
- Orden de los retazos (decisión 5): área ascendente, después `lengthM`, `widthM` e `id`.
- Una pieza es `too-large` o `grain` solo si no entra en la placa nueva ni en ningún tablero del
  stock.
- `CutLayoutGroup` suma `newSheets`, `stockSheetsUsed` y `offcutsUsed` (cantidades). `sheetsAreaM2`
  pasa a ser la suma de las áreas de `board` de todas sus placas (con un retazo es menor), y
  `sheetsCost` = placas nuevas × área de la placa × precio por m².
- `cutLayoutViolations` comprueba cada placa con su `board` y con refilado 0 en los retazos.
- `sheetToDxf` dibuja `PLACA` con la medida de `board`. Las placas que son retazo se llaman
  `placas/{material}-retazo-{n}.dxf`, y `LEEME.txt` lo explica en una línea.
- `PieceLabel` suma `sheetKind: 'new' | 'stockSheet' | 'offcut' | null`.
- `buildPurchaseOrder` recibe además `stock: { edges: Record<string, number>; hardware:
  Record<string, number> }` (opcional, vacío por defecto). Las líneas suman `fromStockQty`:
  - tableros: las placas enteras del stock usadas;
  - tapacantos y herrajes: `min(stock, necesario)`.

  La línea del tablero suma también `offcutsUsed`, y su `neededQty` pasa a ser placas nuevas más
  placas del stock. `buyQty` sale de `neededQty − fromStockQty` con las reglas de la spec 010.
  Una línea con `neededQty` mayor que 0 va aunque `buyQty` sea 0.
- `purchaseOrderLineTexts` muestra "del stock" cuando `fromStockQty` es mayor que 0 (por ejemplo,
  "8 u. (5 del stock)").

Archivo nuevo `shared/furniture-core/src/stock.ts`:

- `projectStock(useStock, consumption, live)`: el stock con el que se arma el plan. Sin
  `useStock`, vacío; con descuento, la foto; si no, el stock actual.
- `stockConsumptionPlan(layout, order, liveStock, remnantsToSave)`: qué descontar y qué retazos
  crear, puro. `remnantsToSave` es `{ materialId, lengthM, widthM }[]`, y cada uno tiene que ser
  un `remnant` de una placa del plan de ese material, contado como multiconjunto. Si no, devuelve
  `{ error }`.
- `stockUndoPlan(consumption, current)`: qué devolver y qué saltear, puro (decisión 9).

### API

- **Retazos:** módulo `offcut` con el patrón de siempre. `POST /offcuts` (201; 400 si el tablero no
  existe o si las medidas están fuera de límites), `GET /offcuts?materialId=` (por material, área y
  `id`), `GET|PATCH /offcuts/:id` y `DELETE /offcuts/:id` (204).
- **Catálogo:** `PATCH /materials/:id` acepta `stockSheets`, `PATCH /edge-bandings/:id` acepta
  `stockMeters` y `PATCH /hardware/:id` acepta `stockQty`. El alta también. No registran
  `PriceChange`.
- **Proyecto:** `PATCH /projects/:id` acepta `useStock`. Con un descuento hecho, cambiarlo responde
  409.
- **Plan, pedido, etiquetas y CNC:** `GET /furniture/cut-layout`, `/purchase-order`, `/labels` y
  `/cnc-export` usan `projectStock`, así los cuatro salen del mismo plan.
- **Descontar:** `POST /projects/:id/stock-consumption` con `{ remnants: { materialId, lengthM,
  widthM }[] }`. En una transacción arma el plan con el stock actual, descuenta y crea los
  retazos, y guarda la foto en `stockConsumption`. Responde:
  - 201 con `{ consumption, createdOffcuts }`;
  - 400 sin `useStock` o sin muebles;
  - 409 si ya hay descuento o si un `remnant` pedido ya no está en el plan (el stock cambió entre
    la vista y el clic).
- **Deshacer:** `DELETE /projects/:id/stock-consumption`. Responde 200 con `{ restored, skipped }`,
  o 409 si no hay descuento.

La foto (`StockConsumption`, tipo en `@core/stock`) guarda:

- `consumedAt`;
- `stock`: el `CutLayoutStock` con el que se armó el plan, solo con lo que usó;
- `edges` y `hardware`: lo que se tomó de cada uno;
- `createdOffcuts`: `{ offcutId, materialId, lengthM, widthM, qty }[]`.

### Criterios de aceptación (A)

Proyecto de referencia de la spec 010 (bajo, cajonera y columna, sierra 4 mm, refilado 10 mm, los
mismos precios, proveedores, rollo de 50 m y caja de 10 bisagras). Stock:

- retazos de Melamina blanca de 900 × 600 mm (`qty` 2) y de 1200 × 800 mm (`qty` 1);
- 1 placa entera de melamina;
- 40 m de PVC 2 mm;
- 5 bisagras;
- 1 par de correderas de 500 mm.

- [x] Con `useStock` `false`, el plan, las etiquetas, el ZIP de CNC y el pedido son idénticos byte
      a byte a los de antes de la feature. Los tests existentes pasan sin tocarlos, salvo para
      agregar los campos nuevos.
- [x] Con `useStock` `true`, la melamina usa 5 tableros, en este orden:
      1. retazo 900 × 600: la puerta del vano 1 del bajo (393 × 793, girada) y un lateral de la
         caja del cajón de abajo de la cajonera (500 × 175);
      2. el otro retazo 900 × 600: la puerta del vano 2 del bajo y el otro lateral de esa caja;
      3. retazo 1200 × 800: los dos laterales del bajo (558 × 800, que entran justo porque el
         retazo no se refila);
      4. la placa del stock, con 7 piezas;
      5. una placa nueva, con 18 piezas.

      `newSheets` 1, `stockSheetsUsed` 1 y `offcutsUsed` 3. El fibrofácil sigue en 1 placa nueva.
- [x] Con solo la placa entera en stock, la melamina usa la placa del stock (7 piezas) y 2 nuevas
      (17 y 7): las mismas tres placas de siempre, con la primera del stock.
- [x] Pedido con stock:
      - Maderera Sur: fibrofácil 1 placa a 42.822,00; melamina 2 necesarias, 1 del stock, 1
        placa a 120.780,00 y 3 retazos; PVC 32,644 m, todo del stock, 0 rollos e importe 0,00.
        Subtotal 163.602,00.
      - Herrajes Norte: bisagra 8, 5 del stock, 1 caja de 10 a 18.000,00; corredera 500, 3 pares,
        1 del stock, 2 pares a 9.500,00 = 19.000,00. Subtotal 37.000,00.
      - Sin proveedor: manija 15.000,00. Total 215.602,00.

      El mensaje de Maderera Sur no lista el PVC.
- [x] Descontar sin retazos: la melamina queda con 0 placas, sin retazos (las filas con `qty` 0 se
      borran), el PVC con 7,356 m, las bisagras con 0 y las correderas de 500 con 0. Después de
      descontar, el plan del proyecto sigue igual aunque se agregue otro retazo de melamina.
- [x] Descontar con el sobrante de 1011 × 1063 mm de la placa nueva crea un retazo de melamina de
      esas medidas con `sourceProjectId` del proyecto. Pedir uno que no está en el plan responde
      409 y no cambia nada.
- [x] Deshacer devuelve el stock inicial. Si el retazo creado se usó (su `qty` bajó) o se borró, va
      en `skipped` y lo demás vuelve igual.
- [x] Un retazo de 100 mm de lado, uno más largo que la placa o uno de tablero con veta más ancho
      que la placa responde 400.

### Notas de la implementación (A)

- La rama es `feat/spec_011_parte_a_stock_de_placas_y_retazos_datos_m`, desde `develop`, y no
  `feat/011-stock`.
- Ningún número de los criterios cambió.
- "Idéntico sin stock" vale para todo lo que ya existía: `CutLayout`, las etiquetas y el pedido suman
  solo los campos nuevos (`board`, `source`, `newSheets`, `stockSheetsUsed`, `offcutsUsed`,
  `sheetKind` y `fromStockQty`), y los archivos del ZIP de CNC no cambian.
  `furniture/domain/no-stock-baseline.spec.ts` lo compara con los hashes calculados en `develop`.
- La línea de `LEEME.txt` sobre los retazos sale solo si el plan usa algún retazo: fija en todos los
  ZIP rompería la igualdad byte a byte sin stock.
- `sheetsAreaM2` se calcula como (placas nuevas + del stock) × largo × ancho más el área de los
  retazos, y no placa por placa, para que los decimales sin stock no cambien.
- Una pieza que solo entra en un tablero del stock que ya está ocupado va a `unplaced`, con el motivo
  que da la placa nueva (pasa porque el retazo no se refila).
- La foto suma a lo de la spec la `note` y el `sourceProjectId` de los retazos usados: sin eso,
  deshacer volvería a crear el retazo borrado sin su nota. Se crea con el mismo id (la fecha de alta
  es la nueva).
- Un tablero cubierto solo con retazos conserva su línea en el pedido (`neededQty` 0, `buyQty` 0 y
  `offcutsUsed` mayor que 0), como las líneas cubiertas enteras de la decisión 10.
- Los sobrantes elegidos iguales se guardan en una sola fila con `qty`. Se comparan con tolerancia
  1e-6 y se guardan sin ruido decimal.
- El descuento está en el módulo `stock-consumption`. La transacción bloquea la fila del proyecto
  (`FOR UPDATE`) y cada escritura de stock exige el valor leído; si no coincide, 409 y no queda nada.
- El frontend no necesitó cambios para compilar.

Probado contra PostgreSQL 18 local en una base temporal (`carpenter_stock011`, borrada al terminar)
con la API levantada y el proyecto de referencia cargado por HTTP: el plan y el pedido dieron los
números de los criterios (total 215.602,00); descontar y deshacer, sin retazos y con el de
1011 × 1063 mm, dejaron materiales, tapacantos, herrajes y retazos como estaban; el retazo creado y
borrado fue a `skipped`; un sobrante inexistente, un segundo descuento y cambiar `useStock` con
descuento respondieron 409.

## Parte B · Pantallas

### Stock

- Ruta `/stock` (`StockPage`), con enlace "Stock" junto a "Catálogo" y "Taller". Tres pestañas:
  - **Tableros:** una fila por tablero con "Placas enteras" editable y la lista de sus retazos
    (largo × ancho en mm, cantidad y nota editables, "Nuevo" y borrar con confirmación).
  - **Tapacantos:** metros editables.
  - **Herrajes:** cantidad editable, en su unidad.

  Se edita con `CatalogCell` y se valida en `lib/stockEditor.ts`.
- Al borrar un tablero, la confirmación del catálogo dice también cuántos retazos se borran.

### Plan de corte, pedido y etiquetas

- `ProjectCutLayoutPage`:
  - **Interruptor "Usar stock del taller"**, que guarda `useStock`.
  - **Cada placa dice qué es**: "Retazo 900 × 600 del stock", "Placa del stock" o "Placa nueva".
    El resumen por material cuenta las tres cosas, y el costo de placas enteras es el de las
    nuevas.
  - **Aviso de stock compartido**: "El stock no se reserva hasta descontarlo: otro proyecto puede
    estar contando con las mismas placas".
- **"Descontar del stock"** (con `useStock`): abre un cuadro con lo que se va a descontar y la
  lista de sobrantes del plan, cada uno con su casilla. Vienen marcados los de 300 × 300 mm o más.
  Al confirmar llama al API. Con un descuento hecho:
  - la página muestra "Stock descontado el {fecha}" y el botón "Deshacer descuento", que lista
    lo salteado si lo hay;
  - el interruptor queda deshabilitado;
  - si después se edita un mueble, la página avisa que el plan ya no coincide con lo descontado.
- `BoardLayoutView` (el plan dentro del editor) usa el mismo stock que la API: el store lo carga
  con el proyecto.
- `ProjectPurchaseOrderPage` muestra la columna "Del stock" y el interruptor, igual que el plan.
- `PieceLabelView` muestra "R" junto al número de placa cuando es un retazo.

### Criterios de aceptación (B)

- [x] Con el caso de referencia, el plan muestra los 5 tableros de melamina con su origen y el
      pedido los importes de la parte A.
- [x] Descontar con el sobrante marcado lo crea en `/stock`, y deshacer lo quita.
- [x] Apagar `useStock` vuelve el plan a las 3 placas nuevas de siempre.
- [x] Una nota de retazo con `<`, `&` o comillas sale como texto.

### Notas de la implementación (B)

- La rama es `feat/spec_011_parte_b_pantallas_de_stock_de_placas_y_re`, desde `develop`.
- El aviso de plan editado no está descrito en la spec: la foto del descuento suma `planKey`, la
  huella del plan y del pedido (`stockPlanKey` de `@core/stock`: placas con sus piezas y
  cantidades de tapacantos y herrajes; mover un mueble no la cambia). La página la compara con la
  del plan y el pedido actuales. Los descuentos de la parte A no la tienen y no avisan.
- Los sobrantes del cuadro salen de `remnantChoices` de `@core/stock`, para probarlos con Jest (el
  frontend no tiene tests).
- La columna «Del stock» del pedido sale solo con `useStock`: sin stock la tabla y la impresión
  quedan como antes. El CSV y el mensaje no cambian.
- Los metros en stock se muestran con el valor exacto (7,356), aunque la edición acepta hasta 2
  decimales: sin editar la celda no se manda nada.
- Con la parte B se resolvieron los dos pendientes de la spec 009: los títulos del presupuesto
  llevan `break-after: avoid` y las cotas del frente no bajan de 2 mm impresos.

Probado en el navegador (Edge sin ventana) con el caso de referencia en una base temporal
(`carpenter_stock011b`, borrada al terminar): 5 tableros de melamina con su origen y pedido por
215.602,00; descontar con el sobrante de 1011 × 1063 mm (PVC 7,356 m), el aviso al cambiar un
mueble, las etiquetas con «R» y deshacer, que dejó el stock como estaba; sin `useStock`, las 3
placas de melamina; el plan dentro del editor, igual que la página; la nota con `<b>`, `&` y
comillas salió como texto. La prueba mostró que un retazo se dibujaba sin el borde de arriba ni el
de abajo, y se corrigió. La impresión en papel no se probó.

## Tests

- `cutLayout.spec.ts`: sin stock, igual que hoy. Con stock, el caso de referencia: orden, origen,
  piezas por tablero, retazo sin refilado y numeración. Invariantes con `cutLayoutViolations`.
- `purchaseOrder.spec.ts`: el pedido con stock y las líneas cubiertas enteras.
- `stock.spec.ts`: `projectStock`, `stockConsumptionPlan` (multiconjunto de sobrantes, error) y
  `stockUndoPlan` (retazo borrado, retazo creado ya usado).
- DTO de `Offcut` y de los campos de stock. Servicio de descuento con 400, 409 y la transacción.
- DXF de un retazo leído con `dxf-parser`: `PLACA` con la medida del retazo.
