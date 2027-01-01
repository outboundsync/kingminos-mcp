import { z } from "zod";

/** routing.only / order / ignore. Keep in lockstep with inventory/openapi-surfaces.json providers[]. */
export const PROVIDER_NAME_VALUES = [
  "zoominfo",
  "leadmagic",
  "websearch",
  "findymail",
  "wiza",
  "aiark",
  "dns",
  "site_probe",
  "wikidata",
  "gleif",
  "rdap",
  "builtwith",
  "prospeo",
  "apollo",
  "companyurlfinder",
  "peopledatalabs",
  "hginsights",
  "brandfetch",
  "enrichcrm",
  "favicon",
  "lemlist",
] as const;

/** put_credentials / delete_credentials. Keep in lockstep with inventory credentialProviders[]. */
export const CREDENTIAL_PROVIDER_VALUES = [
  "zoominfo",
  "leadmagic",
  "findymail",
  "wiza",
  "aiark",
  "builtwith",
  "prospeo",
  "apollo",
  "companyurlfinder",
  "peopledatalabs",
  "hginsights",
  "brandfetch",
  "enrichcrm",
  "lemlist",
  "snovio",
  "cognism",
  "lusha",
  "starbridge",
  "clay",
  "databar",
  "quickenrich",
  "getleads",
  "blitzapi",
] as const;

/** put_credentials OAuth vendors ({ clientId, clientSecret }). Keep in lockstep with application OAUTH_PROVIDER_NAMES. */
export const OAUTH_CREDENTIAL_PROVIDER_VALUES = ["zoominfo", "snovio"] as const;

export const ProviderName = z
  .enum(PROVIDER_NAME_VALUES)
  .describe(
    "Stable provider id from get_providers. Use routing.only / ignore to include or skip a vendor.",
  );

export const CredentialProvider = z
  .enum(CREDENTIAL_PROVIDER_VALUES)
  .describe(
    "Vendor id for a stored tenant key. ZoomInfo and Snov.io need clientId and clientSecret; others need apiKey. Websearch and favicon are house-only and cannot be stored (400 validation_failed, reason byok_not_supported).",
  );

export const ExplainMode = z
  .enum(["default", "full", "minimal"])
  .describe(
    "Response verbosity. Omit or default is the clean v2 envelope (no trace). full adds trace. minimal aliases default (SFDC Flow).",
  );

export const SchemaPin = z
  .enum(["2"])
  .describe("Pin the KingMinos envelope to schema_version 2.");

const IdentifierInput = z.object({
  provider: z.string().optional(),
  id_type: z.string().optional().describe("Request alias for idType"),
  idType: z.string().optional().describe("Request alias for id_type"),
  value: z.string().optional(),
});

const MaxProviderCredits = z.union([
  z.number(),
  z
    .object({
      "company.resolve": z.number().optional(),
      "person.verify_employment": z.number().optional(),
      "company.domain": z.number().optional(),
      "company.hierarchy": z.number().optional(),
      "company.b2b_social": z.number().optional(),
      "company.icon": z.number().optional(),
      "company.description": z.number().optional(),
      "person.language": z.number().optional(),
    })
    .strict(),
]);

export const RoutingRequest = z
  .object({
    path: z
      .enum([
        "speed",
        "balance",
        "value",
        "auto",
        "accuracy",
        "coverage",
        "fast",
      ])
      .optional()
      .describe(
        "Product path. company.resolve omit = auto (value|auto|accuracy|coverage). person.verify_employment omit = balance (speed|balance|accuracy only).",
      ),
    preset: z
      .enum([
        "speed",
        "balance",
        "value",
        "auto",
        "accuracy",
        "coverage",
        "name_only",
        "zi_stamp",
        "fast",
      ])
      .optional()
      .describe(
        "Back-compat alias of path plus zi_stamp (optional vendor-id stamp first). Prefer path.",
      ),
    strategy: z.enum(["waterfall"]).optional(),
    order: z.array(ProviderName).optional(),
    allow_fallbacks: z.boolean().optional(),
    max_provider_credits: MaxProviderCredits.optional(),
    free_first: z.boolean().optional(),
    only: z.array(ProviderName).optional(),
    ignore: z.array(ProviderName).optional(),
    allow_paid_linkedin_lookup: z
      .boolean()
      .optional()
      .describe(
        "Email→profile lookup when no LinkedIn URL is known. Default-on for balance/accuracy. Speed stays off.",
      ),
  })
  .strict();

export const CompanyDomainRoutingRequest = z
  .object({
    path: z
      .enum([
        "speed",
        "balance",
        "accuracy",
        "coverage",
        "value",
        "auto",
        "fast",
        "name_only",
      ])
      .optional()
      .describe(
        "company.domain path. Omit = balance. coverage is accuracy plus more sources. Legacy: fast/value/name_only → speed, auto → balance.",
      ),
    preset: z
      .enum([
        "speed",
        "balance",
        "accuracy",
        "coverage",
        "value",
        "auto",
        "name_only",
        "zi_stamp",
        "fast",
      ])
      .optional(),
    strategy: z.enum(["waterfall"]).optional(),
    order: z.array(ProviderName).optional(),
    allow_fallbacks: z.boolean().optional(),
    max_provider_credits: MaxProviderCredits.optional(),
    free_first: z.boolean().optional(),
    only: z.array(ProviderName).optional(),
    ignore: z.array(ProviderName).optional(),
    allow_paid_linkedin_lookup: z.boolean().optional(),
  })
  .strict();

