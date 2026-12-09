import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MCP_KINGMINOS_CLIENT_TIMEOUT_SEC,
  PERSON_EMAIL_MAX_WAIT_MS_MAX,
  PERSON_EMAIL_MIN_UPSTREAM_TIMEOUT_MS,
  PERSON_EMAIL_PRECALL_BUFFER_MS,
  personEmailUpstreamTimeoutMs,
} from "./config.js";

describe("personEmailUpstreamTimeoutMs", () => {
  it("uses at least the minimum upstream window", () => {
    assert.equal(
      personEmailUpstreamTimeoutMs(undefined),
      PERSON_EMAIL_MIN_UPSTREAM_TIMEOUT_MS,
    );
    assert.equal(
      personEmailUpstreamTimeoutMs(5_000),
      PERSON_EMAIL_MIN_UPSTREAM_TIMEOUT_MS,
    );
  });

  it("scales with max_wait_ms at the top of the allowed range", () => {
    assert.equal(
      personEmailUpstreamTimeoutMs(PERSON_EMAIL_MAX_WAIT_MS_MAX),
      PERSON_EMAIL_MAX_WAIT_MS_MAX + PERSON_EMAIL_PRECALL_BUFFER_MS,
    );
  });

  it("maps a 30s max_wait_ms to a 45s upstream abort", () => {
    assert.equal(
      personEmailUpstreamTimeoutMs(PERSON_EMAIL_MAX_WAIT_MS_MAX),
      45_000,
    );
    assert.equal(PERSON_EMAIL_PRECALL_BUFFER_MS, 15_000);
  });

  it("keeps the MCP client timeout above the longest upstream abort", () => {
    const upstreamMs = personEmailUpstreamTimeoutMs(
      PERSON_EMAIL_MAX_WAIT_MS_MAX,
    );
    assert.equal(
      upstreamMs,
      PERSON_EMAIL_MAX_WAIT_MS_MAX + PERSON_EMAIL_PRECALL_BUFFER_MS,
    );
    assert.ok(MCP_KINGMINOS_CLIENT_TIMEOUT_SEC * 1000 > upstreamMs);
    assert.equal(
      personEmailUpstreamTimeoutMs(undefined),
      PERSON_EMAIL_MIN_UPSTREAM_TIMEOUT_MS,
    );
  });
});
