import React, { Component, ErrorInfo, ReactNode } from "react";
import { AlertOctagon, RotateCcw } from "lucide-react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null
    };
  }

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught application error:", error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  private handleClearStorageAndReload = () => {
    if (confirm("Thao tác này sẽ đặt lại bộ nhớ đệm và tải lại trang. Bạn có muốn tiếp tục?")) {
      try {
        localStorage.clear();
      } catch (e) {
        console.warn("Could not clear localStorage:", e);
      }
      window.location.reload();
    }
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="workspace flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[var(--surface)] border border-[var(--danger-line)] rounded-2xl p-6 shadow-2xl space-y-4 text-center animate-fadeIn">
            <div className="w-14 h-14 bg-[var(--danger-fill)] text-[var(--danger)] rounded-full flex items-center justify-center mx-auto">
              <AlertOctagon className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <h2 className="text-lg font-bold">Đã xảy ra sự cố ngoài ý muốn</h2>
              <p className="text-xs text-[var(--muted)] leading-relaxed">
                Hệ thống đã bắt được lỗi giao diện và bảo vệ phiên làm việc của bạn an toàn.
              </p>
            </div>

            {this.state.error?.message && (
              <div className="p-3 bg-[var(--danger-fill)] rounded-xl border border-[var(--danger-line)] text-[11px] font-mono text-[var(--danger)] text-left overflow-x-auto max-h-32">
                {this.state.error.message}
              </div>
            )}

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={this.handleReset}
                className="primary-button"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Tải lại giao diện</span>
              </button>

              <button
                type="button"
                onClick={this.handleClearStorageAndReload}
                className="quiet-button"
              >
                Đặt lại bộ nhớ đệm nếu dữ liệu bị lỗi
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