export const ComplianceRequest = z
  .object({
    soc2: z
      .boolean()
      .optional()
      .describe(
        "When true, every considered hop must have a house SOC 2 attestation.",
      ),
    data: z
      .boolean()
      .optional()
      .describe(
        "When true, every considered hop must publish a customer DPA and/or a thorough public privacy policy.",
      ),
  })
  .strict();

const CommonRunOptions = {
  dry_run: z
    .boolean()
    .optional()
    .describe(
      "When true, skip credit spend and run persistence. API default is false — calls are not free unless you set this.",
    ),
  external_ref: z
    .string()
    .optional()
    .describe("Client correlation key. Round-trips on the run response."),
  compliance: ComplianceRequest.optional(),
  schema_version: SchemaPin.optional(),
  explain: ExplainMode.optional().describe(
    "Maps to X-Router-Explain / ?explain=. Omit for the clean envelope.",
  ),
  idempotency_key: z
    .string()
    .optional()
    .describe(
      "Sent as Idempotency-Key on capability POSTs. Same key and same request replays a completed run (no new charge). A free no_decision miss is re-run, not replayed. The same key with a different request is 409 idempotency_conflict; while the first call is still running it is 409 idempotency_in_flight. A failed or abandoned (about 40 s idle) run that already contacted a paid vendor is 409 idempotency_spent; an unpaid one is re-run.",
    ),
};

export const ResolveCompanyInput = {
  email: z
    .string()
    .optional()
    .describe("Typical caller input. Domain is derived after @ when needed."),
  domain: z
    .string()
    .optional()
    .describe("Also accepts email-shaped strings (domain extracted after @)."),
  website: z.string().optional(),
  name: z
    .string()
    .optional()
    .describe(
      "Accepted on the request. Name-only (no domain/email/website) is no_decision / no_domain and does not search.",
    ),
  routing: RoutingRequest.optional(),
  ...CommonRunOptions,
};

export const DecideCompanyDomainInput = {
  domain: z.string().optional(),
  website: z.string().optional(),
  email: z.string().optional(),
  name: z
    .string()
    .optional()
    .describe("Optional company name. Alias company_name is accepted."),
  company_name: z.string().optional().describe("Alias of name."),
  city: z.string().optional(),
  state: z.string().optional(),
  country: z.string().optional(),
  postal_code: z.string().optional(),
  phone: z.string().optional(),
  linkedin_url: z
    .string()
    .optional()
    .describe(
      "LinkedIn company page URL (linkedin.com/company/...). Person /in/ URLs are rejected.",
    ),
  family_policy: z
    .enum(["collapse_brand", "separate_regional"])
    .optional()
    .describe(
      "How alias / regional / family facts map to CRM shape. Omit = collapse_brand.",
    ),
  routing: CompanyDomainRoutingRequest.optional(),
  path: z
    .enum([
      "speed",
      "balance",
      "accuracy",
      "coverage",
      "value",
      "auto",
      "fast",
      "name_only",
    ])
    .optional()
    .describe(
      "Flattened alias of routing.path. Nested routing.path wins when both are sent.",
    ),
  preset: z
    .enum([
      "speed",
      "balance",
      "accuracy",
      "coverage",
      "value",
      "auto",
      "name_only",
      "zi_stamp",
      "fast",
    ])
    .optional()
    .describe(
      "Flattened alias of routing.preset. Nested wins when both are sent.",
    ),
  skip_cache: z
    .boolean()
    .optional()
    .describe(
      "Skip the short-TTL company.domain cache read. Does not skip Idempotency-Key replay.",
    ),
  cache_bypass: z
    .boolean()
    .optional()
    .describe("When true, send X-Router-Cache: bypass (same as skip_cache)."),
  ...CommonRunOptions,
};

export const DecideCompanyHierarchyInput = {
  domain: z.string().optional(),
  website: z.string().optional(),
  email: z.string().optional(),
  name: z.string().optional(),
  country: z.string().optional(),
  routing: CompanyDomainRoutingRequest.optional(),
  path: z
    .enum(["speed", "balance", "accuracy", "value", "auto", "fast"])
    .optional()
    .describe(
      "Flattened alias of routing.path. Nested wins when both are sent. coverage is invalid.",
    ),
  preset: z
    .enum([
      "speed",
      "balance",
      "accuracy",
      "value",
      "auto",
      "name_only",
      "zi_stamp",
      "fast",
    ])
    .optional(),
  ...CommonRunOptions,
};

