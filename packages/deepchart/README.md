# DeepChart TypeScript / JavaScript SDK (`deepchart`)

Official zero-dependency TypeScript/JavaScript SDK and CLI for **DeepChart by CVIL** (`cvil.ai`) — extract calibrated numeric `(x, y)` series, CSV, and Markdown tables from chart images (`PNG`, `JPEG`, `WebP`) in ~2.5s at **$0.003 per image**.

- **Zero runtime dependencies** (uses native `fetch`, `FormData`, `Blob` on Node 20+, Bun, Deno, and Edge)
- **Keyless before signup:** works immediately with **20 chart images/day** per IP
- **Free developer tier:** **100 images/month** (valid email required, no credit card) via `client.register({ email: "you@company.com" })`
- **Zero-charge guarantee:** failed extractions and non-chart images always return `billed_images: 0`

## Install

```bash
npm install deepchart
```

## 3-Line Quickstart (No API Key Required)

```ts
import { DeepChart, tableToRecords } from "deepchart";

const client = new DeepChart(); // keyless by default, or pass { apiKey: process.env.DEEPCHART_API_KEY }
const res = await client.extract("./figure1.png"); // file path, URL, Buffer, Uint8Array, or Blob
console.log(res.csv);
console.log(tableToRecords(res));
```

## PDF Chart Extraction (ParseBench 2 #2 Pipeline)

```ts
import { DeepChart } from "deepchart";

const client = new DeepChart(); // billed only per extracted chart ($0.003/chart; $0 on text-only pages)
const pdf = await client.extractPdf("./report.pdf", { pages: "1-3", includeAudit: true });
console.log(pdf.markdown);
```

## 1-Command CLI

```bash
npx deepchart extract ./figure1.png --format csv
npx deepchart extract-pdf ./report.pdf --pages 1-3 --format markdown
npx deepchart extract https://example.com/chart.png --format markdown --audit
npx deepchart usage
npx deepchart register --email you@company.com
```

## Agent Tool Adapters (OpenAI / Anthropic / Vercel AI SDK)

```ts
import { createDeepChartTools } from "deepchart";

const tools = createDeepChartTools();
// Pass tools.openAiTools or tools.anthropicTools to your model and invoke tools.extractChart.execute(args)
```

## Hosted & Local MCP

```bash
# Hosted remote MCP (Official Registry: ai.cvil/deepchart)
claude mcp add --transport http deepchart https://mcp.cvil.ai/mcp

# Local stdio MCP (reads local disk PNGs directly)
npx -y @cvil/deepchart-mcp
```

Links: [cvil.ai/deepchart](https://cvil.ai/deepchart) · [auth.md](https://cvil.ai/auth.md) · [llms.txt](https://cvil.ai/llms.txt) · [pricing.json](https://cvil.ai/pricing.json)
