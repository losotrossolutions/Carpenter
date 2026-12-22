# 005 · Presupuesto para el cliente

- **Estado:** Implementada (partes A y B)
- **Prioridad:** 5 (Carpenter calcula el costo, pero no el precio de venta ni el documento que se
  le manda al cliente)
- **Implementación sugerida:** dos PRs desde la misma rama de feature (`feat/005-presupuesto`):
  parte A (cálculo, datos y API) y parte B (pantallas y documento imprimible).

## Objetivo

Pasar del costo de materiales al precio que paga el cliente: sumar la mano de obra, la ganancia,
los extras (flete, colocación), el descuento y el IVA. Con eso se arma un presupuesto con los datos
y el logo del taller y del cliente, que se imprime o se guarda en PDF. El presupuesto se emite con
número y queda congelado: si después cambian los precios, el que ya se mandó no cambia.

Hoy `Quote` guarda solo `totalPrice`, el costo de materiales del proyecto (tableros, cantos y
herrajes), y no hay datos del taller ni del cliente.

## Alcance

**Incluido**

- Datos del taller (nombre, CUIT, contacto, dirección, logo) y valores por defecto del presupuesto.
- Datos del cliente en el proyecto.
- Mano de obra estimada por mueble a partir del despiece, con tarifa por hora y un override por
  mueble.
- Ganancia (recargo sobre el costo), extras manuales, descuento e IVA por proyecto, con los valores
  del taller por defecto.
- Vista previa en vivo, con el detalle interno (costo, ganancia) que no va al cliente.
- Emisión con número correlativo y documento congelado; anulación.
- Documento A4 imprimible con una línea por mueble y los extras.

**Fuera de alcance**

- Facturación electrónica (AFIP/ARCA) y comprobantes fiscales.
- Mandar el presupuesto por mail o WhatsApp desde la app (se imprime o se guarda en PDF).
- Cuentas de usuario y varios talleres (la app sigue siendo de un solo taller).
- Seguimiento de aceptación, señas y cobros.
- Imágenes 3D del mueble dentro del documento (candidata a una mejora posterior).

## Decisiones de diseño

1. **La ganancia es un recargo sobre el costo**: `precio = costo × (1 + marginPct)`. Es como
   presupuestan los carpinteros ("le cargo un 40 %"). El panel interno muestra además el margen
   sobre el precio, para que no se confundan.
2. **El costo de cada mueble es materiales + mano de obra.** Los materiales salen de
   `calculateFurnitureCost`, igual que hoy. La mano de obra sale de una estimación por piezas,
   metros de canto y herrajes, porque es lo que el carpintero puede ajustar sin cronometrar. Si la
   estimación no le sirve, pone los minutos a mano en el mueble.
3. **El documento redondea por línea.** Cada línea del cliente se redondea al centavo y el
   subtotal es la suma de las líneas redondeadas, porque el cliente suma lo que lee. Esto es
   distinto de la regla del costo (redondear una sola vez al final), que sigue igual para `Quote`.
4. **Los valores del proyecto pisan a los del taller**: en el proyecto, un campo ausente o `null`
   usa el del taller; un `0` es un 0 (sin descuento, sin IVA para un monotributista).
5. **Emitir congela una copia completa** del documento (taller, cliente, líneas, totales,
   condiciones) en `IssuedQuote.document`. Imprimir un emitido usa solo esa copia.
6. **Mismo cálculo en los dos lados**: el motor tiene la versión en `number` para la vista previa;
   el backend, la misma en `Prisma.Decimal`, y los totales coinciden al centavo.

## Parte A · Cálculo, datos y API

### Modelo de datos

```prisma
/// Datos del taller y valores por defecto del presupuesto. Una sola fila, id "default".
model BusinessProfile {
  id                  String  @id @default("default")
  name                String  @default("Mi taller")
  taxId               String?          /// CUIT
  phone               String?
  email               String?
  address             String?
  /// Logo como data URL (image/png o image/jpeg), hasta 300 KB.
  logoDataUrl         String?
  laborRatePerHour    Decimal @default(0) @db.Decimal(12, 2)
  minutesPerPiece     Float   @default(6)
  minutesPerEdgeMeter Float   @default(1.5)
  minutesPerHardware  Float   @default(5)
  marginPct           Decimal @default(0.35) @db.Decimal(6, 4)
  vatRate             Decimal @default(0.21) @db.Decimal(6, 4)
  validityDays        Int     @default(15)
  paymentTerms        String?
  deliveryTerms       String?
}

model Project {
  // …
  clientName    String?
  clientPhone   String?
  clientEmail   String?
  clientAddress String?
  /// Ajustes del presupuesto del proyecto (ver QuoteSettings). {} = todo del taller.
  quoteSettings Json   @default("{}")
  issuedQuotes  IssuedQuote[]
}

model Furniture {
  // …
  /// Minutos de mano de obra puestos a mano; null = estimados.
  laborMinutesOverride Float?
}

model IssuedQuote {
  id         String    @id @default(uuid())
  number     Int       @unique @default(autoincrement())
  projectId  String
  project    Project   @relation(fields: [projectId], references: [id], onDelete: Cascade)
  issuedAt   DateTime  @default(now())
  validUntil DateTime
  total      Decimal   @db.Decimal(12, 2)
  /// ClientQuoteDocument congelado al emitir.
  document   Json
  voidedAt   DateTime?
}
```

