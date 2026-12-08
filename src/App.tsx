import { hot } from 'react-hot-loader/root'
import React from 'react'
import Router from '@/routes'

import dva from '@/utils/dva/index'
import models from '@/models'

import { ThemeProvider } from '@material-ui/styles'
import theme from '@/theme/index'
import { connectRouter, routerMiddleware, ConnectedRouter } from 'connected-react-router'
import { I18NContextWrapper } from './i18n/context'

// Pages has no SPA fallback; hash routes also work beneath a repository path.
const createHistory =
  process.env.REACT_APP_ROUTER_MODE === 'hash'
    ? require('history').createHashHistory
    : require('history').createBrowserHistory
export const history = createHistory()
export const routerReducer = connectRouter(history)
export const routerMiddlewareForDispatch = routerMiddleware(history)

export const app = dva({
  models,
  initState: {},
  extraReducers: { router: routerReducer },
  onAction: [routerMiddlewareForDispatch],
})

const f: React.FC = app.start(
  <ConnectedRouter history={history}>
    <I18NContextWrapper>
      <ThemeProvider theme={theme}>
        <Router />
      </ThemeProvider>
    </I18NContextWrapper>
  </ConnectedRouter>
)

export default process.env.NODE_ENV === 'development' ? hot(f) : f
