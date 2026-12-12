export interface LlmToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface LlmChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  toolName?: string;
  toolCallId?: string;
}

export interface LlmToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface LlmCompletionResult {
  text: string;
  toolCalls: LlmToolCall[];
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  provider: string;
  model: string;
}

export interface ReceiptOcrExtraction {
  merchant: string;
  amount: string;
  currency: string;
  date: string; // YYYY-MM-DD
  categoryHint: string;
  items: Array<{ name: string; price: string }>;
  confidence: number;
}

export interface LlmProviderAdapter {
  readonly providerName: string;
  readonly modelName: string;
  complete(input: {
    systemPrompt: string;
    messages: LlmChatMessage[];
    tools: LlmToolDefinition[];
  }): Promise<LlmCompletionResult>;
  extractReceipt(input: {
    buffer: Buffer;
    mimeType: string;
    fileName: string;
  }): Promise<ReceiptOcrExtraction>;
}
