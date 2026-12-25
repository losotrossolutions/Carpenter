# 006 · Editor de catálogo

- **Estado:** Implementada
- **Prioridad:** 6 (hoy materiales, tapacantos, herrajes y precios solo se cargan por API o seed;
  con la inflación, los precios se actualizan todas las semanas)
- **Implementación sugerida:** dos PRs desde la misma rama de feature (`feat/006-catalogo`): parte A
  (API: límites, historial, ajuste masivo y deshacer) y parte B (pantalla del catálogo).

## Objetivo

Que el carpintero pueda cargar y mantener desde la app su catálogo: tableros (con placa, veta y
precio), tapacantos y herrajes. Que pueda actualizar los precios en bloque por porcentaje, con una
vista previa, el redondeo que use y la opción de deshacer, y ver cuándo y cuánto cambió cada
precio.

Hoy el CRUD REST de `materials`, `edge-bandings` y `hardware` ya existe, pero no hay pantalla, ni
ajuste masivo ni historial. Además, al abrir un proyecto el total guardado del presupuesto de
materiales (`Quote`) puede estar viejo si los precios cambiaron desde la última vez.

## Alcance

**Incluido**

- Pantalla `/catalogo` con pestañas Tableros, Tapacantos y Herrajes: alta, edición en línea y baja.
- Precio de tablero editable por m² o por placa entera (se guarda por m²).
- Serie de correderas: crear de una vez los largos de una familia.
- Ajuste masivo por porcentaje, con alcance, redondeo, vista previa y deshacer.
- Historial de cambios de precio (ajustes masivos y ediciones sueltas).
- Al borrar algo en uso, el 409 dice qué muebles y proyectos lo usan.
- Recalcular el presupuesto de materiales al abrir un proyecto y después de cambiar el catálogo.

**Fuera de alcance**

- Archivar o discontinuar ítems (cambiaría en silencio los valores por defecto de los muebles que
  los usan sin elegirlos). Por ahora, lo que está en uso no se borra.
- Importar listas de precios de proveedores (CSV o Excel).
- Precios por proveedor o en otra moneda.
- Volver a calcular presupuestos emitidos: un emitido está congelado (spec 005).

## Decisiones de diseño

1. **El precio de tablero se guarda por m²** (lo usa todo el motor), pero se puede cargar por placa
   entera, que es como lo cotizan los proveedores: `precio m² = redondeo(precio placa /
   (largo × ancho de placa), 2)`. La tabla muestra los dos.
2. **El ajuste masivo se calcula y se guarda en el backend, en `Decimal` y en una transacción**,
   para que se apliquen todos los cambios o ninguno. La vista previa es el mismo cálculo con
   `dryRun`.
3. **El redondeo es a un paso elegido** (0,01, 1, 10 o 100), con la mitad hacia arriba: los
   carpinteros redondean a la decena o a la centena. El resultado nunca baja de 0,01.
4. **Deshacer es por ajuste, y solo toca lo que no se volvió a cambiar**: si un precio cambió
   después del ajuste, se deja como está y se informa. Así deshacer nunca pisa una corrección
   posterior.
5. **Todo cambio de precio queda en el historial** (`PriceChange`), tanto de un ajuste como de un
   `PATCH` suelto. Es lo que permite deshacer y mostrar "último cambio".
6. **Los límites de los campos viven en el motor** (`CATALOG_LIMITS`), como `CONSTRUCTION_LIMITS`, y
   los usan los DTOs y la pantalla.

## Parte A · API

### Modelo de datos

```prisma
/// Ajuste masivo de precios del catálogo.
model PriceAdjustment {
  id        String        @id @default(uuid())
  createdAt DateTime      @default(now())
  /// Porcentaje, p. ej. 12.5 = +12,5 %; -10 = −10 %.
  percent   Decimal       @db.Decimal(7, 3)
  /// Paso de redondeo: 0.01, 1, 10 o 100.
  roundTo   Decimal       @db.Decimal(12, 2)
  /// Alcance pedido (CatalogTargets).
  targets   Json
  undoneAt  DateTime?
  changes   PriceChange[]
}

/// Cambio de precio de un ítem del catálogo (de un ajuste o de una edición suelta).
model PriceChange {
  id           String           @id @default(uuid())
  createdAt    DateTime         @default(now())
  /// material | edgeBanding | hardware
  entity       String
  entityId     String
  oldPrice     Decimal          @db.Decimal(12, 2)
  newPrice     Decimal          @db.Decimal(12, 2)
  adjustmentId String?
  adjustment   PriceAdjustment? @relation(fields: [adjustmentId], references: [id], onDelete: SetNull)
  /// true si este cambio deshace otro (al deshacer un ajuste).
  isUndo       Boolean          @default(false)

  @@index([entity, entityId, createdAt])
}
```

