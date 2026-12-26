# 010 · Pedido de materiales

- **Estado:** Implementada
- **Prioridad:** 10 (el taller ya sabe qué cortar y cuánto cobrar, pero arma a mano qué tiene que
  comprar y a quién)
- **Implementación sugerida:** dos PRs desde la misma rama de feature (`feat/010-pedido`):
  parte A (proveedores, unidades de compra, motor y API) y parte B (pantalla, impresión y
  exportación).

## Objetivo

Que desde un proyecto el taller obtenga la lista de compras: cuántas placas de cada tablero, cuántos
rollos o metros de cada tapacanto y cuántos herrajes, en la unidad en que se compran. La lista va
agrupada por proveedor, con el costo estimado de cada línea y de cada proveedor. Que se pueda
imprimir, exportar a CSV y copiar como mensaje para mandar por WhatsApp o mail.

## Alcance

**Incluido**

- Proveedores en el catálogo (nombre, teléfono, mail y notas) y el proveedor de cada tablero,
  tapacanto y herraje, con el código del artículo en ese proveedor.
- Unidades de compra: placa entera para los tableros, rollo opcional para los tapacantos y caja
  opcional para los herrajes.
- El pedido de un proyecto, calculado con el mismo plan de corte, despiece y lista de herrajes que
  ya usa la API.
- Página del pedido con impresión A4, CSV y "Copiar mensaje" por proveedor.

**Fuera de alcance**

- Stock y sobrantes del taller: el pedido no descuenta lo que ya hay en el depósito.
- Pedido de varios proyectos juntos (el plan de corte es por proyecto).
- Guardar los pedidos enviados, su estado (pedido, recibido) o las compras reales.
- Enviar el pedido desde la aplicación (mail o WhatsApp): se copia el mensaje y lo manda el taller.
- Precios distintos por proveedor para el mismo artículo: cada ítem tiene un solo proveedor.

## Decisiones de diseño

1. **El pedido se calcula, no se guarda**, igual que el plan de corte: cada vez que se abre sale del
   estado actual del proyecto y del catálogo. Así no queda desactualizado cuando cambia un mueble.
2. **Las placas salen del plan de corte** (`buildCutLayout` con la sierra y el refilado del
   proyecto): se compran `sheets.length` placas de cada material. Las piezas que no entran en
   ninguna placa (`unplaced`) no se cuentan y la línea lleva el aviso con la cantidad.
3. **Los metros de tapacanto salen del despiece** (`cutListSummary`, que ya suma
   `EDGE_WASTE_PER_EDGE_M` por canto). Si el tapacanto tiene rollo (`rollLengthM`), se compran rollos
   enteros: `ceil(metros / rollo)`. Si no, metros enteros: `ceil(metros)`.
4. **Los herrajes salen de `mergeHardwareLists`**, en su unidad (unidad o par). Si el herraje tiene
   caja (`packQty`, en esa unidad), se compran cajas enteras: `ceil(cantidad / packQty)`.
5. **El precio de una unidad de compra se redondea al centavo antes de multiplicar**, para que el
   importe de la línea sea exactamente la cantidad por el precio que se ve. Se calcula como:
   - placa: largo × ancho × precio por m², igual que el precio por placa del editor de catálogo
     (`boardPriceFromM2`);
   - rollo: `rollLengthM` × precio por metro;
   - metro: el precio por metro;
   - caja: `packQty` × precio;
   - unidad o par: el precio.

   Por eso el importe de una placa puede diferir en centavos del `sheetsCost` del plan de corte.
   Ese costo es informativo y no se toca.
6. **Los importes son los del catálogo**, sin IVA ni recargo: son una estimación de lo que el taller
   paga, no un precio al cliente. Se calculan en `Decimal` en la API.
7. **Cada ítem tiene a lo sumo un proveedor** (`supplierId`, FK con `SetNull`). Borrar un proveedor
   deja sus ítems sin proveedor y no responde 409. Los ítems sin proveedor van en el grupo
   "Sin proveedor", al final.
8. **El mensaje para el proveedor no lleva precios**: dice qué y cuánto se pide, con el código del
   proveedor si lo tiene. Lo arma el motor como texto plano, y el frontend lo copia al portapapeles.
9. **El pedido muestra lo que se compra de más**: cada línea muestra lo que hace falta y lo que se
   compra. En los tapacantos y herrajes, además, lo que sobra (por ejemplo, "sobran 17,4 m").

## Parte A · Proveedores, unidades de compra, motor y API

### Modelo de datos

