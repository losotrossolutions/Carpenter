# 012 · Órdenes de producción

- **Estado:** Parte A implementada; falta la parte B
- **Prioridad:** 12 (después de emitir el presupuesto, la aplicación no sabe si el cliente lo aceptó,
  cuánto pagó, en qué etapa está el trabajo ni cuándo hay que entregarlo)
- **Implementación sugerida:** dos PRs desde la misma rama de feature (`feat/012-produccion`):
  parte A (datos, dominio y API) y parte B (pantallas).

## Objetivo

Que un presupuesto emitido y aceptado por el cliente se convierta en una **orden de producción**.
La orden tiene:

- número propio y fecha de entrega comprometida;
- seña y pagos, con el saldo que falta cobrar;
- etapa del trabajo: confirmada, en corte, en armado, lista y entregada.

El taller ve todas sus órdenes en un tablero por etapa, con las atrasadas y las que vencen pronto
destacadas. Desde cada orden llega al plan de corte, el pedido, las etiquetas y el CNC del
proyecto.

## Alcance

**Incluido**

- Crear la orden desde un presupuesto emitido no anulado, con fecha de entrega y seña opcional.
- Etapas con historial (cuándo y con qué nota; todavía no hay usuarios), avanzar, retroceder,
  cancelar y deshacer el último cambio.
- Pagos (seña y siguientes) con medio de pago y saldo.
- Tablero `/produccion` por etapa y detalle `/produccion/:id`, con hoja de orden imprimible para el
  taller (sin precios).

**Fuera de alcance**

- Usuarios, responsables por etapa y permisos (spec aparte).
- Recibos o facturas de los pagos.
- Avisos por mail o WhatsApp al cliente.
- Calendario de capacidad del taller (horas disponibles por semana).
- Cambiar los muebles de la orden: la orden sigue al presupuesto emitido. Si el cliente pide
  cambios, se emite otro presupuesto y se crea otra orden (la anterior se cancela).
- Descontar el stock automáticamente al pasar a "En corte": se avisa y se hace con el botón de la
  spec 011.

## Decisiones de diseño

1. **Una orden sale de un presupuesto emitido** (`IssuedQuote`) y toma su total y su documento
   congelado. Así lo que se cobra es exactamente lo que el cliente aceptó. Un presupuesto anulado
   no puede generar orden, y un presupuesto con orden activa no se puede anular (409).
2. **Un proyecto tiene a lo sumo una orden activa** (no cancelada). Para rehacerla, se cancela y se
   crea otra.
3. **Etapas fijas**: `confirmed` (Confirmada), `cutting` (En corte), `assembly` (En armado),
   `ready` (Lista para entregar), `delivered` (Entregada) y `cancelled` (Cancelada). Desde una etapa
   activa se puede ir a la siguiente, a la anterior o a `cancelled`, y saltar etapas hacia
   adelante (un trabajo chico puede pasar de Confirmada a Lista). `delivered` y `cancelled` son
   finales. Las reglas son puras (`@core/production`), así la API y la UI habilitan lo mismo.
4. **Cada cambio de etapa es un evento** (`ProductionOrderEvent`: etapa, fecha y nota). La etapa
   actual es la del último evento y queda guardada también en la orden para filtrar. **Deshacer el
   último cambio** borra el último evento y vuelve a la etapa anterior, también desde `delivered` o
   `cancelled`: así se corrige un error sin reglas especiales. El evento de creación no se puede
   deshacer.
5. **Los pagos son filas** (`ProductionPayment`: importe, fecha, medio y nota). La seña es el primer
   pago, sin campo aparte. El saldo es total − pagos, en `Decimal`. Un pago que deja el saldo
   negativo responde 400. Un pago se puede borrar (para corregir errores), pero no editar.
6. **La fecha de entrega es una fecha sin hora** (`@db.Date`, `YYYY-MM-DD`), editable. Una orden
   está **atrasada** si su fecha es anterior a hoy y no está entregada ni cancelada, y **vence
   pronto** si faltan 0 a 3 días. "Hoy" es la fecha local del navegador: la API devuelve la fecha y
   el cálculo lo hace `dueState(dueDate, status, today)` del motor.
