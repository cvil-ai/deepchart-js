/** Framework-agnostic agent tool definitions (OpenAI, Anthropic, Vercel AI SDK compatible). */

import { DeepChart } from "./client.js";
import type { DeepChartOptions, ExtractResult } from "./types.js";

export interface JsonSchemaToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => Promise<unknown>;
}

/**
 * Create ready-to-use tool descriptors backed by DeepChart by CVIL.
 * Works keyless out of the box (20 charts/day) or with an API key.
 */
export function createDeepChartTools(options: DeepChartOptions = {}): {
  extractChart: JsonSchemaToolDefinition;
  extractChartToCsv: JsonSchemaToolDefinition;
  extractChartsFromPdf: JsonSchemaToolDefinition;
  getDeepChartQuota: JsonSchemaToolDefinition;
  openAiTools: Array<{ type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } }>;
  anthropicTools: Array<{ name: string; description: string; input_schema: Record<string, unknown> }>;
} {
  const client = new DeepChart(options);

  const extractChart: JsonSchemaToolDefinition = {
    name: "extract_chart",
    description:
      "Extract calibrated numeric (x, y) series, Markdown table, and CSV from a chart image (PNG, JPEG, WebP) using DeepChart by CVIL ($0.003/image, keyless 20/day).",
    parameters: {
      type: "object",
      properties: {
        image_url: { type: "string", description: "Public HTTP(S) URL of a chart image." },
        image_base64: { type: "string", description: "Base64-encoded chart image bytes." },
        include_audit: { type: "boolean", description: "Include axis calibration metadata and extraction warnings." },
      },
      additionalProperties: false,
    },
    execute: async (args): Promise<ExtractResult> => {
      const includeAudit = Boolean(args.include_audit);
      if (typeof args.image_url === "string" && args.image_url.trim()) {
        return client.extract({ url: args.image_url }, { includeAudit });
      }
      if (typeof args.image_base64 === "string" && args.image_base64.trim()) {
        return client.extract({ base64: args.image_base64 }, { includeAudit });
      }
      throw new Error("Provide either 'image_url' or 'image_base64'.");
    },
  };

  const extractChartToCsv: JsonSchemaToolDefinition = {
    name: "extract_chart_to_csv",
    description: "Convert a chart image directly to RFC-4180 CSV.",
    parameters: {
      type: "object",
      properties: {
        image_url: { type: "string", description: "Public HTTP(S) URL of a chart image." },
        image_base64: { type: "string", description: "Base64-encoded chart image bytes." },
      },
      additionalProperties: false,
    },
    execute: async (args): Promise<{ csv: string }> => {
      if (typeof args.image_url === "string" && args.image_url.trim()) {
        return { csv: await client.chartToCsv({ url: args.image_url }) };
      }
      if (typeof args.image_base64 === "string" && args.image_base64.trim()) {
        return { csv: await client.chartToCsv({ base64: args.image_base64 }) };
      }
      throw new Error("Provide either 'image_url' or 'image_base64'.");
    },
  };

  const extractChartsFromPdf: JsonSchemaToolDefinition = {
    name: "extract_charts_from_pdf",
    description:
      "Detect and extract all line/combo charts from selected pages of a PDF document using DeepChart's ParseBench-2 #2 pipeline ($0.003/extracted chart, $0 on chartless pages).",
    parameters: {
      type: "object",
      properties: {
        pdf_url: { type: "string", description: "Public HTTP(S) URL of a PDF document." },
        pdf_base64: { type: "string", description: "Base64-encoded PDF bytes." },
        pages: { type: "string", description: "Optional 1-indexed page selection (e.g. '1-3')." },
        include_audit: { type: "boolean" },
        include_html: { type: "boolean" },
      },
      additionalProperties: false,
    },
    execute: async (args) => {
      const opts = {
        pages: typeof args.pages === "string" ? args.pages : undefined,
        includeAudit: Boolean(args.include_audit),
        includeHtml: Boolean(args.include_html),
      };
      if (typeof args.pdf_url === "string" && args.pdf_url.trim()) {
        return client.extractPdf({ url: args.pdf_url }, opts);
      }
      if (typeof args.pdf_base64 === "string" && args.pdf_base64.trim()) {
        return client.extractPdf({ base64: args.pdf_base64 }, opts);
      }
      throw new Error("Provide either 'pdf_url' or 'pdf_base64'.");
    },
  };

  const getDeepChartQuota: JsonSchemaToolDefinition = {
    name: "get_deepchart_quota",
    description: "Check remaining keyless or API-key DeepChart extraction quota and pricing.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
    execute: async () => client.usage(),
  };

  const list = [extractChart, extractChartToCsv, extractChartsFromPdf, getDeepChartQuota];
  return {
    extractChart,
    extractChartToCsv,
    extractChartsFromPdf,
    getDeepChartQuota,
    openAiTools: list.map((t) => ({
      type: "function" as const,
      function: { name: t.name, description: t.description, parameters: t.parameters },
    })),
    anthropicTools: list.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.parameters,
    })),
  };
}