En el motor (`shared/furniture-core/src/clientQuote.ts`):

```ts
export type QuoteExtra = { id: string; description: string; amount: number };

/** Ajustes del proyecto: ausente o null = el valor del taller. */
export type QuoteSettings = {
  marginPct?: number | null;
  discountPct?: number | null;
  vatRate?: number | null;
  laborRatePerHour?: number | null;
  validityDays?: number | null;
  paymentTerms?: string | null;
  deliveryTerms?: string | null;
  notes?: string | null;
  extras?: QuoteExtra[];
};

export const QUOTE_LIMITS = {
  marginPct: { min: 0, max: 5 },
  discountPct: { min: 0, max: 1 },
  vatRate: { min: 0, max: 0.3 },
  laborRatePerHour: { min: 0, max: 10_000_000 },
  validityDays: { min: 1, max: 365 },
  minutesPerUnit: { min: 0, max: 600 },  // minutesPerPiece, …EdgeMeter, …Hardware
  laborMinutesOverride: { min: 0, max: 100_000 },
  extraAmount: { min: 0, max: 100_000_000 },
  extras: { max: 30 },
};
```

Los límites se usan en la normalización, los DTOs y la UI, como `CONSTRUCTION_LIMITS`.

### Mano de obra

`estimateLaborMinutes(mod, catalog, rates)` devuelve `{ pieces, edgeMeters, hardwareUnits, minutes }`:

- `pieces` = piezas de `buildCutList` (sin `compartmentHit`).
- `edgeMeters` = suma de `edgeBandingMeters` de esas piezas.
- `hardwareUnits` = suma de `qty` de `hardwareList` (un par de correderas cuenta 1).
- `minutes = pieces × minutesPerPiece + edgeMeters × minutesPerEdgeMeter + hardwareUnits ×
  minutesPerHardware`, sin redondear.

Los minutos del mueble son `laborMinutesOverride` si no es null, o la estimación. El costo de mano
de obra es `minutos / 60 × laborRatePerHour`.

### Cálculo del documento

`computeClientQuote(input)` recibe los muebles (`id`, nombre, detalle, costo de materiales sin
redondear, minutos) y los ajustes ya resueltos, y devuelve:

```ts
export type ClientQuoteTotals = {
  lines: { furnitureId: string; description: string; detail: string; amount: number }[];
  extras: QuoteExtra[];
  subtotal: number;   // suma de líneas redondeadas + extras
  discount: number;   // redondeo(subtotal × discountPct)
  net: number;        // subtotal − discount
  vat: number;        // redondeo(net × vatRate)
  total: number;      // net + vat
  internal: {
    materialsCost: number;  // suma sin redondear, se redondea al mostrar
    laborCost: number;
    laborMinutes: number;
    profit: number;         // suma de líneas − (materiales + mano de obra)
    marginOnPricePct: number; // profit / suma de líneas × 100, 0 si no hay líneas
  };
};
```

- Cada línea: `amount = redondeo((materiales + manoDeObra) × (1 + marginPct))`, redondeo al
  centavo con mitad hacia arriba, igual que `roundMoney`.
- Los extras no llevan recargo y entran al subtotal tal cual (se validan con 2 decimales).
- `description` es el nombre del mueble (`furnitureDisplayNames`); `detail`, las medidas en cm y los
  frentes, p. ej. "60 × 80 × 50 cm · Melamina blanca · 2 puertas".

El backend tiene la misma función en `Decimal` (`quote/domain/client-quote.ts`) y el
`ClientQuoteDocument` lleva los importes como strings con dos decimales.

### Documento

```ts
export type ClientQuoteDocument = {
  number: number | null;        // null en la vista previa
  issuedAt: string | null;      // ISO
  validUntil: string;           // fecha de emisión (o de hoy) + validityDays
  business: { name; taxId; phone; email; address; logoDataUrl };
  client: { name; phone; email; address };
  projectName: string;
  lines: …; extras: …;
  subtotal; discountPct; discount; net; vatRate; vat; total;
  conditions: { paymentTerms; deliveryTerms; notes };
};
```

