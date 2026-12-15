# Phase VIII internal security review

Scope: registry, namehash, legacy resolver, registrar, browser/local RPC, unsigned deployment tools, explorer integration and points ledger. This is a maintainer review with regression tests, not an independent audit or formal proof.

| Area | Finding / mitigation | Residual risk |
|---|---|---|
| Registry | Root transfer now requires nomination and acceptance; child ownership and epoch invalidation unchanged | Root authority can still replace the namespace and cause permanent registrar shutdown |
| Registrar | Owner-only cancellation and permissionless expired commitment pruning; renewal checks registry custody; rejects transfers/admin nomination to protocol custodians | Competing valid commitments, timestamp assumptions, other inaccessible contract recipients, free squatting |
| Resolver | Verified live lease, epoch-scoped records, reverse consent invalidation already present; lifecycle invariant suite checks live/expired state | ASCII-only labels; no full ENS normalization or universal resolver interoperability |
| Frontend | Fixed loopback RPC and nonpayable allowlist; local server rejects cross-site origins, malformed request URLs and non-GET | A compromised local browser/RPC/host remains trusted; real wallet integration not built |
| Deployment | Unsigned plan checks exact creation bytecode hashes against rehearsal and bounds gas values | Public gas, nonce, actual runtime and verification still untested |
| Explorer | Read-only branch, canonical lease checks and bounded block cache; production activation remains disabled | Canonical runtime identity, edge limits, finality, browser QA and independent review required |
| Points | Canonical per-node first-registration eligibility, renewal cooldown across owners, per-wallet daily caps, deterministic replay and schema/policy versioning | Sybil wallets, free registration, database scalability, finality and economic policy remain unresolved |
| Supply chain | Exact npm lock and npm ci; advisory report collected separately | Third-party actions use mutable major tags; advisory review and dependency upgrades remain required |

Invariant tests use a restricted local handler for registration, renewals, transfers, forward/reverse updates and time advancement. They assert custody, expiry/availability, verified reverse consistency and absence of collected funds in the tested flows. Forced native transfers are outside this invariant and cannot be prevented at EVM level.

No changes authorize public deployment, payment collection, token conversion or withdrawals. See governance/incident and release gates.