`entityId` no tiene FK, porque apunta a tres tablas. Al borrar un ítem, su historial queda.

### Límites (`shared/furniture-core/src/catalogLimits.ts`)

```ts
export const CATALOG_LIMITS = {
  price: { min: 0, max: 999_999_999.99 },           // 2 decimales; tablero > 0
  boardThicknessM: { min: 0.001, max: 0.1 },
  boardSideM: { min: 0.3, max: 4 },                  // reemplaza BOARD_SIDE_MIN_M / MAX_M
  edgeThicknessM: { min: 0.0001, max: 0.01 },
  edgeHeightM: { min: 0.005, max: 0.1 },
  slideLengthM: { min: 0.1, max: 2 },
  sideClearanceM: { min: 0, max: 0.05 },
  name: { max: 255 },
  code: { max: 100 },
  adjustmentPercent: { min: -90, max: 1000 },
  roundTo: [0.01, 1, 10, 100],
  drilling: {                                        // perforación de bisagras y correderas (spec 008)
    diameterM: { min: 0.002, max: 0.04 },
    depthM: { min: 0.002, max: 0.03 },
    distanceM: { min: 0, max: 0.2 },
    maxHoles: 10,                                    // agujeros por corredera
  },
};

/** Precio por m² a partir del de la placa entera, a 2 decimales con la mitad hacia arriba. */
export function pricePerM2FromBoard(boardPrice: number, lengthM: number, widthM: number): number;
/** Precio de la placa entera (informativo). */
export function boardPriceFromM2(pricePerM2: number, lengthM: number, widthM: number): number;
```

Los DTOs de `Material`, `EdgeBanding` y `Hardware` pasan a usar estas constantes. Que cambien de
sitio no cambia lo que aceptan, salvo donde hoy no hay límite. Las correderas (`kind: 'slide'`)
exigen `lengthM`, `family` y `sideClearanceM`, y los otros tipos no los aceptan (400). Si hoy ya es
así, no cambia nada.

### Historial en las ediciones sueltas

`MaterialService.update`, `EdgeBandingService.update` y `HardwareService.update` registran un
`PriceChange` (sin `adjustmentId`) cuando el precio cambia, en la misma transacción que la
actualización. El alta no registra nada.

### Ajuste masivo (módulo nuevo `catalog`)

```ts
type CatalogTargets = {
  materials?: 'all' | string[];
  edgeBandings?: 'all' | string[];
  hardware?: 'all' | string[];
};
```

- `POST /catalog/price-adjustments` con `{ percent, roundTo, targets, dryRun? }`:
  - Valida los límites, que `roundTo` sea uno de los cuatro valores, que haya al menos un alcance
    no vacío y que los ids existan (400 si no).
  - Para cada ítem: `nuevo = max(0,01, redondeo(precio × (1 + percent/100), roundTo))`, en
    `Decimal`, con la mitad hacia arriba. Los ítems cuyo precio no cambia no generan registro.
  - Con `dryRun: true` responde 200 con `{ changes }` y no guarda nada. Si no, en una transacción
    actualiza los precios, crea el `PriceAdjustment` y los `PriceChange`, y responde 201 con
    `{ adjustment, changes }`.
  - Cada cambio: `{ entity, entityId, name, oldPrice, newPrice }`, con los importes como strings
    de dos decimales.
- `GET /catalog/price-adjustments`: los últimos 50, del más nuevo al más viejo, con la cantidad de
  cambios y `undoneAt`.
