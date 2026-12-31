import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import {
  allowEnvBearerOptIn,
  allowedHosts,
  allowedOriginHosts,
  apiBaseUrl,
  DOCUMENTATION_URL,
  ICON_URL,
  MAX_BATCH_MESSAGES,
  MAX_REQUEST_BODY_BYTES,
  MCP_PROTOCOL,
  PRIVACY_URL,
  PRODUCT_NAME,
  publicMcpUrl,
  SERVICE_NAME,
  SUPPORT_URL,
  TENANT_BEARER_ENV,
  TERMS_URL,
  tenantBearerFromEnv,
  VERSION,
  WEBSITE_URL,
} from "./config.js";
import type { RuntimeEnv } from "./env.js";
import { envString, mergeRuntimeEnv, workerRuntimeEnv } from "./env.js";
import { hostnameFromHostHeader, hostnameFromOrigin } from "./hosts.js";
import {
  AS_METADATA_PATH,
  type AuthServerBinding,
  authorizationServerMetadata,
  bearerChallenge,
  bindingFetch,
  looksLikeOAuthToken,
  type OAuthSettings,
  oauthSettings,
  PRM_PATH_INSERT,
  PRM_ROOT,
  protectedResourceMetadata,
  validateOAuthToken,
} from "./oauth.js";
import { resultCardsEnabled } from "./result-card.js";
import {
  type AdvertisedTool,
  advertisedTenantTools,
  createKingMinosServer,
} from "./server.js";

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" };
export const MCP_ALLOW_METHODS = "POST, OPTIONS";

export type FetchMode = "worker" | "node";

export interface HandleFetchOptions {
  mode?: FetchMode;
  loopbackBound?: boolean;
  allowEnvBearer?: boolean;
  /** Worker `AUTH_SERVER` service binding (kingminos-api `KingMinosGateway`). */
  authServer?: AuthServerBinding;
}

export interface BearerResult {
  ok: true;
  token: string;
}

export interface BearerFailure {
  ok: false;
  status: number;
  body: { error: string; detail: "missing" | "malformed" };
}

export function serviceCard(): {
  name: string;
  product: string;
  version: string;
  docs: string;
  protocol: string;
  privacy_url: string;
  terms_url: string;
} {
  return {
    name: SERVICE_NAME,
    product: PRODUCT_NAME,
    version: VERSION,
    docs: "https://api.kingminos.com/openapi.yaml",
    protocol: MCP_PROTOCOL,
    privacy_url: PRIVACY_URL,
    terms_url: TERMS_URL,
  };
}

export function healthCard(env: RuntimeEnv = {}): {
  ok: true;
  service: string;
  version: string;
  git_sha: string | null;
} {
  return {
    ok: true,
    service: SERVICE_NAME,
    version: VERSION,
    git_sha: envString(env, "GIT_SHA") ?? null,
  };
}

/**
 * `oauth2` is listed only while MCP OAuth is on (`OAUTH_ENABLED=on` plus the
 * binding); API keys stay `bearer` either way.
 */
export function serverCard(
  env: RuntimeEnv,
  oauthOn = false,
): {
  serverInfo: { name: string; version: string };
  endpoint: string;
  transport: string;
  capabilities: { tools: object; resources: object; prompts: object };
  authentication: { required: true; schemes: Array<"bearer" | "oauth2"> };
  tools: AdvertisedTool[];
  websiteUrl: string;
  documentationUrl: string;
  supportUrl: string;
  iconUrl: string;
  privacy_url: string;
  terms_url: string;
} {
  return {
    serverInfo: { name: PRODUCT_NAME, version: VERSION },
    endpoint: publicMcpUrl(env),
    transport: "streamable-http",
    capabilities: { tools: {}, resources: {}, prompts: {} },
    authentication: {
      required: true,
      schemes: oauthOn ? ["bearer", "oauth2"] : ["bearer"],
    },
    tools: advertisedTenantTools(),
    websiteUrl: WEBSITE_URL,
    documentationUrl: DOCUMENTATION_URL,
    supportUrl: SUPPORT_URL,
    iconUrl: ICON_URL,
    privacy_url: PRIVACY_URL,
    terms_url: TERMS_URL,
  };
}

export function envBearerAllowed(
  options: HandleFetchOptions,
  env: RuntimeEnv,
): boolean {
  if (options.mode !== "node") {
    return false;
  }
  if (options.loopbackBound !== true) {
    return false;
  }
  return options.allowEnvBearer === true || allowEnvBearerOptIn(env);
}

