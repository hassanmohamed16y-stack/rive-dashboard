import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertOctagon, RefreshCw } from "lucide-react";
import { tr } from "../i18n/tr";

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error in component:", error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="p-8 bg-surface dark:bg-slate-900 rounded-2xl border border-burgundy/20 shadow-lg text-center my-6 space-y-4">
          <div className="w-12 h-12 rounded-full bg-burgundy/10 text-burgundy flex items-center justify-center mx-auto">
            <AlertOctagon className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-charcoal dark:text-white">
              {this.props.fallbackTitle || tr("auto.5cbb4b7a")}
            </h3>
            <p className="text-xs text-warm-gray mt-1 max-w-md mx-auto">
              {(import.meta.env.DEV && this.state.error?.message) || tr("auto.58e53797")}
            </p>
          </div>
          <button onClick={this.handleReset} className="btn-primary text-xs inline-flex items-center gap-2 px-4 py-2">
            <RefreshCw className="w-4 h-4" />
            <span>{tr("auto.3197cd37")}</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
