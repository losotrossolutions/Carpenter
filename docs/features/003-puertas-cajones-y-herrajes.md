# 003 · Puertas, cajones y herrajes

- **Estado:** Implementada
- **Prioridad:** 3 (sin frentes el mueble no está completo para presupuestar a un cliente)
- **Implementación sugerida:** dos PRs desde la misma rama de feature (`feat/003-frentes`): parte A
  (frentes) y parte B (cajones y herrajes).

## Objetivo

Que cada vano del mueble pueda llevar puertas, cajones o quedar abierto, y que eso se refleje en
el 3D, la vista 2D, el despiece (frentes y cajas de cajón), el presupuesto (herrajes incluidos) y
la página de despiece imprimible.

Hoy el mueble es solo el cuerpo: no hay frentes, la plantilla "Cajonera" no tiene cajones y el
presupuesto no suma bisagras, correderas ni manijas.

## Alcance

**Incluido**

- Zonas de frente por vano: abierta, puerta (izquierda, derecha o doble) o cajón.
- Frentes superpuestos al cuerpo (el tipo más común en placares y cocinas) con luz configurable.
- Cajas de cajón con correderas telescópicas, elegidas automáticamente por fondo.
- Catálogo de herrajes (bisagras, correderas, manijas) con precio y su CRUD.
- Cantidades de herrajes, costo en el presupuesto y lista de herrajes en la página de despiece.
- Perforación de bisagra como observación de la pieza.
- Plantillas con frentes por defecto.

**Fuera de alcance**

- Frentes embutidos (dentro del cuerpo), puertas de vidrio, rebatibles y corredizas.
- Una puerta que abarque varios vanos.
- Zócalo, patas y muebles esquineros.
- Mecanizado para CNC (más allá de la nota de perforación).

## Decisiones de diseño

1. **Los frentes se definen por vano, en zonas apiladas de abajo hacia arriba**, independientes de
   las baldas: `fronts[compartmentId] = FrontZone[]`. Las alturas de las zonas suman la altura del
   mueble y se reescalan como las secciones cuando cambia el alto. Así se cubren los casos comunes:
   una puerta a todo el alto, N cajones, o un cajón arriba y una puerta abajo.
2. **Frente superpuesto con luz**: el frente cubre el cuerpo y deja una luz (`frontGap`, 3 mm por
   defecto) que se reparte mitad por lado. Las medidas salen de la grilla de vanos, no de las
   caras interiores.
3. **Muebles existentes sin frentes**: `fronts` vacío equivale a todo abierto. Ningún presupuesto
   cambia hasta que se agregue un frente (mismo criterio que con los tapacantos).
4. **Los herrajes son un catálogo aparte** (`Hardware`), no materiales: se cobran por unidad o por
   par, no por m².
5. **Las cajas de cajón son piezas del despiece** con sus roles propios, así que pasan solas por el
   optimizador, el CSV y el costo de tablero.

## Parte A · Frentes

### Modelo

En el motor (`types.ts`):

```ts
export type FrontKind = 'open' | 'door' | 'drawer';
export type DoorHinge = 'left' | 'right' | 'double';

/** Zona de frente de un vano, apilada de abajo hacia arriba. */
export type FrontZone = {
  id: string;
  /** Alto de la zona (m). Las zonas de un vano suman el alto del mueble. */
  height: number;
  kind: FrontKind;
  /** Solo puertas: lado de las bisagras, o doble hoja. */
  hinge?: DoorHinge;
};

/** Clave = id de vano. Un vano ausente o sin zonas = abierto. */
export type FurnitureFronts = Record<string, FrontZone[]>;
```

- `FurnitureModule.fronts?: FurnitureFronts`. Columna `Furniture.fronts Json` (migración
  `furniture_fronts`, default `{}`), `schemaVersion` 3.
- `FurnitureConstruction.fronts = { gap: 0.003 }` (límites en `CONSTRUCTION_LIMITS`: 0,001–0,006 m).
- `FurnitureMaterialConfig` suma `frontsMaterialId?: string` (material por defecto de los frentes;
  si falta, el del cuerpo) y `overrides.fronts: Record<frontPanelId, materialId>`.
- `normalizeFurnitureModule`: descarta zonas de vanos que ya no existen, ajusta las alturas para que
  sumen `H` (reescalado proporcional y mínimo 0,06 m por zona), quita `hinge` si no es puerta y pone
  `left` si falta en una puerta.