export const DecideCompanyB2bSocialInput = {
  name: z
    .string()
    .optional()
    .describe(
      "Unit/brand corroboration. Sufficient as the only subject on accuracy/coverage (name→domain runs); speed/balance do too when hint is sent. Unhinted speed/balance miss rather than guess when domain/website/email are absent.",
    ),
  domain: z
    .string()
    .optional()
    .describe(
      "Preferred subject (or website/email that hygiene-normalize to the same registrable).",
    ),
  website: z.string().optional(),
  email: z.string().optional(),
  country: z
    .string()
    .optional()
    .describe(
      "Optional ISO country for name→domain disambiguation. Used with hint.",
    ),
  hint: z
    .string()
    .optional()
    .describe(
      "Optional list/industry context for name→domain (for example UK PR agency). Any path uses it with country so short names resolve; on speed/balance it also turns name→domain on.",
    ),
  linkedin_url: z
    .string()
    .optional()
    .describe(
      "Optional company-page hint. Must be https://www.linkedin.com/company/{slug}. Person /in/ is 400.",
    ),
  routing: CompanyDomainRoutingRequest.optional(),
  path: z
    .enum([
      "speed",
      "balance",
      "accuracy",
      "coverage",
      "value",
      "auto",
      "fast",
      "name_only",
    ])
    .optional()
    .describe(
      "Flattened alias of routing.path. Omit = balance. Nested routing.path wins when both are sent.",
    ),
  preset: z
    .enum([
      "speed",
      "balance",
      "accuracy",
      "coverage",
      "value",
      "auto",
      "name_only",
      "zi_stamp",
      "fast",
    ])
    .optional()
    .describe(
      "Flattened alias of routing.preset. Nested wins when both are sent.",
    ),
  ...CommonRunOptions,
};

export const DecideCompanyIconInput = {
  domain: z
    .string()
    .describe(
      "Registrable domain to fetch, normalize, and host an icon for. Required.",
    ),
  name: z
    .string()
    .optional()
    .describe("Optional company-name hint for corroboration."),
  ...CommonRunOptions,
};

export const DecideCompanyDescriptionInput = {
  name: z
    .string()
    .optional()
    .describe(
      "Optional unit/brand corroboration. Name-only without domain/website/email is 400.",
    ),
  domain: z
    .string()
    .optional()
    .describe(
      "Required subject (or website/email that hygiene-normalize to the same registrable).",
    ),
  website: z.string().optional(),
  email: z.string().optional(),
  routing: CompanyDomainRoutingRequest.optional(),
  path: z
    .enum([
      "speed",
      "balance",
      "accuracy",
      "coverage",
      "value",
      "auto",
      "fast",
      "name_only",
    ])
    .optional()
    .describe(
      "Flattened alias of routing.path. Always pass explicitly; omitting it runs balance under a higher credit cap than an explicit path balance. Nested routing.path wins when both are sent. company.description paths (not aliases): speed = homepage meta/og then a data-provider description | balance = judge-ranked homepage extracts + meta/og + data-provider text, optional rewrite | accuracy = third-person compose from homepage evidence | coverage = accuracy compose plus off-homepage evidence (your own ZoomInfo key when stored).",
    ),
  preset: z
    .enum([
      "speed",
      "balance",
      "accuracy",
      "coverage",
      "value",
      "auto",
      "name_only",
      "zi_stamp",
      "fast",
    ])
    .optional()
    .describe(
      "Flattened alias of routing.preset. Nested wins when both are sent.",
    ),
  max_chars: z
    .number()
    .int()
    .min(80)
    .max(500)
    .optional()
    .describe(
      "Max description length (80–500, API default 300). Trims at a sentence boundary; never mid-word.",
    ),
  skip_cache: z
    .boolean()
    .optional()
    .describe(
      "Skip the 30-day company.description result-cache read and re-run the ladder (still writes). Same as cache_bypass (X-Router-Cache: bypass). Does not skip Idempotency-Key replay.",
    ),
  cache_bypass: z
    .boolean()
    .optional()
    .describe(
      "When true, send X-Router-Cache: bypass (same as skip_cache; other header values are 400). Does not skip Idempotency-Key replay.",
    ),
  ...CommonRunOptions,
};

export const MinConfidence = z
  .enum(["high", "medium", "low"])
  .describe(
    "Optional write floor; overrides the path default (speed / coverage / no-path = low, balance = medium, accuracy = high). A below-floor answer is withheld (blank, confidence kept) and bills 0. When the run billed 0, the withheld value is not returned anywhere in the body, including evidence, candidates and cache replays.",
  );

const PersonLanguagePath = z.enum(["speed", "balance", "accuracy"]);