- `POST /catalog/price-adjustments/:id/undo`: para cada cambio del ajuste, si el precio actual del
  ítem sigue siendo `newPrice` y el ítem existe, vuelve a `oldPrice` y registra un `PriceChange` con
  `isUndo: true`. Si no, lo deja y lo informa en `skipped` (`{ entity, entityId, name, reason:
  'changed' | 'deleted' }`). Todo en una transacción. Responde `{ restored, skipped }` y pone
  `undoneAt`. 404 si el ajuste no existe, 409 si ya estaba deshecho.
- `GET /catalog/price-changes?entity=&entityId=`: el historial de un ítem, del más nuevo al más
  viejo (los últimos 50).

### 409 con detalle

`DELETE /materials/:id`, `/edge-bandings/:id` y `/hardware/:id`, cuando el ítem está en uso,
responden 409 con
`{ message, total, usedBy: [{ projectId, projectName, furnitureId, furnitureName }] }` (hasta 20,
ordenados por proyecto y mueble). Los repositorios suman `findReferencing…` junto a los
`countReferencing…` que ya existen. `furnitureName` es el nombre del mueble o, si no tiene, el de
su plantilla (`furnitureDisplayNames`).

### Criterios de aceptación (A)

- [x] +12 % con redondeo a 100 sobre la melamina blanca (24.000) da 26.900,00; con redondeo a 1,
      26.880,00.
- [x] +12 % con redondeo a 10: bisagra 1.800 → 2.020,00, PVC 2 mm 1.200 → 1.340,00, PVC 0,4 mm
      450 → 500,00.
- [x] +2 % con redondeo a 10 sobre 1.250 da 1.280,00 (1.275 sube por la mitad hacia arriba).
- [x] −10 % con redondeo a 100 sobre 27.000 da 24.300,00; y un precio de 0,04 con −90 % y redondeo
      a 1 queda en 0,01.
- [x] `dryRun` devuelve los mismos cambios que el ajuste real y no modifica ningún precio ni crea
      registros.
- [x] Ajustar todo el catálogo del seed (+10 %, redondeo a 10) cambia los 5 tableros, los 2
      tapacantos y los 8 herrajes en una sola transacción. Si falla un ítem, no cambia ninguno.
- [x] Deshacer ese ajuste vuelve todos los precios del seed. Si antes de deshacer se editó a mano
      la bisagra, la bisagra queda como se editó y aparece en `skipped` con `'changed'`. Deshacer
      dos veces responde 409.
- [x] Un `PATCH` de precio de un material registra un `PriceChange` sin ajuste; un `PATCH` que no
      toca el precio no registra nada.
- [x] `pricePerM2FromBoard(120_780, 2.75, 1.83)` = 24.000,00 y `pricePerM2FromBoard(95_000, 2.75,
      1.83)` = 18.877,30.
- [x] Borrar la melamina blanca usada por dos muebles de un proyecto responde 409 con `total: 2` y
      los dos muebles en `usedBy`, con el nombre del proyecto.
- [x] `percent: -95`, `roundTo: 5` o `targets: {}` responden 400.

### Notas de la implementación (A)

- El redondeo y el piso del ajuste son una función pura
  (`src/modules/catalog/domain/price-adjustment.ts`), y la decisión de deshacer, otra
  (`domain/undo-plan.ts`). Los criterios se prueban con Jest y repositorios simulados. Además se
  recorrieron contra la API compilada y un PostgreSQL real, en una base temporal con el seed:
  - los 400 (incluido un alcance en `null` y un id inexistente);
  - el `dryRun` sin escritura, igual al ajuste real (15 cambios);
  - el historial de la bisagra (PATCH sin ajuste y el ajuste) y un PATCH sin precio que no registra;
  - el deshacer con la bisagra en `skipped` por `'changed'` y los demás precios del seed restaurados;
  - el 409 al deshacer dos veces, el 404 y el 409 con `usedBy` en material, tapacanto y herraje (un
    mueble sin nombre sale con el de su plantilla, "Mueble bajo").
- El ajuste escribe cada precio solo si sigue siendo el que se usó para calcularlo; si no, la
  transacción se revierte y responde 409 (lo mismo al deshacer). Si algún precio nuevo supera
  `CATALOG_LIMITS.price.max`, responde 400, también con `dryRun`.
- El `PATCH` de material, tapacanto y herraje bloquea la fila (`SELECT … FOR UPDATE`) antes de leer el
  precio anterior, para que un ajuste simultáneo no deje un `oldPrice` viejo en el historial.
