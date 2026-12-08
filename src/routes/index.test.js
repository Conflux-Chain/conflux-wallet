import React from 'react'
import ReactDOM from 'react-dom'
import { act, Simulate } from 'react-dom/test-utils'
import { Router } from 'react-router-dom'
import { createMemoryHistory } from 'history'
import { WalletRoutes } from './index'

jest.mock('@/pages/layout', () => ({ children }) => <main>{children}</main>)
jest.mock('@/models/global/common', () => ({ namespace: 'global-common' }))
jest.mock('@/pages/login', () => () => <h1>Login page</h1>)
jest.mock('@/pages/about', () => () => <h1>About page</h1>)
jest.mock('@/pages/wallet', () => {
  const React = require('react')
  return function WalletPage() {
    const [count, setCount] = React.useState(0)
    return (
      <div>
        <h1>Wallet page</h1>
        <button onClick={() => setCount(count + 1)}>Count {count}</button>
      </div>
    )
  }
})

let container
let history
beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  history = createMemoryHistory({ initialEntries: ['/login'] })
})
afterEach(() => {
  act(() => {
    ReactDOM.unmountComponentAtNode(container)
  })
  container.remove()
})
async function render(isLogin) {
  await act(async () => {
    ReactDOM.render(
      <Router history={history}>
        <WalletRoutes isLogin={isLogin} />
      </Router>,
      container
    )
    await Promise.resolve()
  })
}

it('moves from the login page to the wallet when creation or import completes', async () => {
  await render(false)
  expect(container.textContent).toBe('Login page')
  await render(true)
  expect(history.location.pathname).toBe('/wallet')
  expect(container.textContent).toContain('Wallet page')
  expect(container.textContent).not.toContain('Login page')
})

it('redirects an authenticated visit to /login to the wallet', async () => {
  await render(true)
  await act(async () => {
    history.push('/login')
    await Promise.resolve()
  })
  expect(history.location.pathname).toBe('/wallet')
  expect(container.textContent).toContain('Wallet page')
})

it('returns to the login page after closing the wallet', async () => {
  await render(true)
  await render(false)
  expect(history.location.pathname).toBe('/login')
  expect(container.textContent).toBe('Login page')
})

it('blocks a direct wallet visit until an account has been opened', async () => {
  history.replace('/wallet')
  await render(false)
  expect(history.location.pathname).toBe('/login')
  expect(container.textContent).toBe('Login page')
})

it('keeps about public and sends unknown routes to the appropriate entry page', async () => {
  history.replace('/about')
  await render(false)
  expect(history.location.pathname).toBe('/about')
  expect(container.textContent).toBe('About page')
  await act(async () => {
    history.push('/missing')
    await Promise.resolve()
  })
  expect(history.location.pathname).toBe('/login')
  await render(true)
  await act(async () => {
    history.push('/missing')
    await Promise.resolve()
  })
  expect(history.location.pathname).toBe('/wallet')
  expect(container.textContent).toContain('Wallet page')
})

it('preserves the wallet page across parent rerenders', async () => {
  await render(true)
  act(() => Simulate.click(container.querySelector('button')))
  expect(container.textContent).toContain('Count 1')
  await render(true)
  expect(container.textContent).toContain('Count 1')
})
