export class AppError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 400, code = 'bad_request') {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
  }
}

export function badRequest(message: string): AppError {
  return new AppError(message, 400, 'bad_request');
}

export function notFound(message: string): AppError {
  return new AppError(message, 404, 'not_found');
}