### Reglas de medidas (metros)

Para el vano `i`, sus bordes horizontales son: la cara exterior del lateral (`−W/2` o `+W/2`) en los
extremos y el centro del tabique entre vanos. Con `ancho de grilla` = distancia entre esos bordes
(igual al ancho del vano) y `g` = `construction.fronts.gap`:

| Frente | Ancho × alto | Notas |
|---|---|---|
| Puerta simple o frente de cajón | `(ancho del vano − g) × (alto de la zona − g)` | |
| Puerta doble (cada hoja) | `((ancho del vano − g) / 2 − g/2) × (alto de la zona − g)` | Dos piezas: `-l` y `-r` |

- Espesor del frente: el del material de frentes.
- Posición en 3D: delante del cuerpo (`z = D/2 + espesor/2` en coordenadas locales), centrada en su
  zona de la grilla.
- **Bisagras por puerta** (por hoja, según el alto del frente): hasta 0,90 m → 2; hasta 1,60 m → 3;
  hasta 2,20 m → 4; más → 5. Función pura `hingeCount(heightM)`.
- **Aviso** (no error) si una puerta simple supera 0,60 m de ancho: sugerir puerta doble.

### Ids, roles y cantos

- Ids de pieza: `front-{cid}-z{n}` (puerta simple o frente de cajón) y `front-{cid}-z{n}-l` /
  `-r` (puerta doble). `n` es el índice de la zona.
- Roles nuevos: `door` y `drawerFront`.
- Cantos de los frentes: `L1` abajo, `L2` arriba, `A1` izquierda, `A2` derecha (largo = medida
  horizontal). **Por defecto llevan tapacanto en los cuatro lados**, con el tapacanto por defecto
  del mueble.
- Observación en puertas: `Perforación bisagra Ø35 mm a 22 mm del canto (×N), lado izquierdo`
  (o derecho), con N de `hingeCount`.

### Plantillas

| Plantilla | Frentes por defecto |
|---|---|
| Mueble bajo | una puerta por vano; bisagra a la izquierda en el primer vano y a la derecha en el resto |
| Mueble alto de pared | igual que el bajo |
| Columna / torre | una puerta por vano a todo el alto |
| Cajonera | **1 vano** (cambia `defaultCompartmentCount`) con 3 cajones de igual alto |

### Frontend

- `FurnitureConfigPanel`: al seleccionar un vano, sección "Frente" con la lista de zonas (tipo,
  alto editable, bisagra), botones para agregar o quitar zonas y "Repartir alturas por igual".
  Al poner cajones en una zona que tiene baldas adentro, avisar y ofrecer quitarlas (acción del
  store que borra esas baldas; el motor no las borra solo).
- `Furniture2DView`: los frentes se dibujan como contorno sobre el cuerpo, con el símbolo de
  apertura de las puertas (triángulo hacia el lado de las bisagras) y una línea por cajón. Se pueden
  seleccionar para editar material y cantos (reutiliza `PieceEdgesSection`).
- `FurnitureMesh`: dibuja los frentes. En el viewport, un control "Frentes: visibles /
  transparentes / ocultos" para poder editar el interior.

### Criterios de aceptación (A)

- [x] Mueble bajo de referencia (0,60 × 0,80 × 0,50, 2 vanos de 0,30, luz 3 mm, una puerta por
      vano): dos puertas de 0,297 × 0,797 m, con 2 bisagras cada una en la observación.
- [x] El mismo mueble con un solo vano y puerta doble: dos hojas de 0,297 × 0,797 m.
- [x] Columna de 2,00 m con puerta a todo el alto: puerta de alto 1,997 m y 4 bisagras.
- [x] Cajonera nueva: 1 vano con 3 frentes de cajón de 0,497 × 0,237 m (0,50 × 0,72 de mueble).
- [x] Los frentes llevan tapacanto en los cuatro lados por defecto y se descuenta si el tapacanto
      tiene `discount`.
- [x] Muebles guardados antes de esta parte se abren sin frentes y su presupuesto no cambia.
- [x] Cambiar el alto del mueble reescala las zonas y las medidas de los frentes.

### Notas de la implementación (A)

