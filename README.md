# LIDDE ENS

Experimental naming service for the proposed `.very` namespace on VeryChain, by LIDDE Labs.

Phase I establishes a local-only Solidity/Foundry foundation. No public network deployment is authorized. The repository name remains 88lyde-ENS for continuity. See `docs/architecture.md` for scope and release gates.

## Local development

Install Foundry v1.3.1 from its official distribution, then run:

```sh
forge fmt --check
forge build
forge test -vv
```

Tests execute inside Foundry's ephemeral EVM. No RPC URL, wallet, private key, broadcast script or funded account is required. CI only compiles and tests.

The prototype is not audited or production-ready. Namespace rights, VeryChain compatibility, pricing, registrar lifecycle, normalization and integrations must be verified or implemented in later phases.
