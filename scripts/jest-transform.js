module.exports = require('babel-jest').createTransformer({
  presets: [require.resolve('babel-preset-react-app')],
  plugins: [require.resolve('@babel/plugin-transform-logical-assignment-operators')],
  babelrc: false,
  configFile: false,
})
