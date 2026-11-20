import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      const isChunkError = this.state.error?.message?.includes('MIME type') ||
        this.state.error?.message?.includes('dynamically imported module') ||
        this.state.error?.message?.includes('Failed to fetch');

      return (
        <div style={{ padding: '2rem', background: '#0f172a', color: '#f8fafc', minHeight: '100vh', fontFamily: 'sans-serif', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
          <div style={{ maxWidth: '600px', background: '#1e293b', padding: '2rem', borderRadius: '1rem', border: '1px solid #334155', boxShadow: '0 10px 25px rgba(0,0,0,0.5)' }}>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#38bdf8', marginBottom: '0.75rem' }}>
              {isChunkError ? 'Byla nasazena nová verze aplikace' : 'Něco se pokazilo (Chyba aplikace)'}
            </h2>
            <p style={{ color: '#94a3b8', fontSize: '0.875rem', marginBottom: '1.5rem', lineHeight: 1.5 }}>
              {isChunkError
                ? 'V prohlížeči byla načtena předchozí verze, zatímco na serveru proběhla aktualizace. Stačí stránku obnovit.'
                : 'Při běhu aplikace nastala neočekávaná chyba.'}
            </p>
            <button
              onClick={() => window.location.reload()}
              style={{ padding: '0.75rem 1.5rem', background: '#0284c7', color: 'white', fontWeight: 600, borderRadius: '0.5rem', border: 'none', cursor: 'pointer', fontSize: '0.875rem' }}
            >
              Obnovit stránku (Načíst aktuální verzi)
            </button>
            {this.state.error?.message && (
              <pre style={{ background: '#090d16', padding: '0.75rem', marginTop: '1.5rem', borderRadius: '0.5rem', overflowX: 'auto', textAlign: 'left', color: '#f87171', fontSize: '0.75rem', fontFamily: 'monospace' }}>
                {this.state.error.message}
              </pre>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