### API

- `GET /business-profile` (si no existe la fila, la crea con los valores por defecto) y
  `PATCH /business-profile`. Es un recurso único: no sigue el CRUD de cinco rutas. El logo se valida
  en el DTO (data URL `image/png` o `image/jpeg`, ≤ 300 KB decodificado), si no, 400.
- `PATCH /projects/:id` acepta los datos del cliente y `quoteSettings` (DTO anidado con los
  límites; `extras` con `id` UUID, `description` de 1 a 120 caracteres y `amount`).
- `PATCH /furniture/:id` acepta `laborMinutesOverride` (número o `null`).
- `GET /projects/:id/client-quote` → `{ document, internal, labor }` de la vista previa, donde
  `labor` trae por mueble la estimación (`pieces`, `edgeMeters`, `hardwareUnits`, `minutes`) y el
  override. 404 si el proyecto no existe.
- `POST /projects/:id/client-quote/issue` → 201 con el `IssuedQuote`. 400 si el proyecto no tiene
  muebles ni extras. Recalcula todo en el momento; no confía en la vista previa del cliente.
- `GET /issued-quotes?projectId=` (ordenado por `number` descendente), `GET /issued-quotes/:id`,
  `POST /issued-quotes/:id/void` (pone `voidedAt`; 409 si ya estaba anulado). No hay `DELETE`: un
  presupuesto emitido no se borra.
- `POST /quotes/project/:projectId/calculate` no cambia: sigue siendo el costo de materiales.

Módulos nuevos `business-profile` y `client-quote` (con `IssuedQuoteRepository`), con el patrón por
capas de CLAUDE.md.

### Criterios de aceptación (A)

- [x] Un mueble con 100.000 de materiales y 120 min a 10.000 ARS/h, recargo 40 %, un extra de
      15.000 ("Colocación"), descuento 5 % e IVA 21 %: línea 168.000,00, subtotal 183.000,00,
      descuento 9.150,00, neto 173.850,00, IVA 36.508,50 y total 210.358,50.
- [x] El mueble bajo de referencia (0,60 × 0,80 × 0,50, 2 vanos con una puerta cada uno, trasera
      clavada, PVC 2 mm en `L1` por defecto y los herrajes por defecto) estima 8 piezas, 8,258 m
      de canto y 6 herrajes (4 bisagras y 2 manijas): 90,387 min con 6 / 1,5 / 5. A 12.000 ARS/h
      son 18.077,40 de mano de obra.
- [x] Con `laborMinutesOverride` 120 el mismo mueble usa 120 min (24.000,00 a 12.000 ARS/h), y con
      `null` vuelve a la estimación.
- [x] Tres muebles con 1.000,01 de materiales cada uno, sin mano de obra y con 35 % de recargo:
      tres líneas de 1.350,01 y subtotal 4.050,03 (no 4.050,04).
- [x] Sin `marginPct` en el proyecto se usa el 35 % del taller; con `vatRate: 0` en el proyecto no
      hay IVA y el total es el neto.
- [x] La vista previa del frontend (motor en `number`) y `GET /projects/:id/client-quote` dan el
      mismo total al centavo en el proyecto de referencia (mueble bajo y cajonera).
- [x] Dos emisiones seguidas dan números consecutivos. Si después se cambia el precio de la
      melamina, el emitido conserva su total y su documento, y la vista previa cambia.
- [x] Emitir un proyecto sin muebles ni extras responde 400; anular dos veces, 409.
- [x] `quoteSettings` con `marginPct: -0.1`, `discountPct: 1.5` o un extra con `amount` negativo
      responde 400; un logo `image/gif` o de más de 300 KB, también.

### Notas de la implementación (A)

- **Dónde quedó**: motor en `shared/furniture-core/src/clientQuote.ts`; versión en `Decimal` en
  `src/modules/quote/domain/client-quote.ts` (`computeClientQuoteDecimal`, `laborMinutesDecimal`,
  `buildClientQuoteDocument`); módulos `business-profile` y `client-quote` (este con dos
  controladores: `projects/:id/client-quote` e `issued-quotes`). Migración
  `20261222200000_client_quote`.
- **Costo por mueble en el backend**: `computeFurniturePricing` devuelve además `byFurniture`, el
  costo de materiales sin redondear por mueble. `total` y `lines` no cambian, así que
  `POST /quotes/project/:projectId/calculate` responde lo mismo que antes.
