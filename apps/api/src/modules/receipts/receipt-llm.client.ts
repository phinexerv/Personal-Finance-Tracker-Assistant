import { getEnv } from '../../config/env';

export interface LlmUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface StructuredLlmRequest {
  prompt: string;
  /** JSON schema (subset OpenAPI 3) yang dipakai untuk structured output */
  schema: Record<string, unknown>;
  image?: { buffer: Buffer; mimeType: string };
  temperature?: number;
}

export interface StructuredLlmResult<T> {
  data: T;
  usage: LlmUsage;
}

const GEMINI_FALLBACK_MODELS = [
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-flash-lite-latest',
];

/**
 * Client LLM multimodal untuk agen scan nota.
 * - Gemini: memakai responseSchema (structured output) + inlineData gambar + fallback otomatis jika 503/429/404.
 * - OpenAI: memakai response_format json_object + image_url data URL.
 * - Jika API key belum disetel, `available` = false dan agen memakai mode demo.
 */
export class ReceiptLlmClient {
  readonly provider: 'gemini' | 'openai' | 'mock';
  model: string;
  private readonly apiKey: string;

  constructor() {
    const env = getEnv();
    if (env.GEMINI_API_KEY && (env.AI_PROVIDER === 'gemini' || !env.OPENAI_API_KEY)) {
      this.provider = 'gemini';
      this.model = env.GEMINI_MODEL;
      this.apiKey = env.GEMINI_API_KEY;
    } else if (env.OPENAI_API_KEY) {
      this.provider = 'openai';
      this.model = env.OPENAI_MODEL;
      this.apiKey = env.OPENAI_API_KEY;
    } else {
      this.provider = 'mock';
      this.model = 'demo-heuristic';
      this.apiKey = '';
    }
  }

  get available(): boolean {
    return this.provider !== 'mock';
  }

  async generate<T>(req: StructuredLlmRequest): Promise<StructuredLlmResult<T>> {
    if (this.provider === 'gemini') return this.generateGemini<T>(req);
    if (this.provider === 'openai') return this.generateOpenAi<T>(req);
    throw new Error('LLM belum dikonfigurasi');
  }

  private async generateGemini<T>(req: StructuredLlmRequest): Promise<StructuredLlmResult<T>> {
    const candidates = Array.from(new Set([this.model, ...GEMINI_FALLBACK_MODELS].filter(Boolean)));
    const parts: Array<Record<string, unknown>> = [{ text: req.prompt }];
    if (req.image) {
      parts.push({
        inlineData: { mimeType: req.image.mimeType, data: req.image.buffer.toString('base64') },
      });
    }

    const payload = JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: req.temperature ?? 0.1,
        responseMimeType: 'application/json',
        responseSchema: req.schema,
      },
    });

    let lastError: Error | null = null;
    for (const modelName of candidates) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 18_000);
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          signal: controller.signal,
        });

        if (!res.ok) {
          const detail = await res.text().catch(() => '');
          const err = new Error(`Gemini API error (${res.status}) [${modelName}] ${detail.slice(0, 200)}`);
          lastError = err;
          // Fallback ke model berikutnya jika model sedang sibuk (503), rate limit (429), atau tidak tersedia (404/500)
          if ([404, 429, 500, 502, 503, 504].includes(res.status)) {
            continue;
          }
          throw err;
        }

        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          usageMetadata?: {
            promptTokenCount?: number;
            candidatesTokenCount?: number;
            totalTokenCount?: number;
          };
        };
        const raw = (json.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('');
        this.model = modelName;
        return {
          data: parseJsonLoose<T>(raw),
          usage: {
            promptTokens: json.usageMetadata?.promptTokenCount ?? 0,
            completionTokens: json.usageMetadata?.candidatesTokenCount ?? 0,
            totalTokens: json.usageMetadata?.totalTokenCount ?? 0,
          },
        };
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (lastError.name === 'AbortError' || /timeout|fetch failed|ECONN/i.test(lastError.message)) {
          continue;
        }
        if (/Gemini API error \((404|429|500|502|503|504)\)/.test(lastError.message)) {
          continue;
        }
        throw lastError;
      } finally {
        clearTimeout(timer);
      }
    }

    throw lastError ?? new Error('Semua model Gemini sedang tidak tersedia');
  }

  private async generateOpenAi<T>(req: StructuredLlmRequest): Promise<StructuredLlmResult<T>> {
    const content: Array<Record<string, unknown>> = [
      {
        type: 'text',
        text: `${req.prompt}\n\nSkema JSON yang wajib diikuti:\n${JSON.stringify(req.schema)}`,
      },
    ];
    if (req.image) {
      content.push({
        type: 'image_url',
        image_url: {
          url: `data:${req.image.mimeType};base64,${req.image.buffer.toString('base64')}`,
          detail: 'high',
        },
      });
    }

    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({
        model: this.model,
        temperature: req.temperature ?? 0.1,
        response_format: { type: 'json_object' },
        messages: [{ role: 'user', content }],
      }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`OpenAI API error (${res.status}) ${detail.slice(0, 200)}`);
    }

    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    };
    return {
      data: parseJsonLoose<T>(json.choices?.[0]?.message?.content ?? '{}'),
      usage: {
        promptTokens: json.usage?.prompt_tokens ?? 0,
        completionTokens: json.usage?.completion_tokens ?? 0,
        totalTokens: json.usage?.total_tokens ?? 0,
      },
    };
  }
}

function parseJsonLoose<T>(raw: string): T {
  const trimmed = raw.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as T;
    }
    throw new Error('Respons AI bukan JSON yang valid');
  }
}
