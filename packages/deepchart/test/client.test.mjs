import test from "node:test";
import assert from "node:assert/strict";
import { DeepChart, RateLimitError, tableToRecords } from "../dist/esm/index.js";

test("keyless extract parses CSV, series, and table records", async () => {
  const mockFetch = async (url, init) => {
    assert.equal(url, "https://api.cvil.ai/v1/extract");
    assert.equal(init.method, "POST");
    return new Response(
      JSON.stringify({
        id: "ext_test123",
        status: "ok",
        chart_type: "2d_line_plot",
        axes: { x: { label: "Year", scale: "linear", calibrated: true } },
        series: [{ name: "Rev", source: "native_stroke", point_count: 2, points: [{ x: 2024, y: 10 }, { x: 2025, y: 15 }] }],
        table: { columns: ["Year", "Rev"], rows: [[2024, 10], [2025, 15]] },
        csv: "Year,Rev\n2024,10\n2025,15\n",
        markdown: "| Year | Rev |\n|---|---|\n| 2024 | 10 |\n| 2025 | 15 |",
        meta: {
          model_version: "deepchart-2026-12-09",
          engine_commit: "7978a05",
          latency_ms: 2100,
          billed_images: 0,
          unit_price_usd: 0.003,
          auth_mode: "keyless",
          tier: "keyless",
          remaining_quota: 19,
          cached: false,
          image_sha256: "abc",
          image_width: 300,
          image_height: 200,
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  const client = new DeepChart({ fetch: mockFetch });
  const res = await client.extract("https://example.com/chart.png");
  assert.equal(res.status, "ok");
  assert.equal(res.meta.unit_price_usd, 0.003);
  assert.deepEqual(tableToRecords(res), [
    { Year: 2024, Rev: 10 },
    { Year: 2025, Rev: 15 },
  ]);
});

test("429 response throws typed RateLimitError with auth.md URL", async () => {
  const mockFetch = async () =>
    new Response(
      JSON.stringify({
        error: {
          code: "keyless_daily_limit_exceeded",
          message: "Daily keyless limit reached",
          billed_images: 0,
          retry_after_seconds: 120,
          signup_url: "https://api.cvil.ai/v1/auth/register",
          auth_md_url: "https://cvil.ai/auth.md",
        },
      }),
      { status: 429, headers: { "Content-Type": "application/json", "Retry-After": "120" } },
    );

  const client = new DeepChart({ fetch: mockFetch, maxRetries: 0 });
  await assert.rejects(
    () => client.extract("https://example.com/chart.png"),
    (err) => {
      assert.ok(err instanceof RateLimitError);
      assert.equal(err.retryAfterSeconds, 120);
      assert.equal(err.authMdUrl, "https://cvil.ai/auth.md");
      assert.equal(err.billedImages, 0);
      return true;
    },
  );
});

test("extractPdf posts to /v1/extract/pdf and returns per-chart tables", async () => {
  const mockFetch = async (url, init) => {
    assert.equal(url, "https://api.cvil.ai/v1/extract/pdf");
    assert.equal(init.method, "POST");
    return new Response(
      JSON.stringify({
        id: "pdf_test01",
        status: "ok",
        charts: [
          {
            page: 1,
            chart_index: 0,
            status: "ok",
            chart_type: "line",
            figure_title: "Figure 1",
            axes: {},
            series: [],
            csv: "Year,Rev\n2024,10\n",
            markdown: "| Year | Rev |\n|---|---|\n| 2024 | 10 |",
          },
        ],
        markdown: "### Page 1 · Chart 1 — Figure 1",
        meta: {
          model_version: "deepchart-2026-12-09",
          engine_commit: "7978a05",
          router_model: "gemini-2.5-flash",
          router_thinking_budget: 0,
          latency_ms: 3200,
          total_pages: 2,
          pages_processed: [1],
          charts_detected: 1,
          charts_extracted: 1,
          billed_images: 0,
          unit_price_usd: 0.003,
          auth_mode: "keyless",
          tier: "keyless",
          remaining_quota: 19,
          cached: false,
          pdf_sha256: "pdfsha",
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  const client = new DeepChart({ fetch: mockFetch });
  const res = await client.extractPdf("https://example.com/report.pdf", { pages: "1" });
  assert.equal(res.status, "ok");
  assert.equal(res.meta.charts_extracted, 1);
  assert.equal(res.charts[0].figure_title, "Figure 1");
});
