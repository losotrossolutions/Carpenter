/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL base del API (ej. `https://api.midominio.com` o `/api` con proxy). */
  readonly VITE_API_BASE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
