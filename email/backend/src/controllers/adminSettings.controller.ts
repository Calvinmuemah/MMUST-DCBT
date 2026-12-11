import { NextFunction, Request, Response } from 'express';
import { getRouteParam } from '../middleware/validate.js';
import type { CreateAdminInput, UpdateAdminInput } from '../schemas/auth.schema.js';
import type { UpdateSettingsInput } from '../schemas/settings.schema.js';
import { getRecentAuditLogs } from '../services/audit.service.js';
import { createNewAdmin, getAllAdmins, modifyAdmin } from '../services/auth.service.js';
import { getPortalSettings, updatePortalSettings } from '../services/settings.service.js';

export async function getSettingsController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const settings = await getPortalSettings();
    res.status(200).json({ success: true, data: settings });
  } catch (err) {
    next(err);
  }
}

export async function updateSettingsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as UpdateSettingsInput;
    const updated = await updatePortalSettings(body, req.admin!.id, req.ip);
    res.status(200).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function listAdminUsersController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const admins = await getAllAdmins();
    res.status(200).json({ success: true, data: admins });
  } catch (err) {
    next(err);
  }
}

export async function createAdminUserController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as CreateAdminInput;
    const created = await createNewAdmin(req.admin!.id, body, req.ip);
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminUserController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as UpdateAdminInput;
    const updated = await modifyAdmin(req.admin!.id, getRouteParam(req, 'id'), body, req.ip);
    res.status(200).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function listAuditLogsController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const logs = await getRecentAuditLogs(100, 0);
    res.status(200).json({ success: true, data: logs });
  } catch (err) {
    next(err);
  }
}