```prisma
model Supplier {
  id        String   @id @default(uuid())
  name      String
  phone     String?
  email     String?
  notes     String?
  createdAt DateTime @default(now())
  materials    Material[]
  edgeBandings EdgeBanding[]
  hardware     Hardware[]
}
```

En `Material`, `EdgeBanding` y `Hardware`:

```prisma
  supplierId   String?
  supplier     Supplier? @relation(fields: [supplierId], references: [id], onDelete: SetNull)
  /** Código del artículo en el proveedor. */
  supplierCode String?
```

Además, `EdgeBanding.rollLengthM Float?` (metros por rollo; `null` = se compra por metro) y
`Hardware.packQty Int?` (unidades o pares por caja; `null` = suelto). Un solo `migrate` con todo.

### Límites (`@core/catalogLimits`)

Agregar a `CATALOG_LIMITS`:

- `rollLengthM: { min: 1, max: 1000 }`;
- `packQty: { min: 1, max: 1000 }`, entero;
- `supplierCode: { max: 100 }`;
- `supplier: { name: { max: 255 }, phone: { max: 50 }, email: { max: 255 }, notes: { max: 1000 } }`.

El nombre del proveedor es obligatorio y no puede quedar vacío ni con solo espacios. El mail, si
viene, se valida con `IsEmail`.

### API de proveedores

Módulo `supplier` con el patrón de siempre: `POST /suppliers` (201), `GET /suppliers` (ordenado por
nombre, como los otros catálogos), `GET|PATCH /suppliers/:id` y `DELETE /suppliers/:id` (204; sus
ítems quedan sin proveedor). En el PATCH, `null` en `name` responde 400; en `phone`, `email` o
`notes`, lo borra.

`POST` y `PATCH` de `/materials`, `/edge-bandings` y `/hardware` aceptan `supplierId` (UUID o
`null`; 400 si no existe el proveedor) y `supplierCode` (texto o `null`). `/edge-bandings` acepta
también `rollLengthM` y `/hardware` acepta `packQty` (`null` = sin rollo o sin caja; 400 fuera de
límites). `packQty` en una corredera cuenta pares, como su precio. El ajuste masivo de precios y el
historial no cambian.

### Motor (`shared/furniture-core/src/purchaseOrder.ts`)

`BoardMaterialRef`, `EdgeBandingRef` y `HardwareRef` suman `supplierId?: string | null` y
`supplierCode?: string | null`. `EdgeBandingRef` suma `rollLengthM?: number | null` y `HardwareRef`
suma `packQty?: number | null`. El mapper de la API los completa; `selectFurnitureCatalog` los pasa
si los tiene, pero no hace falta en esta parte.

```ts
export type PurchaseBuyUnit = 'sheet' | 'roll' | 'meter' | 'pack' | 'unit' | 'pair';

export type PurchaseOrderLine = {
  kind: 'board' | 'edge' | 'hardware';
  itemId: string;
  name: string;
  supplierCode: string | null;
  /** Lo que hace falta, en la unidad del ítem: placas, metros (sin redondear) o unidades/pares. */
  neededQty: number;
  neededUnit: 'sheet' | 'meter' | 'unit' | 'pair';
  /** Lo que se compra, en `buyUnit`. */
  buyQty: number;
  buyUnit: PurchaseBuyUnit;
  /** Cuánto trae una unidad de compra, en `neededUnit` (placa: 1; rollo: sus metros; caja: packQty). */
  perBuyUnit: number;
  /** Solo tableros: medida de la placa y espesor, en m. */
  sheet?: { lengthM: number; widthM: number; thicknessM: number };
  /** Solo tableros: piezas que no entran en ninguna placa (no se cuentan). */
  unplacedPieces?: number;
};

export type PurchaseOrderGroup = {
  /** `null` = sin proveedor. */
  supplierId: string | null;
  lines: PurchaseOrderLine[];
};

export function buildPurchaseOrder(
  modules: readonly FurnitureModule[],
  catalog: FurnitureCatalog,
  layout: CutLayout,
  supplierOrder?: readonly string[],
): PurchaseOrderGroup[];
```

- Un grupo por proveedor con al menos una línea, en el orden en que aparecen los `supplierId` en
  `supplierOrder` (los ids de los proveedores por nombre, que arma la API), y el grupo `null` al
  final. Un `supplierId` que no está en esa lista va al grupo `null`.
- Dentro de cada grupo: primero los tableros (en el orden del plan de corte), después los tapacantos
  (en el de `cutListSummary`) y al final los herrajes (en el de `mergeHardwareLists`).
