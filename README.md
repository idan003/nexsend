# nexsend

Isomorphic (Workers / Node / Deno / Bun / browser) SDK for the nexSend
transactional email API. Zero dependencies — it only needs a `fetch`.

## Install

```bash
npm install nexsend
# or
pnpm add nexsend
```

## Quick start

```ts
import { NexSend } from "nexsend";

const ns = new NexSend({ apiKey: "cm_live_..." });

const { data, error } = await ns.emails.send({
  from: "you@yourdomain.com",
  to: "user@example.com",
  subject: "Hello",
  html: "<p>Hi there</p>",
});

if (error) {
  console.error(error.code, error.message);
} else {
  console.log("queued", data.id, data.status);
}
```

Every method returns `{ data, error }` — it never throws on an API error
(only on network/programmer errors). Inspect `error` for `{ code, message, status }`.

## Options

```ts
new NexSend({
  apiKey: "cm_live_...",      // required
  baseUrl: "https://api...",  // default https://dev-api.nexb.me
  maxRetries: 2,              // 429/5xx retries for idempotent requests
  fetch: globalThis.fetch,    // custom fetch (e.g. undici)
});
```

## API surface

| Resource      | Methods                                              |
| ------------- | ---------------------------------------------------- |
| `emails`      | `send`, `get`, `list`                                |
| `domains`     | `create`, `list`, `verify`, `setupDns`, `delete`     |
| `apiKeys`     | `create`, `list`, `revoke`                           |
| `suppressions`| `list`, `remove`                                     |

### Idempotent sends

`send` only retries on 429/5xx when you pass an idempotency key:

```ts
await ns.emails.send(input, { idempotencyKey: crypto.randomUUID() });
```

## License

MIT
