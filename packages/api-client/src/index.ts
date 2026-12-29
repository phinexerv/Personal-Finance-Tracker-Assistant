import type {
  ApiResponse,
  AssistantSseEvent,
  CreateAccountInput,
  CreateBillInput,
  CreateCategoryInput,
  CreateGoalContributionInput,
  CreateGoalInput,
  CreateTransactionInput,
  CreateTransferInput,
  CreateTravelExpenseInput,
  CreateTravelItineraryItemInput,
  CreateTravelSettlementInput,
  CreateTravelTripInput,
  ConfirmEmailTransactionInput,
  ConnectGmailTokenInput,
  ConnectImapEmailAccountInput,
  ImapProviderPreset,
  ImportUserDataInput,
  LoginInput,
  PaginationMeta,
  ParseManualEmailInput,
  ParsedBankEmailResult,
  RegisterInput,
  SyncEmailAccountInput,
  TravelExpenseRecord,
  TravelItineraryRecord,
  TravelSettlementRecord,
  TravelTripAnalytics,
  TravelTripRecord,
  UpdateAccountInput,
  UpdateEmailAccountInput,
  UpdateSettingsInput,
  UpdateTransactionInput,
  UpdateTravelExpenseInput,
  UpdateTravelItineraryItemInput,
  UpdateTravelTripInput,
  UpsertBudgetInput,
} from '@fintrack/shared';

export interface EmailAccountDto {
  id: string;
  email: string;
  label: string;
  provider: string;
  status: 'ACTIVE' | 'PAUSED' | 'ERROR';
  imapHost: string | null;
  imapPort: number | null;
  imapSecure: boolean;
  defaultAccountId: string | null;
  defaultAccount: {
    id: string;
    name: string;
    currency: string;
    institutionName: string | null;
  } | null;
  autoImport: boolean;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  totalParsedCount: number;
  itemsCount: number;
  isLoginEmail?: boolean;
  createdAt: string;
}

export interface EmailParsedTransactionDto {
  id: string;
  emailAccountId: string | null;
  emailAccount: { id: string; email: string; label: string; provider: string } | null;
  linkedTransactionId: string | null;
  senderEmail: string;
  subject: string;
  receivedAt: string;
  rawSnippet: string | null;
  detectedBank: string;
  institutionId: string | null;
  institutionType: string;
  bankColor: string;
  type: 'INCOME' | 'EXPENSE';
  amount: string;
  currency: string;
  transactionDate: string;
  merchant: string;
  referenceNumber: string | null;
  accountMask: string | null;
  note: string | null;
  suggestedAccountId: string | null;
  suggestedCategoryId: string | null;
  confidence: number;
  status: 'PENDING' | 'IMPORTED' | 'IGNORED' | 'DUPLICATE';
}

export interface EmailSyncResultDto {
  emailAccountId: string;
  email: string;
  scannedMessages: number;
  detectedCount: number;
  autoImportedCount: number;
  duplicateCount: number;
  skippedNoiseCount: number;
  sampleScanned?: Array<{ from: string; subject: string }>;
}

export interface TravelTripWithAnalyticsDto extends TravelTripRecord {
  analytics: TravelTripAnalytics;
}

