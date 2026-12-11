import { NextFunction, Request, Response } from 'express';
import { getRouteParam } from '../middleware/validate.js';
import type {
  CreateQuestionnaireInput,
  UpdateQuestionnaireInput
} from '../schemas/questionnaire.schema.js';
import {
  createQuestionnaire,
  getAllQuestionnaires,
  testQuestionnaireConfiguration,
  updateQuestionnaire
} from '../services/questionnaire.service.js';

export async function listQuestionnairesController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getAllQuestionnaires();
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function createQuestionnaireController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as CreateQuestionnaireInput;
    const data = await createQuestionnaire(body, req.admin!.id, req.ip);
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateQuestionnaireController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as UpdateQuestionnaireInput;
    const data = await updateQuestionnaire(getRouteParam(req, 'id'), body, req.admin!.id, req.ip);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function testQuestionnaireController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await testQuestionnaireConfiguration(getRouteParam(req, 'id'));
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}
