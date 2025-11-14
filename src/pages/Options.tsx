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
      setError(err instanceof Error ? err.message : 'Failed to logout');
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

  const handleClearData = async () => {
    if (!confirm('Are you sure you want to clear all extension data? This will log you out.')) {
      return;
    }

    try {
      await browser.storage.local.clear();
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
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-gray-600">Loading...</div>
      </div>
    );
  }

  // Show login screen if not authenticated
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="max-w-md w-full mx-4">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-8 text-center">
            <h1 className="text-2xl font-bold text-gray-900 mb-4">Chronicler Settings</h1>
            <p className="text-gray-600 mb-6">
              You need to sign in with your Google account to access settings.
            </p>

            {/* Error Display */}
            {error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-sm text-red-800">{error}</p>
              </div>
            )}

            <button
              onClick={handleLogin}
              disabled={loggingIn}
              className="w-full px-6 py-3 bg-sc-blue text-white rounded-sm hover:bg-sc-blue/90 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
            >
              {loggingIn ? 'Signing in...' : 'Sign in with Google'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Header Bar */}
      <div className="bg-sc-navy text-white p-4">
        <div className="max-w-3xl mx-auto flex items-center gap-2">
          <Settings className="w-6 h-6" />
          <div>
            <h1 className="text-lg font-semibold">Chronicler Settings</h1>
            <p className="text-sm text-sc-silver/80">Manage your calendar import preferences</p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 py-8">
        <div className="max-w-3xl mx-auto px-4">
          {/* Error Display */}
          {error && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-red-800">{error}</p>
            </div>
          )}

        {/* Account Section */}
        <section className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Account</h2>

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
                  <p className="font-medium text-gray-900">{userProfile.name}</p>
                )}
                <p className="text-gray-600">{userProfile.email}</p>
              </div>
            </div>
          )}

          <button
            onClick={handleLogout}
            className="px-4 py-2 bg-sc-error text-white rounded-sm hover:bg-sc-error/90 transition-colors"
          >
            Logout
          </button>
        </section>

        {/* Calendar Preferences Section */}
        <section className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Calendar Preferences</h2>

          <div className="mb-4">
            <label htmlFor="calendar-select" className="block text-sm font-medium text-gray-700 mb-2">
              Default Calendar
            </label>
            <p className="text-sm text-gray-600 mb-3">
              Choose which calendar to import events into by default.
            </p>
            <select
              id="calendar-select"
              value={selectedCalendar}
              onChange={(e) => handleCalendarChange(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-sm focus:ring-2 focus:ring-sc-blue focus:border-transparent"
            >
              {calendars.map((cal) => (
                <option key={cal.id} value={cal.id}>
                  {cal.summary} {cal.primary ? '(Primary)' : ''}
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Data Management Section */}
        <section className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Data Management</h2>

          <div className="mb-4">
            <p className="text-sm text-gray-600 mb-3">
              Clear all stored data including authentication tokens and preferences. You will need to log in again.
            </p>
            <button
              onClick={handleClearData}
              className="px-4 py-2 bg-gray-600 text-white rounded-sm hover:bg-gray-700 transition-colors"
            >
              Clear All Data
            </button>
          </div>
        </section>

        {/* About Section */}
        <section className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">About</h2>

          <div className="text-sm text-gray-600 space-y-2">
            <p>
              <span className="font-medium">Version:</span> 0.1.0-alpha.1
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
