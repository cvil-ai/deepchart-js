export { DeepChart, tableToRecords } from "./client.js";
export {
  AuthenticationError,
  ChartNotFoundError,
  DeepChartError,
  InputError,
  RateLimitError,
} from "./errors.js";
export { createDeepChartTools } from "./tools.js";
export type { JsonSchemaToolDefinition } from "./tools.js";
export type {
  AccountTier,
  AuditInfo,
  AuthMode,
  AxisMeta,
  ChartInput,
  DataPoint,
  DeepChartOptions,
  ErrorDetail,
  ExtractedSeries,
  ExtractionMeta,
  ExtractionStatus,
  ExtractOptions,
  ExtractResult,
  OutputFormat,
  RegisterOptions,
  RegistrationResult,
  SeriesSource,
  TableData,
  UsageInfo,
} from "./types.js";