7. **La hoja de orden para el taller no lleva precios**: número, cliente, fecha de entrega, muebles
   con sus medidas y la nota de la orden. El precio lo ve el dueño en el detalle.
8. **La orden no congela el plan de corte**: el plan, el pedido y las etiquetas siguen saliendo del
   proyecto, como hoy. Si un mueble cambia después de crear la orden, el detalle lo avisa (la
   huella de los muebles al crearla no coincide con la actual).

## Parte A · Datos, dominio y API

### Modelo de datos

```prisma
model ProductionOrder {
  id            String    @id @default(uuid())
  number        Int       @unique @default(autoincrement())
  projectId     String
  project       Project   @relation(fields: [projectId], references: [id], onDelete: Cascade)
  issuedQuoteId String
  issuedQuote   IssuedQuote @relation(fields: [issuedQuoteId], references: [id], onDelete: Restrict)
  createdAt     DateTime  @default(now())
  /** Etapa actual (la del último evento). */
  status        String
  dueDate       DateTime  @db.Date
  /** Total del presupuesto emitido, copiado al crear. */
  total         Decimal   @db.Decimal(12, 2)
  note          String?
  /** Huella de los muebles del proyecto al crear la orden (decisión 8). */
  furnitureKey  String
  events        ProductionOrderEvent[]
  payments      ProductionPayment[]

  @@index([projectId])
  @@index([status, dueDate])
}

model ProductionOrderEvent {
  id        String          @id @default(uuid())
  orderId   String
  order     ProductionOrder @relation(fields: [orderId], references: [id], onDelete: Cascade)
  status    String
  at        DateTime        @default(now())
  note      String?
}

model ProductionPayment {
  id        String          @id @default(uuid())
  orderId   String
  order     ProductionOrder @relation(fields: [orderId], references: [id], onDelete: Cascade)
  amount    Decimal         @db.Decimal(12, 2)
  paidAt    DateTime        @db.Date
  /** cash | transfer | card | other */
  method    String
  note      String?
  createdAt DateTime        @default(now())
}
```

Una sola migración.

### Dominio (`shared/furniture-core/src/production.ts`)

```ts
export const PRODUCTION_STATUSES = [
  'confirmed', 'cutting', 'assembly', 'ready', 'delivered', 'cancelled',
] as const;
export type ProductionStatus = (typeof PRODUCTION_STATUSES)[number];
export const PRODUCTION_STATUS_LABELS: Record<ProductionStatus, string>;
export const PAYMENT_METHODS = ['cash', 'transfer', 'card', 'other'] as const;
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string>; // Efectivo, Transferencia, …

/** Etapas a las que se puede pasar desde `from` (decisión 3). */
export function allowedTransitions(from: ProductionStatus): ProductionStatus[];
export function isFinalStatus(status: ProductionStatus): boolean;

/** 'overdue' | 'soon' | 'ok' | 'closed' (entregada o cancelada). Fechas 'YYYY-MM-DD'. */
export function dueState(dueDate: string, status: ProductionStatus, today: string): DueState;

/** Huella de los muebles (medidas, vanos, frentes, materiales y herrajes; no la posición). */
export function furnitureKey(modules: readonly FurnitureModule[]): string;

export const PRODUCTION_LIMITS = {
  note: { max: 1000 },
  payment: { min: 0.01, max: 999_999_999.99 },
  /** Días hasta la entrega para "vence pronto". */
  soonDays: 3,
};
```

Desde una etapa activa, `allowedTransitions` devuelve primero todas las posteriores hasta
`delivered` incluida, en el orden de `PRODUCTION_STATUSES`, después la inmediata anterior (si la
hay) y al final `cancelled`. Desde una final, ninguna.

### API

Módulo `production-order` con el patrón de capas:

- `POST /production-orders` con `{ issuedQuoteId, dueDate, note?, deposit?: { amount, paidAt,
  method, note? } }` → 201 con la orden, sus eventos y pagos. Crea el evento `confirmed` y, si
  viene, el pago de la seña, en una transacción. Responde:
  - 404 si no existe el presupuesto emitido;
  - 400 si está anulado o si la seña supera el total;
  - 409 si el proyecto ya tiene una orden activa.
