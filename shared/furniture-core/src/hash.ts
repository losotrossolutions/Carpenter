/** FNV-1a de 32 bits en 8 hex: alcanza para notar un cambio sin guardar lo que se comparó. */
export function fnv1aHex(text: string): string {
  let hash = 0x811c9dc5;
  for (const char of text) {
    hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
