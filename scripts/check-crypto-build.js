// Exercise the production Babel target selection used for Noble's BigInt math.
// Math.pow cannot accept BigInt; transforming ** would break wallet startup.
const assert = require('assert')
const vm = require('vm')
const { transformSync } = require('@babel/core')

const { code } = transformSync(
  'module.exports = BigInt(1753) ** BigInt(128) % BigInt(8380417)',
  {
    filename: 'crypto-build-probe.js',
    presets: [require.resolve('babel-preset-react-app')],
    babelrc: false,
    configFile: false,
    envName: 'production',
  }
)
const compiled = { exports: undefined }
vm.runInNewContext(code, { module: compiled })
assert.strictEqual(compiled.exports, BigInt(1753) ** BigInt(128) % BigInt(8380417))
console.log('Production crypto BigInt compilation passed')
