# Hosting: Polygon Amoy QA only

The existing 88lyde-ens Vercel project serves the same labeled Polygon Amoy test interface at /, /amoy/, and /amoy/testing/. All three are physical static index files with root-level assets. The prior contract-creation page is no longer hosted: its two contracts already have verified Amoy receipts. The independent read-only release remains a separate four-file build artifact.

Repository root; framework Other; install npm --prefix frontend ci --ignore-scripts --no-audit --no-fund; build node frontend/scripts/build-hosting.mjs; output frontend/hosting-dist. The Git integration is enabled for main only, after reviewed changes merge. Other branches remain disabled. This is a website deployment, not a mainnet release. /amoy-version.json reports the build marker and source SHA when supplied by Vercel or GitHub Actions.

The QA flow validates chain 80002, approved test wallet, pinned original receipts and authorities, nonce, gas bounds and zero value. Each write requires explicit wallet approval; only delegation, activation, name commitment, registration, renewal, record, primary name and transfer test operations are supported. No mainnet, payment collection, token conversion, withdrawal or points redemption. Public CI makes no blockchain writes. Transfer recipients must be test wallets controlled by the operator. The service is not an official VeryLabs service.

Production domain assignment and actual hosting status must be verified separately. The public smoke test checks both existing hosts, routes, asset types and build marker without a wallet or transaction. Do not move DNS, recreate the project or redeploy smart contracts. Original release/audit controls and separate acceptance for Very mainnet remain in effect.
