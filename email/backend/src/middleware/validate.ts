import { NextFunction, Request, Response } from 'express';
import { ZodError, ZodSchema } from 'zod';
import { BadRequestError } from '../utils/errors.js';

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      next(formatZodError(parsed.error));
      return;
    }
    req.body = parsed.data;
    next();
  };
}

export function validateQuery<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      next(formatZodError(parsed.error));
      return;
    }
    (req as Request & { validatedQuery: T }).validatedQuery = parsed.data;
    next();
  };
}

export function validateParams<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.params);
    if (!parsed.success) {
      next(formatZodError(parsed.error));
      return;
    }
    req.params = parsed.data as Record<string, string>;
    next();
  };
}

function formatZodError(error: ZodError): BadRequestError {
  const details = error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message
  }));
  return new BadRequestError('Validation failed', 'VALIDATION_ERROR', details);
}

export function getRouteParam(req: Request, name: string): string {
  const raw = req.params[name];
  if (Array.isArray(raw)) {
    return raw[0] ?? '';
  }
  return raw ?? '';
}
