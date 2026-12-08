/* config-overrides.js */

const path = require('path')
const {
  override,
  addBabelPlugins,
  addWebpackResolve,
  overrideDevServer,
  babelInclude,
} = require('customize-cra')

const devServerConfig = () => config => {
  return {
    ...config,
    port: 3000,
    proxy: {
      '/faucet': {
        target: 'https://wallet.confluxscan.io',
        changeOrigin: true,
      },
    },
  }
}

module.exports = {
  webpack: override(
    ...addBabelPlugins(
      'react-hot-loader/babel',
      '@babel/plugin-transform-logical-assignment-operators'
    ),
    babelInclude([path.resolve(__dirname, 'src'), path.resolve(__dirname, 'node_modules/@noble')]),
    addWebpackResolve({
      alias: { '@': path.resolve(__dirname, 'src') },
    })
  ),
  devServer: overrideDevServer(devServerConfig()),
  jest: config => {
    config.transformIgnorePatterns = ['node_modules/(?!@noble/)']
    config.moduleNameMapper = { ...config.moduleNameMapper, '^@/(.*)$': '<rootDir>/src/$1' }
    config.transform['^.+\\.(js|jsx|ts|tsx)$'] = path.resolve(
      __dirname,
      'scripts/jest-transform.js'
    )
    return config
  },
}