- `GET /production-orders?status=&projectId=` → lista con `project { id, name, clientName }`,
  `issuedQuoteNumber`, `paid`, `balance` (strings con 2 decimales), ordenada por `dueDate` y
  `number`. `status` acepta varias separadas por coma; sin `status`, todas.
- `GET /production-orders/:id` → la orden con eventos (por fecha), pagos (por `paidAt` y
  `createdAt`), `paid`, `balance`, el `document` del presupuesto emitido y `furnitureChanged`
  (huella distinta de la actual).
- `PATCH /production-orders/:id` con `dueDate` y `note` (`null` borra la nota; `null` en `dueDate`,
  400).
- `POST /production-orders/:id/status` con `{ status, note? }` → 201 con la orden. 400 si la
  transición no está en `allowedTransitions`.
- `POST /production-orders/:id/status/undo` → 200 con la orden. 409 si solo queda el evento de
  creación.
- `POST /production-orders/:id/payments` con `{ amount, paidAt, method, note? }` → 201. 400 si el
  saldo queda negativo o la orden está cancelada.
- `DELETE /production-orders/:id/payments/:paymentId` → 204.
- `DELETE /production-orders/:id` → 204 solo si está cancelada y sin pagos; si no, 409.
- `POST /issued-quotes/:id/void` responde 409 si el presupuesto tiene una orden activa.

Los importes en `Decimal`, en `production-order/domain/order-balance.ts`.

### Criterios de aceptación (A)

Un proyecto con un presupuesto emitido de ARS 500.000,00:

- [x] Crear la orden con entrega 2027-01-15 y seña de 200.000,00 en transferencia: número 1,
      etapa `confirmed`, un evento, un pago, `paid` "200000.00" y `balance` "300000.00".
- [x] Una segunda orden del mismo proyecto responde 409. Después de cancelar la primera, se puede
      crear otra (número 2).
- [x] `allowedTransitions('confirmed')` = `cutting`, `assembly`, `ready`, `delivered`,
      `cancelled`; `allowedTransitions('assembly')` = `ready`, `delivered`, `cutting`, `cancelled`;
      `allowedTransitions('delivered')` = [].
- [x] Pasar de `cutting` a `confirmed` funciona; de `assembly` a `confirmed`, 400.
- [x] Entregar y deshacer vuelve a `ready` y borra el evento; deshacer hasta la creación responde
      409 en el último intento.
- [x] Un pago de 300.000,01 responde 400; uno de 300.000,00 deja `balance` "0.00". Borrar ese pago
      vuelve el saldo a 300.000,00.
- [x] `dueState('2027-01-15', 'cutting', '2027-01-16')` = `overdue`; con `'2027-01-12'`, `soon`;
      con `'2027-01-11'`, `ok`; con `'delivered'` y cualquier fecha, `closed`.
- [x] Anular el presupuesto emitido con la orden activa responde 409; con la orden cancelada, se
      anula. Crear una orden desde un presupuesto anulado responde 400.
- [x] `furnitureKey` no cambia al mover un mueble (`posX`, `posZ`) y cambia al cambiar su ancho;
      `furnitureChanged` lo refleja.

### Notas de la implementación (A)

- La rama es `feat/spec_012_parte_a_ordenes_de_produccion_datos_domin`, desde `develop`, y no
  `feat/012-produccion`.
- Ningún número ni fecha de los criterios cambió.
- **D1, deshacer una cancelación:** la orden vuelve a estar activa, así que valen las reglas de la
  creación. `POST …/status/undo` responde 409 si el proyecto tiene otra orden no cancelada o si el
  presupuesto está anulado; en el resto de los casos funciona como dice la decisión 4.
- La lista y el detalle suman `deliveredAt` (la fecha del evento de entrega; `null` si la orden no
  está entregada), para las "entregadas de los últimos 30 días" del tablero de la parte B.
- La huella de los muebles usa el mismo FNV-1a que `stockPlanKey`, que pasó a
  `@core/hash`. `furnitureKey` se calcula sobre los muebles normalizados con el catálogo actual, con
  las claves ordenadas (la base no conserva el orden del `Json`), y no incluye el nombre, el color ni
  la posición.
