# Data and security boundaries

| Boundary | Control | Limitations |
| --- | --- | --- |
| Demo | Separate in-memory state, scripted responses, no API requests | Not AI, not persistence |
| Hosted demo | Separate Express/SQLite memory-only service; exact origin, random bearer workspace token, fixed presets/commands, bounded body, workspace TTL and request budgets | No private API, arbitrary health data, external AI, voice or dispatch; temporary server data is not permanent patient storage; shared cap may affect availability |
| Operator | 32+ character bearer token, constant-time digest comparison, token in memory | One operator; not multi-tenant identity or session isolation |
| API | JSON/upload bounds, no-store, limited CORS, per-process authenticated request budget | Not distributed abuse protection, not internet hardened |
| Storage | SQLite in a private OS directory, parameterized SQL, limited query results | SQLite is not encrypted by this app; use encrypted storage, retention and secure backups separately |
| AI | Explicit consent, separate history opt-in, bounded input and output, fixed endpoint | Groq receives selected text and may retain it under its own terms; don't send sensitive data |
| Workflows | Fixed loopback origin, authenticated allowlist, no direct mutation, persistent one-time approval and expiry | Only test payloads; no actual downstream-delivery verification; use reviewed test webhooks; unknown outcomes must be investigated manually |
| Voice | Explicit local recording, 15-second capture, capped uploads, local command arguments, timeout and cleanup | Models and external utilities are optional and not end-to-end validated; trust local binaries and use process isolation before real deployment |
| Exports | CSV escaping and formula neutralization, local download | Files may contain sensitive user records; store and share deliberately |

No credential defaults, database files, audio recordings or private historical commits are included in this release. Any lost or leaked keys must be revoked or rotated independently; a clean snapshot does not invalidate previous exposure.

The private backend is intended for local loopback use by one operator. The separate public server only accepts predeclared fictional workflow inputs and does not load the private backend or its data. Never expose the API or n8n on the public internet without a separate security and privacy assessment, TLS, appropriately scoped identity and authorization, operational monitoring, and encrypted storage. There is no guarantee of clinical safety, output accuracy, or delivery. Do not rely on this system during an emergency.