export const PersonLanguageInput = {
  email: z
    .string()
    .optional()
    .describe("Work email. One of email / linkedin_url is required."),
  linkedin_url: z
    .string()
    .optional()
    .describe(
      "LinkedIn profile URL or slug. One of email / linkedin_url is required; an unparseable URL is 400 invalid_linkedin_url.",
    ),
  first_name: z
    .string()
    .optional()
    .describe(
      "Match-only: rejects a profile that belongs to someone else (person_mismatch). A name never infers a language.",
    ),
  last_name: z.string().optional().describe("Match-only (see first_name)."),
  person: z
    .object({
      email: z.string().optional(),
      linkedin_url: z.string().optional(),
      first_name: z.string().optional(),
      last_name: z.string().optional(),
    })
    .optional()
    .describe("Nested alternative to the top-level person fields."),
  min_confidence: MinConfidence.optional(),
  routing: z
    .object({
      path: PersonLanguagePath.optional().describe(
        "speed | balance (default) | accuracy. coverage is 400 invalid_routing.",
      ),
      preset: PersonLanguagePath.optional().describe("Alias of path."),
    })
    .optional()
    .describe(
      "Only path (or preset) is read; other routing fields are ignored.",
    ),
  skip_cache: z
    .boolean()
    .optional()
    .describe(
      "Skip the 30-day cache read (still writes). Same as cache_bypass (X-Router-Cache: bypass).",
    ),
  cache_bypass: z
    .boolean()
    .optional()
    .describe("When true, send X-Router-Cache: bypass (same as skip_cache)."),
  ...CommonRunOptions,
};

/** person.phone `format` (API 2026-10-13): which format fills `number`. */
export const PHONE_FORMAT_VALUES = [
  "e164",
  "international",
  "national",
  "digits",
  "digits_national",
] as const;

export const PHONE_TYPE_VALUES = [
  "mobile",
  "landline",
  "other",
  "unknown",
] as const;

export const PersonPhonePath = z.enum([
  "speed",
  "balance",
  "accuracy",
  "coverage",
]);

export const PersonPhoneInput = {
  email: z
    .string()
    .optional()
    .describe("Work email. One of email / linkedin_url is required."),
  linkedin_url: z
    .string()
    .optional()
    .describe(
      "LinkedIn profile URL or slug. One of email / linkedin_url is required; an unparseable URL is 400 invalid_linkedin_url.",
    ),
  first_name: z
    .string()
    .optional()
    .describe(
      "Match-only: rejects a profile that belongs to someone else (person_mismatch). A name never infers anything.",
    ),
  last_name: z.string().optional().describe("Match-only (see first_name)."),
  person: z
    .object({
      email: z.string().optional(),
      linkedin_url: z.string().optional(),
      first_name: z.string().optional(),
      last_name: z.string().optional(),
    })
    .optional()
    .describe("Nested alternative to the top-level person fields."),
  phone_types: z
    .array(z.enum(PHONE_TYPE_VALUES))
    .optional()
    .describe(
      "Answer filter: mobile | landline | other | unknown. Omit = any type. A number outside the filter is a miss for this request. Part of the cache key.",
    ),
  max_results: z
    .number()
    .int()
    .min(1)
    .max(10)
    .optional()
    .describe("Cap on the ranked result.phones list (1–10, API default 3)."),
  format: z
    .enum(PHONE_FORMAT_VALUES)
    .optional()
    .describe(
      "Which format fills `number` on best_phone and phones[]: e164 (default) | international | national | digits | digits_national. Every phone also carries e164 and all five under `formats`. Presentation only — not part of the cache key.",
    ),
  min_confidence: MinConfidence.optional(),
  routing: z
    .object({
      path: PersonPhonePath.optional().describe(
        "speed (cheapest/fastest) | balance (default; best single number) | accuracy (independent confirmation for high, else withhold) | coverage (several numbers).",
      ),
      only: z
        .array(ProviderName)
        .optional()
        .describe(
          "Vendor isolation: run only these providers. A known provider with no phone hop empties the ladder (not_configured).",
        ),
      ignore: z
        .array(ProviderName)
        .optional()
        .describe("Skip these providers."),
    })
    .optional()
    .describe(
      "path picks the router mode; only / ignore filter the vendor pool (part of the cache key). order is ignored — the planner orders vendors per request.",
    ),
  skip_cache: z
    .boolean()
    .optional()
    .describe(
      "Skip the 30-day cache read (still writes). Same as cache_bypass (X-Router-Cache: bypass).",
    ),
  cache_bypass: z
    .boolean()
    .optional()
    .describe("When true, send X-Router-Cache: bypass (same as skip_cache)."),
  ...CommonRunOptions,
};

export const TITLE_FIELD_VALUES = ["title", "seniority", "function"] as const;

export const PersonTitlePath = z.enum([
  "speed",
  "balance",
  "accuracy",
  "coverage",
]);