- **Espesor del frente**: `buildFurniturePanels(mod, catalog?)` recibe el catálogo para usar el
  espesor del material de los frentes. Sin catálogo, el frente usa el espesor del cuerpo.
- **Columna / torre**: la spec no fija las bisagras; se usa la regla del mueble bajo (izquierda en
  el primer vano, derecha en el resto).
- **Alturas de zona**: se redondean a 0,1 mm y el resto va a la zona de arriba. Si no entran todas
  con 0,06 m, se descartan zonas de arriba hacia abajo.
- **Editor**: las zonas se editan desde el vano seleccionado ("Agregar zona" parte la más alta en
  dos). En la vista 2D los frentes son solo contorno (no tapan vanos, baldas ni tabiques) y se
  eligen con una pastilla "P" o "C" en su esquina. El control "Frentes: visibles / transparentes /
  ocultos" vale para el 3D y la 2D. Con frentes transparentes, un clic en el 3D llega al interior.
- **Material de frentes**: "Acabado de frentes" en el material global (`frontsMaterialId`) y
  material por frente al seleccionarlo. Borrar un material usado solo como `frontsMaterialId`
  también responde 409.
- **Presupuesto**: los frentes son tableros, así que suman en "Paneles" (los herrajes llegan en la
  parte B).

## Parte B · Cajones y herrajes

### Catálogo de herrajes

```prisma
model Hardware {
  id       String   @id @default(uuid())
  code     String?  @unique
  name     String
  /// hinge | slide | handle
  kind     String
  /// Precio por unidad de venta (ARS).
  price    Decimal  @db.Decimal(12, 2)
  /// unit | pair (las correderas se venden por par).
  unit     String   @default("unit")
  /// Solo correderas: largo (m) y familia (p. ej. "telescopica-45").
  lengthM  Float?
  family   String?
  /// Solo correderas: holgura por lado entre caja y cuerpo (m).
  sideClearanceM Float?
}
```

- Recurso REST `hardware` con el patrón estándar; borrar uno en uso responde 409 (como materiales y
  tapacantos).
- Seed: "Bisagra cazoleta 35 mm cierre suave" (unit), correderas telescópicas familia
  `telescopica-45` de 0,30 a 0,55 m cada 0,05 (pair, `sideClearanceM` 0,0125), "Manija barral
  128 mm" (unit). Precios de ejemplo.

En el mueble, `hardwareConfig` (columna Json propia, como `edgeConfig`):

```ts
export type HardwareConfig = {
  hingeId: string | null;
  /** Familia de correderas; el largo se elige solo. */
  slideFamily: string | null;
  /** Manija de puertas y cajones; null = sin manija (p. ej. uñero). */
  handleId: string | null;
};
```

`FurnitureCatalog` suma `hardware: HardwareRef[]`.

### Caja de cajón

`FurnitureConstruction.drawers = { heightReduction: 0.06, boxMaterialId?: string }` (límites:
0,03–0,10 m). El material de la caja, si falta, es el del cuerpo; el fondo de la caja usa el
material y el espesor de la trasera.

Para un cajón en el vano `i` con frente de alto `hf`, y `tc` = espesor del material de la caja:

| Medida | Regla |
|---|---|
| Ancho libre | `compartmentClearWidth(mod, i)` |
| Ancho exterior de la caja `bw` | `ancho libre − 2 × sideClearanceM` de la corredera |
| Largo de corredera `L` | La mayor de la familia con `L ≤ fondo interior − 0,01` |
| Alto de la caja `bh` | `hf − heightReduction` (mínimo 0,06) |

| Pieza (rol) | Medida | Cant. |
|---|---|---|
| Lateral de caja (`drawerSide`) | `L × bh` | 2 |
| Frente interior y contrafrente (`drawerBox`) | `(bw − 2·tc) × bh` | 2 |
| Fondo (`drawerBottom`) | `bw × L`, espesor de la trasera, clavado | 1 |

- Ids: `drawer-{cid}-z{n}-side-l`, `-side-r`, `-front`, `-back`, `-bottom`.
- Cantos por defecto: `L1` (canto superior) en laterales, frente interior y contrafrente; el fondo
  sin canto.
- Si ninguna corredera de la familia entra, el cajón no genera caja y se devuelve un aviso
  ("No hay corredera para un fondo de X mm").

### Cantidades y costo