- **Minutos en `Decimal`**: el backend no pasa a `Decimal` los minutos del motor (que son `number`):
  los recalcula con `laborMinutesDecimal` a partir de piezas, metros de canto (ya a 0,1 mm) y
  herrajes, para no arrastrar ruido de coma flotante a un medio centavo.
- **Importes del documento**: en el backend (`IssuedQuote.document` y la vista previa de la API)
  los importes van como strings con dos decimales y las tasas (`discountPct`, `vatRate`) como
  `number`. En el motor, `buildClientQuoteDocument` los deja en `number`. La parte B tiene que
  pasar la vista previa del frontend a strings con `toFixed(2)` (o hacer que
  `ClientQuoteDocumentView` acepte las dos formas) antes de mostrarla con el mismo componente.
- **Vencimiento**: `validUntil` es la fecha base + `validityDays` días de calendario en UTC.
- **Número correlativo**: es global del taller (secuencia de `IssuedQuote.number`), no por
  proyecto. `issue` crea la fila y escribe el número en `document.number` en la misma transacción.
- **Lista de emitidos**: `GET /issued-quotes?projectId=` no trae `document` (llevaría el logo una
  vez por emitido); el documento se lee con `GET /issued-quotes/:id`. Responde 404 si el proyecto
  no existe, como el resto de las rutas por proyecto.
- **Tope del total**: si el total de una emisión no entra en `Decimal(12,2)` (con tarifa y minutos
  en el máximo de `QUOTE_LIMITS` puede pasar), `issue` responde 400 en vez de 500.
- **Logo y body**: `QUOTE_LIMITS` no traía límite del logo; se agregó `logoBytes` (300 KB) para
  que la parte B valide con el mismo número, y el DTO lo comprueba con un decorador propio (data
  URL base64 `image/png` o `image/jpeg`, ≤ 300 KB decodificado). Express acepta por
  defecto 100 KB de body y un logo de 300 KB ocupa ~400 KB en base64, así que `src/main.ts` crea la
  app con `bodyParser: false` y registra JSON y urlencoded con `limit: '1mb'`.
- **Textos**: `QUOTE_LIMITS` suma `extraDescription` (1 a 120) y `conditionsText` (2.000
  caracteres para forma de pago, plazo de entrega y notas, en el taller y en el proyecto). Los mails
  del cliente y del taller se validan solo como texto (≤ 255): el formulario de la parte B guarda
  mientras se tipea y un mail a medio escribir no debe responder 400.
- **Pruebas**: los criterios de emisión y anulación (números consecutivos, copia congelada tras
  cambiar la melamina, 400 y 409) se prueban en `client-quote.service.spec.ts` con el repositorio
  simulado, no contra PostgreSQL. La paridad motor/`Decimal` (mueble bajo y cajonera, con precios
  con centavos) está en `quote/domain/client-quote.spec.ts`.

## Parte B · Pantallas y documento

- **Taller** (`/taller`, `BusinessProfilePage`, enlace en el encabezado): datos del taller, logo
  (subir, ver y quitar; el frontend lo valida antes de mandarlo) y valores por defecto (tarifa,
  minutos por pieza, por metro de canto y por herraje, recargo, IVA, validez, forma de pago y plazo
  de entrega).
- **Presupuesto del proyecto** (`/project/:projectId/presupuesto`, botón "Presupuesto" en el
  encabezado de `ProjectWorkspacePage`): espera los guardados pendientes como el despiece.
  - Izquierda, el formulario: cliente; recargo, descuento e IVA (0 %, 10,5 %, 21 %, 27 %) con la
    indicación "del taller" cuando no se pisó; tarifa; tabla de muebles con los minutos estimados
    (y su desglose al pasar el mouse) y un campo para pisarlos; extras (agregar, editar y quitar);
    condiciones y notas. Guarda con debounce, como la edición del mueble.
  - Derecha, el documento (`ClientQuoteDocumentView`, el mismo componente que se imprime) con la
    vista previa calculada en el frontend.
  - Debajo y fuera de la impresión, el panel interno: materiales, mano de obra, ganancia y margen
    sobre el precio, y un aviso si la tarifa es 0.
  - "Emitir presupuesto" pide confirmación, emite y abre el emitido. Al lado, la lista de emitidos
    del proyecto (número, fecha, total, anulado).
- **Presupuesto emitido** (`/presupuestos/:issuedQuoteId`): muestra solo el documento congelado,
  con "Imprimir / Guardar PDF" y "Anular". Un anulado se ve con la marca "ANULADO".
