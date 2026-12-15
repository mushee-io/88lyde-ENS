# Independent audit handoff — not an audit report

Baseline for core contracts: commit 2701cfd119018df7ceb262fd399bb5546f35b4d6, 60 passing Solidity tests. Review exact release candidate commit from CI manifest. Scope includes src/, test/, foundry.toml, frontend local and release clients, points ledger, deployment tooling, CI, hosting and the separately pinned Scan integration (draft PR #4, c7b95beb8d3ca3cfc8c185c97338a23e0fc93a00).

Reproduce with Foundry v1.3.1, Solidity 0.8.30 Paris, optimizer 200; forge build; FOUNDRY_PROFILE=ci forge test -vv; frontend npm ci --ignore-scripts; npm test. CI archive contains selected tracked source and docs, SHA-256 manifest and exact commit/compiler build input. No secret, ledger or signed transaction included. Audit CI artifact is not a certification. Prior evidence: https://github.com/mushee-io/88lyde-ENS/actions/runs/49646908180 and https://github.com/mushee-io/88lyde-ENS/actions/runs/49646908011; explorer https://github.com/mushee-io/Lidde-scan/pull/4.

## Auditor focus
Registry root/child authorization, irreversible namespace revocation, lease expiry and grace, commit replay/front-running, metadata epoch isolation, reverse consent, privileged policy abuse, reorg handling, wallet/RPC trust boundaries, denial of service, dependency supply chain, points ledger integrity and Sybil abuse, deployment sequence and governance recovery. Verify forced funds limitations; no production pause, payment or redemption path. Test free registration squatting and approval model. Review actual VeryChain consensus/finality and compiler verification independently. Read-only bootstrap success is not a live trial.

## Required independent deliverables
Signed scope and exact commit, threat model, methodology, findings by severity and affected code, reproducible local evidence, remediation recommendations, retest disposition and residual risks. No unresolved critical/high findings; other findings require explicit risk acceptance and accountable owners. Re-audit material changes. Auditor name, contact, quote and engagement remain unset. No audit commissioned or fee approved.
