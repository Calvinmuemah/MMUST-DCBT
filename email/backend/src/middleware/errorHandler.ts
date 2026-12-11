import { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { getEnv } from '../config/env.js';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

interface PgErrorLike {
  code?: string;
  detail?: string;
  constraint?: string;
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: 'Endpoint not found'
    }
  });
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const env = getEnv();

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {})
      }
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    res.status(400).json({
      success: false,
      error: {
        code: 'UPLOAD_ERROR',
        message: err.message
      }
    });
    return;
  }

  const pgErr = err as PgErrorLike;
  if (pgErr && typeof pgErr.code === 'string') {
    if (pgErr.code === '23505') {
      res.status(409).json({
        success: false,
        error: {
          code: 'DUPLICATE_RESOURCE',
          message: 'A record with this unique value already exists'
        }
      });
      return;
    }
    if (pgErr.code === '23503') {
      res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_REFERENCE',
          message: 'Referenced record does not exist'
        }
      });
      return;
    }
    if (pgErr.code === '22P02') {
      res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_IDENTIFIER',
          message: 'Invalid identifier format'
        }
      });
      return;
    }
  }

  logger.error('Unhandled server error', {
    method: req.method,
    path: req.originalUrl,
    error: err instanceof Error ? err.message : String(err)
  });

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message:
        env.NODE_ENV === 'production'
          ? 'An unexpected internal error occurred'
          : err instanceof Error
            ? err.message
            : 'Internal server error'
    }
  });
}
