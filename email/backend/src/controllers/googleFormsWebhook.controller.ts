import { NextFunction, Request, Response } from 'express';
import type { GoogleFormSubmissionWebhookInput } from '../schemas/integration.schema.js';
import { processGoogleFormSubmission } from '../services/submission.service.js';

export async function googleFormSubmissionWebhookController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const payload = req.body as GoogleFormSubmissionWebhookInput;
    const result = await processGoogleFormSubmission(payload);
    const httpStatus = result.status === 'recorded' ? 201 : 200;
    res.status(httpStatus).json({
      success: true,
      data: result
    });
  } catch (err) {
    next(err);
  }
}
