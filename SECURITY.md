# Security policy

This repository is experimental and unaudited. Do not use it to custody funds or sell names.

Phase I has no payable registration, production deployment scripts or secret requirements. Never commit private keys, mnemonics, API credentials or RPC secrets.

Known limitations: parent authority can overwrite child ownership; no lease/expiry model, commit-reveal, Unicode normalization, reverse records, pricing, governance or production chain checks. Resolver compatibility is not enforced when selecting an address. Epoch invalidation covers direct node ownership changes only, not ancestor changes. These are pre-production gates.

Report issues privately to the repository maintainers through an agreed private channel; do not disclose live exploit details publicly before remediation. No dedicated reporting address has been established yet.
