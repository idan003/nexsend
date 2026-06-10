// Public SDK types. Self-contained so the package can be published standalone.

export interface Attachment {
  content: string;
  filename: string;
  type?: string;
  disposition?: "attachment" | "inline";
}

export interface SendEmailInput {
  from: string;
  to: string | string[];
  cc?: string | string[];
  bcc?: string | string[];
  reply_to?: string;
  subject: string;
  html?: string;
  text?: string;
  headers?: Record<string, string>;
  attachments?: Attachment[];
}

export interface SendOptions {
  idempotencyKey?: string;
}

export type EmailRollupStatus = "queued" | "sending" | "sent" | "partial" | "failed";
export type RecipientStatus =
  | "queued"
  | "sending"
  | "delivered"
  | "bounced"
  | "accepted"
  | "complained"
  | "failed";

export interface SendEmailResult {
  id: string;
  status: EmailRollupStatus;
}

export interface RecipientDetail {
  address: string;
  kind: "to" | "cc" | "bcc";
  status: RecipientStatus;
  provider_outcome: "delivered" | "permanent_bounce" | "queued" | null;
}

export interface EmailDetail {
  id: string;
  from: string;
  subject: string;
  status: EmailRollupStatus;
  provider_message_id: string | null;
  error_code: string | null;
  provider_error_code: string | null;
  created_at: string;
  updated_at: string;
  recipients: RecipientDetail[];
  events: { type: string; status: string | null; at: string }[];
}

/** Summary row returned by `emails.list` (a subset of EmailDetail). */
export interface EmailListItem {
  id: string;
  from: string;
  subject: string;
  status: EmailRollupStatus;
  created_at: string;
}

export interface EmailList {
  data: EmailListItem[];
  has_more: boolean;
}

export type DomainStatus =
  | "pending"
  | "dns_pending"
  | "verified"
  | "not_on_cloudflare_dns";

export interface Domain {
  id: string;
  domain: string;
  status: DomainStatus | string;
  setup_method: "manual" | "auto";
  on_cloudflare_dns: boolean | null;
  spf_verified: boolean | null;
  dkim_verified: boolean | null;
  dmarc_verified: boolean | null;
  dmarc_policy: string | null;
  last_checked_at: string | null;
}

export interface DomainCreateResult {
  id: string;
  domain: string;
  status: string;
  setup_method: "manual" | "auto";
}

export interface DomainVerifyResult {
  id: string;
  domain: string;
  status: string;
  message?: string;
  on_cloudflare_dns?: boolean;
  spf_verified?: boolean;
  dkim_verified?: boolean;
  dmarc_verified?: boolean;
  dmarc_policy?: string | null;
  warnings?: string[];
}

export interface DnsSetupResult {
  id: string;
  domain: string;
  created: string[];
  failed: string[];
  dkim: string;
}

export type ApiKeyType = "live" | "test";

export interface ApiKey {
  id: string;
  name: string;
  prefix: string;
  type: ApiKeyType;
  permissions: string[];
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export interface ApiKeyCreateInput {
  name?: string;
  type?: ApiKeyType;
  preset?: string;
  permissions?: string[];
}

/** Returned once at creation — `key` is the only time the raw secret is exposed. */
export interface ApiKeyCreateResult {
  id: string;
  name: string;
  type: ApiKeyType;
  prefix: string;
  permissions: string[];
  key: string;
}

export interface Suppression {
  address: string;
  reason: string;
  source_email_id: string | null;
  created_at: string;
  expires_at: string | null;
}

export interface ApiError {
  code: string;
  message: string;
  provider?: { name: string; code: string };
  /** HTTP status that accompanied the error, when available. */
  status?: number;
}

export type Result<T> = { data: T; error: null } | { data: null; error: ApiError };

export interface NexSendOptions {
  apiKey: string;
  /** Override the API base URL (default https://dev-api.nexb.me). */
  baseUrl?: string;
  /** Max retry attempts for 429/5xx (default 2). */
  maxRetries?: number;
  /** Custom fetch implementation (default global fetch). */
  fetch?: typeof fetch;
}

/** @deprecated renamed to NexSendOptions */
export type CloudMailOptions = NexSendOptions;
