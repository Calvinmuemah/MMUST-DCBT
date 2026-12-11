import { NextFunction, Request, Response } from 'express';
import { getRouteParam } from '../middleware/validate.js';
import type {
  CreateSingleParticipantInput,
  ImportCommitRow,
  ParticipantListQuery
} from '../schemas/participant.schema.js';
import { resendSingleParticipantInvitation } from '../services/emailCampaign.service.js';
import {
  commitParticipantImport,
  previewParticipantImport
} from '../services/import.service.js';
import {
  createSingleParticipant,
  getParticipantDetail,
  getParticipantsPage,
  redactParticipantContacts,
  withdrawParticipant
} from '../services/participant.service.js';
import { BadRequestError } from '../utils/errors.js';

export async function listParticipantsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const filters = (req as Request & { validatedQuery: ParticipantListQuery }).validatedQuery;
    const data = await getParticipantsPage(filters, req.admin!.role);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getParticipantDetailController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getParticipantDetail(getRouteParam(req, 'id'), req.admin!.role);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function createSingleParticipantController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as CreateSingleParticipantInput;
    const data = await createSingleParticipant(body, req.admin!.id, req.ip);
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function previewParticipantsImportController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.file) {
      throw new BadRequestError('Please upload a CSV or Excel (.xlsx) file');
    }
    const batchNumberRaw = req.body?.batchNumber;
    const batchNumber =
      batchNumberRaw === undefined || batchNumberRaw === '' ? undefined : Number(batchNumberRaw);
    if (batchNumber !== undefined && (!Number.isInteger(batchNumber) || batchNumber < 1)) {
      throw new BadRequestError('Select a valid batch or leave the collection unset');
    }
    const preview = await previewParticipantImport(
      req.file.buffer,
      req.file.originalname,
      batchNumber
    );
    res.status(200).json({ success: true, data: preview });
  } catch (err) {
    next(err);
  }
}

export async function commitParticipantsImportController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { rows } = req.body as { rows: ImportCommitRow[] };
    const result = await commitParticipantImport(rows, req.admin!.id, req.ip);
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function resendParticipantInvitationController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await resendSingleParticipantInvitation(
      getRouteParam(req, 'id'),
      req.admin!.id,
      req.ip
    );
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function withdrawParticipantController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { reason } = req.body as { reason: string };
    await withdrawParticipant(getRouteParam(req, 'id'), reason, req.admin!.id, req.ip);
    res.status(200).json({
      success: true,
      data: { message: 'Participant marked as withdrawn and invitation links deactivated.' }
    });
  } catch (err) {
    next(err);
  }
}

export async function redactParticipantContactController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await redactParticipantContacts(getRouteParam(req, 'id'), req.admin!.id, req.ip);
    res.status(200).json({
      success: true,
      data: {
        message:
          'Personal contact details redacted and tokens revoked in accordance with retention controls.'
      }
    });
  } catch (err) {
    next(err);
  }
}
