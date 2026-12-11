import rateLimit from 'express-rate-limit';
import { getEnv } from '../config/env.js';

export function createLoginRateLimiter() {
  const isTest = getEnv().NODE_ENV === 'test';
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: isTest ? 500 : 15,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many login attempts. Please wait 15 minutes and try again.'
      }
    }
  });
}

export function createParticipantRateLimiter() {
  const isTest = getEnv().NODE_ENV === 'test';
  return rateLimit({
    windowMs: 60 * 1000,
    max: isTest ? 1000 : 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please slow down and try again.'
      }
    }
  });
}

export function createEmailLookupRateLimiter() {
  const isTest = getEnv().NODE_ENV === 'test';
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: isTest ? 500 : 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many email lookup attempts. Please wait a few minutes and try again.'
      }
    }
  });
}

export function createWebhookRateLimiter() {
  const isTest = getEnv().NODE_ENV === 'test';
  return rateLimit({
    windowMs: 60 * 1000,
    max: isTest ? 1000 : 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Webhook rate limit exceeded'
      }
    }
  });
}
