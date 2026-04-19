/**
 * assistant.ctrl.ts — Proxy controller for MWS GPT AI features (Express 5).
 *
 * Mount prefix: /api/v1/assistant
 */

import { Router } from 'express';
import type { Request, Response } from 'express';
import * as gpt from '../providers/llmGateway.js';

const router = Router();

// ---- Health check ----
router.get('/check', async (_req: Request, res: Response) => {
  const status = await gpt.verifyLLM();
  return res.json(status);
});

// ---- Chat completion (generic) ----
router.post('/chat', async (req: Request, res: Response) => {
  const { messages, temperature, max_tokens, model } = req.body as {
    messages: gpt.Utterance[];
    temperature?: number;
    max_tokens?: number;
    model?: string;
  };
  const data = await gpt.chat(messages, { model, temperature, max_tokens });
  return res.json(data);
});

// ---- Summarize text ----
router.post('/summarize', async (req: Request, res: Response) => {
  const { text } = req.body as { text: string };
  if (!text) return res.status(400).json({ error: 'text is required' });
  const summary = await gpt.summarize(text);
  return res.json({ summary });
});

// ---- Generate page content from title ----
router.post('/generate-page', async (req: Request, res: Response) => {
  const { title, context } = req.body as { title: string; context?: string };
  if (!title) return res.status(400).json({ error: 'title is required' });
  const content = await gpt.generateContent(title, context);
  return res.json({ content });
});

// ---- Auto-complete ----
router.post('/autocomplete', async (req: Request, res: Response) => {
  const { textBefore } = req.body as { textBefore: string };
  if (!textBefore) return res.status(400).json({ error: 'textBefore is required' });
  const suggestion = await gpt.complete(textBefore);
  return res.json({ suggestion });
});

// ---- Improve/rewrite text ----
router.post('/improve', async (req: Request, res: Response) => {
  const { text, instruction } = req.body as { text: string; instruction: string };
  if (!text || !instruction) return res.status(400).json({ error: 'text and instruction are required' });
  const result = await gpt.enhance(text, instruction);
  return res.json({ result });
});

// ---- Generate TOC ----
router.post('/toc', async (req: Request, res: Response) => {
  const { content } = req.body as { content: string };
  if (!content) return res.status(400).json({ error: 'content is required' });
  const toc = await gpt.buildOutline(content);
  return res.json({ toc });
});

export default router;
