# Phase IV frontend

Vanilla HTML/CSS/ES modules, ethers 6.15.0 (locally bundled), Node 22. No server framework or hosted RPC. Static build defaults to preview; search quotes are illustrative and availability is not claimed. Local mode connects only from loopback HTTP to fixed 127.0.0.1:8545 with chain ID 31337, Anvil client check, deployed registrar and active namespace. Wallet selector uses Anvil unlocked test accounts, NOT injected production wallets. Browser sends only zero-value allowlisted calls to the local RPC, never requests a wallet network switch. Do not expose the Anvil port or use real wallets/keys. These checks guard accidental use, not malicious local proxying or a compromised browser.

## Local rehearsal

At repository root run forge build. In a separate terminal run anvil --host 127.0.0.1 --port 8545 --chain-id 31337 (ephemeral development accounts only). From frontend/ run npm install --ignore-scripts, npm test, npm run build, npm run local:setup, npm start. Open http://127.0.0.1:4173. Setup deploys only to local Anvil after chain/client checks. It does not deploy on Polygon or VeryChain. No private key is read or stored. Restart Anvil and run setup again for a clean rehearsal. Static dist can be previewed without setup, but no external hosting is authorized. local-config.json is excluded from dist and git.

## Flows

Search canonical label and 1–5-year quote; check availability from local registrar. Commit with a random 32-byte secret stored in sessionStorage scoped to registrar/account/label; keep tab open. Reveal uses original duration and chain timestamp (60-second minimum, 24-hour maximum). Mine a local block or refresh after the interval. Discarding secret prevents reveal; the commitment eventually expires. No secret or config in static build. Manage owned active/grace leases via manual lookup or recent registration events (last 2,000 local blocks; not a production indexer). Update address, renew, transfer (confirmation), set/clear primary, read/write bounded text and opaque contenthash. Reverse lookup accepts an EVM address. Public metadata rendered as text, not HTML or clickable URLs. Transfers clear stale records. Renewals limited by contract horizon. All quotes advisory, no payment path.

## Verification

CI runs Node unit tests, builds static output, checks JS syntax, compiles Solidity, starts ephemeral Anvil, deploys locally and compares frontend ABI to compiled artifacts before exercising registration, quotes, reverse, renewal, metadata and transfers. Existing Solidity CI remains separate. Browser visual/accessibility and end-to-end UI automation, production wallet providers, package-lock reproducibility, network identity and hosting configuration are future work; no claim of production readiness. No public blockchain deployment, funds, DNS or Vercel changes.
