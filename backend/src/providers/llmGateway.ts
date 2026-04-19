/**
 * llmGateway.ts — Gateway for MWS GPT API (OpenAI-compatible).
 *
 * Origin: https://api.gpt.mws.ru/v1
 * Models: mws-gpt-alpha, kodify-2.0, cotype-preview-32k, mts-anya, bge-m3
 */

const LLM_ORIGIN = process.env.MWS_GPT_BASE_URL || 'https://api.gpt.mws.ru/v1';
const LLM_SECRET = process.env.MWS_GPT_API_KEY || '';
const DEFAULT_MODEL = process.env.MWS_GPT_MODEL || 'mws-gpt-alpha';

function llmHeaders(): Record<string, string> {
  return {
    Authorization: `Bearer ${LLM_SECRET}`,
    'Content-Type': 'application/json',
  };
}

/* ====== Chat ====== */

export interface Utterance {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatResponse {
  id: string;
  model: string;
  choices: Array<{
    index: number;
    message: { role: string; content: string };
    finish_reason: string;
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

export async function chat(
  messages: Utterance[],
  cfg: {
    model?: string;
    temperature?: number;
    max_tokens?: number;
  } = {},
): Promise<ChatResponse> {
  const resp = await fetch(`${LLM_ORIGIN}/chat/completions`, {
    method: 'POST',
    headers: llmHeaders(),
    body: JSON.stringify({
      model: cfg.model || DEFAULT_MODEL,
      messages,
      temperature: cfg.temperature ?? 0.7,
      max_tokens: cfg.max_tokens ?? 1024,
    }),
  });

  if (!resp.ok) {
    const detail = await resp.text().catch(() => '');
    throw new Error(`MWS GPT API ${resp.status}: ${detail.slice(0, 500)}`);
  }

  return resp.json();
}

/* ====== Convenience helpers for WikiLive ====== */

/** Summarize wiki page content */
export async function summarize(text: string): Promise<string> {
  const result = await chat([
    { role: 'system', content: 'Ты — помощник для wiki-системы MWS Tables. Создавай краткие и точные ответы на русском языке.' },
    { role: 'user', content: `Сделай краткое резюме следующего текста (2-3 предложения):\n\n${text}` },
  ], { temperature: 0.3, max_tokens: 256 });
  return result.choices[0]?.message.content || '';
}

/** Generate wiki page content from title */
export async function generateContent(heading: string, background?: string): Promise<string> {
  const conversation: Utterance[] = [
    { role: 'system', content: 'Ты — помощник для wiki-системы MWS Tables. Генерируй структурированный контент для wiki-страниц на русском языке. Используй заголовки, списки и параграфы.' },
    { role: 'user', content: `Создай содержание для wiki-страницы с заголовком: "${heading}"${background ? `\n\nКонтекст: ${background}` : ''}` },
  ];
  const result = await chat(conversation, { temperature: 0.7, max_tokens: 2048 });
  return result.choices[0]?.message.content || '';
}

/** Auto-complete text while user is typing */
export async function complete(preceding: string): Promise<string> {
  const result = await chat([
    { role: 'system', content: 'Ты — автодополнение для wiki-редактора. Продолжи текст пользователя одним-двумя предложениями. Отвечай ТОЛЬКО продолжением, без пояснений.' },
    { role: 'user', content: preceding.slice(-500) },
  ], { temperature: 0.5, max_tokens: 128 });
  return result.choices[0]?.message.content || '';
}

/** Improve/rewrite selected text */
export async function enhance(fragment: string, directive: string): Promise<string> {
  const result = await chat([
    { role: 'system', content: 'Ты — редактор текста. Выполни инструкцию пользователя над предоставленным текстом. Верни ТОЛЬКО результат, без пояснений.' },
    { role: 'user', content: `Инструкция: ${directive}\n\nТекст:\n${fragment}` },
  ], { temperature: 0.4, max_tokens: 2048 });
  return result.choices[0]?.message.content || '';
}

/** Generate table of contents from page content */
export async function buildOutline(body: string): Promise<string> {
  const result = await chat([
    { role: 'system', content: 'Создай оглавление (table of contents) для wiki-страницы. Верни в формате маркированного списка с заголовками.' },
    { role: 'user', content: body },
  ], { temperature: 0.2, max_tokens: 512 });
  return result.choices[0]?.message.content || '';
}

/** Check if LLM API is available */
export async function verifyLLM(): Promise<{ ok: boolean; models?: string[]; error?: string }> {
  try {
    const resp = await fetch(`${LLM_ORIGIN}/models`, {
      headers: llmHeaders(),
    });
    if (!resp.ok) throw new Error(`Status ${resp.status}`);
    const payload = await resp.json();
    const available = (payload.data || []).map((m: any) => m.id);
    return { ok: true, models: available };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}
