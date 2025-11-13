import { useState, useCallback, useRef, useEffect } from 'react';
import { Upload, CheckCircle, XCircle, AlertCircle, Loader, Settings, LogOut } from 'lucide-react';
import { parseICSFile } from './utils/icsParser';
import { importEventsToCalendar } from './utils/googleCalendar';
import { getAuthToken, checkAuthStatus, getDefaultCalendar, clearAuth } from './utils/browserApi';
import { LoginScreen } from './components/LoginScreen';
import type { ImportStatus, ParsedICS, ImportResult, AuthState } from './types';
import browser from 'webextension-polyfill';
import ChroniclerLogo from '../public/assets/chronicler-logo-mono.svg?react';

export const App = () => {
  const [authState, setAuthState] = useState<AuthState>('checking');
  const [isDragging, setIsDragging] = useState(false);
  const [status, setStatus] = useState<ImportStatus>({ status: 'idle', message: '' });
  const [parsedData, setParsedData] = useState<ParsedICS | null>(null);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [defaultCalendar, setDefaultCalendar] = useState<string>('primary');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Check auth status and load default calendar on component mount
  useEffect(() => {
    const checkAuth = async (): Promise<void> => {
      try {
        const isAuthenticated = await checkAuthStatus();
        setAuthState(isAuthenticated ? 'authenticated' : 'unauthenticated');

        // Load default calendar preference
        const savedCalendar = await getDefaultCalendar();
        if (savedCalendar) {
          setDefaultCalendar(savedCalendar);
        }
      } catch (error) {
        console.error('Error checking auth status:', error);
        setAuthState('unauthenticated');
      }
    };

    checkAuth();
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const files = Array.from(e.dataTransfer.files);
    const icsFile = files.find(f => f.name.endsWith('.ics') || f.name.endsWith('.ical'));

    if (icsFile) {
      handleFile(icsFile);
    } else {
      setStatus({
        status: 'error',
        message: 'Please drop a valid .ics or .ical file'
      });
    }
  }, []);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFile(file);
    }
  }, []);

  const handleFile = async (file: File): Promise<void> => {
    try {
      // Reset state
      setParsedData(null);
      setImportResult(null);

      // Parse ICS file
      setStatus({
        status: 'parsing',
        message: 'Parsing calendar file...'
      });

      const parsed = await parseICSFile(file);
      setParsedData(parsed);

      setStatus({
        status: 'idle',
        message: `Found ${parsed.totalEvents} event${parsed.totalEvents !== 1 ? 's' : ''} in ${parsed.fileName}`
      });
    } catch (error) {
      console.error('Error handling file:', error);
      setStatus({
        status: 'error',
        message: error instanceof Error ? error.message : 'Failed to parse file'
      });
    }
  };

  const handleImport = async (): Promise<void> => {
    if (!parsedData) return;

    try {
      // Get auth token
      setStatus({
        status: 'authenticating',
        message: 'Authenticating with Google...'
      });

      const token = await getAuthToken();

      // Import events
      setStatus({
        status: 'importing',
        message: 'Importing events to Google Calendar...',
        progress: 0,
        total: parsedData.totalEvents
      });

      const result = await importEventsToCalendar(
        parsedData.events,
        token,
        defaultCalendar,
        (current, total) => {
          setStatus({
            status: 'importing',
            message: `Importing events (${current}/${total})...`,
            progress: current,
            total
          });
        }
      );

      setImportResult(result);

      if (result.success) {
        setStatus({
          status: 'complete',
          message: `Imported ${result.imported} event${result.imported !== 1 ? 's' : ''} successfully`
        });
      } else {
        setStatus({
          status: 'error',
          message: `Imported ${result.imported} events, ${result.failed} failed`
        });
      }
    } catch (error) {
      console.error('Import error:', error);
      setStatus({
        status: 'error',
        message: error instanceof Error ? error.message : 'Failed to import events'
      });
    }
  };

  const handleClickUpload = (): void => {
    fileInputRef.current?.click();
  };

  const handleLoginSuccess = (): void => {
    setAuthState('authenticated');
  };

  const handleLogout = async (): Promise<void> => {
    try {
      await clearAuth();
      setAuthState('unauthenticated');
      setParsedData(null);
      setImportResult(null);
      setStatus({ status: 'idle', message: '' });
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const handleOpenOptions = (): void => {
    browser.runtime.openOptionsPage();
  };

  const getStatusIcon = (): React.ReactElement => {
    switch (status.status) {
      case 'parsing':
      case 'authenticating':
      case 'importing':
        return <Loader className="w-5 h-5 animate-spin text-sc-blue" />;
      case 'complete':
        return <CheckCircle className="w-5 h-5 text-sc-success" />;
      case 'error':
        return <XCircle className="w-5 h-5 text-sc-error" />;
      default:
        return <AlertCircle className="w-5 h-5 text-gray-400" />;
    }
  };

  const isProcessing = ['parsing', 'authenticating', 'importing'].includes(status.status);

  // Render content based on auth state
  const renderContent = () => {
    // Show loading state while checking auth
    if (authState === 'checking') {
      return (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <Loader className="w-8 h-8 animate-spin text-sc-blue mx-auto mb-3" />
            <p className="text-sm text-gray-600">Loading...</p>
          </div>
        </div>
      );
    }

    // Show login screen if not authenticated
    if (authState === 'unauthenticated') {
      return <LoginScreen onLoginSuccess={handleLoginSuccess} />;
    }

    // Show main drag/drop interface if authenticated
    return (
      <>
      {/* Main Content */}
      <div className="flex-1 p-4 flex flex-col gap-4">
        {/* Drop Zone */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={handleClickUpload}
          className={`
            flex-1 flex flex-col items-center justify-center
            border-2 border-dashed rounded-lg p-8 text-center cursor-pointer
            transition-colors duration-200
            ${isDragging
              ? 'border-sc-blue bg-sc-blue/10'
              : 'border-gray-300 bg-white hover:border-sc-blue hover:bg-sc-blue/5'
            }
            ${isProcessing ? 'pointer-events-none opacity-50' : ''}
          `}
        >
          <Upload className="w-12 h-12 mx-auto mb-3 text-gray-400" />
          <p className="text-sm font-medium text-gray-700 mb-1">
            Drop your .ics file here
          </p>
          <p className="text-xs text-gray-500">
            or click to browse
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".ics,.ical"
            onChange={handleFileSelect}
            className="hidden"
          />
        </div>

        {/* Status Message */}
        {status.message && (
          <div className="flex items-start gap-3 p-3 rounded-lg bg-white border border-gray-200">
            {getStatusIcon()}
            <div className="flex-1 min-w-0">
              <p className="text-sm text-gray-700">{status.message}</p>
              {status.progress !== undefined && status.total !== undefined && (
                <div className="mt-2">
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-sc-blue h-2 rounded-full transition-all duration-300"
                      style={{ width: `${(status.progress / status.total) * 100}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Import Results */}
        {importResult && importResult.errors && importResult.errors.length > 0 && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 max-h-32 overflow-y-auto">
            <p className="text-sm font-medium text-red-800 mb-2">Errors:</p>
            <ul className="text-xs text-red-700 space-y-1">
              {importResult.errors.map((error, i) => (
                <li key={i} className="truncate" title={error}>• {error}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Import Button */}
        {parsedData && status.status !== 'complete' && (
          <button
            onClick={handleImport}
            disabled={isProcessing}
            className={`
              w-full py-3 px-4 rounded-sm font-medium text-white
              transition-colors duration-200
              ${isProcessing
                ? 'bg-gray-400 cursor-not-allowed'
                : 'bg-sc-blue hover:bg-sc-blue/90 active:bg-sc-blue/80'
              }
            `}
          >
            {isProcessing ? 'Processing...' : `Import ${parsedData.totalEvents} Event${parsedData.totalEvents !== 1 ? 's' : ''}`}
          </button>
        )}
      </div>

      {/* Footer */}
      <div className="p-3 bg-gray-100 border-t border-gray-200">
        <p className="text-xs text-gray-600 text-center">
          Drag & drop or select an .ics calendar file to import
        </p>
      </div>
      </>
    );
  };

  return (
    <div className="w-full h-screen bg-gray-50 flex flex-col">
      {/* Header - Always visible */}
      <div className="bg-sc-navy text-white p-4">
        <div className="flex items-center justify-between">
          <div className="flex gap-2">
            <ChroniclerLogo style={{ width: 'auto', height: '33px', marginTop: '7px' }} />
            <div>
              <h1 className="text-lg font-semibold">Chronicler</h1>
              <p className="text-sm text-sc-silver/80">Import calendar files to Google Calendar</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleOpenOptions}
              className="p-2 rounded hover:bg-sc-navy/80 transition-colors"
              title="Settings"
            >
              <Settings className="w-5 h-5" />
            </button>
            {authState === 'authenticated' && (
              <button
                onClick={handleLogout}
                className="p-2 rounded hover:bg-sc-navy/80 transition-colors"
                title="Logout"
              >
                <LogOut className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      {renderContent()}
    </div>
  );
};

export default App;
