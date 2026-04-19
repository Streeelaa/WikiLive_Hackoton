/**
 * assistantClient.ts — HTTP client for AI features (proxied via backend).
 * All requests go through /api/v1/assistant/* → backend → api.gpt.mws.ru
 */

const ENDPOINT = '/api/v1/assistant';

async function post<T = any>(path: string, payload: any): Promise<T> {
  const resp = await fetch(`${ENDPOINT}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    throw new Error(`Assistant ${resp.status}: ${await resp.text().catch(() => '')}`);
  }
  return resp.json();
}

export async function verifyAssistant(): Promise<{ ok: boolean; models?: string[] }> {
  const resp = await fetch(`${ENDPOINT}/check`);
  return resp.json();
}

export async function summarize(text: string): Promise<string> {
  const { summary } = await post<{ summary: string }>('/summarize', { text });
  return summary;
}

export async function generateContent(title: string, context?: string): Promise<string> {
  const { content } = await post<{ content: string }>('/generate-page', { title, context });
  return content;
}

export async function complete(textBefore: string): Promise<string> {
  const { suggestion } = await post<{ suggestion: string }>('/autocomplete', { textBefore });
  return suggestion;
}

export async function enhance(text: string, instruction: string): Promise<string> {
  const { result } = await post<{ result: string }>('/improve', { text, instruction });
  return result;
}

export async function buildOutline(content: string): Promise<string> {
  const { toc } = await post<{ toc: string }>('/toc', { content });
  return toc;
}

export async function askAssistant(prompt: string, context?: string): Promise<string> {
  const payload = await post<{ choices?: Array<{ message?: { content?: string } }> }>('/chat', {
    messages: [
      {
        role: 'system',
        content: 'Ты AI-ассистент для WikiLive. Отвечай кратко, полезно и по-русски. Если есть контекст документа, учитывай его.',
      },
      {
        role: 'user',
        content: context?.trim()
          ? `Контекст документа:\n${context}\n\nЗапрос пользователя:\n${prompt}`
          : prompt,
      },
    ],
  });

  return payload.choices?.[0]?.message?.content || '';
}