export interface ReceiptLineItemDto {
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface ReceiptAgentStepDto {
  id: 'extract' | 'verify' | 'reflect' | 'memory' | 'categorize' | 'wallet' | 'duplicate';
  label: string;
  status: 'done' | 'warning' | 'skipped';
  detail: string;
  durationMs: number;
}

export interface ReceiptScanResultDto {
  receipt: {
    isReceipt: boolean;
    merchant: string;
    merchantAddress: string | null;
    date: string | null;
    time: string | null;
    currency: string;
    items: ReceiptLineItemDto[];
    subtotal: number | null;
    tax: number | null;
    serviceCharge: number | null;
    discount: number | null;
    rounding: number | null;
    total: number | null;
    paymentMethod: string | null;
    receiptNumber: string | null;
    suggestedCategoryId: string | null;
    categoryReason: string | null;
    confidence: number;
  };
  validation: {
    itemsSum: number;
    computedTotal: number;
    declaredTotal: number | null;
    difference: number;
    consistent: boolean;
    correctedByAgent: boolean;
  };
  suggestion: {
    type: 'EXPENSE';
    amount: string;
    currency: string;
    date: string;
    merchant: string;
    note: string;
    categoryId: string | null;
    categoryName: string | null;
    categorySource: 'memory' | 'ai' | 'keyword' | 'fallback';
    accountId: string | null;
    accountName: string | null;
    accountSource: 'payment-method' | 'most-used' | 'fallback';
  };
  duplicates: Array<{ id: string; date: string; amount: string; merchant: string | null }>;
  warnings: string[];
  agent: {
    mode: 'ai' | 'demo';
    provider: string;
    model: string;
    steps: ReceiptAgentStepDto[];
    usage: { promptTokens: number; completionTokens: number; totalTokens: number };
    durationMs: number;
  };
}

export interface ReceiptAiStatusDto {
  aiEnabled: boolean;
  provider: 'gemini' | 'openai' | 'mock';
  model: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn?: string;
}

export interface TokenStorage {
  getTokens(): Promise<AuthTokens | null> | AuthTokens | null;
  setTokens(tokens: AuthTokens | null): Promise<void> | void;
}

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Array<{ field?: string; message: string }>,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export interface FinTrackClientConfig {
  baseUrl: string;
  tokenStorage: TokenStorage;
  onUnauthorized?: () => void;
}

export class FinTrackApiClient {
  private readonly baseUrl: string;
  private readonly storage: TokenStorage;
  private readonly onUnauthorized?: () => void;

  constructor(config: FinTrackClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/$/, '');
    this.storage = config.tokenStorage;
    this.onUnauthorized = config.onUnauthorized;
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
    allowRetry = true,
  ): Promise<{ data: T; meta?: PaginationMeta }> {
    const tokens = await this.storage.getTokens();
    const headers = new Headers(init.headers);
    if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (tokens?.accessToken) {
      headers.set('Authorization', `Bearer ${tokens.accessToken}`);
    }

    const res = await fetch(`${this.baseUrl}${path}`, { ...init, headers });

    if (res.status === 401 && allowRetry && tokens?.refreshToken) {
      const refreshed = await this.tryRefresh(tokens.refreshToken);
      if (refreshed) {
        return this.request<T>(path, init, false);
      }
      await this.storage.setTokens(null);
      this.onUnauthorized?.();
    }

    const json = (await res.json()) as ApiResponse<T, PaginationMeta>;
    if (!res.ok || !json.success) {
      const err = !json.success ? json.error : { code: 'HTTP_ERROR', message: res.statusText };
      throw new ApiClientError(res.status, err.code, err.message, err.details);
    }

    return { data: json.data, meta: json.meta };
  }

