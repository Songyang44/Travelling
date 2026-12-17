import React from 'react';
import ReactDOM from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import i18n from './i18n';
import { LanguageProvider } from './i18n/LanguageContext';
import App from './App';
import './index.css';


class GlobalErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, info) {
    console.error('[TripPal ErrorBoundary]', error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '32px', maxWidth: '640px', margin: '48px auto', fontFamily: 'sans-serif' }}>
          <h2 style={{ color: '#e11d48', marginBottom: '12px' }}>页面渲染遇到异常</h2>
          <pre style={{ background: '#fff1f2', padding: '16px', borderRadius: '12px', overflowX: 'auto', fontSize: '12px', color: '#881337' }}>
            {String(this.state.error && (this.state.error.stack || this.state.error.message || this.state.error))}
          </pre>
          <button
            onClick={() => window.location.reload()}
            style={{ marginTop: '16px', padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#0d9488', color: '#fff', cursor: 'pointer' }}
          >
            刷新重试
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <I18nextProvider i18n={i18n}>
      <LanguageProvider>
        <GlobalErrorBoundary><App /></GlobalErrorBoundary>
      </LanguageProvider>
    </I18nextProvider>
  </React.StrictMode>
);
