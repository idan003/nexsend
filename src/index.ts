import type {
  ApiError,
  ApiKey,
  ApiKeyCreateInput,
  ApiKeyCreateResult,
  DnsSetupResult,
  Domain,
  DomainCreateResult,
  DomainVerifyResult,
  EmailDetail,
  EmailList,
  Result,
  SendEmailInput,
  SendEmailResult,
  SendOptions,
  Suppression,
  NexSendOptions,
} from "./types.js";

export * from "./types.js";

/** @deprecated renamed to {@link NexSend} */
export { NexSend as CloudMail };

const DEFAULT_BASE = "https://dev-api.nexb.me";

interface RequestOptions {
  method: string;
  path: string;
  body?: unknown;
  headers?: Record<string, string>;
  /** Whether this request is safe to retry without an idempotency key. */
  idempotent?: boolean;
}

export class NexSend {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly maxRetries: number;
  private readonly fetchImpl: typeof fetch;

  readonly emails: EmailsApi;
  readonly domains: DomainsApi;
  readonly apiKeys: ApiKeysApi;
  readonly suppressions: SuppressionsApi;

  constructor(opts: NexSendOptions) {
    if (!opts.apiKey) throw new Error("NexSend: apiKey is required");
    this.apiKey = opts.apiKey;
    this.baseUrl = (opts.baseUrl ?? DEFAULT_BASE).replace(/\/$/, "");
    this.maxRetries = opts.maxRetries ?? 2;
    this.fetchImpl = opts.fetch ?? globalThis.fetch;
    if (!this.fetchImpl) throw new Error("NexSend: no fetch implementation available");

    this.emails = new EmailsApi(this.request.bind(this));
    this.domains = new DomainsApi(this.request.bind(this));
    this.apiKeys = new ApiKeysApi(this.request.bind(this));
    this.suppressions = new SuppressionsApi(this.request.bind(this));
  }

  async request<T>(opts: RequestOptions): Promise<Result<T>> {
    const url = `${this.baseUrl}${opts.path}`;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      "Content-Type": "application/json",
      ...opts.headers,
    };

    // Retry only 429/5xx, and only when the request is idempotent (a GET, or a
    // mutation carrying an idempotency key) — never duplicate a bare send.
    const hasIdemKey = Boolean(opts.headers && "Idempotency-Key" in opts.headers);
    const canRetry = opts.idempotent || hasIdemKey;
    const maxAttempts = canRetry ? this.maxRetries + 1 : 1;

    let lastError: ApiError | null = null;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      let res: Response;
      try {
        res = await this.fetchImpl(url, {
          method: opts.method,
          headers,
          body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        });
      } catch (e) {
        // Network/programmer errors throw, per the SDK contract.
        if (attempt < maxAttempts - 1) {
          await sleep(backoff(attempt));
          continue;
        }
        throw e;
      }

      if (res.ok) {
        const data = (await res.json()) as T;
        return { data, error: null };
      }

      const errBody = await safeJson(res);
      const error: ApiError = {
        code: errBody?.error?.code ?? "http_error",
        message: errBody?.error?.message ?? `Request failed with status ${res.status}`,
        provider: errBody?.error?.provider,
        status: res.status,
      };

      const retryable = res.status === 429 || res.status >= 500;
      if (retryable && canRetry && attempt < maxAttempts - 1) {
        lastError = error;
        await sleep(backoff(attempt, res.headers.get("Retry-After")));
        continue;
      }
      return { data: null, error };
    }

    return { data: null, error: lastError ?? { code: "unknown", message: "Request failed" } };
  }
}

type RequestFn = <T>(opts: RequestOptions) => Promise<Result<T>>;

class EmailsApi {
  constructor(private readonly req: RequestFn) {}

  send(input: SendEmailInput, options?: SendOptions): Promise<Result<SendEmailResult>> {
    const headers = options?.idempotencyKey
      ? { "Idempotency-Key": options.idempotencyKey }
      : undefined;
    return this.req<SendEmailResult>({
      method: "POST",
      path: "/v1/emails",
      body: { ...input, idempotency_key: options?.idempotencyKey },
      headers,
    });
  }

  get(id: string): Promise<Result<EmailDetail>> {
    return this.req<EmailDetail>({ method: "GET", path: `/v1/emails/${id}`, idempotent: true });
  }

  list(params?: { limit?: number; before?: string }): Promise<Result<EmailList>> {
    const qs = new URLSearchParams();
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.before) qs.set("before", params.before);
    const suffix = qs.toString() ? `?${qs}` : "";
    return this.req<EmailList>({ method: "GET", path: `/v1/emails${suffix}`, idempotent: true });
  }
}

class DomainsApi {
  constructor(private readonly req: RequestFn) {}
  create(input: {
    domain: string;
    setup_method?: "manual" | "auto";
  }): Promise<Result<DomainCreateResult>> {
    return this.req<DomainCreateResult>({ method: "POST", path: "/v1/domains", body: input });
  }
  verify(id: string): Promise<Result<DomainVerifyResult>> {
    return this.req<DomainVerifyResult>({ method: "POST", path: `/v1/domains/${id}/verify`, body: {} });
  }
  list(): Promise<Result<{ data: Domain[] }>> {
    return this.req<{ data: Domain[] }>({ method: "GET", path: "/v1/domains", idempotent: true });
  }
  delete(id: string): Promise<Result<{ id: string; deleted: boolean }>> {
    return this.req({ method: "DELETE", path: `/v1/domains/${id}`, idempotent: true });
  }
  setupDns(id: string): Promise<Result<DnsSetupResult>> {
    return this.req<DnsSetupResult>({ method: "POST", path: `/v1/domains/${id}/setup-dns`, body: {} });
  }
}

class ApiKeysApi {
  constructor(private readonly req: RequestFn) {}
  create(input: ApiKeyCreateInput): Promise<Result<ApiKeyCreateResult>> {
    return this.req<ApiKeyCreateResult>({ method: "POST", path: "/v1/api-keys", body: input });
  }
  list(): Promise<Result<{ data: ApiKey[] }>> {
    return this.req<{ data: ApiKey[] }>({ method: "GET", path: "/v1/api-keys", idempotent: true });
  }
  revoke(id: string): Promise<Result<{ id: string; revoked: boolean }>> {
    return this.req({ method: "DELETE", path: `/v1/api-keys/${id}`, idempotent: true });
  }
}

class SuppressionsApi {
  constructor(private readonly req: RequestFn) {}
  list(): Promise<Result<{ data: Suppression[] }>> {
    return this.req<{ data: Suppression[] }>({
      method: "GET",
      path: "/v1/suppressions",
      idempotent: true,
    });
  }
  remove(address: string): Promise<Result<{ address: string; removed: boolean }>> {
    return this.req({
      method: "DELETE",
      path: `/v1/suppressions/${encodeURIComponent(address)}`,
      idempotent: true,
    });
  }
}

function backoff(attempt: number, retryAfter?: string | null): number {
  if (retryAfter) {
    const secs = Number(retryAfter);
    if (!Number.isNaN(secs)) return Math.min(secs * 1000, 30_000);
  }
  return Math.min(250 * 2 ** attempt, 4_000);
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function safeJson(res: Response): Promise<{ error?: ApiError } | null> {
  try {
    return (await res.json()) as { error?: ApiError };
  } catch {
    return null;
  }
}
