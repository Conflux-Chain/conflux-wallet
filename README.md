<h1 align="center">Conflux Wallet</h1>

[![Build Status](https://travis-ci.com/Conflux-Chain/conflux-wallet.svg?branch=dev)](https://travis-ci.com/Conflux-Chain/conflux-wallet)

Source code of [Conflux Wallet](https://wallet.confluxscan.io)

Conflux scan is the wallet for conflux chain.

## What can I do?

- Find bugs and submit a issue or [bounty](https://bounty.conflux-chain.org 'bounty').

- Help resolve existing issues.

- Request new features through github issue or [bounty](https://bounty.conflux-chain.org 'bounty').

## Local development

Use Node.js 22 and Yarn Classic 1.22.22:

```bash
nvm use
corepack yarn install --frozen-lockfile
corepack yarn start
```

Open http://localhost:3000. Use `corepack yarn dev` for the development
configuration, or `corepack yarn build` to generate a production build.

`corepack yarn` ensures Yarn runs with the active Node version, even if a
Homebrew Yarn installation uses a different Node executable.

The project uses Dart Sass instead of the legacy native `node-sass` package.
The start, dev, and build scripts enable the OpenSSL legacy provider for the
existing Webpack 4 build chain on Node.js 22.
Optional native dependencies such as `fsevents` and `scrypt` may emit build
warnings on newer Node versions; their JavaScript fallbacks are available.

## Core RPC and SDK

Core Space uses `js-conflux-sdk` **2.7.1**. The RPC URL and network ID are
configured in `src/config/index.ts`:

- RPC: `https://net8888cfx.confluxrpc.com`
- Network ID and chain ID: `8888` (`0x22b8`)
- Account and receive-QR addresses use the `net8888:` base32 prefix.
- Explorer: `https://net8888cfx.confluxscan.org` (`/address/<base32>` and `/transaction/<hash>`).

The RPC is the `pq-signatures-poc` development network. New wallets use
**ML-DSA-44 (scheme 1)** via `@noble/post-quantum`. The custom signing/address
and RLP encoding follow Conflux-Chain/conflux-rust commit
`8d264dc6795fa26c43df087deb1524df1a21d153` on that branch. SDK 2.7.1 handles RPC
queries and transaction field population; it does not sign PQ transactions.

Create a new wallet and save its encrypted keystore. PQ accounts have different
addresses from ECDSA accounts, so fund the displayed `net8888:` address on this
network before sending CFX. Existing ECDSA keystores still import and retain
ECDSA signing; importing them does not convert their keys to ML-DSA.

PQ keystores use AES-256-GCM and PBKDF2-HMAC-SHA256 (310,000 iterations), with
scheme/network/address/public-key metadata authenticated. Back up the whole
JSON file and password. The private-key export uses
`pq:ml-dsa-44:0x<32-byte-seed>`; it is an ML-DSA seed, not a secp256k1 key.

Before sending CFX, the wallet calls `cfx_estimateGasAndCollateral` with the
actual sender, recipient, amount in drip, and gas price. It uses the returned
`gasLimit` and `storageCollateralized`. PQ transfers additionally budget for
the 1,312-byte public key, 2,420-byte signature, verification gas, calldata
floor and CIP-130's 100-gas-per-auth-byte limit. A plain PQ transfer therefore
reserves at least **373,200 gas**, not 21,000. The fee reservation uses the
maximum gas limit; actual receipt fees may be lower.

The wallet fills nonce/epoch/chain fields, signs locally, verifies its own
signature, encodes `cfx + 0x02 + RLP([transaction, [1, publicKey, signature]])`,
then calls `cfx_sendRawTransaction`. Estimation/signing failure prevents
submission. Send-all reserves both the PQ gas budget and storage collateral.
PQ account creation, backup/restore, lock/unlock, receive and native CFX
transfers are supported. The legacy FC card is hidden for PQ accounts.
Existing FC contract and faucet settings need deployment-specific
configuration for this development network.

Run `corepack yarn test:sdk` for SDK migration, encrypted backup and transfer
checks. `src/vendor/conflux-web/pq-vector.json` contains the ML-DSA-44 fixture
from the branch's `integration_tests/tests/transaction/pq_signature/vectors.json`.
Tests verify that Rust vector's signature, transaction hash and sender, plus
locally generated signatures and mocked submission. They do not broadcast.

Validated against the configured RPC with read-only requests: chain ID 8888,
CFX gas estimation, and successful ML-DSA-44 precompile verification of both
the Rust fixture and a Noble-generated signature (`cfx_call`, address 0x0c01).
No funded on-chain transfer was performed during this validation.

## GitHub Pages deployment

The `Deploy wallet to GitHub Pages` workflow builds and deploys the wallet on
pushes to `master`, and can also be run manually from the Actions tab. It uses
Node.js 22, Yarn Classic with the frozen lockfile, TypeScript checks, and the
wallet signing/routing tests before publishing the `build` directory.
Production targets require native BigInt support for Noble cryptography.
`yarn test:crypto-build` checks production compilation preserves BigInt math.

In repository Settings > Pages, set the build source to **GitHub Actions**.
The public site is https://conflux-chain.github.io/conflux-wallet/.

Pages builds get their asset base path from `actions/configure-pages` and use
hash routes such as `/conflux-wallet/#/login`, so refreshing a wallet page does
not require server-side route rewrites. Local development keeps browser routes.
To reproduce the Pages build locally:

```bash
PUBLIC_URL=/conflux-wallet REACT_APP_ROUTER_MODE=hash CI=false corepack yarn build
```
