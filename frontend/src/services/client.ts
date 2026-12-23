import axios, { type AxiosError, type AxiosInstance } from 'axios';
import { ApiError } from './errors';

/**
 * Base URL del API NestJS.
 * - Desarrollo: proxy Vite `/api` → `http://localhost:3000`
 * - Producción: `VITE_API_BASE=https://api.ejemplo.com` (sin barra final)
 */
export function getApiBaseUrl(): string {
  const raw = import.meta.env.VITE_API_BASE;
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw.replace(/\/$/, '');
  }
  return '/api';
}

function extractMessage(error: AxiosError): string {
  const data = error.response?.data as
    | { message?: string | string[]; error?: string }
    | undefined;
  if (data?.message !== undefined) {
    if (typeof data.message === 'string') return data.message;
    if (Array.isArray(data.message)) return data.message.filter(Boolean).join(', ');
  }
  if (typeof data?.error === 'string' && data.error) return data.error;
  if (error.code === 'ECONNABORTED') return 'Tiempo de espera agotado.';
  if (!error.response) return 'No se pudo conectar con el servidor.';
  return error.message || 'Error desconocido';
}

export const httpClient: AxiosInstance = axios.create({
  baseURL: getApiBaseUrl(),
  timeout: 30_000,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

httpClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const status = error.response?.status ?? 0;
    const message = extractMessage(error);
    const data = error.response?.data;
    return Promise.reject(new ApiError(message, status, { cause: error, data }));
  },
);
