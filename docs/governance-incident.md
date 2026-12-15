# Governance and incident response

## Required before public launch
Assign distinct accountable owners for registry root, registrar policy, deployment, points/indexing and incident response. Use reviewed multisig governance (proposed minimum 2-of-3 independent signers), offline recovery, documented key rotation, timelocked non-emergency policy changes and separate test-only deployment wallet. Two-step root/policy handovers must be rehearsed. Root authority can revoke .very delegation permanently; do not use that as a reversible pause. There is no on-chain pause switch; emergency stop is operational (disable UI/API/indexing), not a guarantee that direct callers stop.

## Incident workflow
1. Triage suspected identity spoofing, key exposure, chain mismatch, RPC corruption, unauthorized configuration, data loss or reward abuse. Mark affected UI read-only/unavailable and stop points sync; do not issue compensating credits blindly.
2. Preserve timestamps, commit IDs, block hashes, log identifiers and ledger snapshots; exclude secrets from logs and public tickets. Restrict access and coordinate private disclosure.
3. Verify chain and canonical state using independent trusted sources; reconcile reorgs from a common ancestor. Rotate compromised off-chain credentials; follow approved governance procedure for on-chain roles only after separate authorization.
4. Document blast radius, customer notice and remediation. Reproduce in isolated Anvil; run all regression and invariant tests and obtain independent review.
5. Re-enable only after two authorized reviewers approve verified state and monitoring. Publish a redacted postmortem.

Provisional incident severity: critical for key/authority compromise or wrong-wallet identity, high for corrupt rewards/index or persistent availability failure, medium for UI-only errors. Define real contact channels, response owners and retention policy before launch; no contact or SLA is invented here.
