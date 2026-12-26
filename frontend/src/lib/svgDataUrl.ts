/** Data URL de un SVG, para mostrarlo solo como imagen (`<img>`): así no ejecuta nada. */
export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Tamaño en mm del dibujo dentro de la caja `maxWidthMm × maxHeightMm`, con la proporción de su
 * `viewBox`. `null` si el SVG no tiene un `viewBox` utilizable.
 */
export function svgFitMm(
  svg: string,
  maxWidthMm: number,
  maxHeightMm: number,
): { widthMm: number; heightMm: number } | null {
  const viewBox = /<svg\b[^>]*?\sviewBox="([^"]*)"/.exec(svg)?.[1];
  if (!viewBox) return null;
  const [, , width, height] = viewBox.trim().split(/[\s,]+/).map(Number);
  if (!(width > 0 && height > 0)) return null;
  const scale = Math.min(maxWidthMm / width, maxHeightMm / height);
  const round = (mm: number) => Math.round(mm * 100) / 100;
  return { widthMm: round(width * scale), heightMm: round(height * scale) };
}
