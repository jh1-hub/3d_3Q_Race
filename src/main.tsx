import { Component, ErrorInfo, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application error caught by boundary:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-screen h-dvh w-screen items-center justify-center bg-[#05070e] p-6 text-center text-slate-100">
          <div className="max-w-sm rounded-2xl border border-white/15 bg-slate-950 p-6 shadow-2xl">
            <h1 className="font-display text-xl font-bold text-white">表示エラーが発生しました</h1>
            <p className="mt-2 text-xs text-slate-400">
              レース画面の描画中にエラーが発生しました。下のボタンから再開してください。
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-cyan-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer"
            >
              再読み込みして再開
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

if (import.meta.env.PROD) {
  registerSW({
    immediate: false,
    onNeedRefresh() {
      // Do not reload automatically mid-session; updated assets apply on next visit
    },
    onNeedReload() {
      // Prevent forced window.location.reload() during active gameplay
    },
  });
} else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  // Clean up any stale dev-dist SW registered previously so it cannot trigger unexpected reloads
  void navigator.serviceWorker
    .getRegistrations()
    .then((regs) => Promise.all(regs.map((r) => r.unregister())))
    .catch(() => {});
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