- `boardPriceFromM2(pricePerM2FromBoard(x))` puede diferir de `x` en un centavo (95.000 → 18.877,30 →
  95.000,01): se guarda el precio por m² redondeado, y el de placa es informativo.
- Un herraje que no es corredera no acepta `lengthM`, `family` ni `sideClearanceM` (400), también en
  el `PATCH` sobre lo guardado: para pasar una corredera a otro tipo hay que mandar esos tres campos en
  `null`. La migración `price_change_index_and_hardware_cleanup` los pone en `NULL` en los herrajes
  que no son correderas, porque antes se aceptaban, y suma el índice de `PriceChange.adjustmentId`.
- En un deshecho, los saltados por `'deleted'` vienen con `name: null` porque el historial no guarda
  el nombre (la pantalla puede mostrar "(borrado)"). La cantidad de cambios de
  `GET /catalog/price-adjustments` no cuenta los `isUndo`.
- `POST /catalog/price-adjustments/:id/undo` responde 200.
- El material admite hasta 0,1 m de espesor, y el tapacanto, de 0,005 a 0,1 m de alto y desde
  0,0001 m de espesor, como dice `CATALOG_LIMITS` (en algunos casos es más estricto que antes).
- El 409 de borrado agrega `total` y `usedBy` y conserva el `message`.

## Parte B · Pantalla del catálogo

- **Ruta** `/catalogo` (`CatalogPage`), con enlace "Catálogo" en el encabezado de
  `ProjectWorkspacePage` y de `ProjectCreatePage`, al lado de "Taller".
- **Pestañas** con una tabla cada una, ordenada como la API (por nombre; herrajes por tipo):
  - **Tableros**: color, nombre, código, espesor (mm), placa largo × ancho (mm), veta, precio por
    m², precio por placa, último cambio. El precio se edita en cualquiera de las dos columnas: la
    de placa se convierte con `pricePerM2FromBoard` y se ve al instante en la otra.
  - **Tapacantos**: color, nombre, código, espesor (mm), alto (mm), descuenta, precio por metro,
    último cambio.
  - **Herrajes**: agrupados por tipo (bisagras, correderas por familia y largo, manijas), con
    nombre, código, unidad, precio y, en correderas, largo (mm) y holgura (mm).
- **Edición en línea**: cada celda se guarda al salir o con Enter, con los límites de
  `CATALOG_LIMITS` en mm donde corresponda, y muestra el error en la celda. "Nuevo" agrega una fila
  que se crea cuando tiene los campos obligatorios.
- **Borrar**: pide confirmación. Ante un 409 muestra "No se puede borrar: lo usan N muebles" y la
  lista `usedBy` (proyecto · mueble, con enlace al proyecto).
- **Serie de correderas**: formulario con familia, largo desde / hasta / paso (mm), precio del
  primer largo y aumento por paso, unidad par y holgura. Muestra la lista que va a crear y la crea
  de a una. Si falla alguna, informa cuáles se crearon y cuáles no.
- **Último cambio y su historial**: la columna muestra fecha y "de X a Y". Al hacer clic se abre el
  historial del ítem (`GET /catalog/price-changes`).
- **Ajuste masivo** ("Actualizar precios"): porcentaje, redondeo (0,01 / 1 / 10 / 100) y alcance
  (todo, por pestaña o las filas seleccionadas con casillas). "Ver cambios" pide `dryRun` y muestra
  la tabla de anterior → nuevo con la diferencia; "Aplicar" confirma. Debajo, los últimos ajustes
  con fecha, porcentaje, cantidad de cambios y "Deshacer" (deshabilitado si ya se deshizo). El
  resultado de deshacer lista lo que se saltó.
- **Store**: después de cualquier cambio del catálogo, el store vuelve a leer `materials`,
  `edgeBandings` y `hardware`, y si hay un proyecto abierto recalcula su `Quote`. `loadWorkspace`
  pasa a pedir `POST /quotes/project/:projectId/calculate` en lugar de leer el `Quote` guardado,
  así el total del panel nunca queda con precios viejos.

### Criterios de aceptación (B)

- [x] Cargar 120.780 en el precio por placa de un tablero de 2,75 × 1,83 guarda 24.000,00 por m² y
      lo muestra en las dos columnas.
