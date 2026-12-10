export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, statusCode = 500, code = 'INTERNAL_ERROR', details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export class DatabaseUnavailableError extends AppError {
  constructor(message = 'Firebase Firestore database is currently unavailable') {
    super(message, 503, 'DATABASE_UNAVAILABLE');
    this.name = 'DatabaseUnavailableError';
  }
}
