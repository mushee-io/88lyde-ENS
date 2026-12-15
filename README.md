# LIDDE ENS

Experimental naming service for the proposed .very namespace on VeryChain, by LIDDE Labs.

Phase II adds a local-only lease registrar and expiry-aware resolver on the Phase I Solidity/Foundry foundation. No public network deployment is authorized. The repository name remains 88lyde-ENS for continuity.

## Local development

Install Foundry v1.3.1 from its official distribution, then run:

```sh
forge build
forge test -vv
forge fmt --check # optional formatting check
```

Tests execute inside Foundry's ephemeral EVM. No RPC URL, wallet, private key, broadcast script or funded account is required. CI only compiles and tests.

See [architecture](docs/architecture.md), [registrar specification](docs/registrar.md) and [security notes](SECURITY.md). The prototype is not audited or production-ready. Namespace rights, VeryChain compatibility, production pricing, governance, normalization and integrations must be verified or implemented in later phases.