- Un tablero sin placas (todas sus piezas en `unplaced`) va igual, con `buyQty` 0 y su aviso.
- Las líneas con `neededQty` 0 no van.
- Comparaciones con `EPS` 1e-9: 50,000000001 m con rollo de 50 m es un rollo.

Texto y CSV para la parte B, en el mismo archivo y sobre el documento con importes en strings que
responde la API (`PurchaseOrderDocument`, abajo):

- `purchaseOrderMessage(doc, groupIndex)` → texto plano con saltos `\n`. Formato:

  ```
  Hola, te paso un pedido de {taller} para {proyecto}:

  - {línea}
  - {línea}

  Gracias.
  ```

  Una línea por artículo, sin precios, con ` · cód. {código}` al final solo si el ítem lo tiene:
  - placas: `3 placas Melamina blanca (2750 × 1830 × 18 mm)` (`1 placa` en singular);
  - rollos: `1 rollo PVC 2 mm blanco (50 m)` / `2 rollos …`;
  - metros: `33 m PVC 2 mm blanco`;
  - cajas: `1 caja Bisagra cazoleta 35 mm (de 10 u.)` / `2 cajas … (de 4 pares)`;
  - sueltos: `6 u. Manija barral 128 mm`, `1 par Corredera 500` / `3 pares Corredera 500`.

  Las medidas en mm enteros; los rollos, con coma decimal si no son enteros.
- `purchaseOrderToCsv(doc)` → con las convenciones de `cutListCsv.ts` (BOM, `;`, CRLF, coma decimal,
  apóstrofo ante `=`, `+`, `-`, `@`, tab o retorno de carro). Columnas: Proveedor, Código,
  Artículo, Necesario, Unidad necesaria, Comprar, Unidad de compra, Precio unitario, Importe. Una
  fila por línea, en el orden del documento.

### API del pedido

`GET /furniture/purchase-order?projectId=` (declarada antes de `:id`), 404 si no existe el
proyecto. Arma el mismo `CutLayout` que `GET /furniture/cut-layout`, llama a `buildPurchaseOrder`
y calcula los importes en `Decimal` en `furniture/domain/purchase-order-amounts.ts`:

```ts
export type PurchaseOrderDocument = {
  projectName: string;
  businessName: string;
  groups: {
    supplier: { id: string; name: string; phone: string | null; email: string | null } | null;
    lines: (PurchaseOrderLine & { unitPrice: string; amount: string })[];
    subtotal: string;
  }[];
  total: string;
  /** Muebles del proyecto; con 0, `groups` va vacío. */
  furnitureCount: number;
};
```

`unitPrice` es el precio de una unidad de compra redondeado al centavo (decisión 5), `amount` =
`buyQty × unitPrice`, el subtotal es la suma de los importes del grupo y el total, la de los
subtotales. Todos como strings con 2 decimales. El tipo va en `@core/purchaseOrder` para que el
frontend use el mismo.

### Criterios de aceptación (A)

Proyecto de referencia, con sierra 4 mm y refilado 10 mm:

- bajo de 0,80 × 0,80 × 0,56 con 2 vanos y los frentes de la plantilla;
- cajonera de 0,50 × 0,72 × 0,56 con 1 vano y los 3 cajones de la plantilla;
- columna de 0,60 × 2,00 × 0,60 con 1 vano y su puerta.

Los tres llevan cuerpo de Melamina blanca 18 mm (placa 2,75 × 1,83 m, ARS 24.000 por m²), trasera
en ranura de Fibrofácil blanco 3 mm (placa 2,60 × 1,83 m, ARS 9.000 por m²) y PVC 2 mm blanco
(`discount`, ARS 1.200 por m, rollo de 50 m). Los herrajes son:

- Bisagra cazoleta 35 mm, ARS 1.800 por unidad, en caja de 10;
- correderas telescópicas 45 de 300 a 550 mm, ARS 9.500 por par;
- Manija barral 128 mm, ARS 2.500 por unidad.

La melamina, el fibrofácil y el PVC son de "Maderera Sur"; la bisagra y las correderas, de
"Herrajes Norte". La manija no tiene proveedor.

- [x] Maderera Sur: Fibrofácil, 1 placa a 42.822,00; Melamina blanca, 3 placas a ARS 120.780,00 =
      362.340,00; PVC 2 mm, 32,644 m necesarios, 1 rollo de 50 m a 60.000,00. Subtotal 465.162,00.
- [x] Herrajes Norte: Bisagra, 8 necesarias, 1 caja de 10 a 18.000,00; Corredera 500, 3 pares a
      9.500,00 = 28.500,00. Subtotal 46.500,00.
