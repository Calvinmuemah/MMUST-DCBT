import { NextFunction, Request, Response } from 'express';
import type { ReportExportQuery, ReportsFilterQuery } from '../schemas/reports.schema.js';
import {
  exportReportFile,
  getReportsParticipants,
  getReportsSummary
} from '../services/reports.service.js';

export async function getReportsSummaryController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const filters = (req as Request & { validatedQuery: ReportsFilterQuery }).validatedQuery;
    const summary = await getReportsSummary(filters);
    res.status(200).json({ success: true, data: summary });
  } catch (err) {
    next(err);
  }
}

export async function getReportsParticipantsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const filters = (req as Request & { validatedQuery: ReportsFilterQuery }).validatedQuery;
    const result = await getReportsParticipants(filters);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function exportReportsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const q = (req as Request & { validatedQuery: ReportExportQuery }).validatedQuery;
    const file = await exportReportFile(q, req.admin!.id, req.admin!.role, req.ip);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.status(200).send(file.buffer);
  } catch (err) {
    next(err);
  }
}
