import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error.',
    };
  }

  public componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Captured by UI fallback to prevent blank screen
  }

  private handleRecover = () => {
    window.history.replaceState({}, '', '/');
    window.location.assign('/');
  };

  public render() {
    if (this.state.hasError) {
      let isEn = false;
      try {
        isEn = window.localStorage.getItem('recxchange_lang') === 'en';
      } catch {
        // ignore
      }
      return (
        <div className="min-h-screen w-full bg-[#F9FAF4] text-[#1D251A] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#CFDABC] border-t-[4px] border-t-[#C8372D] rounded-[10px] p-6 sm:p-7 shadow-sm space-y-4 text-center">
            <h1 className="text-[18px] font-bold text-[#142211]">
              {isEn ? 'Unable to display this page' : 'Không thể hiển thị trang này'}
            </h1>
            <p className="text-[13px] text-[#556250] leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleRecover}
              className="px-4 py-2 text-[13px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[6px] cursor-pointer"
            >
              {isEn ? 'Return to RECxchange Home' : 'Quay về trang chủ RECxchange'}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
