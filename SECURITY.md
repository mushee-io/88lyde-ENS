# Security policy

This repository is experimental and unaudited. Do not use it to custody funds or sell names.

Phases I–II have no payable registration, production deployment scripts or secret requirements. Never commit private keys, mnemonics, API credentials or RPC secrets. Test commitments are fixtures only; real commitment secrets must be random and kept private until reveal.

Phase II introduces an expiry-aware registrar that holds raw registry authority for leased names. Known limitations include trusted root governance, permanent fail-closed behavior upon root revocation, restricted ASCII labels rather than full ENS normalization, no reserved-name policy, no reverse records, ERC-721, pricing, economic spam protections, migration or production chain checks. The original Phase I registry and resolver remain low-level primitives; do not treat their raw ownership or records as proof of a live lease. See [registrar threat model](docs/registrar.md).

Report issues privately to repository maintainers through an agreed private channel; do not disclose live exploit details publicly before remediation. No dedicated reporting address has been established yet.
