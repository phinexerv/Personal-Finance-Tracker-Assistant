import { Injectable } from '@nestjs/common';
import { getEnv } from '../../../config/env';
import type { LlmProviderAdapter } from './llm-provider.interface';
import { MockLlmAdapter } from './mock-llm.adapter';
import { GeminiLlmAdapter, OpenAiLlmAdapter } from './remote-llm.adapters';

@Injectable()
export class LlmAdapterFactory {
  create(): LlmProviderAdapter {
    const env = getEnv();
    if (env.AI_PROVIDER === 'gemini' && env.GEMINI_API_KEY) {
      return new GeminiLlmAdapter(env.GEMINI_API_KEY, env.GEMINI_MODEL);
    }
    if (env.AI_PROVIDER === 'openai' && env.OPENAI_API_KEY) {
      return new OpenAiLlmAdapter(env.OPENAI_API_KEY, env.OPENAI_MODEL);
    }
    return new MockLlmAdapter();
  }
}
