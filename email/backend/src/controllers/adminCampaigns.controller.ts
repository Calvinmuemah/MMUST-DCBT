import { NextFunction, Request, Response } from 'express';
import { getRouteParam } from '../middleware/validate.js';
import type {
  CampaignLogsQuery,
  CreateCampaignInput,
  RetryFailedCampaignInput,
  StartCampaignInput
} from '../schemas/campaign.schema.js';
import {
  createEmailCampaign,
  deleteEmailCampaign,
  editEmailCampaign,
  getAllCampaigns,
  getParticipantCollections,
  getCampaignLogs,
  pauseCampaign,
  previewCampaignEmail,
  resumeCampaign,
  retryFailedCampaignEmails,
  sendCampaignTestEmail,
  startCampaign,
  verifyEmailProviderStatus
} from '../services/emailCampaign.service.js';

export async function listCampaignsController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const [campaigns, providerStatus] = await Promise.all([
      getAllCampaigns(),
      verifyEmailProviderStatus()
    ]);
    const collections = await getParticipantCollections();
    res.status(200).json({ success: true, data: { campaigns, providerStatus, collections } });
  } catch (err) {
    next(err);
  }
}

export async function updateCampaignController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const campaign = await editEmailCampaign(
      getRouteParam(req, 'id'),
      req.body as CreateCampaignInput,
      req.admin!.id,
      req.ip
    );
    res.status(200).json({ success: true, data: campaign });
  } catch (err) {
    next(err);
  }
}

export async function deleteCampaignController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await deleteEmailCampaign(getRouteParam(req, 'id'), req.admin!.id, req.ip);
    res.status(200).json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
}

export async function createCampaignController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as CreateCampaignInput;
    const campaign = await createEmailCampaign(body, req.admin!.id, req.ip);
    res.status(201).json({ success: true, data: campaign });
  } catch (err) {
    next(err);
  }
}

export async function previewCampaignController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const preview = await previewCampaignEmail(getRouteParam(req, 'id'));
    res.status(200).json({ success: true, data: preview });
  } catch (err) {
    next(err);
  }
}

export async function testCampaignController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { recipientEmail } = req.body as { recipientEmail: string };
    const result = await sendCampaignTestEmail(
      getRouteParam(req, 'id'),
      recipientEmail,
      req.admin!.id,
      req.ip
    );
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function startCampaignController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await startCampaign(
      getRouteParam(req, 'id'),
      req.admin!.id,
      req.ip,
      (req.body ?? {}) as StartCampaignInput
    );
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function pauseCampaignController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const campaign = await pauseCampaign(getRouteParam(req, 'id'), req.admin!.id, req.ip);
    res.status(200).json({ success: true, data: campaign });
  } catch (err) {
    next(err);
  }
}

export async function resumeCampaignController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const campaign = await resumeCampaign(getRouteParam(req, 'id'), req.admin!.id, req.ip);
    res.status(200).json({ success: true, data: campaign });
  } catch (err) {
    next(err);
  }
}

export async function retryCampaignController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await retryFailedCampaignEmails(
      getRouteParam(req, 'id'),
      req.admin!.id,
      req.ip,
      (req.body ?? {}) as RetryFailedCampaignInput
    );
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function getCampaignLogsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const q = (req as Request & { validatedQuery: CampaignLogsQuery }).validatedQuery;
    const result = await getCampaignLogs(getRouteParam(req, 'id'), q);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}
