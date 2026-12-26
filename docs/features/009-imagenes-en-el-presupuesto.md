# 009 · Imágenes en el presupuesto

- **Estado:** Implementada
- **Prioridad:** 9 (el presupuesto para el cliente es solo texto e importes; el cliente no ve qué
  mueble está comprando)
- **Implementación sugerida:** dos PRs desde la misma rama de feature (`feat/009-imagenes`):
  parte A (dibujos en el motor, documento y ajustes) y parte B (pantalla e impresión).

## Objetivo

Que cada línea del presupuesto para el cliente muestre el mueble: una vista de frente acotada (ancho,
alto, profundidad y ancho de cada vano, con puertas y cajones) y una vista en perspectiva con los
colores de sus materiales. Que salgan igual en la vista previa, en el emitido y en el PDF, y que el
emitido conserve los dibujos del momento en que se emitió.

## Alcance

**Incluido**

- Vista de frente acotada y vista isométrica de cada mueble, generadas como SVG por el motor.
- Los dibujos dentro del documento del presupuesto (vista previa y emitido congelado).
- Elegir por taller y por proyecto qué dibujos van: ninguno, solo el frente o los dos.

**Fuera de alcance**

- Captura del visor 3D (WebGL): no se puede hacer en el backend ni sería igual en cada equipo.
- Planta de la habitación con los muebles ubicados.
- Cotas de cada pieza o de cada zona de frente (eso es del despiece).
- Volver a generar los dibujos de un emitido: queda como se emitió.

## Decisiones de diseño

1. **Los dibujos son SVG generados por el motor**, con funciones puras y deterministas. Así los
   genera el backend al armar el documento, quedan congelados en el emitido como texto, pesan
   pocos KB, se imprimen nítidos y se prueban con Jest.
2. **El SVG no lleva ningún texto del usuario**: solo números (mm) y "Prof.". Los nombres del
   mueble y el detalle siguen en la línea del documento, fuera del dibujo. Así no hay forma de
   inyectar marcado en el SVG.
3. **El frontend muestra el SVG como imagen** (`<img src="data:image/svg+xml,…">`), nunca con
   `innerHTML` ni `dangerouslySetInnerHTML`: un SVG dentro de un `<img>` no ejecuta scripts.
4. **La perspectiva es isométrica y se pinta de atrás hacia adelante** (algoritmo del pintor), con
   tres tonos del color del material por cara (arriba más claro, frente el color, lateral más
   oscuro). Las cajas de cajón no se dibujan (quedan detrás de los frentes).
5. **El color sale del catálogo** (`Material.color`, que hoy no llega al motor): los frentes con el
   material de frentes y el cuerpo con el suyo; si falta, `tintForRole`.
6. **Qué dibujos van es un ajuste del presupuesto**, como el IVA: valor del taller en
   `BusinessProfile` y del proyecto en `quoteSettings` (`null` = el del taller).

## Parte A · Motor, documento y ajustes

### Motor (`shared/furniture-core/src/furnitureDrawing.ts`)

```ts
export type FurnitureDrawings = {
  /** Vista de frente acotada. */
  elevation: string;
  /** Vista isométrica; ausente si el ajuste es 'elevation'. */
  isometric?: string;
};

export type QuoteDrawingsSetting = 'none' | 'elevation' | 'both';

/** SVG de la vista de frente, en mm (viewBox), sin width ni height. */
export function furnitureElevationSvg(mod: FurnitureModule, catalog: FurnitureCatalog): string;

/** SVG de la vista isométrica, en mm (viewBox), sin width ni height. */
export function furnitureIsometricSvg(mod: FurnitureModule, catalog: FurnitureCatalog): string;

export function furnitureDrawings(
  mod: FurnitureModule,
  catalog: FurnitureCatalog,
  setting: QuoteDrawingsSetting,
): FurnitureDrawings | undefined; // undefined con 'none'
```

`BoardMaterialRef` suma `color?: string` (hex), y `toFurnitureCatalog` lo pasa desde
`Material.color`. El frontend ya lo tiene en su catálogo.

**Vista de frente.** Sale de `buildFurniturePanels` (medidas reales), vista desde `+Z`, con `x` a
la derecha e `y` hacia arriba (en el SVG, `y` invertida):

