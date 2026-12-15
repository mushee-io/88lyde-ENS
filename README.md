# LIDDE ENS

Experimental naming service for the proposed .very namespace on VeryChain, by LIDDE Labs.

Phase III extends the local-only lease registrar with verified reverse names, epoch-scoped metadata, reserved labels and nonpayable pricing quotes. No public network deployment is authorized. The repository name remains 88lyde-ENS for continuity.

## Local development

Install Foundry v1.3.1 from its official distribution, then run:

```sh
forge build
forge test -vv
forge fmt --check # optional formatting check
```

Tests execute inside Foundry's ephemeral EVM. No RPC URL, wallet, private key, broadcast script or funded account is required. CI only compiles and tests.

See [architecture](docs/architecture.md), [registrar specification](docs/registrar.md), [records and policy](docs/records-policy.md) and [security notes](SECURITY.md). The prototype is not audited or production-ready. Namespace rights, VeryChain compatibility, production pricing, governance, normalization and integrations must be verified or implemented in later phases.

## Phase IV website

See [frontend guide](docs/frontend.md). Static preview and isolated Anvil integration only; no public deployment or payment collection.

## Phase V readiness

See [Amoy readiness guide](docs/amoy-readiness.md) for isolated rehearsal, offline unsigned plan, source verification inputs and browser CI. No public transactions or payment collection are enabled.

## Phase VII — LIDDE Points

Local-only off-chain rewards ledger and dashboard. See [points guide](docs/points.md). No conversion, withdrawals, payments or public transactions.

## Phase VIII — Internal security hardening

See [security review](docs/security-review.md), [governance and incident response](docs/governance-incident.md), and [release gates](docs/mainnet-readiness.md). No independent audit or release approval is implied.

## Phase IX — VeryChain readiness

See [VeryChain readiness guide](docs/very-readiness.md). Fixed read-only RPC probe and offline unsigned review plan only; all public broadcasts and production activation remain prohibited.

## Final release preparation

See [independent audit handoff](docs/audit-handoff.md), [governance acceptance](docs/governance-acceptance.md), [VeryLabs request draft](docs/verylabs-request.md), and [hosting candidate](docs/hosting-release.md). The release build is separate and read-only; no public deployment or launch authorized.