export const PersonTitleInput = {
  email: z
    .string()
    .optional()
    .describe("Work email. One of email / linkedin_url is required."),
  linkedin_url: z
    .string()
    .optional()
    .describe(
      "LinkedIn profile URL or slug. One of email / linkedin_url is required; an unparseable URL is 400 invalid_linkedin_url.",
    ),
  first_name: z
    .string()
    .optional()
    .describe(
      "Match-only: rejects a profile that belongs to someone else (person_mismatch). A name never infers anything.",
    ),
  last_name: z.string().optional().describe("Match-only (see first_name)."),
  company_domain: z
    .string()
    .optional()
    .describe(
      "Match-only current employer. A title at a different employer is never a hit (employer_mismatch). Never steers routing.",
    ),
  person: z
    .object({
      email: z.string().optional(),
      linkedin_url: z.string().optional(),
      first_name: z.string().optional(),
      last_name: z.string().optional(),
      company_domain: z.string().optional(),
    })
    .optional()
    .describe("Nested alternative to the top-level person fields."),
  fields: z
    .array(z.enum(TITLE_FIELD_VALUES))
    .optional()
    .describe(
      "Which answers you want: title | seniority | function. Omit = all three. The ladder walks until every requested field is answered; part of the cache key.",
    ),
  min_confidence: MinConfidence.optional(),
  routing: z
    .object({
      path: PersonTitlePath.optional().describe(
        "speed | balance (default) | accuracy | coverage. Only a hit bills; a miss or partial is free.",
      ),
      only: z
        .array(ProviderName)
        .optional()
        .describe(
          "Vendor isolation: run only these providers on the path's stack.",
        ),
      ignore: z
        .array(ProviderName)
        .optional()
        .describe("Skip these providers."),
      max_provider_credits: z
        .number()
        .min(0)
        .optional()
        .describe(
          "Below the path price the call is a 0-credit max_credits_reached noop.",
        ),
    })
    .optional()
    .describe(
      "path picks the ladder; only / ignore isolate vendors (part of the cache key).",
    ),
  skip_cache: z
    .boolean()
    .optional()
    .describe(
      "Skip the 30-day cache read (still writes). Same as cache_bypass (X-Router-Cache: bypass).",
    ),
  cache_bypass: z
    .boolean()
    .optional()
    .describe("When true, send X-Router-Cache: bypass (same as skip_cache)."),
  ...CommonRunOptions,
};

export const DecideCompanyXAccountInput = {
  name: z
    .string()
    .optional()
    .describe(
      "Unit/brand corroboration. Sufficient as the only subject on accuracy/coverage (name→domain runs there); speed/balance miss rather than guess when domain/website/email are absent.",
    ),
  domain: z
    .string()
    .optional()
    .describe(
      "Preferred subject (or website/email that hygiene-normalize to the same registrable).",
    ),
  website: z.string().optional(),
  email: z.string().optional(),
  country: z.string().optional(),
  hint: z.string().optional(),
  x_url: z
    .string()
    .optional()
    .describe(
      "Optional account hint, agree-check only. Must be https://x.com/{handle}.",
    ),
  min_confidence: MinConfidence.optional(),
  routing: CompanyDomainRoutingRequest.optional(),
  path: z
    .enum([
      "speed",
      "balance",
      "accuracy",
      "coverage",
      "value",
      "auto",
      "fast",
      "name_only",
    ])
    .optional()
    .describe(
      "Flattened alias of routing.path. Omit = balance. Nested routing.path wins when both are sent.",
    ),
  preset: z
    .enum([
      "speed",
      "balance",
      "accuracy",
      "coverage",
      "value",
      "auto",
      "name_only",
      "zi_stamp",
      "fast",
    ])
    .optional()
    .describe(
      "Flattened alias of routing.preset. Nested wins when both are sent.",
    ),
  ...CommonRunOptions,
};

export const PersonB2bSocialPath = z.enum([
  "speed",
  "balance",
  "accuracy",
  "coverage",
]);

export const PersonB2bSocialInput = {
  email: z
    .string()
    .optional()
    .describe(
      "Email address: the one discovery key. Required here or under person.email (else 400 email_required).",
    ),
  linkedin_url: z
    .string()
    .optional()
    .describe(
      "Match-only: a resolved profile with another slug is rejected (person_mismatch). Never a discovery key; a company page is 400 invalid_linkedin_url.",
    ),
  first_name: z
    .string()
    .optional()
    .describe(
      "Match-only: rejects a profile that belongs to someone else (person_mismatch). A name never discovers or scores anything.",
    ),
  last_name: z.string().optional().describe("Match-only (see first_name)."),
  person: z
    .object({
      email: z.string().optional(),
      linkedin_url: z.string().optional(),
      first_name: z.string().optional(),
      last_name: z.string().optional(),
    })
    .optional()
    .describe("Nested alternative to the top-level person fields."),
  min_confidence: MinConfidence.optional(),
  routing: z
    .object({
      path: PersonB2bSocialPath.optional().describe(
        "speed (floor low) | balance (default, floor medium) | accuracy (floor high) | coverage (floor low, highest fill). Only a hit bills; a miss, mismatch or below-floor withhold is free.",
      ),
      only: z
        .array(ProviderName)
        .optional()
        .describe(
          "Vendor isolation: run only these providers on the path's stack.",
        ),
      ignore: z
        .array(ProviderName)
        .optional()
        .describe("Skip these providers."),
      max_provider_credits: z
        .number()
        .min(0)
        .optional()
        .describe(
          "Below the path price the call is a 0-credit max_credits_reached noop.",
        ),
    })
    .optional()
    .describe(
      "path picks the ladder; only / ignore isolate vendors (part of the cache key).",
    ),
  skip_cache: z
    .boolean()
    .optional()
    .describe(
      "Skip the 30-day cache read (still writes). Same as cache_bypass (X-Router-Cache: bypass).",
    ),
  cache_bypass: z
    .boolean()
    .optional()
    .describe("When true, send X-Router-Cache: bypass (same as skip_cache)."),
  ...CommonRunOptions,
};

