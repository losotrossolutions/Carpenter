# Especificaciones de features

Cada archivo de esta carpeta describe una feature de Carpenter antes de implementarla. Las
escribimos en la sesión de investigación y se implementan con Claude en el editor.

## Cómo usarlas

1. Elegí una especificación con estado **Lista para implementar**.
2. Pedile a Claude: `implementá docs/features/<archivo>.md`. Si la especificación divide el
   trabajo en partes, implementá una parte por PR.
3. Al terminar, marcá los criterios de aceptación cumplidos (`- [x]`), cambiá el estado a
   **Implementada** y actualizá `CLAUDE.md` si cambió la arquitectura o una convención.

## Formato

Cada especificación tiene: estado, objetivo, alcance (y lo que queda fuera), decisiones de
diseño, modelo de datos, API, cambios de frontend, criterios de aceptación y tests.

Nombre de archivo: `NNN-titulo-en-kebab-case.md`, numerado en orden de creación.

## Índice

| # | Feature | Estado |
|---|---|---|
| 001 | [Guardar el mueble paramétrico y unificar despiece y precio](001-guardar-mueble-y-unificar-precio.md) | Implementada |
| 002 | [Despiece completo y exportable](002-despiece-completo-y-exportable.md) | Implementada |
| 003 | [Puertas, cajones y herrajes](003-puertas-cajones-y-herrajes.md) | Implementada |
| 004 | [Optimizador de corte multi-placa](004-optimizador-de-corte-multi-placa.md) | Implementada |
| 005 | [Presupuesto para el cliente](005-presupuesto-para-el-cliente.md) | Implementada |
| 006 | [Editor de catálogo](006-editor-de-catalogo.md) | Implementada |
| 007 | [Etiquetas y exportación a CNC](007-etiquetas-y-exportacion-cnc.md) | Implementada |
| 008 | [Perforaciones de herrajes en el cuerpo](008-perforaciones-de-herrajes-en-el-cuerpo.md) | Implementada |
| 009 | [Imágenes en el presupuesto](009-imagenes-en-el-presupuesto.md) | Implementada |
| 010 | [Pedido de materiales](010-pedido-de-materiales.md) | Implementada |
| 011 | [Stock de placas y retazos](011-stock-de-placas-y-retazos.md) | Implementada |
| 012 | [Órdenes de producción](012-ordenes-de-produccion.md) | Parte A implementada; falta la parte B |