export function readTenantBearer(
  authorization: string | null | undefined,
  env: RuntimeEnv,
  options: HandleFetchOptions = {},
): BearerResult | BearerFailure {
  if (
    authorization !== undefined &&
    authorization !== null &&
    authorization.length > 0
  ) {
    const match = /^Bearer\s+(\S+)\s*$/i.exec(authorization);
    if (!match?.[1]) {
      return {
        ok: false,
        status: 401,
        body: { error: "Unauthorized", detail: "malformed" },
      };
    }
    return { ok: true, token: match[1] };
  }
  if (envBearerAllowed(options, env)) {
    const fromEnv = tenantBearerFromEnv(env);
    if (fromEnv) {
      return { ok: true, token: fromEnv };
    }
  }
  return {
    ok: false,
    status: 401,
    body: { error: "Missing Authorization header", detail: "missing" },
  };
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

export function requestHostname(request: Request): string {
  const header = request.headers.get("host");
  if (header && header.trim().length > 0) {
    return hostnameFromHostHeader(header);
  }
  return hostnameFromHostHeader(new URL(request.url).host);
}

export function hostAllowed(
  request: Request,
  env: RuntimeEnv,
  mode: FetchMode,
): boolean {
  const allow = allowedHosts(env, mode);
  if (allow.length === 0) {
    return true;
  }
  return allow.includes(requestHostname(request));
}

export function originAllowed(request: Request, env: RuntimeEnv): boolean {
  const origin = request.headers.get("origin");
  if (origin === null || origin === "") {
    return true;
  }
  const hostname = hostnameFromOrigin(origin);
  if (!hostname) {
    return false;
  }
  return allowedOriginHosts(env).includes(hostname);
}

function requestPath(url: URL): string {
  if (url.pathname.length > 1 && url.pathname.endsWith("/")) {
    return url.pathname.slice(0, -1);
  }
  return url.pathname;
}

function methodNotAllowed(): Response {
  return new Response(null, {
    status: 405,
    headers: { allow: MCP_ALLOW_METHODS },
  });
}

async function handleMcp(
  request: Request,
  env: RuntimeEnv,
  options: HandleFetchOptions,
  oauth: OAuthSettings | null,
): Promise<Response> {
  const mode = options.mode ?? "worker";
  if (!hostAllowed(request, env, mode)) {
    return jsonResponse(403, { error: "Forbidden host" });
  }
  if (!originAllowed(request, env)) {
    return jsonResponse(403, { error: "Forbidden origin" });
  }

  if (oauth) {
    const presented = /^Bearer\s+(\S+)\s*$/i.exec(
      request.headers.get("authorization") ?? "",
    )?.[1];
    if (presented && looksLikeOAuthToken(presented)) {
      let validated: Awaited<ReturnType<typeof validateOAuthToken>>;
      try {
        validated = await validateOAuthToken(oauth, presented);
      } catch {
        // Never fail open: an auth-server outage is a retryable 503, not a pass.
        return jsonResponse(503, {
          error: "Authorization server unavailable",
          hint: "Try again in a moment.",
        });
      }
      if (!validated) {
        return challengeResponse(oauth, "invalid_token", {
          error: "Unauthorized",
          hint: "Sign in to KingMinos again from your app.",
        });
      }
      return serveMcp(request, {
        bearer: presented,
        apiBaseUrl: apiBaseUrl(env),
        fetchImpl: bindingFetch(oauth.binding),
        oauth: {
          platform: validated.props.platform ?? "other",
          metadataUrl: oauth.metadataUrl,
        },
        resultCards: resultCardsEnabled(env),
      });
    }
  }

  const bearer = readTenantBearer(
    request.headers.get("authorization"),
    env,
    options,
  );
  if (!bearer.ok) {
    const body = {
      error: bearer.body.error,
      hint:
        bearer.body.detail === "malformed"
          ? "Authorization must be Bearer <token>."
          : envBearerAllowed(options, env)
            ? `Send Authorization: Bearer <token> or set ${TENANT_BEARER_ENV}.`
            : "Send Authorization: Bearer <token>.",
    };
    // With OAuth on, the 401 also tells MCP clients where to sign in (RFC 9728).
    return oauth
      ? challengeResponse(oauth, undefined, body)
      : jsonResponse(bearer.status, body);
  }

  return serveMcp(request, {
    bearer: bearer.token,
    apiBaseUrl: apiBaseUrl(env),
  });
}

function challengeResponse(
  oauth: OAuthSettings,
  error: "invalid_token" | undefined,
  body: unknown,
): Response {
  return new Response(JSON.stringify(body), {
    status: 401,
    headers: {
      ...JSON_HEADERS,
      "www-authenticate": bearerChallenge(oauth, error),
    },
  });
}

/** The body, or null once it passes `max`. Stops reading there. */
async function readBodyCapped(
  request: Request,
  max: number,
): Promise<Uint8Array | null> {
  const reader = request.body?.getReader();
  if (!reader) {
    return new Uint8Array();
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

/** True for a JSON-RPC batch over the limit. Bad JSON is left to the SDK's own error. */
function batchTooLong(body: Uint8Array): boolean {
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(body));
    return Array.isArray(parsed) && parsed.length > MAX_BATCH_MESSAGES;
  } catch {
    return false;
  }
}

async function serveMcp(
  incoming: Request,
  context: Parameters<typeof createKingMinosServer>[0],
): Promise<Response> {
  let request = incoming;
  if (incoming.method === "POST") {
    const body = await readBodyCapped(incoming, MAX_REQUEST_BODY_BYTES);
    if (body === null) {
      return jsonResponse(413, { error: "Payload too large" });
    }
    if (batchTooLong(body)) {
      return jsonResponse(400, {
        error: "Batch too long",
        hint: `Send at most ${MAX_BATCH_MESSAGES} messages in one request.`,
      });
    }
    request = new Request(incoming.url, {
      method: "POST",
      headers: incoming.headers,
      body,
      signal: incoming.signal,
    });
  }
  const server = createKingMinosServer(context);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await transport.close();
    await server.close();
  }
}