- El contorno del cuerpo (`W × H`).
- Cada frente como rectángulo, relleno con su color. En las puertas, dos líneas de trazos desde las
  esquinas del lado de apertura al centro del canto de las bisagras (convención de dibujo de
  muebles: el vértice indica las bisagras). En puerta doble, cada hoja con las suyas.
- En los vanos o zonas abiertas, los tabiques y las baldas que se ven.
- Cotas: ancho total abajo, alto total a la izquierda y, si hay más de un vano, la cadena de anchos
  de vano arriba (medidos sobre la grilla, como los frentes). Los números en mm enteros
  (`Math.round`), sin unidad. A la derecha, el texto `Prof. {D}`.
- Margen alrededor para las cotas; el trazo y el tamaño de letra se escalan con el mueble (por
  ejemplo, letra de `max(W, H) / 25` mm) para que se lean igual en un mueble chico y en uno grande.

**Vista isométrica.** Todas las piezas de `buildFurniturePanels` salvo `compartmentHit`,
`drawerSide`, `drawerBox` y `drawerBottom`, como cajas. Proyección con el observador en
`(+X, +Y, +Z)`: `u = (x − z)·cos 30°`, `v = −y + (x + z)·sin 30°`. Se dibujan las tres caras
visibles (`+Y`, `+Z`, `+X`) de cada caja como polígonos.

Orden de pintado: con `sep(A, B) = máx. por eje de (B.min − A.max)` (cuánto está `B` más allá de
`A` en el eje que mejor los separa), `A` va antes que `B` si `sep(A, B) > sep(B, A)`. La relación es
antisimétrica y funciona aunque las piezas se toquen o se metan unas en otras (la trasera en ranura
entra en los laterales). Se ordena con un orden topológico de esa relación; si hay un ciclo,
desempata la suma de las coordenadas del centro (menor primero).

### Documento

- `ClientQuoteLine` (y su versión con strings) suma `drawings?: FurnitureDrawings`.
- `QuoteSettings` suma `drawings?: QuoteDrawingsSetting | null`; `BusinessProfile` suma
  `quoteDrawings String @default("both")`; `resolveQuoteSettings` lo resuelve como los demás.
- `buildClientQuotePreview` y la versión del backend (`GET /projects/:id/client-quote`) arman los
  dibujos de cada línea con `furnitureDrawings`. `POST /projects/:id/client-quote/issue` los guarda
  en el `document` congelado. Los emitidos viejos no tienen `drawings` y se siguen viendo.
- Los DTOs de `PATCH /business-profile` y de `quoteSettings` aceptan solo `none`, `elevation` o
  `both` (400 si no).

### Criterios de aceptación (A)

Mueble de referencia: el bajo de la spec 007 (0,60 × 0,80 × 0,50, dos vanos de 0,30 con puerta
izquierda y derecha, trasera en ranura).

- [x] La vista de frente tiene los textos `600`, `800`, `300`, `300` y `Prof. 500`, el contorno del
      cuerpo, dos frentes y cuatro líneas de trazos; en la puerta izquierda los vértices están en
      el canto izquierdo.
- [x] Un mueble de un solo vano no tiene cadena de anchos de vano.
- [x] En un vano abierto con una balda se ve la balda; detrás de una puerta, no.
- [x] La vista isométrica del mueble de referencia tiene 24 polígonos (8 piezas × 3 caras) y este
      orden: lateral I, base, fondo, tabique, tapa, puerta izquierda, lateral D y puerta derecha.
      Cada puerta va después del tabique, la base y la tapa.
- [x] Con una cajonera, la isométrica no tiene las piezas de las cajas.
- [x] Ningún SVG contiene el nombre del mueble, del proyecto ni del material, aunque tengan `<`,
      `&` o comillas.
- [x] El color de los frentes es el `color` de su material; sin `color`, el de `tintForRole`.
- [x] Con `drawings: 'none'` las líneas no tienen dibujos; con `'elevation'`, solo la vista de
      frente; sin ajuste en el proyecto, manda el del taller (por defecto `both`).
- [x] El emitido guarda los dibujos y no cambian si después se modifica el mueble.
- [x] Un SVG de un mueble de hasta 40 piezas pesa menos de 30 KB.
- [x] La vista previa del frontend y la API dan los mismos SVG para el mismo mueble.

### Notas de la implementación (A)

