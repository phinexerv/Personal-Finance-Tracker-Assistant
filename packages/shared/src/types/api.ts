export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccessResponse<T, M = PaginationMeta | undefined> {
  success: true;
  data: T;
  meta?: M;
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
    requestId?: string;
  };
}

export type ApiResponse<T, M = PaginationMeta | undefined> =
  | ApiSuccessResponse<T, M>
  | ApiErrorResponse;

export type AssistantSseEvent =
  | { type: 'meta'; conversationId: string; messageId: string }
  | { type: 'token'; delta: string }
  | { type: 'tool_start'; toolName: string }
  | { type: 'tool_end'; toolName: string }
  | {
      type: 'action_required';
      actionId: string;
      actionType: string;
      previewSummary: string;
      payload: Record<string, unknown>;
      expiresAt: string;
    }
  | { type: 'done'; messageId: string; usage?: { promptTokens: number; completionTokens: number; totalTokens: number } }
  | { type: 'error'; code: string; message: string };