- [x] Un ajuste masivo con vista previa muestra los mismos importes que guarda, y "Deshacer" los
      vuelve atrás y se deshabilita.
- [x] Borrar un material en uso muestra los muebles que lo usan, con enlace a su proyecto.
- [x] La serie de correderas 300 a 550 mm cada 50 crea 6 correderas de la familia, y el editor del
      mueble las usa sin recargar la página.
- [x] Después de subir los precios, el panel de presupuesto del proyecto abierto y el de un
      proyecto que se abre después muestran el total con los precios nuevos.

### Notas de la implementación (B)

- La columna "Último cambio" usa un endpoint nuevo, `GET /catalog/price-changes/latest`: el último
  `PriceChange` de cada ítem con SQL `DISTINCT ON` (el `distinct` de Prisma se aplica en memoria),
  con los importes como strings de 2 decimales.
- `ApiError.data` conserva el cuerpo de la respuesta de error; de ahí salen `total` y `usedBy` del
  409 de borrado.
- La API recalcula el ajuste al aplicarlo y su 409 solo cubre un cambio ocurrido durante ese
  pedido. Por eso "Aplicar" vuelve a pedir el `dryRun` y, si difiere de la vista previa mostrada, no
  aplica y pide ver los cambios de nuevo (lo mismo ante un 409).
- `prisma/seed.ts` ahora crea por `code` solo lo que falta: volver a correrlo no pisa los precios.
- El aviso "No se puede borrar" se muestra en una fila completa debajo del ítem
  (`CatalogConflictRow`), porque en la última columna quedaba tapado por el scroll horizontal de la
  tabla. Los errores de la API se muestran en español con `catalogErrorText` (por ejemplo, un código
  repetido: "ya existe un ítem con ese código"). El texto de un 400 de validación es el de la API.
- Un tablero nuevo de 10 mm o más que quede primero por nombre pasa a ser el material por defecto del
  cuerpo de los muebles que no eligieron uno (regla del motor, `isBodyBoard`), y entonces cuenta como
  "en uso" para borrarlo. Es lo que la spec deja fuera de alcance al no archivar ítems.
- **Cómo se probó**: el seed se corrió tres veces en una base temporal (crea 5/2/8, después 0/0/0 y no
  pisa un precio editado). La pantalla se recorrió en Chrome con la API y Vite levantados sobre otra
  base temporal con el seed y un proyecto de dos muebles:
  - los dos enlaces "Catálogo" y las tres pestañas;
  - 120.780 por placa guarda 24.000,00 por m²; 200 mm de espesor muestra el error y no guarda; la fila
    "Nuevo" crea el tablero; el foco sigue al guardar con Tab;
  - el 409 con los dos muebles y el enlace al proyecto, y el historial desde "Último cambio";
  - la serie 300–550 cada 50 crea 6 correderas, informa creadas y fallidas, y el editor del mueble
    ofrece la familia sin recargar;
  - +12 % con redondeo a 100 sobre todo el catálogo: los 24 importes guardados son los de la vista
    previa;
  - deshacer salta el precio editado después ("el precio cambió") y el ítem borrado ("(borrado)") y se
    deshabilita;
  - un cambio de precio entre la vista previa y "Aplicar" no aplica nada y pide ver los cambios;
  - el presupuesto del proyecto abierto se actualiza sin recargar, y al abrir el proyecto el total
    guardado sale con un precio cambiado por fuera de la app.

## Tests

- Motor: `pricePerM2FromBoard` y `boardPriceFromM2`.
- Backend: el cálculo del ajuste en `Decimal` (redondeo con mitad hacia arriba, piso de 0,01, cada
  paso), `dryRun`, transacción, deshacer con ítems cambiados y borrados, historial de los `PATCH`,
  409 con `usedBy` en los tres recursos y DTOs con `CATALOG_LIMITS`.

## Orden de implementación

1. **Parte A:** `CATALOG_LIMITS` y DTOs → migración e historial de los `PATCH` → módulo `catalog`
   (ajuste, `dryRun`, deshacer, historial) → 409 con `usedBy`.
2. **Parte B:** store (recarga del catálogo y `calculate` en `loadWorkspace`) → página con las tres
   pestañas y la edición en línea → serie de correderas → ajuste masivo e historial.
