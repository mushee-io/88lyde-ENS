# Governance acceptance — all pending

Proposed distinct 2-of-3 root and policy multisigs; actual addresses, signers and threshold require approval. Verify implementation support on VeryChain, deployed runtime, owner set, threshold, modules/guards, recovery, timelock and transaction decoding independently. No seed phrases or keys in repo.

- [ ] Record root multisig address, signer identifiers, threshold and independent reviewer.
- [ ] Record policy multisig address, signer identifiers, threshold and independent reviewer.
- [ ] Record isolated deployer public address, nonce, chain identity, fee cap and funding approval.
- [ ] Verify reviewed multisig runtime and rehearse nominate/accept using actual multisig implementation locally.
- [ ] Review namespace delegation and activation ordering: activation enables direct free registrations; no public activation before commercial policy and audit.
- [ ] Verify authority after handover and revoke temporary deployer access where applicable.
- [ ] Establish timelock policy, incident response owners, recovery, migration, finality and monitoring.
- [ ] Obtain independent audit signoff, namespace consent and separate public-test authorization.
- [ ] Record exact release commit, artifact hashes and two independent release approvals.

Root revocation permanently disables the existing registrar. UI shutdown cannot stop direct contract calls. No governance actions have been signed or sent. No token conversion, withdrawals or payment approval.
