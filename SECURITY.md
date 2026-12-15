# Security policy

This repository is experimental and unaudited. Do not use it to custody funds or sell names.

Phases I–III have no payable registration, production deployment scripts or secret requirements. Never commit private keys, mnemonics, API credentials or RPC secrets. Test commitments are fixtures only; real commitment secrets must be random and kept private until reveal.

Phase II introduces an expiry-aware registrar that holds raw registry authority for leased names. Known limitations include trusted root governance, permanent fail-closed behavior upon root revocation, restricted ASCII labels rather than full ENS normalization, no full anti-confusable policy, ERC-721, payment collection, economic spam protections, migration or production chain checks. Phase III adds bounded public metadata, opt-in reverse names and administrative reserve/quote controls; policy governance and client sanitization still need review. See [records and policy](docs/records-policy.md). The original Phase I registry and resolver remain low-level primitives; do not treat their raw ownership or records as proof of a live lease. See [registrar threat model](docs/registrar.md).

Report issues privately to repository maintainers through an agreed private channel; do not disclose live exploit details publicly before remediation. No dedicated reporting address has been established yet.

Phase IV uses only unlocked ephemeral Anvil accounts over fixed loopback RPC, with zero-value allowlisted writes; never expose Anvil publicly. Browser session storage contains local commitment secrets until reveal/discard. No injected wallet transactions, hosted RPC, payment path or external deployment. See frontend guide for limitations.

Points are provisional off-chain entries derived from local registrar events. Never treat a snapshot as monetary entitlement. No reward claim, token conversion, withdrawal or public indexer is enabled. See docs/points.md for replay/reorg and operational limitations.

Phase VIII adds two-step registry root handover, protected lease recipients, expired commitment cleanup and canonical anti-farming rules. Report suspected vulnerabilities privately to maintainers; do not send secrets. Production incident response and governance are described in docs/governance-incident.md. All public deployments remain unauthorized.
