/// <reference types="node" />
// CLI entrypoint for `npx @nexsend/sdk`. Thin, dependency-free wrapper around
// the published SDK so the package can both be imported and run as a tool.
// The library itself stays isomorphic; Node globals are scoped to this file.
import { NexSend } from "./index.js";
import type { NexSendOptions } from "./types.js";

const VERSION = "0.2.0";

const USAGE = `nexsend — CLI for the nexSend transactional email API

Usage:
  npx @nexsend/sdk <command> [options]

Commands:
  send                       Send an email
  emails list                List recent emails
  emails get <id>            Fetch one email by id
  domains list               List domains
  domains create <domain>    Add a sending domain
  domains verify <id>        Re-check a domain's DNS
  api-keys list              List API keys
  suppressions list          List suppressed addresses

Global options:
  --api-key <key>            API key (or set NEXSEND_API_KEY)
  --base-url <url>           Override the API base URL
  --json                     Print raw JSON instead of a summary
  -h, --help                 Show this help
  -v, --version              Show the CLI version

Send options:
  --from <addr>              Sender address (required)
  --to <addr>                Recipient; repeat for multiple (required)
  --subject <text>           Subject line (required)
  --html <html>              HTML body
  --text <text>              Plain-text body
  --reply-to <addr>          Reply-To address
  --idempotency-key <key>    Idempotency key for safe retries

Examples:
  npx @nexsend/sdk send --from you@x.com --to a@y.com --subject Hi --text Hello
  npx @nexsend/sdk emails list --limit 5
  NEXSEND_API_KEY=cm_live_... npx @nexsend/sdk domains list
`;

/** Minimal flag parser: collects --flags (repeatable) and bare positionals. */
function parseArgs(argv: string[]): {
  positionals: string[];
  flags: Record<string, string[]>;
  bools: Set<string>;
} {
  const positionals: string[] = [];
  const flags: Record<string, string[]> = {};
  const bools = new Set<string>();
  const boolFlags = new Set(["json", "help", "h", "version", "v"]);

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg.startsWith("--") || arg === "-h" || arg === "-v") {
      const name = arg.replace(/^--?/, "");
      if (boolFlags.has(name)) {
        bools.add(name);
        continue;
      }
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("-")) {
        fail(`Missing value for --${name}`);
      }
      (flags[name] ??= []).push(next!);
      i++;
    } else {
      positionals.push(arg);
    }
  }
  return { positionals, flags, bools };
}

function fail(message: string): never {
  process.stderr.write(`nexsend: ${message}\n`);
  process.exit(1);
}

function one(flags: Record<string, string[]>, name: string): string | undefined {
  return flags[name]?.[flags[name]!.length - 1];
}

/** Render a `Result` to stdout/stderr and exit with the right code. */
function output(json: boolean, result: { data: unknown; error: unknown }, summarize: (data: any) => string): never {
  if (result.error) {
    const err = result.error as { code: string; message: string; status?: number };
    if (json) process.stderr.write(JSON.stringify(result.error, null, 2) + "\n");
    else process.stderr.write(`Error [${err.code}${err.status ? ` ${err.status}` : ""}]: ${err.message}\n`);
    process.exit(1);
  }
  if (json) process.stdout.write(JSON.stringify(result.data, null, 2) + "\n");
  else process.stdout.write(summarize(result.data) + "\n");
  process.exit(0);
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const { positionals, flags, bools } = parseArgs(argv);

  if (bools.has("version") || bools.has("v")) {
    process.stdout.write(`${VERSION}\n`);
    return;
  }
  if (positionals.length === 0 || bools.has("help") || bools.has("h")) {
    process.stdout.write(USAGE);
    return;
  }

  const apiKey = one(flags, "api-key") ?? process.env.NEXSEND_API_KEY;
  if (!apiKey) {
    fail("no API key. Pass --api-key or set NEXSEND_API_KEY.");
  }
  const opts: NexSendOptions = { apiKey };
  const baseUrl = one(flags, "base-url");
  if (baseUrl) opts.baseUrl = baseUrl;

  const client = new NexSend(opts);
  const json = bools.has("json");
  const [command, sub, arg] = positionals;

  switch (command) {
    case "send": {
      const from = one(flags, "from");
      const to = flags["to"];
      const subject = one(flags, "subject");
      if (!from || !to || !subject) fail("send requires --from, --to and --subject.");
      const html = one(flags, "html");
      const text = one(flags, "text");
      if (!html && !text) fail("send requires --html or --text.");
      const result = await client.emails.send(
        { from: from!, to: to!, subject: subject!, html, text, reply_to: one(flags, "reply-to") },
        { idempotencyKey: one(flags, "idempotency-key") },
      );
      return output(json, result, (d) => `Sent ${d.id} (${d.status})`);
    }

    case "emails": {
      if (sub === "get") {
        if (!arg) fail("emails get requires an <id>.");
        const result = await client.emails.get(arg!);
        return output(json, result, (d) => `${d.id}  ${d.status}  ${d.subject}`);
      }
      if (sub === "list" || sub === undefined) {
        const limit = one(flags, "limit");
        const result = await client.emails.list({ limit: limit ? Number(limit) : undefined });
        return output(json, result, (d) =>
          d.data.length
            ? d.data.map((e: any) => `${e.id}  ${e.status.padEnd(8)}  ${e.subject}`).join("\n")
            : "(no emails)",
        );
      }
      fail(`unknown subcommand: emails ${sub}`);
    }

    case "domains": {
      if (sub === "create") {
        if (!arg) fail("domains create requires a <domain>.");
        const result = await client.domains.create({ domain: arg! });
        return output(json, result, (d) => `${d.id}  ${d.domain}  ${d.status} (${d.setup_method})`);
      }
      if (sub === "verify") {
        if (!arg) fail("domains verify requires an <id>.");
        const result = await client.domains.verify(arg!);
        return output(json, result, (d) => `${d.domain}  ${d.status}`);
      }
      if (sub === "list" || sub === undefined) {
        const result = await client.domains.list();
        return output(json, result, (d) =>
          d.data.length
            ? d.data.map((x: any) => `${x.id}  ${x.status.padEnd(14)}  ${x.domain}`).join("\n")
            : "(no domains)",
        );
      }
      fail(`unknown subcommand: domains ${sub}`);
    }

    case "api-keys": {
      if (sub === "list" || sub === undefined) {
        const result = await client.apiKeys.list();
        return output(json, result, (d) =>
          d.data.length
            ? d.data.map((k: any) => `${k.id}  ${k.type.padEnd(4)}  ${k.prefix}…  ${k.name}`).join("\n")
            : "(no api keys)",
        );
      }
      fail(`unknown subcommand: api-keys ${sub}`);
    }

    case "suppressions": {
      if (sub === "list" || sub === undefined) {
        const result = await client.suppressions.list();
        return output(json, result, (d) =>
          d.data.length
            ? d.data.map((s: any) => `${s.address}  ${s.reason}`).join("\n")
            : "(no suppressions)",
        );
      }
      fail(`unknown subcommand: suppressions ${sub}`);
    }

    default:
      fail(`unknown command: ${command}. Run with --help for usage.`);
  }
}

main().catch((e) => {
  process.stderr.write(`nexsend: ${e instanceof Error ? e.message : String(e)}\n`);
  process.exit(1);
});