- [x] Sin proveedor (al final): Manija, 6 u. a 2.500,00 = 15.000,00. Total del pedido 526.662,00.
- [x] Sin rollo, el PVC son 33 m a 1.200,00 = 39.600,00; sin caja, la bisagra son 8 u. a
      1.800,00 = 14.400,00.
- [x] Una pieza más grande que la placa no se cuenta y su línea lleva `unplacedPieces` 1; si todas
      las piezas de un tablero son así, la línea va con 0 placas.
- [x] Borrar un proveedor deja sus ítems con `supplierId` `null` (204) y el pedido los pasa a
      "Sin proveedor".
- [x] `POST /materials` con un `supplierId` inexistente responde 400; `packQty` 0 o 2,5 responde
      400; `rollLengthM` 0,5 responde 400.
- [x] Un proyecto sin muebles responde `groups: []`, `total` "0.00" y `furnitureCount` 0.
- [x] Con la melamina con código `MB18`, el taller "Carpintería Ejemplo" y el proyecto "Cocina",
      `purchaseOrderMessage` del grupo de Maderera Sur da exactamente:

      ```
      Hola, te paso un pedido de Carpintería Ejemplo para Cocina:

      - 1 placa Fibrofácil blanco 3 mm (2600 × 1830 × 3 mm)
      - 3 placas Melamina blanca (2750 × 1830 × 18 mm) · cód. MB18
      - 1 rollo PVC 2 mm blanco (50 m)

      Gracias.
      ```
- [x] El CSV pasa las mismas pruebas de inyección de fórmulas que `cutListToCsv`.

### Notas de la implementación (A)

- Los tableros de cada proveedor van en el orden del plan de corte (por nombre), así que la lista de
  referencia y el mensaje exacto quedaron como Fibrofácil, Melamina, PVC. Ningún número cambió.
- Los grupos van por nombre de proveedor: en el proyecto de referencia, "Herrajes Norte" sale antes
  que "Maderera Sur" y "Sin proveedor" al final. Los criterios no fijan el orden entre los dos
  proveedores.
- `purchaseOrderMessage` omite las líneas con `buyQty` 0 (un tablero sin placas porque ninguna de
  sus piezas entra), algo que la spec no definía. En el documento y en el CSV la línea sigue, con su
  `unplacedPieces`. Si al proveedor no queda nada para comprarle, devuelve `''`: la parte B no
  tiene que ofrecer "Copiar mensaje" en ese caso.
- El trabajo está en la rama `feat/010-pedido`.

## Parte B · Pantalla, impresión y exportación

### Catálogo

- Pestaña nueva "Proveedores" en `CatalogPage` (`CatalogSuppliersTable`, con `CatalogCell` y
  "Nuevo" como las otras). Borrar pide confirmación y avisa cuántos ítems quedan sin proveedor.
- En las tres tablas, columnas "Proveedor" (lista con "Sin proveedor") y "Cód. proveedor". En
  Tapacantos, "Rollo (m)"; en Herrajes, "Caja" (unidades o pares, según el herraje). Vacío = `null`.
- Validación en `lib/catalogEditor.ts` con los límites nuevos.
- Acciones del store para proveedores (`loadSuppliers`, `create|update|deleteSupplier`); `loadCatalog`
  también los trae.

### Página del pedido

- Ruta `/project/:projectId/pedido` (`ProjectPurchaseOrderPage`), con el botón "Pedido" en el
  encabezado de `ProjectWorkspacePage` y en `ProjectCutLayoutPage`. Espera los guardados pendientes
  (`flushFurnitureSaves`) y pide `GET /furniture/purchase-order?projectId=`. Estado local de la
  página, como el plan de corte.
- Una tarjeta por proveedor: nombre, teléfono y mail (el mail como enlace `mailto:`), y una tabla
  con Código, Artículo, Necesario, Comprar, Sobra, Precio unit. e Importe, y el subtotal. Al pie, el
  total del pedido. Los importes con `formatArs`; las medidas en mm, como en el despiece.
- Los avisos de piezas que no entran van en la línea del tablero, con enlace al plan de corte.
- "Copiar mensaje" en cada tarjeta: copia `purchaseOrderMessage` con `navigator.clipboard.writeText`
  y muestra "Copiado" unos segundos; si el navegador no deja, muestra el texto en un cuadro para
  copiarlo a mano.
- "Exportar CSV": `purchaseOrderToCsv`, descargado con `lib/fileDownload.ts` como
  `<proyecto>-pedido.csv`.
