import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Erreur inattendue dans l’interface.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary:', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let friendly = 'Une erreur est survenue lors de l’exécution du studio.';
    try {
      const parsed = JSON.parse(this.state.message) as { error?: string; path?: string };
      if (parsed.error) {
        friendly = `Erreur de données (${parsed.path ?? 'Firestore'}) : ${parsed.error}`;
      }
    } catch {
      if (this.state.message) friendly = this.state.message;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0c0c12] p-6 text-[#f4f4f8]">
        <div className="w-full max-w-md rounded-2xl border border-[#2d2d44] bg-[#141420] p-6 text-center shadow-2xl">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#ef4444]/15 text-[#f87171]">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-semibold">Interruption du studio</h1>
          <p className="mt-2 break-words text-xs leading-relaxed text-[#a8a8c2]">
            {friendly}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#7c3aed] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#6d28d9]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Recharger Studio Mobile
          </button>
        </div>
      </div>
    );
  }
}
