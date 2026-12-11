import { NextFunction, Request, Response } from 'express';
import { getRecentAuditLogs } from '../services/audit.service.js';
import { getDashboardOverview } from '../services/reports.service.js';

export async function getAdminDashboardController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const [summary, recentAudit] = await Promise.all([
      getDashboardOverview(),
      getRecentAuditLogs(10, 0)
    ]);
    res.status(200).json({
      success: true,
      data: {
        summary,
        recentAudit
      }
    });
  } catch (err) {
    next(err);
  }
}
