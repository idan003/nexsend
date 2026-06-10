import { describe, expect, it, vi } from "vitest";
import { NexSend } from "./index.js";

function mockFetch(responses: { status: number; body: unknown }[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  let i = 0;
  const fn = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = responses[Math.min(i, responses.length - 1)]!;
    i++;
    return new Response(JSON.stringify(r.body), {
      status: r.status,
      headers: { "Content-Type": "application/json" },
    });
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

describe("NexSend SDK", () => {
  it("sends an email and returns data", async () => {
    const { fn, calls } = mockFetch([{ status: 202, body: { id: "cm_email_1", status: "queued" } }]);
    const cm = new NexSend({ apiKey: "cm_test_x", baseUrl: "https://api.test", fetch: fn });
    const { data, error } = await cm.emails.send({
      from: "a@x.com",
      to: "b@y.com",
      subject: "Hi",
      html: "<p>Hi</p>",
    });
    expect(error).toBeNull();
    expect(data?.id).toBe("cm_email_1");
    expect(calls[0]!.url).toBe("https://api.test/v1/emails");
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBe("Bearer cm_test_x");
  });

  it("returns a structured error without throwing", async () => {
    const { fn } = mockFetch([
      { status: 422, body: { error: { code: "sender_not_verified", message: "nope" } } },
    ]);
    const cm = new NexSend({ apiKey: "k", baseUrl: "https://api.test", fetch: fn });
    const { data, error } = await cm.emails.send({ from: "a@x.com", to: "b@y.com", subject: "s", text: "t" });
    expect(data).toBeNull();
    expect(error?.code).toBe("sender_not_verified");
    expect(error?.status).toBe(422);
  });

  it("does NOT retry a bare send on 500", async () => {
    const { fn, calls } = mockFetch([{ status: 500, body: { error: { code: "x", message: "y" } } }]);
    const cm = new NexSend({ apiKey: "k", baseUrl: "https://api.test", fetch: fn, maxRetries: 3 });
    await cm.emails.send({ from: "a@x.com", to: "b@y.com", subject: "s", text: "t" });
    expect(calls.length).toBe(1); // no retry without an idempotency key
  });

  it("retries a send WITH an idempotency key on 500", async () => {
    const { fn, calls } = mockFetch([
      { status: 500, body: { error: { code: "x", message: "y" } } },
      { status: 202, body: { id: "cm_email_2", status: "queued" } },
    ]);
    const cm = new NexSend({ apiKey: "k", baseUrl: "https://api.test", fetch: fn, maxRetries: 3 });
    const { data } = await cm.emails.send(
      { from: "a@x.com", to: "b@y.com", subject: "s", text: "t" },
      { idempotencyKey: "abc" },
    );
    expect(calls.length).toBe(2);
    expect(data?.id).toBe("cm_email_2");
  });

  it("lists emails with summary rows and has_more", async () => {
    const { fn, calls } = mockFetch([
      {
        status: 200,
        body: {
          data: [{ id: "cm_email_1", from: "a@x.com", subject: "Hi", status: "sent", created_at: "2026-06-10T00:00:00Z" }],
          has_more: false,
        },
      },
    ]);
    const cm = new NexSend({ apiKey: "k", baseUrl: "https://api.test", fetch: fn });
    const { data, error } = await cm.emails.list({ limit: 10 });
    expect(error).toBeNull();
    expect(data?.has_more).toBe(false);
    expect(data?.data[0]?.subject).toBe("Hi");
    expect(calls[0]!.url).toBe("https://api.test/v1/emails?limit=10");
  });

  it("creates a domain and surfaces setup_method", async () => {
    const { fn } = mockFetch([
      { status: 201, body: { id: "dom_1", domain: "mail.x.com", status: "pending", setup_method: "manual" } },
    ]);
    const cm = new NexSend({ apiKey: "k", baseUrl: "https://api.test", fetch: fn });
    const { data } = await cm.domains.create({ domain: "mail.x.com" });
    expect(data?.setup_method).toBe("manual");
  });

  it("retries GET requests on 5xx", async () => {
    const { fn, calls } = mockFetch([
      { status: 503, body: {} },
      { status: 200, body: { id: "cm_email_3", status: "sent", recipients: [] } },
    ]);
    const cm = new NexSend({ apiKey: "k", baseUrl: "https://api.test", fetch: fn });
    const { data } = await cm.emails.get("cm_email_3");
    expect(calls.length).toBe(2);
    expect(data?.status).toBe("sent");
  });
});
