# Q7 — Context Attribute Redaction & Data Retention

Shows how to use LaunchDarkly's `privateAttributes` to prevent sensitive fields from being stored in the LD dashboard while still using them for targeting.

## Files

- `global-redaction.js` — SDK-level private attributes (applies to every evaluation).
- `per-context-redaction.js` — Context-level `_meta.privateAttributes` for finer control.
