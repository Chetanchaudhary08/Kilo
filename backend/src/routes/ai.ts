import { Router } from 'express';
import { ChatMessage, CHAT_CONTEXT_LIMIT } from '../models/ChatMessage';
import { currentUser, requireSquad, requireUser } from '../middleware/squadAuth';
import { aiLimiter } from '../middleware/rateLimit';
import { validateBody } from '../middleware/validate';
import { commandSchema, parseMealSchema } from '../types/schemas';
import type { ChatHistoryResponse, CommandRequest, CommandResponse, ParseMealRequest, ParseMealResponse } from '../types/api';
import { parseMeal, runCommand } from '../services/aiTasks';
import { toChatMessage } from '../services/serialize';

export const aiRouter = Router();
aiRouter.use(requireSquad, requireUser);

/** Returns a preview only — nothing is saved until the client confirms via POST /api/logs. */
aiRouter.post('/parse-meal', aiLimiter, validateBody(parseMealSchema), async (req, res) => {
  const body: ParseMealResponse = await parseMeal(currentUser(req), req.body as ParseMealRequest);
  res.json(body);
});

aiRouter.post('/command', aiLimiter, validateBody(commandSchema), async (req, res) => {
  const b = req.body as CommandRequest;
  const body: CommandResponse = await runCommand(currentUser(req), b.message, b.dateKey);
  res.json(body);
});

/** Last 30 messages, oldest first. */
aiRouter.get('/history', async (req, res) => {
  const user = currentUser(req);
  const docs = await ChatMessage.find({ userId: user._id }).sort({ createdAt: -1, _id: -1 }).limit(CHAT_CONTEXT_LIMIT).lean();
  const body: ChatHistoryResponse = { messages: docs.reverse().map(toChatMessage) };
  res.json(body);
});