  private async tryRefresh(refreshToken: string): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) return false;
      const json = (await res.json()) as ApiResponse<{ tokens: AuthTokens }>;
      if (!json.success) return false;
      await this.storage.setTokens(json.data.tokens);
      return true;
    } catch {
      return false;
    }
  }

  // ---- AUTH ----
  async register(input: RegisterInput) {
    const res = await this.request<{ user: Record<string, unknown>; tokens: AuthTokens }>(
      '/auth/register',
      { method: 'POST', body: JSON.stringify(input) },
      false,
    );
    await this.storage.setTokens(res.data.tokens);
    return res.data;
  }

  async login(input: LoginInput) {
    const res = await this.request<{ user: Record<string, unknown>; tokens: AuthTokens }>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify(input) },
      false,
    );
    await this.storage.setTokens(res.data.tokens);
    return res.data;
  }

  getAuthProviders() {
    return this.request<{
      google: boolean;
      facebook: boolean;
      emailOtp: boolean;
      passkey: boolean;
    }>('/auth/providers', { method: 'GET' }, false).then((r) => r.data);
  }

  requestEmailOtp(email: string, purpose: 'LOGIN' | 'REGISTER' = 'LOGIN') {
    return this.request<{
      sent: boolean;
      email: string;
      expiresInSeconds: number;
      deliveryMode: 'email' | 'preview';
      previewOtp?: string;
    }>(
      '/auth/otp/request',
      { method: 'POST', body: JSON.stringify({ email, purpose }) },
      false,
    ).then((r) => r.data);
  }

  async verifyEmailOtp(email: string, code: string, deviceName = 'Web Browser (OTP)') {
    const res = await this.request<{ user: Record<string, unknown>; tokens: AuthTokens }>(
      '/auth/otp/verify',
      { method: 'POST', body: JSON.stringify({ email, code, deviceName }) },
      false,
    );
    await this.storage.setTokens(res.data.tokens);
    return res.data;
  }

  async googleLogin(idToken: string, deviceName = 'Google OAuth') {
    const res = await this.request<{ user: Record<string, unknown>; tokens: AuthTokens }>(
      '/auth/google',
      { method: 'POST', body: JSON.stringify({ idToken, deviceName }) },
      false,
    );
    await this.storage.setTokens(res.data.tokens);
    return res.data;
  }

  async facebookLogin(accessToken: string, deviceName = 'Facebook OAuth') {
    const res = await this.request<{ user: Record<string, unknown>; tokens: AuthTokens }>(
      '/auth/facebook',
      { method: 'POST', body: JSON.stringify({ accessToken, deviceName }) },
      false,
    );
    await this.storage.setTokens(res.data.tokens);
    return res.data;
  }

  passkeyRegisterOptions() {
    return this.request<{
      challenge: string;
      challengeToken: string;
      user: { id: string; email: string; fullName: string };
    }>('/auth/passkey/register-options', { method: 'POST' }).then((r) => r.data);
  }

  passkeyRegisterVerify(input: {
    challengeToken: string;
    credentialId: string;
    publicKeySpki: string;
    clientDataJSON: string;
    label?: string;
  }) {
    return this.request<{ registered: boolean; credentialId: string; label: string }>(
      '/auth/passkey/register-verify',
      { method: 'POST', body: JSON.stringify(input) },
    ).then((r) => r.data);
  }

  passkeyList() {
    return this.request<
      Array<{ id: string; credentialId: string; label: string; createdAt: string }>
    >('/auth/passkey/list', { method: 'GET' }).then((r) => r.data);
  }

  passkeyRevoke(id: string) {
    return this.request<{ revoked: boolean; id: string }>('/auth/passkey/revoke', {
      method: 'POST',
      body: JSON.stringify({ id }),
    }).then((r) => r.data);
  }

  passkeyLoginOptions(email?: string) {
    return this.request<{
      challenge: string;
      challengeToken: string;
      allowCredentialIds: string[];
    }>(
      '/auth/passkey/login-options',
      { method: 'POST', body: JSON.stringify({ email }) },
      false,
    ).then((r) => r.data);
  }

  async passkeyLoginVerify(input: {
    challengeToken: string;
    credentialId: string;
    clientDataJSON: string;
    authenticatorData: string;
    signature: string;
    deviceName?: string;
  }) {
    const res = await this.request<{ user: Record<string, unknown>; tokens: AuthTokens }>(
      '/auth/passkey/login-verify',
      { method: 'POST', body: JSON.stringify(input) },
      false,
    );
    await this.storage.setTokens(res.data.tokens);
    return res.data;
  }

  async logout() {
    const tokens = await this.storage.getTokens();
    if (tokens?.refreshToken) {
      await this.request('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken: tokens.refreshToken }),
      }).catch(() => undefined);
    }
    await this.storage.setTokens(null);
  }

  async logoutAll() {
    const res = await this.request<{ message: string }>('/auth/logout-all', { method: 'POST' });
    await this.storage.setTokens(null);
    return res.data;
  }

  forgotPassword(email: string) {
    return this.request<{ message: string }>(
      '/auth/forgot-password',
      { method: 'POST', body: JSON.stringify({ email }) },
      false,
    ).then((r) => r.data);
  }

  getMe() {
    return this.request<Record<string, unknown>>('/auth/me').then((r) => r.data);
  }

  // ---- ACCOUNTS ----
  getAccounts(includeArchived = false) {
    return this.request<{
      accounts: Array<Record<string, unknown>>;
      totalsByCurrency: Record<string, string>;
    }>(`/accounts?includeArchived=${includeArchived}`).then((r) => r.data);
  }

  createAccount(input: CreateAccountInput) {
    return this.request<Record<string, unknown>>('/accounts', {
      method: 'POST',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  updateAccount(id: string, input: UpdateAccountInput) {
    return this.request<Record<string, unknown>>(`/accounts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  deleteAccount(id: string) {
    return this.request<{ deleted: boolean }>(`/accounts/${id}`, { method: 'DELETE' }).then(
      (r) => r.data,
    );
  }

  // ---- CATEGORIES ----
  getCategories(type?: 'INCOME' | 'EXPENSE') {
    const qs = type ? `?type=${type}` : '';
    return this.request<Array<Record<string, unknown>>>(`/categories${qs}`).then((r) => r.data);
  }

  createCategory(input: CreateCategoryInput) {
    return this.request<Record<string, unknown>>('/categories', {
      method: 'POST',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  // ---- TRANSACTIONS & TRANSFERS ----
  getTransactions(params: Record<string, string | number | undefined> = {}) {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '') sp.set(k, String(v));
    }
    const qs = sp.toString() ? `?${sp.toString()}` : '';
    return this.request<Array<Record<string, unknown>>>(`/transactions${qs}`);
  }

  createTransaction(input: CreateTransactionInput) {
    return this.request<Record<string, unknown>>('/transactions', {
      method: 'POST',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  updateTransaction(id: string, input: UpdateTransactionInput) {
    return this.request<Record<string, unknown>>(`/transactions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  deleteTransaction(id: string) {
    return this.request<{ deleted: boolean }>(`/transactions/${id}`, { method: 'DELETE' }).then(
      (r) => r.data,
    );
  }

  createTransfer(input: CreateTransferInput) {
    return this.request<Record<string, unknown>>('/transactions/transfer', {
      method: 'POST',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  // ---- BUDGETS ----
  getBudgets(month?: number, year?: number) {
    const sp = new URLSearchParams();
    if (month) sp.set('month', String(month));
    if (year) sp.set('year', String(year));
    const qs = sp.toString() ? `?${sp.toString()}` : '';
    return this.request<Array<Record<string, unknown>>>(`/budgets${qs}`).then((r) => r.data);
  }

  upsertBudget(input: UpsertBudgetInput) {
    return this.request<Record<string, unknown>>('/budgets', {
      method: 'POST',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  // ---- GOALS ----
  getGoals() {
    return this.request<Array<Record<string, unknown>>>('/goals').then((r) => r.data);
  }

  createGoal(input: CreateGoalInput) {
    return this.request<Record<string, unknown>>('/goals', {
      method: 'POST',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  updateGoal(
    goalId: string,
    input: Partial<CreateGoalInput> & { status?: 'ACTIVE' | 'COMPLETED' | 'PAUSED' | 'CANCELLED' },
  ) {
    return this.request<Record<string, unknown>>(`/goals/${goalId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  deleteGoal(goalId: string) {
    return this.request<{ deleted: boolean; id: string }>(`/goals/${goalId}`, {
      method: 'DELETE',
    }).then((r) => r.data);
  }

  addGoalContribution(goalId: string, input: CreateGoalContributionInput) {
    return this.request<Record<string, unknown>>(`/goals/${goalId}/contributions`, {
      method: 'POST',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  // ---- BILLS ----
  getBills() {
    return this.request<Array<Record<string, unknown>>>('/bills').then((r) => r.data);
  }

  createBill(input: CreateBillInput) {
    return this.request<Record<string, unknown>>('/bills', {
      method: 'POST',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  payBill(id: string, body: { accountId?: string; categoryId?: string } = {}) {
    return this.request<Record<string, unknown>>(`/bills/${id}/pay`, {
      method: 'POST',
      body: JSON.stringify(body),
    }).then((r) => r.data);
  }

  updateBill(id: string, input: Partial<CreateBillInput>) {
    return this.request<Record<string, unknown>>(`/bills/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  deleteBill(id: string) {
    return this.request<{ deleted: boolean; id: string }>(`/bills/${id}`, {
      method: 'DELETE',
    }).then((r) => r.data);
  }

  // ---- REPORTS & IMPORTS ----
  getDashboard(month?: number, year?: number) {
    const sp = new URLSearchParams();
    if (month) sp.set('month', String(month));
    if (year) sp.set('year', String(year));
    const qs = sp.toString() ? `?${sp.toString()}` : '';
    return this.request<Record<string, unknown>>(`/reports/dashboard${qs}`).then((r) => r.data);
  }

  getExportUrl(format: 'csv' | 'pdf', params: Record<string, string | undefined> = {}): string {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v) sp.set(k, v);
    }
    return `${this.baseUrl}/reports/export/${format}${sp.toString() ? `?${sp.toString()}` : ''}`;
  }

  previewCsvImport(formData: FormData) {
    return this.request<Record<string, unknown>>('/imports/csv/preview', {
      method: 'POST',
      body: formData,
    }).then((r) => r.data);
  }

  commitCsvImport(formData: FormData) {
    return this.request<Record<string, unknown>>('/imports/csv/commit', {
      method: 'POST',
      body: formData,
    }).then((r) => r.data);
  }

  // ---- AI ASSISTANT ----
  getConversations() {
    return this.request<Array<Record<string, unknown>>>('/assistant/conversations').then(
      (r) => r.data,
    );
  }

  getConversationMessages(conversationId: string) {
    return this.request<Record<string, unknown>>(
      `/assistant/conversations/${conversationId}/messages`,
    ).then((r) => r.data);
  }

  getProactiveInsights() {
    return this.request<Record<string, unknown>>('/assistant/insights').then((r) => r.data);
  }

  confirmAssistantAction(actionId: string) {
    return this.request<Record<string, unknown>>(`/assistant/actions/${actionId}/confirm`, {
      method: 'POST',
    }).then((r) => r.data);
  }

  rejectAssistantAction(actionId: string) {
    return this.request<Record<string, unknown>>(`/assistant/actions/${actionId}/reject`, {
      method: 'POST',
    }).then((r) => r.data);
  }

  ocrReceipt(formData: FormData) {
    return this.request<Record<string, unknown>>('/assistant/ocr-receipt', {
      method: 'POST',
      body: formData,
    }).then((r) => r.data);
  }

  // ---- RECEIPT AI AGENT ----
  getReceiptAiStatus() {
    return this.request<ReceiptAiStatusDto>('/receipts/status').then((r) => r.data);
  }

  scanReceipt(formData: FormData) {
    return this.request<ReceiptScanResultDto>('/receipts/scan', {
      method: 'POST',
      body: formData,
    }).then((r) => r.data);
  }

  confirmScannedReceipt(input: CreateTransactionInput) {
    return this.request<Record<string, unknown>>('/receipts/confirm', {
      method: 'POST',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  async streamAssistantChat(
    input: { conversationId?: string; message: string },
    onEvent: (event: AssistantSseEvent) => void,
  ): Promise<void> {
    const tokens = await this.storage.getTokens();
    const res = await fetch(`${this.baseUrl}/assistant/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(tokens?.accessToken ? { Authorization: `Bearer ${tokens.accessToken}` } : {}),
      },
      body: JSON.stringify(input),
    });

    if (!res.ok) {
      throw new ApiClientError(res.status, 'CHAT_ERROR', 'Gagal terhubung ke FinTrack Assistant');
    }

    if (!res.body) {
      const text = await res.text();
      this.parseSseChunk(text, onEvent);
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split('\n\n');
      buffer = parts.pop() ?? '';
      for (const block of parts) {
        this.parseSseChunk(block, onEvent);
      }
    }
    if (buffer.trim()) {
      this.parseSseChunk(buffer, onEvent);
    }
  }

  private parseSseChunk(block: string, onEvent: (event: AssistantSseEvent) => void): void {
    for (const line of block.split(/\r?\n/)) {
      if (!line.startsWith('data:')) continue;
      const raw = line.slice(5).trim();
      if (!raw) continue;
      try {
        onEvent(JSON.parse(raw) as AssistantSseEvent);
      } catch {
        // abaikan event malformed
      }
    }
  }

  // ---- SETTINGS ----
  getSettings() {
    return this.request<Record<string, unknown>>('/settings').then((r) => r.data);
  }

  updateSettings(input: UpdateSettingsInput) {
    return this.request<Record<string, unknown>>('/settings', {
      method: 'PATCH',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  deleteAccountPermanently(confirmationText: string, password?: string) {
    return this.request<{ deleted: boolean; message: string }>('/settings/account', {
      method: 'DELETE',
      body: JSON.stringify({ confirmationText, password }),
    }).then((r) => r.data);
  }

  importAccountBackup(input: ImportUserDataInput) {
    return this.request<{
      imported: boolean;
      restored: {
        mode: 'REPLACE' | 'MERGE';
        accounts: number;
        categories: number;
        tags: number;
        transfers: number;
        recurringRules: number;
        bills: number;
        transactions: number;
        budgets: number;
        goals: number;
        travelTrips: number;
      };
    }>('/settings/import-data', {
      method: 'POST',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  // ---- TRAVEL BUDGET ----
  getTravelTrips() {
    return this.request<TravelTripWithAnalyticsDto[]>('/travel/trips').then((r) => r.data);
  }

  getTravelTrip(tripId: string) {
    return this.request<TravelTripWithAnalyticsDto>(`/travel/trips/${tripId}`).then((r) => r.data);
  }

  createTravelTrip(input: CreateTravelTripInput) {
    return this.request<TravelTripWithAnalyticsDto>('/travel/trips', {
      method: 'POST',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  updateTravelTrip(tripId: string, input: UpdateTravelTripInput) {
    return this.request<TravelTripWithAnalyticsDto>(`/travel/trips/${tripId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  deleteTravelTrip(tripId: string) {
    return this.request<{ deleted: boolean; id: string }>(`/travel/trips/${tripId}`, {
      method: 'DELETE',
    }).then((r) => r.data);
  }

  addTravelExpense(tripId: string, input: CreateTravelExpenseInput) {
    return this.request<TravelExpenseRecord>(`/travel/trips/${tripId}/expenses`, {
      method: 'POST',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  updateTravelExpense(tripId: string, expenseId: string, input: UpdateTravelExpenseInput) {
    return this.request<TravelExpenseRecord>(`/travel/trips/${tripId}/expenses/${expenseId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  deleteTravelExpense(tripId: string, expenseId: string) {
    return this.request<{ deleted: boolean; id: string }>(
      `/travel/trips/${tripId}/expenses/${expenseId}`,
      { method: 'DELETE' },
    ).then((r) => r.data);
  }

  addTravelItineraryItem(tripId: string, input: CreateTravelItineraryItemInput) {
    return this.request<TravelItineraryRecord>(`/travel/trips/${tripId}/itinerary`, {
      method: 'POST',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  updateTravelItineraryItem(
    tripId: string,
    itemId: string,
    input: UpdateTravelItineraryItemInput,
  ) {
    return this.request<TravelItineraryRecord>(`/travel/trips/${tripId}/itinerary/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  deleteTravelItineraryItem(tripId: string, itemId: string) {
    return this.request<{ deleted: boolean; id: string }>(
      `/travel/trips/${tripId}/itinerary/${itemId}`,
      { method: 'DELETE' },
    ).then((r) => r.data);
  }

  addTravelSettlement(tripId: string, input: CreateTravelSettlementInput) {
    return this.request<TravelSettlementRecord>(`/travel/trips/${tripId}/settlements`, {
      method: 'POST',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  deleteTravelSettlement(tripId: string, settlementId: string) {
    return this.request<{ deleted: boolean; id: string }>(
      `/travel/trips/${tripId}/settlements/${settlementId}`,
      { method: 'DELETE' },
    ).then((r) => r.data);
  }

  // ---- EMAIL SYNC (MULTI-ACCOUNT BANK EMAIL READER) ----
  getEmailSyncCapabilities() {
    return this.request<{
      gmailOAuthEnabled: boolean;
      gmailGisEnabled: boolean;
      imapEnabled: boolean;
      loginEmail: string | null;
      authProvider: string;
      primaryAccountId: string | null;
      primaryConnected: boolean;
      primaryNeedsReauth: boolean;
      presets: ImapProviderPreset[];
    }>('/email-sync/capabilities').then((r) => r.data);
  }

  connectGmailAccessToken(input: ConnectGmailTokenInput) {
    return this.request<{
      account: EmailAccountDto;
      syncResult: EmailSyncResultDto | null;
    }>('/email-sync/connect-gmail-token', {
      method: 'POST',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  autoSyncLoginEmail(force = false) {
    return this.request<{
      loginEmail: string | null;
      hasPrimaryConnected: boolean;
      primaryNeedsReauth: boolean;
      syncedAccounts: number;
      totalNewDetected: number;
      totalAutoImported: number;
      pendingCount: number;
      detectedBanks: string[];
    }>('/email-sync/auto-sync', {
      method: 'POST',
      body: JSON.stringify({ force }),
    }).then((r) => r.data);
  }

  getEmailAccounts() {
    return this.request<EmailAccountDto[]>('/email-sync/accounts').then((r) => r.data);
  }

  connectImapEmailAccount(input: ConnectImapEmailAccountInput) {
    return this.request<EmailAccountDto>('/email-sync/accounts/imap', {
      method: 'POST',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  getGmailOAuthUrl(label?: string) {
    const qs = label ? `?label=${encodeURIComponent(label)}` : '';
    return this.request<{ url: string }>(`/email-sync/oauth/gmail/url${qs}`).then((r) => r.data);
  }

  updateEmailAccount(id: string, input: UpdateEmailAccountInput) {
    return this.request<EmailAccountDto>(`/email-sync/accounts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  deleteEmailAccount(id: string) {
    return this.request<{ deleted: boolean; id: string }>(`/email-sync/accounts/${id}`, {
      method: 'DELETE',
    }).then((r) => r.data);
  }

  syncEmailAccount(id: string, input: Partial<SyncEmailAccountInput> = {}) {
    return this.request<EmailSyncResultDto>(`/email-sync/accounts/${id}/sync`, {
      method: 'POST',
      body: JSON.stringify({
        daysBack: input.daysBack ?? 14,
        maxMessages: input.maxMessages ?? 35,
      }),
    }).then((r) => r.data);
  }

  parseManualBankEmail(input: ParseManualEmailInput) {
    return this.request<{
      parsed: ParsedBankEmailResult;
      savedItem: EmailParsedTransactionDto | null;
    }>('/email-sync/parse-manual', {
      method: 'POST',
      body: JSON.stringify(input),
    }).then((r) => r.data);
  }

  getEmailParsedItems(params: Record<string, string | number | undefined> = {}) {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '') sp.set(k, String(v));
    }
    const qs = sp.toString() ? `?${sp.toString()}` : '';
    return this.request<EmailParsedTransactionDto[]>(`/email-sync/items${qs}`).then((r) => r.data);
  }

  confirmEmailParsedItem(id: string, input: ConfirmEmailTransactionInput) {
    return this.request<{ item: EmailParsedTransactionDto; transactionId: string }>(
      `/email-sync/items/${id}/confirm`,
      { method: 'POST', body: JSON.stringify(input) },
    ).then((r) => r.data);
  }

  confirmAllEmailParsedItems() {
    return this.request<{ importedCount: number; skippedCount: number }>(
      '/email-sync/items/confirm-all',
      { method: 'POST' },
    ).then((r) => r.data);
  }

  ignoreEmailParsedItem(id: string) {
    return this.request<EmailParsedTransactionDto>(`/email-sync/items/${id}/ignore`, {
      method: 'POST',
    }).then((r) => r.data);
  }

  deleteEmailParsedItem(id: string) {
    return this.request<{ deleted: boolean; id: string }>(`/email-sync/items/${id}`, {
      method: 'DELETE',
    }).then((r) => r.data);
  }
}
