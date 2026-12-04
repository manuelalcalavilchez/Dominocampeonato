import React from 'react';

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
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Se produjo un error inesperado.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-light-surface text-light-on-surface flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-light-surface-container-lowest border-2 border-light-secondary rounded-2xl p-6 flex flex-col gap-4 shadow-md">
            <div className="flex items-center gap-2 text-light-primary">
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                error
              </span>
              <h1 className="font-headline text-[20px] font-bold">
                Error en la mesa de campeonato
              </h1>
            </div>
            <p className="font-body text-[14px] text-light-on-surface-variant break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full rounded-full bg-light-primary text-light-on-primary py-3 font-label text-[15px] font-bold cursor-pointer"
            >
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
