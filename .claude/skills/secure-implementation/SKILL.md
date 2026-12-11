---
name: secure-implementation
description: Apply privacy and security controls when implementing features that touch personal information, financial records, APIs, authentication, imports, or household sharing.
---

# Secure Implementation Workflow

1. Identify data classification, actor, resource, trust boundary, and operation.
2. Define authorization rules before writing the endpoint or UI.
3. Enforce authorization server-side and in database policies where supported.
4. Validate all untrusted input on the server.
5. Return only the fields the caller is authorized to see.
6. Keep secrets server-side and out of logs, URLs, and source control.
7. Use least-privilege roles and safe defaults.
8. Add positive and negative tests for every relevant identity/permission case.
9. Review error handling, rate limiting, imports, third-party calls, and abuse cases.
10. Ask `security-privacy-reviewer` to independently review sensitive changes.
11. Update the threat model and security baseline when the trust boundary changes.

Do not describe a feature as secure merely because authentication is present. Check authorization for each record and operation.
