export class AppError extends Error {
  status: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(message: string, status = 400, code = 'bad_request', details?: Record<string, unknown>) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function badRequest(message: string, details?: Record<string, unknown>): AppError {
  return new AppError(message, 400, 'bad_request', details);
}

export function notFound(message: string): AppError {
  return new AppError(message, 404, 'not_found');
}
