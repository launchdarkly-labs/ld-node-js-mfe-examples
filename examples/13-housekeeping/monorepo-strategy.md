# Monorepo Strategy: Single vs. Multiple LD Projects

## When to use a single LD project

- All micro frontends share the same user/account context.
- Teams need to create flag prerequisites across MFEs.
- You want a unified dashboard view of all flags.
- The number of flags is manageable (< 500).

**Setup**: One LD project with environments matching your deployment stages (dev, staging, prod). All MFEs evaluate against the same project.

## When to use multiple LD projects

- Strict team isolation is required (e.g., different business units).
- Different compliance or data residency requirements per MFE.
- Flag count is very large and teams want independent dashboards.
- Each MFE has its own release lifecycle with no cross-MFE flag dependencies.

**Setup**: One LD project per team/domain. Each MFE uses its own SDK key. Cross-MFE flag coordination happens via documentation, not LD prerequisites.

## Recommended approach for most MFE architectures

Use a **single LD project** with a clear namespacing convention:

```
<domain>.<feature>.<purpose>
```

Examples:

| Key | Owner | Domain |
|-----|-------|--------|
| `acctOpn.step4.enabled` | account-opening-team | Account Opening |
| `sec.kyc.gate` | compliance-team | Security |
| `rel.dashboard.v3` | dashboard-team | Releases |
| `exp.checkout.variant` | growth-team | Experiments |

This gives you the benefits of a single project (shared context, prerequisites, unified dashboard) with the organizational clarity of per-team namespaces.
