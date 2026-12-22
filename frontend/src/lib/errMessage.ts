import { ApiError } from '@/services/errors';

/** Texto de un error para mostrar en pantalla. */
export function errMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error) return e.message;
  return 'Error inesperado';
}
