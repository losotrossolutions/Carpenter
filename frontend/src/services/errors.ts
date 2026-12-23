/**
 * Error normalizado a partir de respuestas NestJS (`{ message: string | string[] }`) o fallos de red.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly isNetworkError: boolean;
  /** Cuerpo de la respuesta de error, si la hubo. */
  readonly data?: unknown;

  constructor(message: string, status: number, options?: { cause?: unknown; data?: unknown }) {
    super(message, options);
    this.name = 'ApiError';
    this.status = status;
    this.isNetworkError = status === 0;
    this.data = options?.data;
  }
}
