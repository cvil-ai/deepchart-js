/** Zero-dependency TypeScript client for DeepChart by CVIL (keyless by default). */

import {
  AuthenticationError,
  ChartNotFoundError,
  DeepChartError,
  InputError,
  RateLimitError,
} from "./errors.js";
import type {
  ChartInput,
  DeepChartOptions,
  ExtractOptions,
  ExtractPdfOptions,
  ExtractPdfResult,
  ExtractResult,
  OutputFormat,
  RegisterOptions,
  RegistrationResult,
  UsageInfo,
} from "./types.js";

const DEFAULT_BASE_URL = "https://api.cvil.ai";
const DEFAULT_TIMEOUT_MS = 120_000;
const RETRYABLE_STATUSES = new Set([502, 503, 504]);

function readEnv(name: string): string | undefined {
  if (typeof process !== "undefined" && process.env) {
    return process.env[name];
  }
  return undefined;
}

function isHttpUrl(value: string): boolean {
  const lower = value.trim().toLowerCase();
  return lower.startsWith("http://") || lower.startsWith("https://");
}

function guessMime(bytes: Uint8Array, filename = "chart.png"): string {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "image/png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  const lower = filename.toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/png";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function tableToRecords(result: ExtractResult): Array<Record<string, number | string | null>> {
  if (!result.table) return [];
  const { columns, rows } = result.table;
  return rows.map((row) => {
    const rec: Record<string, number | string | null> = {};
    columns.forEach((col, i) => {
      rec[col] = row[i] ?? null;
    });
    return rec;
  });
}

export class DeepChart {
  apiKey?: string;
  readonly baseUrl: string;
  readonly timeoutMs: number;
  readonly maxRetries: number;
  private readonly fetchImpl: typeof globalThis.fetch;

  constructor(options: DeepChartOptions = {}) {
    this.apiKey = options.apiKey ?? readEnv("DEEPCHART_API_KEY");
    this.baseUrl = (options.baseUrl ?? readEnv("DEEPCHART_BASE_URL") ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxRetries = Math.max(0, options.maxRetries ?? 2);
    this.fetchImpl = options.fetch ?? globalThis.fetch;
  }

  private headers(extra?: Record<string, string>): Record<string, string> {
    const out: Record<string, string> = {
      "User-Agent": "deepchart-js/0.2.1",
      ...extra,
    };
    if (this.apiKey) {
      out["Authorization"] = `Bearer ${this.apiKey}`;
    }
    return out;
  }

  private async request(path: string, init: RequestInit): Promise<Response> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const resp = await this.fetchImpl(`${this.baseUrl}${path}`, {
          ...init,
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (RETRYABLE_STATUSES.has(resp.status) && attempt < this.maxRetries) {
          await sleep(400 * 2 ** attempt);
          continue;
        }
        if (!resp.ok) {
          await this.throwHttpError(resp);
        }
        return resp;
      } catch (err) {
        clearTimeout(timer);
        if (err instanceof DeepChartError) throw err;
        lastError = err;
        if (attempt < this.maxRetries) {
          await sleep(400 * 2 ** attempt);
          continue;
        }
        throw new DeepChartError(
          `Network error contacting DeepChart API: ${err instanceof Error ? err.message : String(err)}`,
          { code: "network_error" },
        );
      }
    }
    throw new DeepChartError(`Request failed: ${String(lastError)}`, { code: "network_error" });
  }

  private async throwHttpError(resp: Response): Promise<never> {
    let errObj: Record<string, unknown> = {};
    let fallbackText = `HTTP ${resp.status}`;
    try {
      const text = await resp.text();
      if (text) fallbackText = text;
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === "object" && parsed.error && typeof parsed.error === "object") {
        errObj = parsed.error as Record<string, unknown>;
      }
    } catch {
      // Non-JSON error body
    }
    const message = typeof errObj.message === "string" ? errObj.message : fallbackText;
    const code = typeof errObj.code === "string" ? errObj.code : `http_${resp.status}`;

    if (resp.status === 401) {
      throw new AuthenticationError(message, code);
    }
    if (resp.status === 429) {
      const retryHdr = resp.headers.get("retry-after");
      const retryAfter =
        typeof errObj.retry_after_seconds === "number"
          ? errObj.retry_after_seconds
          : retryHdr
            ? Number.parseInt(retryHdr, 10)
            : undefined;
      throw new RateLimitError(message, {
        code,
        retryAfterSeconds: Number.isFinite(retryAfter) ? retryAfter : undefined,
        signupUrl: typeof errObj.signup_url === "string" ? errObj.signup_url : undefined,
        authMdUrl: typeof errObj.auth_md_url === "string" ? errObj.auth_md_url : undefined,
      });
    }
    if (resp.status === 400 || resp.status === 413 || resp.status === 415 || resp.status === 422) {
      throw new InputError(message, code, resp.status);
    }
    throw new DeepChartError(message, { code, statusCode: resp.status, billedImages: 0 });
  }

  /** Extract calibrated numeric series, table, CSV, and Markdown from a chart image. */
  async extract(input: ChartInput, options: ExtractOptions = {}): Promise<ExtractResult> {
    const formats: OutputFormat[] = options.formats ?? ["json", "table", "csv", "markdown"];
    const includeAudit = Boolean(options.includeAudit);
    let resp: Response;

    if (typeof input === "object" && input !== null && "url" in input) {
      resp = await this.request("/v1/extract", {
        method: "POST",
        headers: this.headers({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          image_url: input.url,
          formats,
          include_audit: includeAudit,
        }),
      });
    } else if (typeof input === "object" && input !== null && "base64" in input) {
      resp = await this.request("/v1/extract", {
        method: "POST",
        headers: this.headers({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          image_base64: input.base64,
          formats,
          include_audit: includeAudit,
        }),
      });
    } else if (typeof input === "string" && isHttpUrl(input)) {
      resp = await this.request("/v1/extract", {
        method: "POST",
        headers: this.headers({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          image_url: input.trim(),
          formats,
          include_audit: includeAudit,
        }),
      });
    } else {
      let blob: Blob;
      let filename = options.filename ?? "chart.png";
      if (typeof input === "string") {
        // Local file path (Node.js)
        const fs = await import("node:fs/promises");
        const path = await import("node:path");
        const buf = await fs.readFile(input);
        filename = options.filename ?? path.basename(input);
        const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
        blob = new Blob([bytes], { type: guessMime(bytes, filename) });
      } else if (input instanceof Blob) {
        blob = input;
      } else if (input instanceof ArrayBuffer) {
        const bytes = new Uint8Array(input);
        blob = new Blob([bytes], { type: guessMime(bytes, filename) });
      } else if (input instanceof Uint8Array) {
        const copy = new Uint8Array(input.byteLength);
        copy.set(input);
        blob = new Blob([copy], { type: guessMime(copy, filename) });
      } else {
        throw new InputError("Unsupported chart input. Provide a file path, URL, Uint8Array, ArrayBuffer, or Blob.");
      }

      const form = new FormData();
      form.append("file", blob, filename);
      form.append("formats", formats.join(","));
      form.append("include_audit", includeAudit ? "true" : "false");
      resp = await this.request("/v1/extract", {
        method: "POST",
        headers: this.headers(),
        body: form,
      });
    }

    const result = (await resp.json()) as ExtractResult;
    if (options.raiseOnNoChart && result.status === "no_chart_detected") {
      throw new ChartNotFoundError();
    }
    return result;
  }

  /** Shortcut returning clean RFC-4180 CSV directly. */
  async chartToCsv(input: ChartInput): Promise<string> {
    const res = await this.extract(input, { formats: ["csv", "table"], raiseOnNoChart: true });
    return res.csv ?? "";
  }

  /** Detect and extract all chart panels across selected pages of a PDF (ParseBench-2 #2 pipeline). */
  async extractPdf(input: ChartInput, options: ExtractPdfOptions = {}): Promise<ExtractPdfResult> {
    const formats: OutputFormat[] = options.formats ?? ["json", "table", "csv", "markdown"];
    const includeAudit = Boolean(options.includeAudit);
    const includeHtml = Boolean(options.includeHtml);
    let resp: Response;

    if (typeof input === "object" && input !== null && "url" in input) {
      resp = await this.request("/v1/extract/pdf", {
        method: "POST",
        headers: this.headers({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          pdf_url: input.url,
          pages: options.pages,
          formats,
          include_audit: includeAudit,
          include_html: includeHtml,
        }),
      });
    } else if (typeof input === "object" && input !== null && "base64" in input) {
      resp = await this.request("/v1/extract/pdf", {
        method: "POST",
        headers: this.headers({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          pdf_base64: input.base64,
          pages: options.pages,
          formats,
          include_audit: includeAudit,
          include_html: includeHtml,
        }),
      });
    } else if (typeof input === "string" && isHttpUrl(input)) {
      resp = await this.request("/v1/extract/pdf", {
        method: "POST",
        headers: this.headers({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          pdf_url: input.trim(),
          pages: options.pages,
          formats,
          include_audit: includeAudit,
          include_html: includeHtml,
        }),
      });
    } else {
      let blob: Blob;
      let filename = options.filename ?? "document.pdf";
      if (typeof input === "string") {
        const fs = await import("node:fs/promises");
        const path = await import("node:path");
        const buf = await fs.readFile(input);
        filename = options.filename ?? path.basename(input);
        const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
        blob = new Blob([bytes], { type: "application/pdf" });
      } else if (input instanceof Blob) {
        blob = input;
      } else if (input instanceof ArrayBuffer) {
        blob = new Blob([new Uint8Array(input)], { type: "application/pdf" });
      } else if (input instanceof Uint8Array) {
        const copy = new Uint8Array(input.byteLength);
        copy.set(input);
        blob = new Blob([copy], { type: "application/pdf" });
      } else {
        throw new InputError("Unsupported PDF input. Provide a file path, URL, Uint8Array, ArrayBuffer, or Blob.");
      }

      const form = new FormData();
      form.append("file", blob, filename);
      if (options.pages) form.append("pages", options.pages);
      form.append("formats", formats.join(","));
      form.append("include_audit", includeAudit ? "true" : "false");
      form.append("include_html", includeHtml ? "true" : "false");
      resp = await this.request("/v1/extract/pdf", {
        method: "POST",
        headers: this.headers(),
        body: form,
      });
    }

    return (await resp.json()) as ExtractPdfResult;
  }

  /** Check remaining keyless or API-key extraction quota. */
  async usage(): Promise<UsageInfo> {
    const resp = await this.request("/v1/usage", {
      method: "GET",
      headers: this.headers(),
    });
    return (await resp.json()) as UsageInfo;
  }

  /** Programmatically obtain a free API key (100 charts/month, valid email required, no credit card). */
  async register(options: RegisterOptions = {}): Promise<RegistrationResult> {
    const body: Record<string, string> = {};
    if (options.email) body.email = options.email;
    if (options.label) body.label = options.label;
    if (options.agentName) body.agent_name = options.agentName;
    const resp = await this.request("/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "deepchart-js/0.2.1" },
      body: JSON.stringify(body),
    });
    const reg = (await resp.json()) as RegistrationResult;
    if (options.apply !== false) {
      this.apiKey = reg.api_key;
    }
    return reg;
  }
}
