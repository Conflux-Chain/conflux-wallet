interface IConfig {
  rpcUrl: string
  networkId: number
  authKey: string
  baseUrl: string
  FCContractAddress: string
  scanHost: string
}
const config: IConfig = {
  rpcUrl: 'https://net8888cfx.confluxrpc.com',
  networkId: 8888,
  baseUrl: '/',
  authKey: 'Authorization',
  FCContractAddress: '0x87010faf5964d67ed070bc4b8dcafa1e1adc0997',
  scanHost: 'https://net8888cfx.confluxscan.org',
}
const env = process.env.REACT_APP_CONFIG_ENV || 'prod'
// tslint:disable-next-line: no-var-requires
const envConfig = require(`./config.${env}`).default || {}
export default Object.assign({}, config, envConfig) as IConfig
