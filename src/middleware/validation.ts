import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';

const uuidSchema = z.string().uuid('Invalid UUID format');

export const topupSchema = z.object({
  account_id: uuidSchema,
  amount: z.number().positive('Amount must be positive'),
  description: z.string().optional(),
});

export const bonusSchema = z.object({
  account_id: uuidSchema,
  amount: z.number().positive('Amount must be positive'),
  description: z.string().optional(),
});

export const spendSchema = z.object({
  account_id: uuidSchema,
  amount: z.number().positive('Amount must be positive'),
  description: z.string().optional(),
});

export const idempotencyKeySchema = z.string().min(1, 'Idempotency-Key header is required');

export function validateBody<T>(schema: z.ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({
          error: 'Validation error',
          details: error.errors.map((e) => ({
            path: e.path.join('.'),
            message: e.message,
          })),
        });
      } else {
        next(error);
      }
    }
  };
}

export function requireIdempotencyKey(req: Request, res: Response, next: NextFunction) {
  const idempotencyKey = req.headers['idempotency-key'];

  if (!idempotencyKey || typeof idempotencyKey !== 'string') {
    return res.status(400).json({
      error: 'Idempotency-Key header is required',
    });
  }

  try {
    idempotencyKeySchema.parse(idempotencyKey);
    (req as any).idempotencyKey = idempotencyKey;
    return next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        error: 'Invalid Idempotency-Key header',
        details: error.errors,
      });
    } else {
      return next(error);
    }
  }
}
