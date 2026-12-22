import { useState, useCallback, useRef, useEffect } from 'react';
import { Upload, CheckCircle, XCircle, AlertCircle, Loader, Settings, LogOut } from 'lucide-react';
import { parseICSFile } from './utils/icsParser';
import { importEventsToCalendar, detectDuplicates, AuthError } from './utils/googleCalendar';
import { getAuthToken, checkAuthStatus, getDefaultCalendar, clearAuth, takePendingImport } from './utils/browserApi';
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
  // Why the user was signed out, shown on the sign-in screen
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importAbortRef = useRef<AbortController | null>(null);
  // Set once this window has looked for a file sent from a link
  const pendingImportCheckedRef = useRef(false);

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

  /**
   * Validates and parses a calendar file, then shows how many events it has.
   *
   * @param sourceHost - The site a file from a link came from, named in the
   *   status message.
   */
  const handleFile = async (file: File, sourceHost?: string): Promise<void> => {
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
        message: `Found ${parsed.totalEvents} event${parsed.totalEvents !== 1 ? 's' : ''} in ${parsed.fileName}${sourceHost ? ` from ${sourceHost}` : ''}`
      });
    } catch (error) {
      console.error('Error handling file:', error);
      setStatus({
        status: 'error',
        message: error instanceof Error ? error.message : 'Failed to parse file'
      });
    }
  };

  // Load a file sent from a link by the right-click menu or a caught download.
  // It waits until the user is signed in, so the file isn't lost behind the
  // sign-in screen.
  //
  // takePendingImport removes the file as it reads it, so this runs once per
  // window, guarded by a ref rather than a cancelled flag in a cleanup
  // function. Under StrictMode the effect runs, is cleaned up, and runs again
  // on the same component. A cancelled flag would discard the file the first
  // run took, and the second run would find nothing. There's no subscription
  // or timer to clean up.
  useEffect(() => {
    if (authState !== 'authenticated' || pendingImportCheckedRef.current) {
      return;
    }
    pendingImportCheckedRef.current = true;

    const loadPendingImport = async (): Promise<void> => {
      try {
        const pending = await takePendingImport();
        if (pending?.status === 'ready') {
          const file = new File([pending.content], pending.fileName, { type: 'text/calendar' });
          await handleFile(file, pending.sourceHost);
        } else if (pending?.status === 'error') {
          setStatus({ status: 'error', message: pending.message });
        }
      } catch (error) {
        console.error('Error loading the file from a link:', error);
      }
    };

    loadPendingImport();
  }, [authState]);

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

  const handleImport = async (skipDuplicates: boolean = false): Promise<void> => {
    if (!parsedData) return;

    try {
      const abortController = new AbortController();
      importAbortRef.current = abortController;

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
        },
        {
          signal: abortController.signal,
          refreshToken: async () => {
            setStatus({
              status: 'authenticating',
              message: 'Session expired. Re-authenticating...'
            });
            await clearAuth();
            return getAuthToken();
          }
        }
      );

      setImportResult(result);

      if (result.cancelled) {
        setStatus({
          status: 'error',
          message: `Import cancelled. Imported ${result.imported} of ${eventsToImport.length} events.`
        });
      } else if (result.success) {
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

      if (error instanceof AuthError) {
        try {
          await clearAuth();
        } catch (clearError) {
          console.error('Clear auth error:', clearError);
        }
        // Show the error on the sign-in screen, not in the status that stays
        // on the main screen after signing in
        setAuthMessage('Authentication failed. Please try signing in again.');
        setStatus({ status: 'idle', message: '' });
        setAuthState('unauthenticated');
        return;
      }

      // User-friendly error messages
      const errorMessage = error instanceof Error ? error.message : '';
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
  };

  const handleCancelImport = (): void => {
    importAbortRef.current?.abort();
  };

  const handleClickUpload = (): void => {
    fileInputRef.current?.click();
  };

  /** Shows the main screen after sign-in, clearing messages from before it. */
  const handleLoginSuccess = (): void => {
    setAuthMessage(null);
    setStatus({ status: 'idle', message: '' });
    setAuthState('authenticated');
  };

  const handleLogout = async (): Promise<void> => {
    try {
      await clearAuth();
      setAuthMessage(null);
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
        return <Loader className="w-5 h-5 animate-spin text-sc-blue-dark" />;
      case 'complete':
        return <CheckCircle className="w-5 h-5 text-sc-success-text" />;
      case 'error':
        return <XCircle className="w-5 h-5 text-sc-error-text" />;
      default:
        return <AlertCircle className="w-5 h-5 text-sc-text-secondary" />;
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
            <Loader className="w-8 h-8 animate-spin text-sc-blue-dark mx-auto mb-3" />
            <p className="text-sm text-sc-text-secondary">Loading...</p>
          </div>
        </div>
      );
    }

    // Show login screen if not authenticated
    if (authState === 'unauthenticated') {
      return <LoginScreen onLoginSuccess={handleLoginSuccess} message={authMessage ?? undefined} />;
    }

    // Show main drag/drop interface if authenticated
    return (
      <>
      {/* Main Content */}
      <div className="flex-1 p-4 flex flex-col gap-4">
        {/* Drop Zone */}
        <button
          type="button"
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={handleClickUpload}
          disabled={isProcessing}
          className={`
            flex-1 flex flex-col items-center justify-center
            border-2 border-dashed rounded-md p-8 text-center cursor-pointer
            transition-colors duration-200
            focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sc-blue-dark
            ${isDragging
              ? 'border-sc-blue-dark bg-sc-blue-dark/10'
              : 'border-sc-border-input bg-white hover:border-sc-blue-dark hover:bg-sc-blue-dark/5'
            }
            ${isProcessing ? 'pointer-events-none opacity-50' : ''}
          `}
        >
          <Upload className="w-12 h-12 mx-auto mb-3 text-sc-text-tertiary" />
          <span className="block text-sm font-medium text-sc-text-primary mb-1">
            Drop your .ics file here
          </span>
          <span className="block text-xs text-sc-text-secondary">
            or click to browse
          </span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".ics,.ical"
          onChange={handleFileSelect}
          className="hidden"
        />

        {/* Status Message */}
        {status.message && (
          <div className="flex items-start gap-3 p-3 rounded-md bg-white border border-sc-border">
            {getStatusIcon()}
            <div className="flex-1 min-w-0">
              <p className="text-sm text-sc-text-primary">{status.message}</p>

              {/* Current event being processed */}
              {status.currentEvent && status.status === 'importing' && (
                <p className="text-xs text-sc-text-secondary mt-1 truncate" title={status.currentEvent}>
                  {status.currentEvent}
                </p>
              )}

              {/* Progress bar with time estimate */}
              {status.progress !== undefined && status.total !== undefined && (
                <div className="mt-2">
                  <div className="flex justify-between text-xs text-sc-text-secondary mb-1">
                    <span>{Math.round((status.progress / status.total) * 100)}%</span>
                    {status.estimatedTimeRemaining !== undefined && status.estimatedTimeRemaining > 0 && (
                      <span>~{status.estimatedTimeRemaining}s remaining</span>
                    )}
                  </div>
                  <div className="w-full bg-sc-border rounded-full h-2">
                    <div
                      className="bg-sc-blue-dark h-2 rounded-full transition-all duration-300"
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
          <div className="p-4 rounded-md bg-sc-success/8 border border-sc-success/30">
            <div className="flex items-start gap-3 mb-2">
              <CheckCircle className="w-5 h-5 text-sc-success-text flex-shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-medium text-sc-success-text">
                  Import Complete
                </p>
                <div className="text-xs text-sc-success-text mt-1 space-y-1">
                  <p>{importResult.imported} event{importResult.imported !== 1 ? 's' : ''} imported successfully</p>
                  {importResult.failed > 0 && (
                    <p>{importResult.failed} event{importResult.failed !== 1 ? 's' : ''} failed</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Import Errors */}
        {importResult && importResult.errors && importResult.errors.length > 0 && (
          <div className="p-3 rounded-md bg-sc-error/8 border border-sc-error/30 max-h-32 overflow-y-auto">
            <p className="text-sm font-medium text-sc-error-text mb-2">Failed Events:</p>
            <ul className="text-xs text-sc-error-text space-y-1">
              {importResult.errors.map((error, i) => (
                <li key={i} className="truncate" title={error}>• {error}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Duplicate Warning Dialog */}
        {duplicateWarning && (
          <div className="p-4 rounded-md bg-sc-warning/8 border border-sc-warning/30">
            <div className="flex items-start gap-3 mb-3">
              <AlertCircle className="w-5 h-5 text-sc-warning-text flex-shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-medium text-sc-warning-text mb-1">
                  Duplicate Events Detected
                </p>
                <p className="text-xs text-sc-warning-text">
                  {duplicateWarning.count} event{duplicateWarning.count !== 1 ? 's' : ''} may already exist in your calendar.
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => handleImport(true)}
                className="flex-1 py-2 px-3 rounded-sm text-sm font-medium text-white bg-sc-blue-dark hover:bg-sc-blue-darker transition-colors"
              >
                Skip Duplicates
              </button>
              <button
                onClick={() => handleImport(false)}
                className="flex-1 py-2 px-3 rounded-sm text-sm font-medium text-sc-blue-dark border border-sc-blue-dark hover:bg-sc-blue-dark/8 hover:text-sc-blue-darker transition-colors"
              >
                Import All
              </button>
              <button
                onClick={() => setDuplicateWarning(null)}
                className="py-2 px-3 rounded-sm text-sm font-medium text-sc-blue-dark hover:bg-sc-blue-dark/8 hover:text-sc-blue-darker transition-colors"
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
                className="w-full py-3 px-4 rounded-sm font-medium text-white bg-sc-destructive hover:bg-sc-error-text transition-colors duration-200"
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
                    ? 'bg-sc-text-tertiary cursor-not-allowed'
                    : 'bg-sc-blue-dark hover:bg-sc-blue-darker'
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
      <div className="p-3 bg-sc-off-white border-t border-sc-border">
        <p className="text-xs text-sc-text-secondary text-center">
          Drag & drop or select an .ics calendar file to import
        </p>
      </div>
      </>
    );
  };

  return (
    <div className="w-full h-screen bg-sc-off-white flex flex-col">
      {/* Header - Always visible */}
      <div className="bg-sc-navy text-white p-4">
        <div className="flex items-center justify-between">
          <div className="flex gap-2">
            <ChroniclerLogo className="h-8 w-auto mt-2" />
            <div>
              <h1 className="text-xl font-semibold text-sc-text-dark-primary">Chronicler</h1>
              <p className="text-sm text-sc-silver/80">Import calendar files to Google Calendar</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleOpenOptions}
              className="p-2 rounded-sm hover:bg-white/10 transition-colors"
              title="Settings"
            >
              <Settings className="w-5 h-5" />
            </button>
            {authState === 'authenticated' && (
              <button
                onClick={handleLogout}
                className="p-2 rounded-sm hover:bg-white/10 transition-colors"
                title="Sign out"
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