- Crear, cambiar una orden y anular un presupuesto bloquean la fila del proyecto (`FOR UPDATE`) y
  vuelven a leer antes de decidir: así no quedan dos órdenes activas ni una orden activa sobre un
  presupuesto anulado. `lockProject` pasó a `src/infrastructure/prisma/lock-project.ts` y lo usa
  también el descuento de stock.
- La fecha de cada evento es siempre posterior a la del anterior, para que "el último" sea uno solo.
- La migración suma índices en `ProductionOrder.issuedQuoteId` y en `orderId` de los eventos y los
  pagos.
- `dueDate` y `paidAt` se guardan como medianoche UTC (`@db.Date`) y viajan como `YYYY-MM-DD`.

Probado contra PostgreSQL 18 local en una base temporal (`carpenter_prod012`, creada con
`prisma migrate deploy` y borrada al terminar) con la API compilada: los criterios se recorrieron por
HTTP con los números de la spec (`allowedTransitions` y `dueState`, sobre el motor compilado), y
borrar un proyecto con órdenes y pagos respondió 204.

## Parte B · Pantallas

- **Crear**: en `IssuedQuotePage` (no anulado y sin orden activa del proyecto), "Aceptado: crear
  orden" abre un cuadro con fecha de entrega (por defecto hoy + 15 días), nota y seña opcional
  (importe, fecha de hoy, medio). Al crear, abre el detalle. Si ya hay orden, muestra "Orden N.º X"
  con enlace.
- **Tablero** `/produccion` (`ProductionBoardPage`), con enlace "Producción" junto a "Catálogo",
  "Stock" y "Taller":
  - una columna por etapa activa (Confirmada, En corte, En armado, Lista) y abajo, plegadas, las
    entregadas de los últimos 30 días y las canceladas;
  - cada tarjeta lleva número, proyecto, cliente, fecha de entrega con su estado (atrasada en rojo,
    vence pronto en ámbar) y saldo si es mayor que 0;
  - botones "←" y "→" para pasar a la anterior o la siguiente (sin arrastrar);
  - filtro por texto (proyecto o cliente).
- **Detalle** `/produccion/:id` (`ProductionOrderPage`):
  - encabezado con número, etapa, fecha de entrega editable y nota editable;
  - botones de las transiciones permitidas, con una nota opcional, y "Deshacer último cambio";
  - historial de etapas;
  - total, pagos (con "Agregar pago" y borrar con confirmación) y saldo;
  - enlaces al proyecto, al presupuesto emitido, al plan de corte, al pedido, a las etiquetas y
    "Exportar CNC (DXF)";
  - avisos: muebles cambiados después de crear la orden (`furnitureChanged`), y en "En corte" con
    `useStock` sin descuento, "Todavía no descontaste el stock", con enlace al plan;
  - "Imprimir hoja de orden": A4 vertical, `@page productionorder`, sin precios (decisión 7).
- `ProjectWorkspacePage` muestra "Orden N.º X · {etapa}" en el encabezado si el proyecto tiene una
  orden activa.
- Estado local de cada página; las acciones nuevas en `services/api.ts`. Lógica pura en
  `lib/productionBoard.ts` (agrupar por columna, filtro, "hoy" local) y `@core/production`.

### Criterios de aceptación (B)

- [ ] Crear la orden del caso de la parte A desde el presupuesto emitido y verla en "Confirmada" con
      saldo ARS 300.000,00.
- [ ] Con la fecha de entrega en el pasado, la tarjeta sale en rojo; a 2 días, en ámbar.
- [ ] Avanzar con "→" hasta "Lista" y entregar desde el detalle la saca de las columnas activas;
      deshacer la devuelve.
- [ ] La hoja de orden impresa no muestra importes.
- [ ] Nombres de proyecto, cliente y notas con `<`, `&` o comillas salen como texto.

## Tests

- `production.spec.ts`: `allowedTransitions` de cada etapa, `dueState` en los bordes (hoy, +3 y +4
  días, finales) y `furnitureKey`.
- `order-balance.spec.ts`: saldo, pago que lo deja negativo y redondeo.
- Servicio de órdenes: creación con seña en la transacción, 404/400/409, transiciones, deshacer,
  pagos y borrado. Servicio de presupuestos: anular con orden activa.
- DTO: fecha `YYYY-MM-DD`, medio de pago, límites de importe y nota.
