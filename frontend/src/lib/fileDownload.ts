/** Descarga un Blob como archivo desde el navegador. */
export function downloadBlob(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Se revoca con demora: en algunos navegadores la descarga falla si la URL se libera al instante.
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/** Nombre de archivo del header `Content-Disposition`, o `fallback` si no viene. */
export function fileNameFromDisposition(header: unknown, fallback: string): string {
  if (typeof header !== 'string') return fallback;
  const match = /filename="?([^";]+)"?/i.exec(header);
  return match?.[1].trim() || fallback;
}
