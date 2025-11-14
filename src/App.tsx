import { useState, useCallback, useRef, useEffect } from 'react';
import { Upload, CheckCircle, XCircle, AlertCircle, Loader, Settings, LogOut } from 'lucide-react';
import { parseICSFile } from './utils/icsParser';
import { importEventsToCalendar, detectDuplicates } from './utils/googleCalendar';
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
  const [duplicateWarning, setDuplicateWarning] = useState<{ count: number; indices: number[] } | null>(null);
  const [cancelImport, setCancelImport] = useState(false);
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

      // Validate file size (max 10MB)
      const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB in bytes
      if (file.size > MAX_FILE_SIZE) {
        setStatus({
          status: 'error',
          message: `File too large (${(file.size / 1024 / 1024).toFixed(1)}MB). Maximum file size is 10MB.`
        });
        return;
      }

      // Validate file extension
      if (!file.name.endsWith('.ics') && !file.name.endsWith('.ical')) {
        setStatus({
          status: 'error',
          message: 'Invalid file type. Please select a .ics or .ical file.'
        });
        return;
      }

      // Parse ICS file
      setStatus({
        status: 'parsing',
        message: 'Parsing calendar file...'
      });

      const parsed = await parseICSFile(file);

      // Validate event count (max 1000 events)
      const MAX_EVENTS = 1000;
      if (parsed.totalEvents > MAX_EVENTS) {
        setStatus({
          status: 'error',
          message: `Too many events (${parsed.totalEvents}). Maximum supported is ${MAX_EVENTS} events per file.`
        });
        return;
      }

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

  const handleCheckDuplicates = async (): Promise<void> => {
    if (!parsedData) return;

    try {
      setStatus({
        status: 'authenticating',
        message: 'Checking for duplicate events...'
      });

      const token = await getAuthToken();
      const duplicateCheck = await detectDuplicates(parsedData.events, token, defaultCalendar);

      if (duplicateCheck.total > 0) {
        setDuplicateWarning({
          count: duplicateCheck.total,
          indices: duplicateCheck.duplicates
        });
        setStatus({
          status: 'idle',
          message: `Found ${parsedData.totalEvents} events (${duplicateCheck.total} may be duplicates)`
        });
      } else {
        // No duplicates, proceed with import
        await handleImport();
      }
    } catch (error) {
      console.error('Duplicate check error:', error);
      // If duplicate check fails, still allow import
      await handleImport();
    }
  };

  const handleImport = async (skipDuplicates: boolean = false, retryCount: number = 0): Promise<void> => {
    if (!parsedData) return;

    try {
      // Reset cancellation flag
      setCancelImport(false);

      // Get auth token
      setStatus({
        status: 'authenticating',
        message: 'Authenticating with Google...'
      });

      const token = await getAuthToken();

      // Filter out duplicates if requested
      let eventsToImport = parsedData.events;
      if (skipDuplicates && duplicateWarning) {
        eventsToImport = parsedData.events.filter((_, index) =>
          !duplicateWarning.indices.includes(index)
        );
      }

      // Clear duplicate warning
      setDuplicateWarning(null);

      // Import events
      const startTime = Date.now();
      setStatus({
        status: 'importing',
        message: 'Importing events to Google Calendar...',
        progress: 0,
        total: eventsToImport.length
      });

      const result = await importEventsToCalendar(
        eventsToImport,
        token,
        defaultCalendar,
        (current, total) => {
          // Check cancellation flag
          if (cancelImport) {
            throw new Error('Import cancelled by user');
          }

          // Calculate time estimate
          const elapsed = Date.now() - startTime;
          const avgTimePerEvent = elapsed / current;
          const remaining = (total - current) * avgTimePerEvent;
          const estimatedSeconds = Math.ceil(remaining / 1000);

          // Get current event name
          const currentEventName = eventsToImport[current - 1]?.summary || '';

          setStatus({
            status: 'importing',
            message: `Importing events (${current}/${total})...`,
            progress: current,
            total,
            currentEvent: currentEventName,
            estimatedTimeRemaining: estimatedSeconds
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

      // Check if it's an authentication error and we haven't retried yet
      const errorMessage = error instanceof Error ? error.message : '';
      const isAuthError = errorMessage.includes('401') ||
                         errorMessage.includes('Unauthorized') ||
                         errorMessage.includes('Invalid Credentials') ||
                         errorMessage.includes('authentication');

      if (isAuthError && retryCount === 0) {
        // Token expired - try to re-authenticate once
        setStatus({
          status: 'authenticating',
          message: 'Session expired. Re-authenticating...'
        });

        try {
          // Clear old token and get new one
          await clearAuth();
          await new Promise(resolve => setTimeout(resolve, 500));

          // Retry import with new token
          return await handleImport(skipDuplicates, retryCount + 1);
        } catch (reAuthError) {
          console.error('Re-authentication failed:', reAuthError);
          setStatus({
            status: 'error',
            message: 'Authentication failed. Please try signing in again.'
          });
          setAuthState('unauthenticated');
          return;
        }
      }

      // Handle other errors
      if (cancelImport) {
        setStatus({
          status: 'error',
          message: 'Import cancelled'
        });
      } else {
        // User-friendly error messages
        let friendlyMessage = 'Failed to import events';

        if (errorMessage.includes('rate limit') || errorMessage.includes('429')) {
          friendlyMessage = 'Too many requests. Please wait a moment and try again.';
        } else if (errorMessage.includes('network') || errorMessage.includes('Failed to fetch')) {
          friendlyMessage = 'Network error. Please check your connection and try again.';
        } else if (errorMessage.includes('quota')) {
          friendlyMessage = 'Calendar API quota exceeded. Please try again later.';
        } else if (errorMessage.includes('permission')) {
          friendlyMessage = 'Calendar access denied. Please check your permissions.';
        } else if (errorMessage) {
          friendlyMessage = errorMessage;
        }

        setStatus({
          status: 'error',
          message: friendlyMessage
        });
      }
    }
  };

  const handleCancelImport = (): void => {
    setCancelImport(true);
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

              {/* Current event being processed */}
              {status.currentEvent && status.status === 'importing' && (
                <p className="text-xs text-gray-500 mt-1 truncate" title={status.currentEvent}>
                  {status.currentEvent}
                </p>
              )}

              {/* Progress bar with time estimate */}
              {status.progress !== undefined && status.total !== undefined && (
                <div className="mt-2">
                  <div className="flex justify-between text-xs text-gray-600 mb-1">
                    <span>{Math.round((status.progress / status.total) * 100)}%</span>
                    {status.estimatedTimeRemaining !== undefined && status.estimatedTimeRemaining > 0 && (
                      <span>~{status.estimatedTimeRemaining}s remaining</span>
                    )}
                  </div>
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

        {/* Import Results Summary */}
        {importResult && status.status === 'complete' && (
          <div className="p-4 rounded-lg bg-green-50 border border-green-200">
            <div className="flex items-start gap-3 mb-2">
              <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-medium text-green-800">
                  Import Complete
                </p>
                <div className="text-xs text-green-700 mt-1 space-y-0.5">
                  <p>✓ {importResult.imported} event{importResult.imported !== 1 ? 's' : ''} imported successfully</p>
                  {importResult.failed > 0 && (
                    <p>⚠ {importResult.failed} event{importResult.failed !== 1 ? 's' : ''} failed</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Import Errors */}
        {importResult && importResult.errors && importResult.errors.length > 0 && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 max-h-32 overflow-y-auto">
            <p className="text-sm font-medium text-red-800 mb-2">Failed Events:</p>
            <ul className="text-xs text-red-700 space-y-1">
              {importResult.errors.map((error, i) => (
                <li key={i} className="truncate" title={error}>• {error}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Duplicate Warning Dialog */}
        {duplicateWarning && (
          <div className="p-4 rounded-lg bg-yellow-50 border border-yellow-200">
            <div className="flex items-start gap-3 mb-3">
              <AlertCircle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-medium text-yellow-800 mb-1">
                  Duplicate Events Detected
                </p>
                <p className="text-xs text-yellow-700">
                  {duplicateWarning.count} event{duplicateWarning.count !== 1 ? 's' : ''} may already exist in your calendar.
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => handleImport(true)}
                className="flex-1 py-2 px-3 rounded-sm text-sm font-medium text-white bg-sc-blue hover:bg-sc-blue/90 transition-colors"
              >
                Skip Duplicates
              </button>
              <button
                onClick={() => handleImport(false)}
                className="flex-1 py-2 px-3 rounded-sm text-sm font-medium text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 transition-colors"
              >
                Import All
              </button>
              <button
                onClick={() => setDuplicateWarning(null)}
                className="py-2 px-3 rounded-sm text-sm font-medium text-gray-600 hover:text-gray-800 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Import/Cancel Buttons */}
        {parsedData && status.status !== 'complete' && !duplicateWarning && (
          <>
            {status.status === 'importing' ? (
              <button
                onClick={handleCancelImport}
                className="w-full py-3 px-4 rounded-sm font-medium text-white bg-red-600 hover:bg-red-700 active:bg-red-800 transition-colors duration-200"
              >
                Cancel Import
              </button>
            ) : (
              <button
                onClick={handleCheckDuplicates}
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
          </>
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
