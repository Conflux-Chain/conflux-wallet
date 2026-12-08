import React, { Component } from 'react'
import { cfx, formatCoreAddress } from '@/vendor/conflux-web'
import { estimateCfxTransfer, getTransferCostInCFX } from '@/vendor/conflux-web/transfer'
import BigNumber from 'bignumber.js'
import Slider from '@material-ui/core/Slider'
import Snackbar from '@material-ui/core/Snackbar'
import TextField from '@material-ui/core/TextField'
import FormControl from '@material-ui/core/FormControl'
import FormHelperText from '@material-ui/core/FormHelperText'
import Input from '@material-ui/core/Input'
import InputLabel from '@material-ui/core/InputLabel'
import Dialog from '@material-ui/core/Dialog'
import MuiDialogTitle from '@material-ui/core/DialogTitle'
import IconButton from '@material-ui/core/IconButton'
import CloseIcon from '@material-ui/icons/Close'
import Button from '@material-ui/core/Button'
import styles from './style.module.scss'
import { I18NProps } from '@/i18n/context'
// import { normalGasForSend } from '../../../models/cfx'
interface ISubmitData {
  balanceVal: string
  addressVal: string
  gasPriceVal: string
}
interface IModalData {
  pq?: boolean
  availableBalance: number
  successHash: string
  currentAccountAddress: string
}
interface IProps extends Partial<I18NProps> {
  modalData?: IModalData
  isShow: boolean
  sending?: boolean
  sendFailed?: boolean
  unit: string
  onClose?: () => void
  sendAction?: (data: ISubmitData) => void
  updateAction?: () => void
}
interface IState {
  balanceVal?: string
  addressVal?: string
  gasPriceVal?: string
  hasError?: boolean
  valueError?: boolean
  estimating?: boolean
  estimateError?: string
}