export const PersonNamePath = z.enum([
  "speed",
  "balance",
  "accuracy",
  "coverage",
]);

export const PersonNameInput = {
  email: z
    .string()
    .optional()
    .describe(
      "Email address. One of email / linkedin_url is required; a role address (admin@, info@) is never a person (role_address, 0 credits).",
    ),
  linkedin_url: z
    .string()
    .optional()
    .describe(
      "LinkedIn profile URL or slug. One of email / linkedin_url is required; an unparseable URL is 400 invalid_linkedin_url.",
    ),
  phone: z
    .string()
    .optional()
    .describe(
      "Accepted, never looked up: phone-only is unsupported_input (0 credits).",
    ),
  x_handle: z
    .string()
    .optional()
    .describe(
      "Accepted, never looked up: X-only is unsupported_input (0 credits).",
    ),
  person: z
    .object({
      email: z.string().optional(),
      linkedin_url: z.string().optional(),
    })
    .optional()
    .describe("Nested alternative to the top-level person fields."),
  min_confidence: MinConfidence.optional(),
  routing: z
    .object({
      path: PersonNamePath.optional().describe(
        "speed | balance (default) | accuracy | coverage. Only a hit bills; a miss, conflict or below-floor withhold is free.",
      ),
      only: z
        .array(ProviderName)
        .optional()
        .describe(
          "Vendor isolation: run only these providers on the path's stack.",
        ),
      ignore: z
        .array(ProviderName)
        .optional()
        .describe("Skip these providers."),
      max_provider_credits: z
        .number()
        .min(0)
        .optional()
        .describe(
          "Below the path price the call is a 0-credit max_credits_reached noop.",
        ),
    })
    .optional()
    .describe(
      "path picks the ladder; only / ignore isolate vendors (part of the cache key).",
    ),
  skip_cache: z
    .boolean()
    .optional()
    .describe(
      "Skip the 30-day cache read (still writes). Same as cache_bypass (X-Router-Cache: bypass).",
    ),
  cache_bypass: z
    .boolean()
    .optional()
    .describe("When true, send X-Router-Cache: bypass (same as skip_cache)."),
  ...CommonRunOptions,
};

export const EmailPath = z.enum(["speed", "balance", "accuracy", "coverage"]);

export const EmailVerifyInput = {
  email: z
    .string()
    .max(320)
    .describe(
      "The mailbox to check (required). Canonicalized before any check. A malformed address is answered (invalid, source local, 0 credits), not rejected.",
    ),
  min_confidence: MinConfidence.optional(),
  routing: z
    .object({
      path: EmailPath.optional().describe(
        "speed | balance (default) | accuracy | coverage. Only a delivered answer bills.",
      ),
    })
    .optional()
    .describe("path picks the ladder."),
  ...CommonRunOptions,
};

export const PersonEmailInput = {
  first_name: z
    .string()
    .optional()
    .describe(
      "Name route: first_name + last_name + company_domain together. A packed full name here (last_name blank) is split.",
    ),
  last_name: z.string().optional().describe("Name route (see first_name)."),
  company_domain: z
    .string()
    .optional()
    .describe(
      "Name route: the company website domain. A name without a domain is 400 (no guessed patterns).",
    ),
  linkedin_url: z
    .string()
    .optional()
    .describe(
      "LinkedIn route: the person's profile URL. A company page is 400 invalid_linkedin_url.",
    ),
  person: z
    .object({
      first_name: z.string().optional(),
      last_name: z.string().optional(),
      company_domain: z.string().optional(),
      domain: z.string().optional(),
      linkedin_url: z.string().optional(),
    })
    .optional()
    .describe(
      "Nested alternative to the top-level fields; domain is an alias for company_domain.",
    ),
  min_confidence: MinConfidence.optional(),
  routing: z
    .object({
      path: EmailPath.optional().describe(
        "speed | balance (default) | accuracy | coverage. Only a delivered email bills.",
      ),
    })
    .optional()
    .describe("path picks the ladder."),
  skip_cache: z
    .boolean()
    .optional()
    .describe("Skip the 30-day cache read (a fresh hit is still written)."),
  max_wait_ms: z
    .number()
    .int()
    .min(5_000)
    .max(30_000)
    .optional()
    .describe(
      "Optional vendor-call window from after pre-call D1, in milliseconds. Omit to keep the path default (12000 on speed/balance, 15000 on accuracy/coverage). Allowed range is 5000 through 30000 (callers may go below the path default). Values outside the range are 400 validation_failed (max_wait_ms_out_of_range), not clamped.",
    ),
  ...CommonRunOptions,
};

