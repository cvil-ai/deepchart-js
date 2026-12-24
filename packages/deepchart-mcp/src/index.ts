#!/usr/bin/env node
/**
 * Local stdio MCP server for DeepChart by CVIL (@cvil/deepchart-mcp).
 * Complements the hosted Streamable HTTP server (https://mcp.cvil.ai/mcp) by allowing
 * coding agents to pass local filesystem paths (image_path) directly.
 */

import { createInterface } from "node:readline";
import { DeepChart, DeepChartError } from "deepchart";

const TOOLS = [
  {
    name: "extract_chart",
    title: "Extract Chart Data",
    description:
      "Extract calibrated numeric (x, y) series, Markdown table, and CSV from a chart image (local file path, HTTP(S) URL, or base64) using DeepChart by CVIL (96.40% ChartInfo, ParseBench 2 #2, $0.003/image, keyless 20/day).",
    inputSchema: {
      type: "object",
      properties: {
        image_path: { type: "string", description: "Local filesystem path to a PNG, JPEG, or WebP chart image." },
        image_url: { type: "string", description: "Public HTTP(S) URL of a chart image." },
        image_base64: { type: "string", description: "Base64-encoded chart image bytes (or data URI)." },
        include_audit: { type: "boolean", default: false },
      },
      additionalProperties: false,
    },
  },
  {
    name: "extract_chart_to_csv",
    title: "Extract Chart to CSV",
    description: "Convert a local or remote chart image directly into clean RFC-4180 CSV.",
    inputSchema: {
      type: "object",
      properties: {
        image_path: { type: "string", description: "Local filesystem path to a PNG, JPEG, or WebP chart image." },
        image_url: { type: "string", description: "Public HTTP(S) URL of a chart image." },
        image_base64: { type: "string", description: "Base64-encoded chart image bytes (or data URI)." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "extract_charts_from_pdf",
    title: "Extract Charts from PDF",
    description:
      "Detect and extract all line/combo charts from selected pages of a local or remote PDF using DeepChart's ParseBench-2 #2 pipeline ($0.003/extracted chart, $0 on chartless pages).",
    inputSchema: {
      type: "object",
      properties: {
        pdf_path: { type: "string", description: "Local filesystem path to a PDF document." },
        pdf_url: { type: "string", description: "Public HTTP(S) URL of a PDF document." },
        pdf_base64: { type: "string", description: "Base64-encoded PDF bytes (or data URI)." },
        pages: { type: "string", description: "Optional 1-indexed page selection (e.g. '1-3')." },
        include_audit: { type: "boolean", default: false },
        include_html: { type: "boolean", default: false },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_deepchart_quota",
    title: "Get DeepChart Quota & Pricing",
    description: "Check remaining keyless or API-key quota, per-image pricing ($0.003/img), and signup instructions.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
];

const client = new DeepChart();

function writeMessage(payload: Record<string, unknown>): void {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

async function handleRequest(msg: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  const id = msg.id;
  const method = String(msg.method ?? "");
  const params = (typeof msg.params === "object" && msg.params !== null ? msg.params : {}) as Record<string, unknown>;

  // Notifications have no id
  if (id === undefined || id === null) return null;

  if (method === "initialize") {
    const proto = typeof params.protocolVersion === "string" ? params.protocolVersion : "2025-11-25";
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: proto,
        capabilities: { tools: { listChanged: false } },
        serverInfo: {
          name: "ai.cvil/deepchart",
          title: "DeepChart by CVIL (Local stdio MCP)",
          version: "0.2.1",
        },
      },
    };
  }

  if (method === "ping") {
    return { jsonrpc: "2.0", id, result: {} };
  }

  if (method === "tools/list") {
    return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
  }

  if (method === "tools/call") {
    const name = String(params.name ?? "");
    const args = (typeof params.arguments === "object" && params.arguments !== null
      ? params.arguments
      : {}) as Record<string, unknown>;

    try {
      if (name === "get_deepchart_quota") {
        const usage = await client.usage();
        return {
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify(usage, null, 2) }],
            structuredContent: usage,
            isError: false,
          },
        };
      }

      if (name === "extract_charts_from_pdf") {
        let input: string | { url: string } | { base64: string };
        if (typeof args.pdf_path === "string" && args.pdf_path.trim()) {
          input = args.pdf_path.trim();
        } else if (typeof args.pdf_url === "string" && args.pdf_url.trim()) {
          input = { url: args.pdf_url.trim() };
        } else if (typeof args.pdf_base64 === "string" && args.pdf_base64.trim()) {
          input = { base64: args.pdf_base64.trim() };
        } else {
          throw new Error("Provide one of 'pdf_path', 'pdf_url', or 'pdf_base64'.");
        }
        const res = await client.extractPdf(input, {
          pages: typeof args.pages === "string" ? args.pages : undefined,
          includeAudit: Boolean(args.include_audit),
          includeHtml: Boolean(args.include_html),
        });
        if (res.status !== "ok") {
          return {
            jsonrpc: "2.0",
            id,
            result: {
              content: [
                {
                  type: "text",
                  text: `${res.error?.message ?? `PDF extraction returned status=${res.status}`} (billed_images=0)`,
                },
              ],
              structuredContent: res,
              isError: true,
            },
          };
        }
        return {
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: res.markdown ?? JSON.stringify(res, null, 2) }],
            structuredContent: res,
            isError: false,
          },
        };
      }

      if (name === "extract_chart" || name === "extract_chart_to_csv") {
        let input: string | { url: string } | { base64: string };
        if (typeof args.image_path === "string" && args.image_path.trim()) {
          input = args.image_path.trim();
        } else if (typeof args.image_url === "string" && args.image_url.trim()) {
          input = { url: args.image_url.trim() };
        } else if (typeof args.image_base64 === "string" && args.image_base64.trim()) {
          input = { base64: args.image_base64.trim() };
        } else {
          throw new Error("Provide one of 'image_path', 'image_url', or 'image_base64'.");
        }

        const res = await client.extract(input, { includeAudit: Boolean(args.include_audit) });
        if (res.status !== "ok") {
          return {
            jsonrpc: "2.0",
            id,
            result: {
              content: [
                {
                  type: "text",
                  text: `${res.error?.message ?? `Extraction returned status=${res.status}`} (billed_images=0)`,
                },
              ],
              structuredContent: res,
              isError: true,
            },
          };
        }

        const text = name === "extract_chart_to_csv" ? (res.csv ?? "") : (res.markdown ?? res.csv ?? "");
        return {
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text }],
            structuredContent: res,
            isError: false,
          },
        };
      }

      return {
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: `Unknown tool: ${name}` }], isError: true },
      };
    } catch (err) {
      const msgText =
        err instanceof DeepChartError
          ? `DeepChart error (${err.code}): ${err.message}`
          : err instanceof Error
            ? err.message
            : String(err);
      return {
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: msgText }], isError: true },
      };
    }
  }

  return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    return;
  }
  handleRequest(parsed)
    .then((resp) => {
      if (resp) writeMessage(resp);
    })
    .catch((err) => {
      if (parsed.id !== undefined) {
        writeMessage({
          jsonrpc: "2.0",
          id: parsed.id,
          error: { code: -32603, message: err instanceof Error ? err.message : String(err) },
        });
      }
    });
});
