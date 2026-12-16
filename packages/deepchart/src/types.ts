/** Canonical types matching DeepChart API OpenAPI 3.1 schema (https://api.cvil.ai/openapi.json). */

export type OutputFormat = "json" | "table" | "csv" | "markdown";
export type ExtractionStatus = "ok" | "no_chart_detected" | "extraction_error";
export type SeriesSource = "native_stroke" | "guide_fallback" | "unknown";
export type AuthMode = "keyless" | "api_key" | "oauth";
export type AccountTier = "keyless" | "free" | "payg";

export interface AxisMeta {
  label?: string | null;
  scale: string;
  unit?: string | null;
  calibrated: boolean;
  range?: [number, number] | null;
}

export interface DataPoint {
  x: number | string;
  y: number;
}

export interface ExtractedSeries {
  name: string;
  source: SeriesSource;
  color?: string | null;
  line_style?: string | null;
  point_count: number;
  points: DataPoint[];
}

export interface TableData {
  columns: string[];
  rows: Array<Array<number | string | null>>;
}

export interface AuditInfo {
  ours_ok: boolean;
  gemini_ok: boolean;
  native_stroke_ratio: number;
  series_sources: Record<string, string>;
  axis_calibration?: Record<string, unknown> | null;
  warnings: string[];
}

export interface ExtractionMeta {
  model_version: string;
  engine_commit: string;
  latency_ms: number;
  billed_images: number;
  unit_price_usd: number;
  auth_mode: AuthMode;
  tier: AccountTier;
  remaining_quota?: number | null;
  cached: boolean;
  image_sha256: string;
  image_width: number;
  image_height: number;
}

export interface ErrorDetail {
  code: string;
  message: string;
  billed_images: number;
  retry_after_seconds?: number | null;
  signup_url?: string | null;
  auth_md_url?: string | null;
}

export interface ExtractResult {
  id: string;
  status: ExtractionStatus;
  chart_type: string;
  title?: string | null;
  axes: Record<string, AxisMeta>;
  series: ExtractedSeries[];
  table?: TableData | null;
  csv?: string | null;
  markdown?: string | null;
  audit?: AuditInfo | null;
  error?: ErrorDetail | null;
  meta: ExtractionMeta;
}

export interface UsageInfo {
  auth_mode: AuthMode;
  tier: AccountTier;
  used: number;
  limit: number;
  remaining: number;
  period: "day" | "month";
  unit_price_usd: number;
  zero_charge_on_failure: boolean;
  upgrade_url: string;
  auth_md_url: string;
}

export interface RegistrationResult {
  api_key: string;
  key_prefix: string;
  tier: AccountTier;
  monthly_limit: number;
  unit_price_usd: number;
  zero_charge_on_failure: boolean;
  auth_header: string;
  docs_url: string;
  auth_md_url: string;
}

export interface DeepChartOptions {
  /** Optional CVIL API key. Omit to use keyless tier (20 charts/day per IP). */
  apiKey?: string;
  /** Override API base URL (default: https://api.cvil.ai). */
  baseUrl?: string;
  /** Request timeout in milliseconds (default: 60000). */
  timeoutMs?: number;
  /** Retry count for transient 502/503/504 responses (default: 2). */
  maxRetries?: number;
  /** Custom fetch implementation for tests or specialized runtimes. */
  fetch?: typeof globalThis.fetch;
}

export type ChartInput =
  | string
  | Uint8Array
  | ArrayBuffer
  | Blob
  | { url: string }
  | { base64: string };

export interface ExtractOptions {
  formats?: OutputFormat[];
  includeAudit?: boolean;
  raiseOnNoChart?: boolean;
  filename?: string;
}

export interface RegisterOptions {
  email?: string;
  label?: string;
  agentName?: string;
  /** Automatically apply the returned key to this client instance (default: true). */
  apply?: boolean;
}

export interface PdfChartItem {
  page: number;
  chart_index: number;
  status: ExtractionStatus;
  chart_type: string;
  figure_title?: string | null;
  panel_title?: string | null;
  box_2d?: [number, number, number, number] | null;
  y_unit?: string | null;
  x_cadence?: string | null;
  axes: Record<string, AxisMeta>;
  series: ExtractedSeries[];
  table?: TableData | null;
  csv?: string | null;
  markdown?: string | null;
  html_table?: string | null;
  audit?: AuditInfo | null;
  error?: ErrorDetail | null;
}

export interface PdfExtractionMeta {
  model_version: string;
  engine_commit: string;
  router_model: string;
  router_thinking_budget: number;
  latency_ms: number;
  total_pages: number;
  pages_processed: number[];
  charts_detected: number;
  charts_extracted: number;
  billed_images: number;
  unit_price_usd: number;
  auth_mode: AuthMode;
  tier: AccountTier;
  remaining_quota?: number | null;
  cached: boolean;
  pdf_sha256: string;
}

export interface ExtractPdfResult {
  id: string;
  status: "ok" | "no_charts_detected" | "extraction_error";
  charts: PdfChartItem[];
  markdown?: string | null;
  error?: ErrorDetail | null;
  meta: PdfExtractionMeta;
}

export interface ExtractPdfOptions {
  /** 1-indexed page selection (e.g. "1", "1-3", "1,4"). */
  pages?: string;
  formats?: OutputFormat[];
  includeAudit?: boolean;
  includeHtml?: boolean;
  filename?: string;
}
