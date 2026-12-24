import browser from 'webextension-polyfill';
import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { KeyRound, Menu, Moon, Search, Sun } from 'lucide-react';
import type { MessageResponse } from '../types';
import { useExtensionTheme } from '../utils/theme';
import { loadExtensionFonts } from '../utils/fonts';
import './popup.css';

interface AuthStatus {
  isAuthenticated: boolean;
}

const Popup: React.FC = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [apiKey, setApiKey] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const { theme, toggleTheme } = useExtensionTheme();

  useEffect(() => {
    checkAuthStatus();
    loadExtensionFonts();
  }, []);

  // Das Popup ist eine echte Extension-Seite: data-theme am Wurzelelement
  // faerbt auch den Fensterhintergrund, nicht nur den Inhalt.
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const checkAuthStatus = async () => {
    try {
      const response = await browser.runtime.sendMessage({
        type: 'GET_AUTH_STATUS'
      }) as MessageResponse;

      if (response.success) {
        setIsAuthenticated(response.isAuthenticated || false);
      }
    } catch (err) {
      console.error('Failed to check auth status:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setIsLoading(true);

    try {
      const response = await browser.runtime.sendMessage({
        type: 'SAVE_API_KEY',
        apiKey: apiKey
      }) as MessageResponse;

      if (response.success) {
        setSuccess('API key saved successfully!');
        setIsAuthenticated(true);
        setApiKey('');
        setTimeout(() => setSuccess(''), 3000);
      } else {
        setError(response.error || 'Failed to save API key');
      }
    } catch (err) {
      setError('Failed to save API key');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDisconnect = async () => {
    setIsLoading(true);

    try {
      const response = await browser.runtime.sendMessage({
        type: 'LOGOUT'
      }) as MessageResponse;

      if (response.success) {
        setIsAuthenticated(false);
        setSuccess('Disconnected successfully');
        setTimeout(() => setSuccess(''), 3000);
      }
    } catch (err) {
      setError('Failed to disconnect');
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="popup-container">
        <div className="popup-header">
          <div className="logo-container">
            <div className="logo-icon">
              <img src="/icons/awrag-logo.svg" alt="awRAG Logo" />
            </div>
            <h1>awRAG</h1>
          </div>
        </div>
        <div className="popup-content">
          <p className="info-text" style={{ textAlign: 'center' }}>Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="popup-container" data-theme={theme}>
      <div className="popup-header">
        <div className="popup-header-top">
          <div className="logo-container">
            <div className="logo-icon">
              <img src="/icons/awrag-logo.svg" alt="awRAG.io" />
            </div>
            <h1>awRAG.io</h1>
          </div>
          <button
            className="theme-toggle-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            aria-pressed={theme === 'dark'}
            title={theme === 'dark' ? 'Switch to the light theme' : 'Switch to the dark theme'}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
        <p className="subtitle">Your documents, on any AI platform</p>
      </div>

      <div className="popup-content">
        {!isAuthenticated ? (
          <div className="auth-card">
            <p className="info-text">
              Sign in to your account to continue
            </p>

            <form onSubmit={handleSaveApiKey}>
              <div className="input-group">
                <label htmlFor="api-key">API Key</label>
                <div className="input-wrapper">
                  <span className="input-icon" aria-hidden="true">
                    <KeyRound size={15} />
                  </span>
                  <input
                    id="api-key"
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="Enter your API key"
                    disabled={isLoading}
                  />
                </div>
                <p className="input-hint">
                  Get your API key from{' '}
                  <a href="https://awrag.io/app/settings/api-keys" target="_blank" rel="noopener noreferrer">
                    awRAG.io Settings
                  </a>
                </p>
              </div>

              {error && <div className="error-message">{error}</div>}
              {success && <div className="success-message">{success}</div>}

              <button type="submit" className="btn-primary" disabled={isLoading || !apiKey.trim()}>
                {isLoading ? 'Signing in...' : 'Sign in'}
              </button>
            </form>
          </div>
        ) : (
          <>
            <div className="status-connected">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z" fill="currentColor"/>
              </svg>
              <span>Connected to awRAG.io</span>
            </div>

            {success && <div className="success-message">{success}</div>}
            {error && <div className="error-message">{error}</div>}

            <div className="usage-info">
              <p className="usage-title">Floating Buttons:</p>
              <ul className="usage-steps">
                <li>
                  <span className="usage-swatch" aria-hidden="true">
                    <Search size={13} />
                  </span>
                  <span>
                    <strong>Search</strong> - uses your AI assistant's input and adds the context
                    automatically
                  </span>
                </li>
                <li>
                  <span className="usage-swatch" aria-hidden="true">
                    <Menu size={13} />
                  </span>
                  <span>
                    <strong>Side panel</strong> - browse results, select chunks and generate answers
                  </span>
                </li>
              </ul>
              <p className="usage-footnote">
                Keyboard shortcut: <kbd>⌘</kbd> + <kbd>Shift</kbd> + <kbd>L</kbd>
              </p>
            </div>

            <button onClick={handleDisconnect} className="btn-secondary" disabled={isLoading}>
              {isLoading ? 'Disconnecting...' : 'Disconnect'}
            </button>
          </>
        )}
      </div>
    </div>
  );
};

const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(<Popup />);
}
