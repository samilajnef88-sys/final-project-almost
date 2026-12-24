import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error) {
    console.error('App ErrorBoundary caught:', error);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex items-center justify-center bg-[#090a0c] text-[#e8e6e1] p-6">
          <div className="max-w-md border border-[#d92632]/40 bg-[#121012] p-6 flex flex-col gap-3">
            <h1 className="font-display text-3xl font-bold text-[#f0323f]">Something went wrong</h1>
            <p className="text-xs text-[#b5b0b2] break-words">{this.state.message}</p>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="flex-1 py-2 px-4 bg-[#d92632] text-white text-sm font-semibold cursor-pointer"
              >
                Reload Game
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.removeItem('friends_exe_settings');
                    localStorage.removeItem('friends_exe_cleared_levels');
                  } catch {
                    // ignore
                  }
                  window.location.reload();
                }}
                className="py-2 px-4 border border-[#e8e6e1]/25 text-[#e8e6e1] text-sm font-medium cursor-pointer"
              >
                Reset Settings
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