- Archivos: `shared/furniture-core/src/furnitureDrawing.ts` (dibujos, `QUOTE_DRAWINGS_SETTINGS` e
  `isQuoteDrawingsSetting`; no importa `clientQuote.ts`), `clientQuote.ts`,
  `quote/domain/client-quote.ts`, `client-quote.service.ts`, los DTOs del taller y de
  `quoteSettings` y la migración `quote_drawings`.
- Al SVG solo llegan colores hex (`#rgb` o `#rrggbb`): `Material.color`, si no `tintForRole` y si no
  un gris fijo. `color` y `frameColor` son texto del usuario y así no entran en un atributo.
- El SVG no lleva ids, clases ni títulos, tampoco los ids de panel (los de vano los genera el
  cliente).
- En la vista de frente las baldas y los tabiques se recortan contra las zonas de frente y solo se
  dibujan los tramos a la vista; no se pinta encima de lo oculto.
- El lado de las bisagras sale de `doorHingeSide` (`fronts.ts`).
- `isometricPaintOrder(mod, catalog)` (exportada) da las piezas en orden de pintado: entre las que
  están listas va primero la de menor suma de coordenadas del centro, que también rompe los ciclos.
  Cada pieza es un `<g>` con tres `<polygon>`.
- Desvío del orden de pintado: `sep(A, B)` solo se aplica a los pares cuyas siluetas se pisan en
  pantalla (se cruzan los intervalos de `y − z`, `x − z` y `x − y`). Sobre todos los pares da ciclos
  entre piezas que ni se tocan en el dibujo, y romperlos pintaba piezas de atrás encima de las de
  adelante (cajonera, baldas en vanos abiertos).
- Con `'none'` la línea no tiene la clave `drawings`, igual que un emitido anterior. El backend toma
  como `'both'` un `quoteDrawings` desconocido.
- En el frontend, la parte A solo suma `BusinessProfile.quoteDrawings` al tipo y `drawings` a los
  valores del taller de `ProjectQuotePage`; la pantalla es de la parte B.
- **Cómo se probó**: `npm test` (los SVG leídos con `@xmldom/xmldom`), `npm run build` en la raíz y
  en `frontend/`. Los dibujos no se revisaron a la vista en pantalla ni impresos.

## Parte B · Pantalla e impresión

- `ClientQuoteDocumentView` muestra, en cada línea con `drawings`, la vista de frente y, si está, la
  isométrica, al lado de la descripción, con `<img>` y un data URL (`lib/svgDataUrl.ts`:
  `data:image/svg+xml;charset=utf-8,` + `encodeURIComponent`). Texto alternativo: "Vista de frente
  de {nombre}" y "Vista en perspectiva de {nombre}".
- Tamaño en pantalla y en papel: hasta 45 mm de ancho y 40 mm de alto cada dibujo, conservando la
  proporción. La línea no se corta entre dos páginas (`break-inside: avoid`).
- `ClientQuoteForm` suma "Dibujos en el presupuesto" (Ninguno · Solo frente · Frente y perspectiva ·
  Como el taller) y `BusinessProfilePage` el valor del taller.
- `IssuedQuotePage` los muestra igual, desde el documento congelado.

### Criterios de aceptación (B)

- [x] La vista previa y el emitido muestran los dos dibujos por línea; con "Ninguno", ninguno.
- [x] Impreso en A4 (o en la vista previa de impresión), cada dibujo entra en 45 × 40 mm y ninguna
      línea queda partida entre dos páginas.
- [x] Un emitido de antes de esta spec se ve igual que antes.
- [x] En el código del frontend no hay `dangerouslySetInnerHTML` para los dibujos.

### Notas de la implementación (B)

- Archivos: `frontend/src/lib/svgDataUrl.ts` (`svgDataUrl` y `svgFitMm`), `ClientQuoteDocumentView`,
  `ClientQuoteForm`, `BusinessProfilePage`, `lib/quoteForm.ts` (`DRAWINGS_OPTIONS`), `index.css` y
  `shared/furniture-core/src/furnitureDrawing.ts` (fondo de la vista de frente) con su test.
- El tamaño de cada dibujo sale del `viewBox` (`svgFitMm`): la escala es la mayor que entra en
  45 × 40 mm y va como `width` y `height` en mm. Sin `viewBox` queda 45 × 40 con `object-contain`.
