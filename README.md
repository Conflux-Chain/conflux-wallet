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