- "Imprimir": A4 vertical con la página con nombre `@page purchaseorder`, un proveedor por hoja
  (`break-before: page` entre tarjetas), filas sin partir y el encabezado de la tabla repetido.
  Los botones no se imprimen.
- Sin muebles, la página dice que el proyecto no tiene muebles y no muestra botones.

### Criterios de aceptación (B)

- [x] Con el proyecto de referencia, la página muestra las tres tarjetas en el orden de la parte A,
      con los mismos importes y "sobran 17,4 m" en el PVC y "sobran 2 u." en la bisagra.
- [x] "Copiar mensaje" copia el texto de la parte A; el CSV abre en Excel con las columnas y los
      decimales con coma.
- [x] Al imprimir sale una hoja por proveedor, sin filas partidas.
- [x] Cambiar el proveedor de un ítem en el catálogo y volver a abrir el pedido lo mueve de grupo.
- [x] El nombre del proyecto, del proveedor o de un artículo con `<`, `&` o comillas sale como
      texto en la página, el mensaje y el CSV.

### Notas de la implementación (B)

- La rama es `feat/spec_010_parte_b_proveedores_en_el_catalogo_y_pagi`, desde `develop` (la parte
  A ya estaba mergeada), y no `feat/010-pedido` como sugería la spec para las dos partes.
- Los textos de cada línea (`purchaseOrderLineTexts`: artículo, Necesario, Comprar y Sobra) y el
  nombre del CSV (`purchaseOrderFileName`) quedaron en `@core/purchaseOrder`, para probarlos con
  Jest. Los metros de Necesario y Sobra van con 1 decimal; sin sobrante, y siempre en los tableros,
  la celda Sobra va vacía.
- Sin muebles quedan el aviso y el enlace "Volver al editor" (es navegación): no hay "Copiar
  mensaje", "Exportar CSV" ni "Imprimir".

Probado en una base temporal (`carpenter_pedido010`, borrada al terminar) con el proyecto de
referencia cargado por la API, en Chrome headless:

- Tarjetas en orden: Herrajes Norte (46.500,00: bisagra, 8 u., 1 caja de 10 a 18.000,00, "sobran
  2 u."; corredera 500, 3 pares, 28.500,00), Maderera Sur (465.162,00: fibrofácil, 1 placa,
  42.822,00; melamina, 3 placas a 120.780,00 = 362.340,00; PVC, 32,6 m, 1 rollo de 50 m,
  60.000,00, "sobran 17,4 m"; con teléfono y enlace `mailto:`) y Sin proveedor (15.000,00: manija,
  6 u.). Total 526.662,00.
- "Copiar mensaje" en Maderera Sur dejó en el portapapeles el texto exacto de los criterios (A),
  mostró "Copiado" y lo quitó unos segundos después. Con `writeText` forzado a fallar apareció el
  cuadro con el mismo texto. El portapapeles fue el de Chrome headless: no se pegó a mano en
  WhatsApp ni en el mail.
- "Exportar CSV" descargó `cocina-pedido.csv` con BOM, `;`, CRLF, las nueve columnas y coma decimal
  (`32,644`, `60000,00`). No se abrió en Excel (no está instalado en la máquina de la prueba).
- PDF: 3 hojas A4 verticales, un proveedor por hoja, sin botones y con el total en la última.
  Agrandando las filas a propósito, ninguna se partió y el encabezado de la tabla se repitió en la
  hoja siguiente.
- Con la placa de fibrofácil achicada, su línea mostró "1 pieza no entra en la placa y no se
  cuenta." con el enlace al plan de corte.
- Un proyecto, un proveedor y una manija con `<`, `&` y comillas salieron como texto en la página,
  el mensaje y el CSV.
- Pasar la manija a Herrajes Norte desde el catálogo la movió de grupo al reabrir el pedido
  (subtotal 61.500,00, total sin cambios) y el grupo "Sin proveedor" desapareció.

## Tests

- `purchaseOrder.spec.ts`: el caso de referencia (cantidades, unidades, orden de grupos y líneas),
  redondeo de rollos y cajas con `EPS`, piezas sin placa, proveedor desconocido al grupo `null`,
  mensaje exacto y CSV con inyección de fórmulas.
- `purchase-order-amounts.spec.ts`: importes del caso de referencia en `Decimal`, precio por placa
  redondeado antes de multiplicar y totales.
- DTO de `Supplier` y de los campos nuevos de los catálogos (límites, `null`, entero).
- Servicio de proveedores: 404, borrado con `SetNull` (con el repositorio en memoria o un mock).
