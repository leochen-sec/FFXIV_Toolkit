import { AlertTriangle, RotateCcw, Trash2 } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** 清除這個工具的存檔（重新整理前呼叫） */
  onReset?: () => void;
  resetLabel?: string;
}

interface State {
  error: Error | null;
  confirming: boolean;
}

/** 畫面發生未預期錯誤時，顯示可恢復的錯誤頁，而不是整頁空白 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, confirming: false };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error, confirming: false };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  render() {
    const { error, confirming } = this.state;
    if (!error) return this.props.children;
    const { onReset, resetLabel = '清除存檔' } = this.props;

    return (
      <div className="page-status" role="alert">
        <AlertTriangle size={28} aria-hidden="true" />
        <p>頁面發生錯誤，請重新整理。</p>
        <code className="error-detail">{error.message}</code>
        <div className="status-actions">
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            <RotateCcw size={16} aria-hidden="true" />
            重新整理
          </button>
          {onReset &&
            (confirming ? (
              <span className="confirm-inline" role="group" aria-label="確認清除">
                <span>計畫、進度與持有數量都會刪除，確定？</span>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => {
                    onReset();
                    window.location.reload();
                  }}
                >
                  清除
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => this.setState({ confirming: false })}>
                  取消
                </button>
              </span>
            ) : (
              <button type="button" className="btn btn-ghost" onClick={() => this.setState({ confirming: true })}>
                <Trash2 size={16} aria-hidden="true" />
                {resetLabel}並重新整理
              </button>
            ))}
        </div>
      </div>
    );
  }
}
