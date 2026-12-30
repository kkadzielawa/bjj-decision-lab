# Local authoring security

Authoring is disabled unless `BJJDL_AUTHORING_ENABLED=true`. When enabled, startup requires `BJJDL_AUTHORING_TOKEN` to hold at least 32 characters. Each authoring GraphQL operation requires `Authorization: Bearer <token>` and a client address inside `BJJDL_AUTHORING_TRUSTED_NETWORKS`. The default allowlist covers loopback and Docker bridge private addresses; narrow it to the host's local bridge subnet where practical.

The token stays in the API server environment and must not be placed in frontend build variables or browser storage. Compose binds the API port to `127.0.0.1`. GraphQL POST bodies and GET query strings are capped by `BJJDL_AUTHORING_MAX_REQUEST_BYTES` (default 1 MiB); authoring service calls have a timeout (`BJJDL_AUTHORING_TIMEOUT_SECONDS`, default 10 seconds). Existing GraphQL depth, alias, and token limits continue to apply.

Workspace IDs are validated, filesystem paths are server configured, and workspace JSON is stored in a dedicated writable volume. Canonical JSON remains read-only in Compose. The authoring service cannot issue Cypher and has no runtime repository handle. There is no automatic publication path.