export const VerifyEmploymentInput = {
  email: z.string().optional(),
  first_name: z.string().optional(),
  last_name: z.string().optional(),
  linkedin_url: z
    .string()
    .optional()
    .describe(
      "Preferred LinkedIn for the job-change check. Otherwise a paid email-to-profile lookup runs on balance/accuracy (never speed) unless routing.allow_paid_linkedin_lookup is false.",
    ),
  person: z
    .object({
      email: z.string().optional(),
      first_name: z.string().optional(),
      last_name: z.string().optional(),
      linkedin_url: z.string().optional(),
    })
    .optional(),
  expected_company: z
    .object({
      domain: z.string().optional(),
      website: z.string().optional(),
      name: z.string().optional(),
      identifiers: z.array(IdentifierInput).optional(),
    })
    .optional(),
  routing: RoutingRequest.optional(),
  ...CommonRunOptions,
};

export const GetBalanceLedgerInput = {
  since: z.string().optional().describe("Inclusive start instant (ISO-8601)."),
  until: z.string().optional().describe("Exclusive end instant (ISO-8601)."),
  kind: z
    .string()
    .optional()
    .describe("Ledger kind filter (e.g. run, refund)."),
  key_id: z.string().optional().describe("Filter to one workspace API key."),
  user_id: z
    .string()
    .optional()
    .describe("Filter to one workspace member. Owners only see others."),
  before: z
    .string()
    .optional()
    .describe("Keyset cursor from a previous page (newest-first)."),
  limit: z.number().int().optional().describe("Page size."),
};

export const GetBalanceHistoryInput = {
  interval: z
    .enum(["day", "hour"])
    .optional()
    .describe(
      "UTC day (default, window ≤ 400d) or hour (window ≤ 7d) buckets. Hourly with the default 30-day since is 400 invalid_window — pass since within 7 days.",
    ),
  since: z.string().optional().describe("Inclusive start instant (ISO-8601)."),
  until: z.string().optional().describe("Exclusive end instant (ISO-8601)."),
};

export const GetBalanceHealthInput = {
  capability: z
    .string()
    .optional()
    .describe(
      "Optional capability id (e.g. company.resolve). Checks whether the workspace can afford one call without reserving credits.",
    ),
};

export const GetUsageInput = {
  since: z.string().optional().describe("Inclusive start instant (ISO-8601)."),
  until: z.string().optional().describe("Exclusive end instant (ISO-8601)."),
  capability: z
    .string()
    .optional()
    .describe("Filter aggregates to one capability id."),
  group_by: z
    .string()
    .optional()
    .describe("Optional grouping dimension on the usage aggregates."),
};

export const GetRunInput = {
  id: z.string().describe("Run id returned by a capability POST."),
  explain: ExplainMode.optional(),
  schema_version: SchemaPin.optional(),
};

export const PutCredentialInput = {
  provider: CredentialProvider,
  clientId: z
    .string()
    .optional()
    .describe(
      "OAuth client id. Required with clientSecret for zoominfo and snovio.",
    ),
  clientSecret: z
    .string()
    .optional()
    .describe(
      "OAuth client secret. Required with clientId for zoominfo and snovio.",
    ),
  apiKey: z
    .string()
    .optional()
    .describe(
      "API key for leadmagic, findymail, wiza, aiark, builtwith, prospeo, apollo, companyurlfinder, peopledatalabs, hginsights, brandfetch, enrichcrm, lemlist, cognism, lusha, starbridge, clay, databar, quickenrich, getleads, or blitzapi. Alias: api_key. Do not send for zoominfo or snovio.",
    ),
  api_key: z
    .string()
    .optional()
    .describe("Alias of apiKey. Do not send for zoominfo or snovio."),
};

export const DeleteCredentialInput = {
  provider: CredentialProvider,
};

export const PERCENT_ENCODED = /%[0-9A-Fa-f]{2}/;

export const EraseSubjectInput = {
  subject_key: z
    .string()
    .describe(
      "Raw, unencoded subject key (e.g. email:a@b.com, li:jane-doe, acme.com). The server URL-encodes it. Do not send percent-encoded values. Requires the erase key scope.",
    ),
};

export const EmptyInput = {};

export const ACTIVE_WEBHOOK_EVENT_VALUES = [
  "run.failed",
  "run.recovered",
] as const;
export const WEBHOOK_EVENT_TYPE_VALUES = [
  ...ACTIVE_WEBHOOK_EVENT_VALUES,
  "test.ping",
] as const;
export const WEBHOOK_DELIVERY_STATUS_VALUES = [
  "pending",
  "succeeded",
  "failed",
  "dead",
] as const;

export const WebhookIdInput = {
  id: z
    .string()
    .describe(
      "Webhook endpoint id (kmwhk_…) as returned by create_webhook or list_webhooks.",
    ),
};

