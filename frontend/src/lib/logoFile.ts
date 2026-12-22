import { QUOTE_LIMITS } from '@core/clientQuote';

const LOGO_TYPES = ['image/png', 'image/jpeg'];

/** Motivo por el que el archivo no sirve de logo, o null si es válido. */
export function logoFileError(type: string, size: number): string | null {
  if (!LOGO_TYPES.includes(type)) return 'El logo debe ser un archivo PNG o JPG.';
  if (size > QUOTE_LIMITS.logoBytes.max) {
    return `El logo no puede pesar más de ${Math.round(QUOTE_LIMITS.logoBytes.max / 1024)} KB.`;
  }
  return null;
}

/** Lee el archivo y devuelve un data URL en base64. */
export function readLogoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(file);
  });
}
