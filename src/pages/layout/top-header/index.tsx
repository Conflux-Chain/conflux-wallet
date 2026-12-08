import React, { Component } from 'react'
import withWidth, { isWidthUp } from '@material-ui/core/withWidth'
import { Breakpoint } from '@material-ui/core/styles/createBreakpoints'
import styles from './style.module.scss'
import AppBar from '@material-ui/core/AppBar'
import Toolbar from '@material-ui/core/Toolbar'
import OperateList from './operate-list/index'
import LogoBox from './logo-box/index'
import { I18NProps } from '@/i18n/context'
import { I18NHOC } from '@/utils/tools/react'
type IProps = I18NProps & {
  isLogin: boolean
  lockStatus?: boolean
  lockError?: boolean
  simpleLayout?: boolean
  width?: Breakpoint
  lockAction?: (val) => void
  onToggleMenus?: () => void
  refreshAction?: (callback, errCallback) => void
}

class TopHeader extends Component<IProps> {
  static defaultProps = { isLogin: false, lockStatus: true }
  onToggleMenus() {
    this.props.onToggleMenus()
  }
  render() {
    const { isLogin, lockStatus, simpleLayout, lockError } = this.props
    return (
      <AppBar position="fixed" className={styles.walletHeaderWrap}>
        <Toolbar
          className={isWidthUp('sm', this.props.width) ? styles.walletHeader : styles.walletHeaderM}
        >
          {/* 左边logo与菜单按钮 */}
          <LogoBox
            isLogin={isLogin}
            simpleLayout={simpleLayout}
            onToggleMenus={() => {
              this.onToggleMenus()
            }}
          />
          {/* 右边操作项 */}
          <OperateList
            isLogin={isLogin}
            simpleLayout={simpleLayout}
            lockStatus={lockStatus}
            lockError={lockError}
            lockAction={this.props.lockAction}
            refreshAction={this.props.refreshAction}
          />
        </Toolbar>
      </AppBar>
    )
  }
}
export default I18NHOC(withWidth()(TopHeader)) as any
