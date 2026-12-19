import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'অপ্রত্যাশিত সমস্যা হয়েছে' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#F6F9F8] dark:bg-[#0B1211] text-slate-900 dark:text-slate-100">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] p-6 text-center space-y-4">
            <h2 className="text-xl font-bold">দুঃখিত, একটি সমস্যা হয়েছে</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              পৃষ্ঠাটি লোড করতে অসুবিধা হচ্ছে। অনুগ্রহ করে রিলোড দিয়ে আবার চেষ্টা করুন।
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors"
            >
              আবার লোড করুন
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
