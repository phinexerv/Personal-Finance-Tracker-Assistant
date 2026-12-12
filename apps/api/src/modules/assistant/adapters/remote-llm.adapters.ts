import type {
  LlmChatMessage,
  LlmCompletionResult,
  LlmProviderAdapter,
  LlmToolCall,
  LlmToolDefinition,
  ReceiptOcrExtraction,
} from './llm-provider.interface';

export class GeminiLlmAdapter implements LlmProviderAdapter {
  readonly providerName = 'gemini';

  constructor(
    private readonly apiKey: string,
    readonly modelName: string,
  ) {}

  async complete(input: {
    systemPrompt: string;
    messages: LlmChatMessage[];
    tools: LlmToolDefinition[];
  }): Promise<LlmCompletionResult> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.modelName)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;

    const contents = input.messages
      .filter((m) => m.role !== 'system')
      .map((m) => {
        if (m.role === 'tool') {
          return {
            role: 'function',
            parts: [
              {
                functionResponse: {
                  name: m.toolName ?? 'tool',
                  response: { result: m.content },
                },
              },
            ],
          };
        }
        return {
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        };
      });

    const body = {
      systemInstruction: { parts: [{ text: input.systemPrompt }] },
      contents,
      tools: input.tools.length
        ? [
            {
              functionDeclarations: input.tools.map((t) => ({
                name: t.name,
                description: t.description,
                parameters: t.parameters,
              })),
            },
          ]
        : undefined,
      generationConfig: { temperature: 0.2 },
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      throw new Error(`Gemini API error (${res.status})`);
    }

    const json = (await res.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{
            text?: string;
            functionCall?: { name: string; args?: Record<string, unknown> };
          }>;
        };
      }>;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        totalTokenCount?: number;
      };
    };

    const parts = json.candidates?.[0]?.content?.parts ?? [];
    const textParts: string[] = [];
    const toolCalls: LlmToolCall[] = [];

    parts.forEach((p, idx) => {
      if (p.text) textParts.push(p.text);
      if (p.functionCall) {
        toolCalls.push({
          id: `gemini_call_${Date.now()}_${idx}`,
          name: p.functionCall.name,
          arguments: p.functionCall.args ?? {},
        });
      }
    });

    return {
      text: textParts.join('\n').trim(),
      toolCalls,
      usage: {
        promptTokens: json.usageMetadata?.promptTokenCount ?? 0,
        completionTokens: json.usageMetadata?.candidatesTokenCount ?? 0,
        totalTokens: json.usageMetadata?.totalTokenCount ?? 0,
      },
      provider: this.providerName,
      model: this.modelName,
    };
  }

  async extractReceipt(input: {
    buffer: Buffer;
    mimeType: string;
    fileName: string;
  }): Promise<ReceiptOcrExtraction> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.modelName)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;
    const prompt =
      'Ekstrak informasi struk belanja Indonesia ini ke format JSON ketat: ' +
      '{"merchant": string, "amount": string angka desimal tanpa pemisah ribuan misal "35000.00", "currency": "IDR", "date": "YYYY-MM-DD", "categoryHint": string, "items": [{"name": string, "price": string}], "confidence": number 0-1}. Jawab HANYA JSON valid.';

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: input.mimeType,
                  data: input.buffer.toString('base64'),
                },
              },
            ],
          },
        ],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
      }),
    });

    if (!res.ok) {
      throw new Error(`Gemini Vision API error (${res.status})`);
    }
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const raw = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}';
    const parsed = JSON.parse(raw) as Partial<ReceiptOcrExtraction>;
    return {
      merchant: parsed.merchant ?? 'Merchant Struk',
      amount: String(parsed.amount ?? '0.00'),
      currency: parsed.currency ?? 'IDR',
      date: parsed.date ?? new Date().toISOString().slice(0, 10),
      categoryHint: parsed.categoryHint ?? 'Pengeluaran Lainnya',
      items: Array.isArray(parsed.items) ? parsed.items : [],
      confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.85,
    };
  }
}

export class OpenAiLlmAdapter implements LlmProviderAdapter {
  readonly providerName = 'openai';

  constructor(
    private readonly apiKey: string,
    readonly modelName: string,
  ) {}

  async complete(input: {
    systemPrompt: string;
    messages: LlmChatMessage[];
    tools: LlmToolDefinition[];
  }): Promise<LlmCompletionResult> {
    const messages = [
      { role: 'system', content: input.systemPrompt },
      ...input.messages
        .filter((m) => m.role !== 'system')
        .map((m) =>
          m.role === 'tool'
            ? { role: 'tool', tool_call_id: m.toolCallId ?? 'call_0', content: m.content }
            : { role: m.role, content: m.content },
        ),
    ];

    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.modelName,
        temperature: 0.2,
        messages,
        tools: input.tools.length
          ? input.tools.map((t) => ({
              type: 'function',
              function: { name: t.name, description: t.description, parameters: t.parameters },
            }))
          : undefined,
      }),
    });

    if (!res.ok) {
      throw new Error(`OpenAI API error (${res.status})`);
    }

    const json = (await res.json()) as {
      choices?: Array<{
        message?: {
          content?: string | null;
          tool_calls?: Array<{ id: string; function: { name: string; arguments: string } }>;
        };
      }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    };

    const msg = json.choices?.[0]?.message;
    const toolCalls: LlmToolCall[] = (msg?.tool_calls ?? []).map((tc) => ({
      id: tc.id,
      name: tc.function.name,
      arguments: JSON.parse(tc.function.arguments || '{}') as Record<string, unknown>,
    }));

    return {
      text: msg?.content ?? '',
      toolCalls,
      usage: {
        promptTokens: json.usage?.prompt_tokens ?? 0,
        completionTokens: json.usage?.completion_tokens ?? 0,
        totalTokens: json.usage?.total_tokens ?? 0,
      },
      provider: this.providerName,
      model: this.modelName,
    };
  }

  async extractReceipt(input: {
    buffer: Buffer;
    mimeType: string;
    fileName: string;
  }): Promise<ReceiptOcrExtraction> {
    const dataUrl = `data:${input.mimeType};base64,${input.buffer.toString('base64')}`;
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.modelName,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: 'Ekstrak struk ini ke JSON: {"merchant": string, "amount": string angka desimal misal "35000.00", "currency": "IDR", "date": "YYYY-MM-DD", "categoryHint": string, "items": [{"name": string, "price": string}], "confidence": number}.',
              },
              { type: 'image_url', image_url: { url: dataUrl } },
            ],
          },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`OpenAI Vision API error (${res.status})`);
    }
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const parsed = JSON.parse(json.choices?.[0]?.message?.content ?? '{}') as Partial<ReceiptOcrExtraction>;
    return {
      merchant: parsed.merchant ?? 'Merchant Struk',
      amount: String(parsed.amount ?? '0.00'),
      currency: parsed.currency ?? 'IDR',
      date: parsed.date ?? new Date().toISOString().slice(0, 10),
      categoryHint: parsed.categoryHint ?? 'Pengeluaran Lainnya',
      items: Array.isArray(parsed.items) ? parsed.items : [],
      confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.85,
    };
  }
}
