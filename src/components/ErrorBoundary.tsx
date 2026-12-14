import React from "react";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "알 수 없는 오류가 발생했습니다.",
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center px-4 py-12">
          <div className="paper-card max-w-md w-full p-6 space-y-4 text-center">
            <h2 className="font-display text-xl font-bold text-[#1E1D1B]">
              화면을 불러오는 중 문제가 발생했습니다
            </h2>
            <p className="text-xs text-[#5E584F] break-all">
              잠시 후 다시 시도해 주세요.
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: "" })}
              className="tactile-btn btn-ink px-4 h-10 text-xs font-semibold cursor-pointer"
            >
              다시 시도
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
