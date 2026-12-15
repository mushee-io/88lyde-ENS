# Stage A local testing branch

Baseline: e7b6935a735ded5262bda960ad3a9826eef2706c (seven green workflows). The main release candidate remains untouched. No public blockchain writes, payments, token conversion or withdrawals. Vercel configuration is unchanged.

Tests: Chromium, Firefox and WebKit at 390x844 touch viewport and 1440x900 desktop, simulated EIP-1193 provider (not actual MetaMask, VeryWallet or native iOS/Android). Covers account/network changes, permission isolation and stale reads. Browser security headers use the checked-in static config. Synthetic local load: 400 HTTP requests, 20 workers; ledger 2,000 confirmed blocks, 1,999 registrations, repeat scan and 100 confirmed-block fork. Measure runtime and heap; deliberately generous CI ceilings; no production throughput claim. Existing 10,000-block hard cap and quadratic replay remain limitations. Production database, checkpoints, RPC throughput and real wallets still required.

Governance rehearsal uses a test-only threshold fixture, not a production multisig implementation. Test distinct root/policy signers, duplicate votes, unauthorized approval, insufficient threshold, nonce mismatch, replay, handover, prior admin revocation and policy action. Full production multisig, timelock and recovery testing remains pending.

Run CI from this branch. No deployment or merge is implied. Existing contract and frontend suites are rerun locally in CI.
