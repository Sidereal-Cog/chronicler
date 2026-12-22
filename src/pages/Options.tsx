import { useState, useEffect } from 'react';
import { Settings } from 'lucide-react';
import type { UserProfile, Calendar } from '../types';
import {
  getUserProfile,
  getCalendars,
  clearAuth,
  setDefaultCalendar,
  getDefaultCalendar,
  getAuthToken,
  getExtensionVersion,
  getDownloadInterception,
  setDownloadInterception,
} from '../utils/browserApi';
import browser from 'webextension-polyfill';

const Options = () => {
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [calendars, setCalendars] = useState<Calendar[]>([]);
  const [selectedCalendar, setSelectedCalendar] = useState<string>('primary');
  const [error, setError] = useState<string | null>(null);
  // Whether .ics downloads open in Chronicler
  const [interceptDownloads, setInterceptDownloads] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setError(null);

    try {
      // Load user profile, calendars, and default calendar preference
      const [profile, cals, defaultCal] = await Promise.all([
        getUserProfile(),
        getCalendars(),
        getDefaultCalendar(),
      ]);

      setUserProfile(profile);
      setCalendars(cals);
      const primaryCal = cals.find(c => c.primary === true);
      setSelectedCalendar(defaultCal || primaryCal?.id || 'primary');
      setIsAuthenticated(true);

      // Loaded on its own so a permissions error doesn't hide the whole page
      try {
        setInterceptDownloads(await getDownloadInterception());
      } catch (interceptionError) {
        console.error('Error reading the download setting:', interceptionError);
      }
    } catch (err) {
      // Check if error is authentication-related
      const errorMessage = err instanceof Error ? err.message : 'Failed to load data';
      if (errorMessage.includes('Not authenticated') || errorMessage.includes('authentication')) {
        setIsAuthenticated(false);
      } else {
        setError(errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async () => {
    setLoggingIn(true);
    setError(null);

    try {
      await getAuthToken();
      // Reload data after successful login
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to authenticate');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await clearAuth();
      // Reset to show login screen
      setIsAuthenticated(false);
      setUserProfile(null);
      setCalendars([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to sign out');
    }
  };

  const handleCalendarChange = async (calendarId: string) => {
    try {
      setSelectedCalendar(calendarId);
      await setDefaultCalendar(calendarId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save calendar preference');
    }
  };

  /**
   * Turns "Open .ics downloads in Chronicler" on or off. Turning it on shows
   * the browser's permission prompt, so nothing may be awaited before
   * setDownloadInterception.
   */
  const handleInterceptDownloadsChange = async (enabled: boolean) => {
    setError(null);
    try {
      const isOn = await setDownloadInterception(enabled);
      setInterceptDownloads(isOn);
      if (enabled && !isOn) {
        setError('Chronicler needs access to your downloads and to all sites to open .ics downloads, so the setting is still off.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to change the download setting');
    }
  };

  const handleClearData = async () => {
    if (!confirm('Are you sure you want to clear all extension data? This will sign you out.')) {
      return;
    }

    try {
      await browser.storage.local.clear();
      // Clearing storage also turns off the download setting
      setInterceptDownloads(false);
      // Reset to show login screen
      setIsAuthenticated(false);
      setUserProfile(null);
      setCalendars([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear data');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-sc-off-white flex items-center justify-center">
        <div className="text-sc-text-secondary">Loading...</div>
      </div>
    );
  }

  // Show login screen if not authenticated
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-sc-off-white flex items-center justify-center">
        <div className="max-w-md w-full mx-4">
          <div className="bg-white rounded-md shadow-sm border border-sc-border p-8 text-center">
            <h1 className="text-2xl font-semibold text-sc-text-primary mb-4">Chronicler Settings</h1>
            <p className="text-sc-text-secondary mb-6">
              You need to sign in with your Google account to access settings.
            </p>

            {/* Error Display */}
            {error && (
              <div className="mb-4 p-3 bg-sc-error/8 border border-sc-error/30 rounded-md">
                <p className="text-sm text-sc-error-text">{error}</p>
              </div>
            )}

            <button
              onClick={handleLogin}
              disabled={loggingIn}
              className="w-full px-6 py-3 bg-sc-blue-dark text-white rounded-sm hover:bg-sc-blue-darker transition-colors disabled:bg-sc-text-tertiary disabled:cursor-not-allowed"
            >
              {loggingIn ? 'Signing in...' : 'Sign in with Google'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-sc-off-white flex flex-col">
      {/* Header Bar */}
      <div className="bg-sc-navy text-white p-4">
        <div className="max-w-3xl mx-auto flex items-center gap-2">
          <Settings className="w-6 h-6" />
          <div>
            <h1 className="text-xl font-semibold text-sc-text-dark-primary">Chronicler Settings</h1>
            <p className="text-sm text-sc-silver/80">Manage your calendar import preferences</p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 py-8">
        <div className="max-w-3xl mx-auto px-4">
          {/* Error Display */}
          {error && (
            <div className="mb-6 p-4 bg-sc-error/8 border border-sc-error/30 rounded-md">
              <p className="text-sc-error-text">{error}</p>
            </div>
          )}

        {/* Account Section */}
        <section className="bg-white rounded-md shadow-sm border border-sc-border p-6 mb-6">
          <h2 className="text-xl font-semibold text-sc-text-primary mb-4">Account</h2>

          {userProfile && (
            <div className="flex items-center gap-4 mb-4">
              {userProfile.picture && (
                <img
                  src={userProfile.picture}
                  alt={userProfile.name || userProfile.email}
                  className="w-16 h-16 rounded-full"
                />
              )}
              <div>
                {userProfile.name && (
                  <p className="font-medium text-sc-text-primary">{userProfile.name}</p>
                )}
                <p className="text-sc-text-secondary">{userProfile.email}</p>
              </div>
            </div>
          )}

          <button
            onClick={handleLogout}
            className="px-4 py-2 border border-sc-blue-dark text-sc-blue-dark rounded-sm hover:bg-sc-blue-dark/8 transition-colors"
          >
            Sign out
          </button>
        </section>

        {/* Calendar Preferences Section */}
        <section className="bg-white rounded-md shadow-sm border border-sc-border p-6 mb-6">
          <h2 className="text-xl font-semibold text-sc-text-primary mb-4">Calendar Preferences</h2>

          <div className="mb-4">
            <label htmlFor="calendar-select" className="block text-sm font-medium text-sc-text-primary mb-2">
              Default Calendar
            </label>
            <p className="text-sm text-sc-text-secondary mb-3">
              Choose which calendar to import events into by default.
            </p>
            <select
              id="calendar-select"
              value={selectedCalendar}
              onChange={(e) => handleCalendarChange(e.target.value)}
              className="w-full px-3 py-2 border border-sc-border-input rounded-sm focus:ring-2 focus:ring-sc-blue-dark focus:border-transparent"
            >
              {calendars.map((cal) => (
                <option key={cal.id} value={cal.id}>
                  {cal.summary} {cal.primary ? '(Primary)' : ''}
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Calendar Links Section */}
        <section className="bg-white rounded-md shadow-sm border border-sc-border p-6 mb-6">
          <h2 className="text-xl font-semibold text-sc-text-primary mb-4">Calendar Links</h2>

          <p className="text-sm text-sc-text-secondary mb-4">
            To import a calendar from a website, right-click a link to an .ics file and choose Import with Chronicler. The first time, Chronicler asks for access to that site.
          </p>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={interceptDownloads}
              onChange={(e) => handleInterceptDownloadsChange(e.target.checked)}
              className="mt-1 h-4 w-4 accent-sc-blue-dark cursor-pointer"
            />
            <span>
              <span className="block text-sm font-medium text-sc-text-primary">
                Open .ics downloads in Chronicler
              </span>
              <span className="block text-sm text-sc-text-secondary mt-1">
                When you download a calendar file, Chronicler opens it instead of saving it. This needs access to your downloads and to all sites, so Chronicler can fetch the file again. Files it can't fetch, such as ones a page creates itself, are saved as usual.
              </span>
            </span>
          </label>
        </section>

        {/* Data Management Section */}
        <section className="bg-white rounded-md shadow-sm border border-sc-border p-6 mb-6">
          <h2 className="text-xl font-semibold text-sc-text-primary mb-4">Data Management</h2>

          <div className="mb-4">
            <p className="text-sm text-sc-text-secondary mb-3">
              Clear all stored data including authentication tokens and preferences. You will need to sign in again.
            </p>
            <button
              onClick={handleClearData}
              className="px-4 py-2 bg-sc-destructive text-white rounded-sm hover:bg-sc-error-text transition-colors"
            >
              Clear All Data
            </button>
          </div>
        </section>

        {/* About Section */}
        <section className="bg-white rounded-md shadow-sm border border-sc-border p-6">
          <h2 className="text-xl font-semibold text-sc-text-primary mb-4">About</h2>

          <div className="text-sm text-sc-text-secondary space-y-2">
            <p>
              <span className="font-medium">Version:</span> {getExtensionVersion()}
            </p>
            <p>
              Chronicler is a browser extension that imports calendar files into Google Calendar via drag-and-drop.
            </p>
            <p className="text-sc-text-secondary pt-2">
              By <span className="font-medium text-sc-navy">Sidereal Cog</span>
            </p>
          </div>
        </section>
        </div>
      </div>
    </div>
  );
};

export default Options;
