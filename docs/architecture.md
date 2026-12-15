# Phase I–III architecture

## Scope

LIDDE ENS is an experimental name-to-address system. Proposed namespace: .very. Polygon Amoy is the candidate first public testnet, VeryChain the intended production chain. Both are unconfigured; all tests run locally. Solidity 0.8.30 targets Paris EVM as a conservative baseline, not evidence of chain compatibility.

## Components

- Namehash: recursively derives nodes from parent and label hashes. Raw hash utility does not validate or normalize input.
- Registry: root and parent ownership, subnode assignment, resolver selection and ownership epochs. A parent may reassign a child; this is intentional scaffolding, not a sale or guarantee of permanent ownership.
- Resolver: one EVM address record per node and ownership epoch. Transfers clear the selected resolver and invalidate prior records. Resolver deselection suppresses lookup; reselecting the same resolver within the same epoch restores its record.
- Registrar (Phase II): local-only lease accounting, self-registration via commit/reveal, renewals, expiry/grace, transfers and expiry-aware resolution. Registry custody stays with the registrar. See [registrar specification](registrar.md). Payment collection, refunds and treasury are deferred; Phase III adds advisory quotes only.
- Reverse resolver (Phase III): holder opt-in and live forward/reverse consistency; versioned invalidation. Advanced text/contenthash records, reserved labels and advisory pricing are described in [records and policy](records-policy.md).
- Scan integration (later): query registry and selected resolver at pinned chain ID, handle absent/expired names, index events with reorg recovery.
- Points (later): separate off-chain accounting initially, idempotent by chain ID/tx/log index, no token payout.

## Resolution flow

1. Normalize and validate a label before hashing (future registrar/client policy).
2. Hash 'very' beneath bytes32(0), then hash the normalized label beneath that node.
3. Query canonical registrar ownerOf(node) for effective lease ownership, not the raw registry custodian.
4. Query canonical registrar addr(node); zero address means unset or inactive. The registrar checks lease expiry and namespace authority.

## Decisions and open questions

Prefer a non-upgradeable prototype. Production administrative governance, namespace control, parent revocation constraints, contract upgrade/migration model, supported label characters, pricing and registration terms require explicit design review. Verify chain ID, official RPC, finality, supported opcodes, explorer verification and .very conflicts before enabling deployment.

## Acceptance gates

Phase I: compile and pass local unit/fuzz tests; no remote RPC, keys or broadcast scripts. Phase II: formalize registrar specification and threat model, then implement and test. Public testnet requires separate approval, chain verification and isolated funded test wallet. Mainnet requires independent audit, governance and explicit deployment authorization.

## Phase IV

Static responsive frontend and local Anvil adapter: [frontend guide](frontend.md). Public network wallet writes remain disabled.