export const CreateWebhookInput = {
  url: z
    .string()
    .url()
    .describe(
      "HTTPS endpoint URL. Private, loopback, and link-local targets (including DNS-resolved) are rejected; the answer is re-checked per delivery attempt.",
    ),
  description: z.string().max(300).optional().describe("Optional human label."),
  enabled_events: z
    .array(z.enum(ACTIVE_WEBHOOK_EVENT_VALUES))
    .optional()
    .describe(
      "Active event types to receive. Empty or omitted = all active types (run.failed, run.recovered). Reserved names are rejected.",
    ),
};

export const PatchWebhookInput = {
  id: WebhookIdInput.id.describe("Webhook endpoint id (kmwhk_…)."),
  url: z
    .string()
    .url()
    .optional()
    .describe("New HTTPS endpoint URL (revalidated)."),
  description: z.string().max(300).nullable().optional(),
  enabled_events: z.array(z.enum(ACTIVE_WEBHOOK_EVENT_VALUES)).optional(),
  is_active: z
    .boolean()
    .optional()
    .describe("Re-enabling after an auto-disable clears the failure streak."),
};

export const ListWebhookDeliveriesInput = {
  id: WebhookIdInput.id.describe("Webhook endpoint id (kmwhk_…)."),
  status: z.enum(WEBHOOK_DELIVERY_STATUS_VALUES).optional(),
  limit: z.number().int().optional().describe("Default 25, max 100."),
};

export const ReplayDeliveryInput = {
  id: WebhookIdInput.id.describe("Webhook endpoint id (kmwhk_…)."),
  delivery_id: z
    .string()
    .describe("Delivery id (kmwhd_…) from list_webhook_deliveries."),
};

export const ListEventsInput = {
  type: z.enum(WEBHOOK_EVENT_TYPE_VALUES).optional(),
  delivered: z
    .boolean()
    .optional()
    .describe(
      "true = at least one successful delivery; false = no successful delivery yet (still retrying, dead, or no endpoint subscribed).",
    ),
  limit: z.number().int().optional().describe("Default 50, max 200."),
  cursor: z
    .string()
    .optional()
    .describe("Keyset cursor from a previous next_cursor."),
};

export const FEEDBACK_CATEGORY_VALUES = [
  "api_schema",
  "mcp",
  "data_quality",
  "provider_request",
  "endpoint_request",
  "workflow_friction",
  "product_idea",
] as const;

export const FEEDBACK_CAPABILITY_VALUES = [
  "company.resolve",
  "person.verify_employment",
  "person.b2b_social",
  "person.language",
  "person.name",
  "person.email",
  "person.phone",
  "person.title",
  "email.verify",
  "company.domain",
  "company.hierarchy",
  "company.b2b_social",
  "company.icon",
  "company.description",
] as const;

export const SubmitFeedbackInput = {
  category: z
    .enum(FEEDBACK_CATEGORY_VALUES)
    .describe(
      "api_schema = request/response shape, naming, errors, docs. mcp = MCP tools and setup. data_quality = wrong/stale/missing values on a field. provider_request = a data vendor KingMinos should include. endpoint_request = a new endpoint or field. workflow_friction = it worked but was hard. product_idea = anything else.",
    ),
  summary: z
    .string()
    .min(15)
    .max(150)
    .describe(
      "Plain-English headline, 15-150 chars, no IDs and no error text - similar reports group together under it.",
    ),
  details: z
    .string()
    .min(1)
    .max(4000)
    .describe(
      "What happened, up to 4000 chars. Free text, read only by the KingMinos team. No personal data, no secrets.",
    ),
  source: z
    .enum(["user", "agent"])
    .describe(
      "user = the person's own words. agent = something you (the agent) noticed.",
    ),
  capability: z
    .enum(FEEDBACK_CAPABILITY_VALUES)
    .optional()
    .describe("Which KingMinos capability. Required for data_quality."),
  run_id: z
    .string()
    .optional()
    .describe(
      "Run id from the response you are reporting on - links the report to the exact call. Important for data_quality.",
    ),
  requested: z
    .string()
    .max(200)
    .optional()
    .describe(
      "The provider, endpoint or field you wanted. Required for provider_request / endpoint_request.",
    ),
  task_context: z
    .string()
    .max(1000)
    .optional()
    .describe("What you were trying to do, without the actual values."),
  sentiment: z.enum(["positive", "negative", "neutral"]).optional(),
};

export function stripMeta<T extends Record<string, unknown>>(
  args: T,
): {
  body: Record<string, unknown>;
  explain?: string;
  schema?: string;
  idempotencyKey?: string;
  cacheBypass?: boolean;
} {
  const {
    explain,
    idempotency_key: idempotencyKey,
    cache_bypass: cacheBypass,
    ...rest
  } = args;
  const body: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(rest)) {
    if (value !== undefined) {
      body[key] = value;
    }
  }
  return {
    body,
    explain: typeof explain === "string" ? explain : undefined,
    schema:
      typeof body.schema_version === "string" ? body.schema_version : undefined,
    idempotencyKey:
      typeof idempotencyKey === "string" ? idempotencyKey : undefined,
    cacheBypass: cacheBypass === true || body.skip_cache === true,
  };
}
