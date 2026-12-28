import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Ocurrió un error inesperado.' };
  }

  componentDidCatch(error: Error) {
    console.error('UI ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#f6f6f3] p-6">
          <div className="card-flat max-w-md p-8">
            <h1 className="text-xl font-semibold text-[#141619]">Algo salió mal</h1>
            <p className="mt-2 text-sm text-[#5c6066]">
              No pudimos mostrar esta vista correctamente. Recarga la página para volver a tu agenda.
            </p>
            <p className="mt-3 font-mono-num text-xs text-[#5c6066] break-words">
              {this.state.message.slice(0, 180)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="tenant-btn-primary mt-6 rounded-lg px-4 py-2 text-sm font-medium"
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
