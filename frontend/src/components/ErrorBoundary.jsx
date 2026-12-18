import { Component } from 'react';
import { Link } from 'react-router-dom';

export default class ErrorBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('CampusPilot page render failed', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="grid min-h-screen place-items-center bg-slate-50 p-6 text-slate-900">
          <section className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <h1 className="text-xl font-bold">This page could not be displayed</h1>
            <p className="mt-2 text-sm text-slate-600">Try returning to the home page. If the problem continues, contact your campus administrator.</p>
            <Link to="/" className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-4 font-semibold text-white hover:bg-blue-700">Back to home</Link>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}