- Los dibujos van en la celda de la descripción, a la derecha del texto. Una línea sin `drawings`
  (emitido anterior o "Ninguno") tiene el mismo marcado que antes. Los emitidos usan el mismo
  componente que la vista previa.
- El documento ya no lleva `break-inside: avoid` (ahora ocupa varias hojas); lo llevan las filas.
- La vista de frente pinta el hueco interior con el color de la trasera, como la isométrica; sin
  trasera queda sin fondo.
- **Prueba de impresión**: presupuesto de 14 muebles (bajos y cajoneras, de 0,48 a 2,08 m de alto y
  de 0,50 a 2,40 m de ancho) con los dos dibujos, renderizado con `ClientQuoteDocumentView` y el CSS
  de la aplicación e impreso a PDF A4 con Chrome headless (`--print-to-pdf`). Salen 4 hojas; los 28
  dibujos entran en 45 × 40 mm, ninguna línea queda partida y el encabezado de la tabla se repite.
- **Prueba con la aplicación**: API y frontend levantados contra una base temporal. El proyecto tenía
  7 muebles: bajo de 2 puertas, cajonera, columna de 3 vanos, biblioteca abierta con baldas, alacena
  de puerta doble, bajo mixto y ropero. El nombre del mueble y el del cliente tenían `<`, `&` y
  comillas. El emitido (`IssuedQuotePage`) se imprimió a PDF A4 con Chrome headless.
  - Salen 2 hojas: 4 líneas en la primera y 3 más los totales en la segunda, con el encabezado de
    la tabla repetido.
  - Ninguna línea queda partida y cada dibujo entra en 45 × 40 mm con su proporción.
  - Las líneas de apertura van del lado de las bisagras, las baldas se ven en los vanos abiertos y
    la cajonera no muestra las cajas.
  - Los nombres con `<`, `&` y comillas salen como texto en el documento.

  En el navegador, sobre esa misma base:
  - "Dibujos en el presupuesto" del proyecto guarda `elevation`, `none` o `null` ("Como el taller")
    y la vista previa cambia sin recargar: 7 dibujos de frente, ninguno o 14. Al recargar conserva
    el valor.
  - En `/taller`, "Solo frente" guarda `quoteDrawings` = `elevation`, y el proyecto en "Como el
    taller" pasa a mostrar "Como el taller (Solo frente)" con solo los 7 frentes.
  - Todas las imágenes son `<img>` con data URL `image/svg+xml` y medidas en mm (por ejemplo,
    37,1 × 40 mm el bajo de 2 puertas), sin SVG en línea en el DOM.
  - Un emitido sin `drawings` (copia del documento sin esa clave) se ve como antes, sin imágenes.
- Observado en esa prueba: las cotas se leen chicas a este tamaño (sobre todo en muebles muy anchos,
  donde el dibujo queda de unos 14 mm de alto) y el título "Forma de pago" puede quedar al pie de una
  hoja con su texto en la siguiente.
- Los dos puntos se resolvieron con la parte B de la spec 011: las cotas del frente no bajan de 2 mm
  impresos y los títulos del documento llevan `break-after: avoid`. Los presupuestos emitidos antes
  conservan su dibujo congelado.

## Tests

- Motor: textos de cotas, frentes y líneas de apertura, vano abierto con balda, cantidad de
  polígonos y orden de pintado, cajas excluidas, colores, que el SVG no tenga texto del usuario,
  tamaño y `furnitureDrawings` con cada ajuste. Leer el SVG con un parser XML en el test (por
  ejemplo `@xmldom/xmldom` como devDependency) para contar elementos en lugar de buscar texto.
- Backend: DTOs del ajuste, `resolveQuoteSettings`, la vista previa con dibujos y el emitido
  congelado.

## Orden de implementación

1. **Parte A:** `color` en el catálogo del motor → `furnitureElevationSvg` → `furnitureIsometricSvg`
   (proyección y orden de pintado) → ajuste `drawings` (migración, DTOs, `resolveQuoteSettings`) →
   dibujos en la vista previa y en el emitido.
2. **Parte B:** `lib/svgDataUrl.ts` → dibujos en `ClientQuoteDocumentView` → selector en el
   formulario y en el taller → CSS de impresión.
