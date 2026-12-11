import { NextFunction, Request, Response } from 'express';
import { getRouteParam } from '../middleware/validate.js';
import {
  accessParticipantPortalByEmail,
  checkParticipantSubmissionStatus,
  getParticipantPortalOverview,
  getParticipantProgress,
  recordParticipantConsent
} from '../services/participantPortal.service.js';

export async function accessByEmailController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email } = req.body as { email: string };
    const data = await accessParticipantPortalByEmail(email);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getParticipantOverviewController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getParticipantPortalOverview(getRouteParam(req, 'token'));
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getParticipantProgressController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getParticipantProgress(getRouteParam(req, 'token'));
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function submitParticipantConsentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { decision } = req.body as { decision: 'consented' | 'declined' };
    const data = await recordParticipantConsent(getRouteParam(req, 'token'), decision);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function checkParticipantSubmissionController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const expectedSequenceNumber =
      typeof req.body?.questionnaireNumber === 'number'
        ? req.body.questionnaireNumber
        : undefined;
    const data = await checkParticipantSubmissionStatus(
      getRouteParam(req, 'token'),
      expectedSequenceNumber
    );
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}
