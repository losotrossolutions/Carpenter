const arsFormat = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });

/** Importe en pesos argentinos (es-AR / ARS). */
export function formatArs(n: number): string {
  return arsFormat.format(n);
}
