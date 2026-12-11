# Security and Privacy Baseline

Financial records are sensitive. Security must be designed into the data model, APIs, UI, and operations from the beginning. This document is a development baseline, not a certification or legal compliance opinion.

## Data handling
- Minimize collection. Do not ask for bank passwords or full credentials.
- Use synthetic financial data in local development and automated tests.
- Encrypt traffic in transit and use appropriate encryption at rest through the chosen platform/provider.
- Keep secrets in environment-specific secret storage; never commit secrets or expose privileged keys to client code.
- Redact sensitive values from logs, analytics, crash reports, and support tooling.
- Define retention, export, account deletion, and backup deletion behavior.

## Identity and access
- Use established authentication libraries/providers rather than rolling custom password/session systems.
- Enforce ownership on the server and database, not only in the UI.
- Every endpoint that accepts a record identifier must verify that the authenticated user is authorized for that exact record.
- Use least-privilege database grants and object-level authorization.
- Add automated tests for both allowed and denied access for every data boundary.
- Protect account recovery, session changes, invitation acceptance, and permission changes.

## Household and partner sharing
- Private records are private by default.
- A household membership does not imply access to every member's private financial accounts.
- Share individual records, goals, plans, or account summaries through explicit permissions.
- Show a permission preview before sharing.
- Make revocation effective immediately and test stale sessions/cached data.
- Keep an audit trail for material permission changes without logging sensitive financial payloads.

## API and application protections
- Validate input schemas server-side.
- Protect against broken object-level authorization, broken authentication, excessive data exposure, unsafe file imports, SSRF, injection, and resource exhaustion.
- Apply rate limits and abuse controls to sensitive endpoints.
- Use safe error messages that do not reveal whether another user's records exist.
- Review third-party SDKs and integrations before use.

## Operational requirements
- Separate local, staging, and production environments.
- Use reviewed migrations and tested backups/restore procedures.
- Monitor availability and security-relevant events without collecting unnecessary personal data.
- Have a documented incident response and vulnerability-reporting process before public launch.
- Do not claim security certification or regulatory compliance without independent verification.