export const OPENAI_APPS_CHALLENGE_PATH = "/.well-known/openai-apps-challenge";

/**
 * OpenAI app-submission domain verification
 * (https://developers.openai.com/apps-sdk/deploy/submission, "Domain
 * verification details"): the exact portal token as plain text, not JSON.
 * 404 until the `OPENAI_APPS_CHALLENGE` secret is set. Never logged.
 */
function openAiAppsChallenge(env: RuntimeEnv): Response {
  const token = envString(env, "OPENAI_APPS_CHALLENGE");
  if (!token) {
    return jsonResponse(404, { error: "Not found" });
  }
  return new Response(token, {
    status: 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

export async function handleFetch(
  request: Request,
  env?: RuntimeEnv,
  options: HandleFetchOptions = {},
): Promise<Response> {
  const mode = options.mode ?? "worker";
  const runtime =
    mode === "worker" ? workerRuntimeEnv(env) : mergeRuntimeEnv(env);
  const url = new URL(request.url);
  const path = requestPath(url);
  console.log(
    JSON.stringify({
      message: "kingminos-mcp request",
      method: request.method,
      path,
    }),
  );

  if (request.method === "GET" && path === "/") {
    return jsonResponse(200, serviceCard());
  }
  if (request.method === "GET" && path === "/health") {
    return jsonResponse(200, healthCard(runtime));
  }
  if (request.method === "GET" && path === OPENAI_APPS_CHALLENGE_PATH) {
    return openAiAppsChallenge(runtime);
  }
  const oauth = oauthSettings(runtime, options.authServer);
  if (
    request.method === "GET" &&
    path === "/.well-known/mcp/server-card.json"
  ) {
    return jsonResponse(200, serverCard(runtime, oauth !== null));
  }
  if (oauth && request.method === "GET") {
    if (path === PRM_PATH_INSERT || path === PRM_ROOT) {
      return new Response(JSON.stringify(protectedResourceMetadata(oauth)), {
        status: 200,
        headers: {
          ...JSON_HEADERS,
          "cache-control": "public, max-age=300",
          "access-control-allow-origin": "*",
        },
      });
    }
    if (path === AS_METADATA_PATH) {
      return authorizationServerMetadata(oauth);
    }
  }
  if (path === "/mcp") {
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: { allow: MCP_ALLOW_METHODS },
      });
    }
    if (request.method !== "POST") {
      return methodNotAllowed();
    }
    return handleMcp(request, runtime, { ...options, mode }, oauth);
  }

  return jsonResponse(404, { error: "Not found" });
}