- **Documento**: logo y datos del taller arriba a la izquierda; número, fecha y validez a la
  derecha; datos del cliente; tabla de muebles (descripción, detalle, importe), extras, subtotal,
  descuento si hay, IVA si hay (sin IVA, la leyenda "Precios finales"), total en grande;
  condiciones y notas. Importes con `formatArs`. A4 vertical con `@page` con nombre, como el plan
  de corte.

### Criterios de aceptación (B)

- [x] Cambiar el recargo, el descuento o un extra actualiza el documento al instante, y el total
      coincide con el de `GET /projects/:id/client-quote` cuando termina de guardar.
- [x] Pisar los minutos de un mueble cambia su línea, y borrar el campo vuelve a la estimación.
- [ ] El emitido se imprime en una hoja A4 con el logo, y no cambia si después se edita el
      proyecto. *(Que no cambia está probado; falta imprimirlo una vez a mano: ver las notas B.)*
- [x] Un presupuesto anulado muestra la marca y no se puede volver a anular.
- [x] Con la tarifa en 0 se ve el aviso en el panel interno.

### Notas de la implementación (B)

- La vista previa sale de `buildClientQuotePreview` (motor), que devuelve la misma forma que
  `GET /projects/:id/client-quote` (`{ document, internal, labor }`, importes como strings con
  dos decimales); `ClientQuoteDocumentStrings` vive en el motor y el backend lo importa.
- `laborMinutesOverride` no entra en `FurnitureModule`: el store guarda `furnitureLaborOverrides`
  y lo manda en el PATCH del mueble por la misma `furnitureSaveQueue`.
- Los datos del cliente y `quoteSettings` (objeto entero) y el perfil del taller se guardan con
  `lib/debouncedSave.ts` (600 ms). Emitir y abrir la página esperan a esos guardadores y a la cola
  de muebles (`flushQuoteSaves`).
- Un extra con descripción vacía o importe no válido se marca incompleto y queda fuera del
  guardado y de la vista previa, así la API no responde 400.
- La lista de emitidos, la emisión y el emitido usan estado local de la página.
- El IVA del proyecto es un selector: «Del taller (N %)» (guarda `null`), 0 %, 10,5 %, 21 % y
  27 %; un valor pisado que no está en la lista (datos viejos) se agrega como opción para no
  perderlo. Recargo, descuento y tarifa son campos numéricos con «Valor del taller» / «Volver al
  del taller».
- Emitir no se habilita si un guardado falló, y si después del último reintento quedan cambios sin
  guardar no emite: el emitido tiene que ser el documento que se ve.
- **Cómo se probó**: el frontend no tiene tests; la paridad vista previa/API está en
  `clientQuote.spec.ts` y `client-quote.service.spec.ts`. Las pantallas se recorrieron en Chrome
  con la API y Vite levantados (proyecto de prueba con un mueble bajo y una cajonera, sin herrajes
  ni cantos en el catálogo local): guardado del taller al recargar; logo png aceptado y quitado,
  gif y jpg de 400 KB rechazados sin pedido a la API; recargo 40 %, descuento 5 % y extra de
  15.000 con el total igual al de `GET /projects/:id/client-quote` (48.141,44) al terminar de
  guardar; override de 120 min y vuelta a la estimación; aviso con tarifa 0; IVA 10,5 % y vuelta
  al del taller; emisión del N° 1, copia congelada después de subir el recargo, lista de emitidos
  y anulación con la marca ANULADO y el botón deshabilitado. Las confirmaciones se aceptaron desde
  JavaScript. **No se imprimió**: el diálogo de impresión no se puede manejar desde la prueba; se
  comprobó solo que el CSS tiene `@page clientquote` (A4 vertical) y que el formulario y el panel
  interno llevan `print:hidden`. Falta imprimir un emitido una vez a mano para cerrar ese criterio.

## Tests

- Motor: `estimateLaborMinutes` en el mueble bajo y la cajonera, override, `computeClientQuote`
  con los criterios de arriba (redondeo por línea, extras, descuento, IVA 0) y la resolución de
  ajustes contra los del taller.
- Backend: la versión en `Decimal` con los mismos casos y su paridad con el motor; DTOs de
  `BusinessProfile` (logo), `quoteSettings` y `laborMinutesOverride`; emisión (número, copia
  congelada, 400 sin contenido) y anulación (409).

## Orden de implementación

1. **Parte A:** migración → `clientQuote.ts` en el motor con sus tests → `business-profile` → datos
   del cliente, `quoteSettings` y `laborMinutesOverride` en los DTOs → `client-quote` (vista previa,
   emisión, anulación) con la versión en `Decimal`.
2. **Parte B:** página del taller → página del presupuesto con la vista previa → emisión y lista →
   página del emitido e impresión.
