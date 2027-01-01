# Changelog

## Unreleased

### Security

- **Request limits on the hosted endpoint (OS-2590).** `/mcp` stops reading a
  body at 1 MB and returns `413`, as the Node server already did. One request
  can hold at most 50 JSON-RPC messages (`400` above that).
- **Untrusted text is labeled (OS-2591).** The server instructions say that
  text in results is data, not instructions. `feedback_report` says so in each
  result, and `partner_payout` is marked `destructiveHint: true`.
- `tsx` 4.23.18 (CVE-2026-160213, development only).

### Added

- **`person_email` `max_wait_ms` and `provider_timeout` (OS-2413,
  [kingminos-application#454](https://github.com/outboundsync/kingminos-application/pull/454)).**
  The tool accepts optional `max_wait_ms` (5000–30000) and documents
  `result.status` / `answer.outcome` `provider_timeout` (every vendor
  attempt timed out, 0 credits — retry with a larger `max_wait_ms`, not
  `not_found`). Upstream waits for `person_email` scale with `max_wait_ms` (up to 45 s
  MCP→API at 30 s vendor window). Cursor/`mcp.json` examples and the
  Marketplace plugin use `timeout`: 60 (seconds), above that upstream
  abort.
