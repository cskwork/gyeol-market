import { Component, type ReactNode } from 'react'
import EmptyState from '@/components/EmptyState/EmptyState'

/** Keeps a crash in one page from blanking the shop. `resetKey` changes on navigation. */
export default class ErrorBoundary extends Component<{ resetKey: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidUpdate(previous: { resetKey: string }) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false })
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="app-container" role="alert">
        <EmptyState
          icon="alert"
          torn
          heading="h1"
          title="이 화면을 표시하지 못했습니다"
          actions={
            <>
              <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>새로 고침</button>
              <a href={import.meta.env.BASE_URL} className="btn btn--outline">홈으로 가기</a>
            </>
          }
        >
          <p>장바구니와 주문은 그대로 남아 있습니다. 화면을 새로 고쳐주세요.</p>
        </EmptyState>
      </div>
    )
  }
}
