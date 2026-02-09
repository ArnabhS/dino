import { Request, Response, NextFunction } from 'express';

export interface AppError extends Error {
  statusCode?: number;
  isOperational?: boolean;
}

export function errorHandler(
  err: AppError,
  req: Request,
  res: Response,
  _next: NextFunction
) {
  console.error('Error:', {
    message: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
  });

  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';

  if (err.message.includes('not found')) {
    statusCode = 404;
  } else if (err.message.includes('Insufficient funds')) {
    statusCode = 400;
  } else if (err.message.includes('already exists') || err.message.includes('duplicate key')) {
    statusCode = 409;
    message = 'Resource already exists';
  } else if (err.message.includes('violates check constraint')) {
    statusCode = 400;
    message = 'Balance cannot be negative';
  }

  res.status(statusCode).json({
    error: message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<any>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
