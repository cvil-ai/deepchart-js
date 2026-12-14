#!/usr/bin/env node
/** 1-command CLI for DeepChart by CVIL (`npx deepchart extract plot.png --format csv`). */

import { writeFile } from "node:fs/promises";
import { DeepChart } from "./client.js";
import { DeepChartError, RateLimitError } from "./errors.js";

function usageText(): string {
  return [
    "DeepChart by CVIL — The Chart API ($0.003/image, keyless 20/day)",
    "",
    "Usage:",
    "  deepchart extract <file-or-url> [--format csv|markdown|json|table] [--audit] [-o out.csv]",
    "  deepchart usage",
    "  deepchart register [--email you@company.com] [--label my-key]",
    "",
    "Options:",
    "  --api-key <key>     API key (or set DEEPCHART_API_KEY; omit for keyless mode)",
    "  --base-url <url>    Override API base URL (default: https://api.cvil.ai)",
  ].join("\n");
}

async function run(): Promise<number> {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes("-h") || args.includes("--help")) {
    console.log(usageText());
    return 0;
  }

  let apiKey: string | undefined;
  let baseUrl: string | undefined;
  let format = "csv";
  let audit = false;
  let output: string | undefined;
  let email: string | undefined;
  let label: string | undefined;
  const positional: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--api-key" && args[i + 1]) {
      apiKey = args[++i];
    } else if (a === "--base-url" && args[i + 1]) {
      baseUrl = args[++i];
    } else if ((a === "--format" || a === "-f") && args[i + 1]) {
      format = args[++i];
    } else if (a === "--audit") {
      audit = true;
    } else if ((a === "-o" || a === "--output") && args[i + 1]) {
      output = args[++i];
    } else if (a === "--email" && args[i + 1]) {
      email = args[++i];
    } else if (a === "--label" && args[i + 1]) {
      label = args[++i];
    } else {
      positional.push(a);
    }
  }

  const command = positional[0];
  const client = new DeepChart({ apiKey, baseUrl });

  try {
    if (command === "extract") {
      const source = positional[1];
      if (!source) {
        console.error("Missing <file-or-url> argument.");
        return 1;
      }
      const res = await client.extract(source, { includeAudit: audit });
      if (res.status !== "ok") {
        console.error(`Extraction status=${res.status} (billed_images=0): ${res.error?.message ?? "no data"}`);
        return 2;
      }
      let text: string;
      if (format === "csv") text = res.csv ?? "";
      else if (format === "markdown") text = `${res.markdown ?? ""}\n`;
      else if (format === "table") text = `${JSON.stringify(res.table ?? {}, null, 2)}\n`;
      else text = `${JSON.stringify(res, null, 2)}\n`;

      if (output) {
        await writeFile(output, text, "utf8");
        console.error(
          `Wrote ${output} (${res.series.length} series, ${res.meta.latency_ms} ms, remaining=${res.meta.remaining_quota})`,
        );
      } else {
        process.stdout.write(text);
      }
      return 0;
    }

    if (command === "usage") {
      const u = await client.usage();
      console.log(JSON.stringify(u, null, 2));
      return 0;
    }

    if (command === "register") {
      const reg = await client.register({ email, label: label ?? "deepchart-cli", agentName: "deepchart-cli" });
      console.log(JSON.stringify(reg, null, 2));
      return 0;
    }

    console.error(`Unknown command: ${command}\n\n${usageText()}`);
    return 1;
  } catch (err) {
    if (err instanceof RateLimitError) {
      console.error(`Rate limit exceeded (${err.code}): ${err.message}`);
      if (err.authMdUrl) console.error(`Free 1,000 charts/month signup: ${err.authMdUrl}`);
      return 3;
    }
    if (err instanceof DeepChartError) {
      console.error(`DeepChart error (${err.code}): ${err.message}`);
      return 1;
    }
    console.error(err instanceof Error ? err.message : String(err));
    return 1;
  }
}

run().then((code) => {
  process.exitCode = code;
});