class SendBaseModal extends Component<IProps, IState> {
  state = {
    balanceVal: '0',
    addressVal: '',
    gasPriceVal: '10',
    hasError: false,
    valueError: false,
    estimating: false,
    estimateError: '',
  }
  handleClose() {
    this.props.onClose()
  }
  balanceChange(event) {
    const value = event.target.value
    this.setState({
      balanceVal: value,
    })
  }
  async transferAllAction() {
    if (!this.validateAddress()) {
      return
    }
    this.setState({ estimating: true, estimateError: '' })
    try {
      await this.props.updateAction()
      const balance =
        this.props.unit === 'CFX'
          ? new BigNumber(
              (await cfx.getBalance(this.props.modalData.currentAccountAddress)).toString()
            ).dividedBy(10 ** 18)
          : new BigNumber(this.props.modalData.availableBalance)
      let amount = '0'
      // Re-estimate with the candidate amount, since recipient execution can
      // depend on value. The final send estimates again before signing.
      for (let attempt = 0; attempt < 3; attempt++) {
        const available = await this.getTotalAvailableBalance(
          this.state.gasPriceVal,
          amount,
          balance
        )
        if (available === amount) {
          break
        }
        amount = available
      }
      this.setState({ balanceVal: amount })
    } catch (error) {
      this.setState({
        estimateError: error.message || this.props.I18N.Wallet.SendModal.estimateFailed,
      })
    } finally {
      this.setState({ estimating: false })
    }
  }
  async getTotalAvailableBalance(
    gasPrice,
    amount = this.state.balanceVal,
    balance = new BigNumber(this.props.modalData.availableBalance)
  ) {
    if (this.props.unit !== 'CFX') {
      return balance.toFixed(18, BigNumber.ROUND_DOWN)
    }
    const transaction = await estimateCfxTransfer({
      from: this.props.modalData.currentAccountAddress,
      to: this.state.addressVal,
      amount,
      gasPrice,
      pq: this.props.modalData.pq,
    })
    return BigNumber.maximum(0, balance.minus(getTransferCostInCFX(transaction))).toFixed(
      18,
      BigNumber.ROUND_DOWN
    )
  }
  validateAddress() {
    try {
      formatCoreAddress(this.state.addressVal)
      this.setState({ hasError: false })
      return true
    } catch (error) {
      this.setState({ hasError: true })
      return false
    }
  }
  addressChange(event) {
    this.setState({
      addressVal: event.target.value.trim(),
      hasError: false,
    })
  }
  gasPriceChange(event) {
    this.setState({
      gasPriceVal: event.target.value,
    })
  }
  gasPriceValChange(event, newValue) {
    this.setState({
      gasPriceVal: newValue,
    })
  }
  async submitForm() {
    if (this.props.sending || this.state.estimating || !this.validateAddress()) {
      return
    }
    const { balanceVal, addressVal, gasPriceVal } = this.state
    const amount = new BigNumber(balanceVal)
    if (!amount.isFinite() || !amount.isGreaterThan(0)) {
      this.setState({ valueError: true })
      return
    }
    this.setState({ estimating: true, estimateError: '' })
    try {
      const available = await this.getTotalAvailableBalance(gasPriceVal)
      if (amount.isGreaterThan(available)) {
        this.setState({ valueError: true })
        return
      }
      this.props.sendAction({ balanceVal, addressVal: formatCoreAddress(addressVal), gasPriceVal })
    } catch (error) {
      this.setState({
        estimateError: error.message || this.props.I18N.Wallet.SendModal.estimateFailed,
      })
    } finally {
      this.setState({ estimating: false })
    }
  }
  render() {
    const { isShow, unit, modalData, I18N, sending } = this.props
    const {
      balanceVal,
      addressVal,
      gasPriceVal,
      hasError,
      valueError,
      estimating,
      estimateError,
    } = this.state
    return (
      <Dialog
        onClose={() => {
          this.handleClose()
        }}
        className={styles.dialog}
        open={isShow}
      >
        <MuiDialogTitle>
          <div>
            <h1 className={styles.dialogTitle}>{I18N.Wallet.SendModal.sendTransaction}</h1>
          </div>
          <IconButton
            aria-label="Close"
            className={styles.dialogCloseBtn}
            onClick={() => {
              this.handleClose()
            }}
          >
            <CloseIcon />
          </IconButton>
        </MuiDialogTitle>
        <div className={styles.sendFormContent}>
          <div className={styles.fromCode}>
            <label className={styles.fromLabel}>{I18N.Wallet.SendModal.from}</label>
            <p>{modalData.currentAccountAddress}</p>
          </div>
          <div className={styles.balanceWrap}>
            <div className={styles.balanceInput}>
              <TextField
                className={styles.inputText}
                label={`${I18N.Wallet.SendModal.palceHolder1}${new BigNumber(
                  modalData.availableBalance
                ).toFixed(4, 1)}`}
                value={balanceVal}
                onChange={e => {
                  this.balanceChange(e)
                }}
              />
              <span className={styles.unit}>{unit}</span>
            </div>
            <div className={styles.balanceTransferAll}>
              <Button
                color="primary"
                className={styles.balanceTransferAllText}
                onClick={() => {
                  this.transferAllAction()
                }}
              >
                {I18N.Wallet.SendModal.sendAll}
              </Button>
            </div>
          </div>
          <div className={styles.addressWrap}>
            <FormControl className={styles.formBox} error={hasError}>
              <InputLabel>{I18N.Wallet.SendModal.toAddress}</InputLabel>
              <Input
                placeholder={I18N.Wallet.SendModal.palceHolder2}
                value={addressVal}
                onChange={e => {
                  this.addressChange(e)
                }}
              />
              {hasError ? (
                <FormHelperText className={styles.formErrorText}>
                  {I18N.Wallet.SendModal.formErrorText}
                </FormHelperText>
              ) : null}
            </FormControl>
          </div>
          <div className={styles.priceWrap}>
            <div className={styles.priceInputWrap}>
              <label className={styles.fromLabel}>{I18N.Wallet.SendModal.gasPrice}</label>
              <Slider
                max={100}
                value={parseInt(gasPriceVal, 10)}
                onChange={(e, v) => {
                  this.gasPriceValChange(e, v)
                }}
                aria-labelledby="continuous-slider"
              />
            </div>
            <div className={styles.gdripInputWrap}>
              <TextField
                className={styles.inputText}
                label={I18N.Wallet.SendModal.gasPrice}
                value={gasPriceVal}
                onChange={e => {
                  this.gasPriceChange(e)
                }}
              />
              <span className={styles.unit}>{I18N.Wallet.SendModal.gdrip}</span>
            </div>
          </div>
          <Button
            variant="contained"
            disabled={sending || estimating}
            color="primary"
            className={styles.submitBtn}
            onClick={() => {
              this.submitForm()
            }}
          >
            {I18N.Wallet.SendModal.send}
          </Button>
        </div>
        {estimateError && (
          <Snackbar
            className={styles.snackbar}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
            open
            autoHideDuration={6000}
            onClose={() => this.setState({ estimateError: '' })}
            message={<span>{estimateError}</span>}
          />
        )}
        {valueError && (
          <Snackbar
            className={styles.snackbar}
            anchorOrigin={{
              vertical: 'bottom',
              horizontal: 'center',
            }}
            open
            autoHideDuration={2000}
            onClose={() => {
              this.setState({
                valueError: false,
              })
            }}
            message={<span>{I18N.Wallet.SendModal.balanceErrorText}</span>}
          />
        )}
      </Dialog>
    )
  }
}
export default SendBaseModal
