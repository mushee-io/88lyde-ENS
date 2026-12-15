# Mainnet readiness — NOT APPROVED

- [ ] Independent Solidity and application security audit; close findings and retest.
- [ ] Verify VeryChain official chain ID, RPC identity, supported EVM/compiler target, finality, gas and explorer verification; independently establish .very namespace authority/conflicts.
- [ ] Approve production governance, multisig/timelock, root recovery and migration design. Root revocation is irreversible for current registrar.
- [ ] Review namespace/label policy, abuse economics, price/payment policy (currently disabled), consent, privacy and trademark risks.
- [ ] Review exact dependencies and audit advisories; pin CI actions by immutable SHAs and verify build provenance.
- [ ] Rehearse local deployments, then obtain explicit separate authorization for public Amoy test transactions and verified test-only wallet funding. No broadcast in current phase.
- [ ] Verify real addresses and runtime hashes, compiler metadata and constructor args, independent RPC cross-check, reorg/finality policy.
- [ ] Review explorer draft PR, browser QA and edge rate limiting. Do not enable ENS production until canonical deployment verified.
- [ ] Replace bounded local points JSON ledger with transactional database and checkpointed indexer; policy migration, Sybil controls, monitoring and disaster recovery tests.
- [ ] Conduct incident response tabletop, backups/restore, monitoring and operational sign-off.
- [ ] Approve any future token conversion, withdrawals or payment collection separately; none currently authorized.
- [ ] Separate explicit approval for VeryChain mainnet transactions and production hosting/configuration.

No checkmark represents an independent audit or production release. CI verifies local tests only.

Phase VIII review artifacts and the npm advisory report are inputs to release review, not approval. Verify any dependency override against upstream and the latest advisories. Review the separate explorer dependency tree and hosting controls before merging or enabling production.
