# Phase II registrar specification (local prototype)

## Architecture and authority

LiddeRegistrar owns the proposed .very root after the registry root owner delegates it. One-time activation records the root ownership epoch. If the root is revoked or reassigned, the registrar permanently fails closed; migration and governance are later work. The raw registry remains a privileged primitive and root governance remains trusted. The registrar holds all direct child registry nodes and is their selected expiry-aware resolver. A user owns a lease, not the raw registry node; clients MUST use registrar.ownerOf(node) for effective ownership, registrar.addr(node) for resolution and available(label) for availability. The public leases mapping is historical raw data, not proof of live ownership. No arbitrary forwarding, raw registry transfer or subdomain delegation is exposed. Phase I LiddeResolver remains a standalone primitive and is not the registrar's active resolver.

## Provisional parameters (not production-approved)

- Labels: 3–63 lowercase ASCII bytes, letters/digits/interior hyphens only; clients reject rather than silently normalize. No Unicode or full ENS normalization; Phase III adds reserved labels; anti-confusable policy remains future work.
- Commitment age: at least 60 seconds, strictly less than 24 hours. Duplicate unexpired commitments cannot reset age. Expired commitments can be replaced. Entries are per sender; reveal binds chain ID, registrar, node, sender, duration and secret. Use a cryptographically random 32-byte nonzero secret in future clients. Commit does not reserve a name; a competitor with an independently matured commitment can win. Commitments are not automatically pruned and spam/storage economics need review.
- Duration: 365 days to 5 × 365 days inclusive. Renewal extends previous expiry, capped at five years from the current timestamp.
- Active: timestamp strictly before expiry. Grace: expiry through (but excluding) expiry + 30 days; only the previous holder can renew, no forward resolution or transfers during grace. At the grace boundary the name is available to a valid revealer. A renewal during grace restores the same lease record; a new registration or transfer cannot inherit the previous record.
- Registration is self-only; initial record is the holder's address. A holder may set or clear its address, transfer an active lease (clearing the record), and renew. No ERC-721, delegated registration, approvals or subdomains. Phase III adds opt-in reverse resolution.
- Registration and renewal are nonpayable; Phase III adds advisory pricing quotes only; treasury, payment/refund handling and economic protections are deferred. No production registration is authorized.

## Threat model and acceptance

Tests cover commit timing and copied commitments, bound parameters, duplicate registration, replay, ownership authorization, raw registry bypass, stale records, expiry and grace boundaries, renewal horizon, namespace revocation, label validation, payment rejection and randomized record/duration properties. These tests are not an audit. Root governance can disrupt the namespace; a privileged malicious root owner can create other competing registry records outside the registrar, so clients must use the canonical registrar. Chain timestamp manipulation, competing valid commitments, label squatting, commit spam, unsafe transfer destinations and production migration remain risks. Test against the canonical Phase I registry only. Public deployment requires verified network compatibility, governance and migration design, label policy, independent audit, separate authorization and funded isolated test wallet.

Phase III extensions: [records and policy](records-policy.md).
