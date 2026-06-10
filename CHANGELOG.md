# Changelog

## 0.1.0

First public release of the `nexsend` SDK.

### Renamed to `nexsend`

- Package renamed from `@cloudmail/sdk` to **`nexsend`** to match the product.
- Main class renamed `CloudMail` → **`NexSend`**; options type `CloudMailOptions`
  → `NexSendOptions`. Both old names are still exported as `@deprecated`
  aliases, so existing imports keep working.

### API alignment (corrections vs. the live API)

- **Removed `emails.batch.send()`** — there is no `/v1/emails/batch` endpoint;
  the method would have 404'd. Batch is a later phase.
- **`emails.list()` return type fixed** — the API returns lightweight summary
  rows plus a `has_more` flag, not full `EmailDetail` objects. Now returns
  `EmailList` (`{ data: EmailListItem[]; has_more: boolean }`).
- **`domains.create()`** now accepts `setup_method` and returns it.
- **Strong types** added for previously `unknown[]` responses: `Domain`,
  `ApiKey` / `ApiKeyCreateResult`, `Suppression`, `DomainVerifyResult`,
  `DnsSetupResult`.

### Tests

- Added coverage for the corrected `emails.list` shape and `domains.create`
  `setup_method`.
