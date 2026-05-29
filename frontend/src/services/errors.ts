/**
 * Error normalizado a partir de respuestas NestJS (`{ message: string | string[] }`) o fallos de red.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly isNetworkError: boolean;

  constructor(message: string, status: number, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'ApiError';
    this.status = status;
    this.isNetworkError = status === 0;
  }
}
