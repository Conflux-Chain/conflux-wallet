import React, { Component } from 'react'
import { Redirect, Route, Switch } from 'react-router-dom'
import Layout from '@/pages/layout'
import { asyncComponent } from '@/utils/tools/react'
import { routes } from '@/router-route-mapping'
import { namespace } from '@/models/global/common'
import { connect } from 'react-redux'

const LoginComponent = asyncComponent(() => import('@/pages/login'))
const AboutComponent = asyncComponent(() => import('@/pages/about'))
// Keep page component identities stable across login and store updates.
const walletRoutes = routes
  .filter(item => item.routePath !== '/login' && item.routePath !== '/about')
  .map(item => ({
    ...item,
    Page: asyncComponent(() => import(`@/pages${item.componentPath}`)),
  }))

export class WalletRoutes extends Component<{ isLogin?: boolean }> {
  render() {
    const { isLogin } = this.props
    return (
      <Switch>
        <Route
          path="/login"
          exact
          render={() =>
            isLogin ? (
              <Redirect to="/wallet" />
            ) : (
              <Layout>
                <LoginComponent />
              </Layout>
            )
          }
        />
        <Route
          path="/about"
          exact
          render={() => (
            <Layout simpleLayout>
              <AboutComponent />
            </Layout>
          )}
        />
        {walletRoutes.map(({ routePath, simpleLayout, Page }) => (
          <Route
            key={routePath}
            path={routePath}
            exact
            render={() =>
              isLogin ? (
                <Layout simpleLayout={simpleLayout} isShowLeftMenu={!simpleLayout}>
                  <Page />
                </Layout>
              ) : (
                <Redirect to="/login" />
              )
            }
          />
        ))}
        <Redirect to={isLogin ? '/wallet' : '/login'} />
      </Switch>
    )
  }
}

export default connect(models => ({ isLogin: models[namespace].isLogin }))(WalletRoutes)
