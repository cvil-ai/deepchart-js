/** Typed error hierarchy for DeepChart SDK. */

export class DeepChartError extends Error {
  readonly code: string;
  readonly statusCode?: number;
  readonly billedImages: number;

  constructor(
    message: string,
    opts?: { code?: string; statusCode?: number; billedImages?: number },
  ) {
    super(message);
    this.name = "DeepChartError";
    this.code = opts?.code ?? "deepchart_error";
    this.statusCode = opts?.statusCode;
    this.billedImages = opts?.billedImages ?? 0;
  }
}

export class AuthenticationError extends DeepChartError {
  constructor(message: string, code = "unauthorized") {
    super(message, { code, statusCode: 401, billedImages: 0 });
    this.name = "AuthenticationError";
  }
}

export class InputError extends DeepChartError {
  constructor(message: string, code = "invalid_input", statusCode = 400) {
    super(message, { code, statusCode, billedImages: 0 });
    this.name = "InputError";
  }
}

export class RateLimitError extends DeepChartError {
  readonly retryAfterSeconds?: number;
  readonly signupUrl?: string;
  readonly authMdUrl?: string;

  constructor(
    message: string,
    opts?: {
      code?: string;
      retryAfterSeconds?: number;
      signupUrl?: string;
      authMdUrl?: string;
    },
  ) {
    super(message, { code: opts?.code ?? "rate_limit_exceeded", statusCode: 429, billedImages: 0 });
    this.name = "RateLimitError";
    this.retryAfterSeconds = opts?.retryAfterSeconds;
    this.signupUrl = opts?.signupUrl;
    this.authMdUrl = opts?.authMdUrl;
  }
}

export class ChartNotFoundError extends DeepChartError {
  constructor(message = "No extractable chart was detected in this image.") {
    super(message, { code: "no_chart_detected", statusCode: 200, billedImages: 0 });
    this.name = "ChartNotFoundError";
  }
}