- Función pura `hardwareList(mod, catalog)` → `{ hardwareId, name, kind, qty, unit }[]`:
  - bisagras: `hingeCount` por hoja de puerta;
  - correderas: 1 par por cajón, del largo elegido;
  - manijas: 1 por puerta u hoja y 1 por cajón (2 si el frente del cajón mide más de 0,60 m).
- `calculateFurnitureCost` suma líneas `kind: 'hardware'` (`qty × price`); `computeFurniturePricing`
  lo mismo en `Decimal`. El total del panel y el del backend siguen coincidiendo al centavo.
- `FurnitureBudgetPanel`: subtotal "Herrajes".
- Página de despiece: tabla "Herrajes" (herraje, cantidad, unidad) con el total del proyecto, y el
  endpoint `GET /furniture/cut-list?projectId=` suma `hardware` en la respuesta.

### Frontend (B)

- `FurnitureConfigPanel`: selectores de bisagra, familia de correderas y manija.
- `FurnitureMesh`: dibuja la caja del cajón cuando los frentes están transparentes u ocultos.
- Avisos del motor (puerta ancha, cajón sin corredera, baldas dentro de cajones) visibles en el
  panel del mueble.

### Criterios de aceptación (B)

- [x] Cajonera de 0,50 × 0,72 × 0,56 m, 18 mm, trasera clavada de 3 mm, 3 cajones iguales y la
      familia del seed: corredera de 0,50 m; caja de ancho 0,439 m; laterales 0,500 × 0,177 m;
      frente interior y contrafrente 0,403 × 0,177 m; fondo 0,439 × 0,500 m de 3 mm.
- [x] La misma cajonera suma 3 pares de correderas y 3 manijas; el mueble bajo de referencia con
      dos puertas suma 4 bisagras y 2 manijas.
- [x] Con fondo interior de 0,28 m no hay corredera de la familia y se ve el aviso.
- [x] Herrajes incluidos, el total del panel y el del presupuesto del backend coinciden al centavo.
- [x] Borrar un herraje en uso responde 409.
- [x] La página de despiece muestra la tabla de herrajes y las cajas en sus tablas de material.

### Notas de la implementación (B)

- **Alto de la caja**: `hf` es el alto final del frente (alto de la zona − luz), así que la caja
  mide `zona − luz − heightReduction`. El fondo va clavado debajo de los laterales y la caja queda
  5 mm sobre el piso de su zona (o sobre la base).
- **Herrajes por defecto**: en `hardwareConfig` una clave ausente toma el primero del catálogo
  (bisagra y manija por nombre, familia de la primera corredera) y `null` es "sin ese herraje". La
  columna nueva vale `{}`, así que los muebles con puertas o cajones guardados antes suman los
  herrajes por defecto; los que no tienen frentes no cambian.
- **Avisos**: uno por mueble cuando ningún cajón tiene corredera que entre ("No hay corredera para
  un fondo de X mm") o cuando no se eligió familia.
- **Borrado**: una corredera está en uso si algún mueble usa su familia, aunque el motor le haya
  elegido otro largo. El material de las cajas (`construction.drawers.boxMaterialId`) también da
  409 al borrarlo.
- **Rótulos**: "Lateral de cajón", "Frente interior", "Contrafrente" y "Fondo de cajón". En la
  tabla de herrajes la unidad es "par" o "unidad"/"unidades".
- **CSV**: la tabla de herrajes está en la página de despiece y en la API, no en el CSV.
- **Arreglo de la parte A**: el símbolo de apertura de la vista 2D tenía el vértice del lado
  libre; ahora apunta a las bisagras, como dice esta spec.

## Tests

- Motor: medidas de frentes (simple, doble, varias zonas), `hingeCount` en los límites, reescalado
  de zonas, normalización de datos viejos, cantos por defecto de frentes y cajas, caja de cajón y
  elección de corredera, `hardwareList`, costo con herrajes.
- Backend: DTO de `fronts` y `hardwareConfig`, `HardwareService` (409 en uso), pricing con herrajes.

## Orden de implementación

1. **Parte A:** tipos y normalización → geometría de frentes y despiece → migración, DTO y
   plantillas → UI de zonas, 2D y 3D.
2. **Parte B:** catálogo `Hardware` y seed → caja de cajón en el motor → `hardwareList` y costo en
   ambos lados → UI de herrajes, avisos y página de despiece.
