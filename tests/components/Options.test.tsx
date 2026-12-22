import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Options from '../../src/pages/Options';
import * as browserApi from '../../src/utils/browserApi';
import browser from 'webextension-polyfill';

// Helper to flush all promises
const flushPromises = () => act(async () => {
  await new Promise(resolve => setTimeout(resolve, 0));
});

describe('Options', () => {
  const mockUserProfile = {
    id: 'user_123',
    email: 'test@example.com',
    name: 'Test User',
    picture: 'https://example.com/photo.jpg'
  };

  const mockCalendars = [
    { id: 'primary', summary: 'Primary Calendar', primary: true },
    { id: 'work@example.com', summary: 'Work Calendar', primary: false },
    { id: 'personal@example.com', summary: 'Personal Calendar', primary: false }
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    window.confirm = vi.fn(() => true);
  });

  describe('Loading state', () => {
    it('should show loading state initially', () => {
      vi.spyOn(browserApi, 'getUserProfile').mockImplementation(() =>
        new Promise(() => {}) // Never resolves
      );

      render(<Options />);

      expect(screen.getByText('Loading...')).toBeInTheDocument();
    });
  });

  describe('Login screen (unauthenticated)', () => {
    it('should show login screen when not authenticated', async () => {
      vi.spyOn(browserApi, 'getUserProfile').mockRejectedValue(
        new Error('Not authenticated')
      );
      vi.spyOn(browserApi, 'getCalendars').mockRejectedValue(
        new Error('Not authenticated')
      );
      vi.spyOn(browserApi, 'getDefaultCalendar').mockResolvedValue(null);

      render(<Options />);
      await flushPromises();

      expect(await screen.findByText('Chronicler Settings')).toBeInTheDocument();
      expect(screen.getByText(/You need to sign in/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Sign in with Google/i })).toBeInTheDocument();
    });

    it('should handle successful login from login screen', async () => {
      const getUserProfileSpy = vi.spyOn(browserApi, 'getUserProfile')
        .mockRejectedValueOnce(new Error('Not authenticated'))
        .mockResolvedValueOnce(mockUserProfile);

      const getCalendarsSpy = vi.spyOn(browserApi, 'getCalendars')
        .mockRejectedValueOnce(new Error('Not authenticated'))
        .mockResolvedValueOnce(mockCalendars);

      vi.spyOn(browserApi, 'getDefaultCalendar').mockResolvedValue(null);
      vi.spyOn(browserApi, 'getAuthToken').mockResolvedValue('test_token');

      const user = userEvent.setup();
      render(<Options />);
      await flushPromises();

      const loginButton = await screen.findByRole('button', { name: /Sign in with Google/i });

      await user.click(loginButton);
      await flushPromises();

      // Should load data after login
      expect(getUserProfileSpy).toHaveBeenCalledTimes(2);
      expect(getCalendarsSpy).toHaveBeenCalledTimes(2);

      // Should show main settings screen
      expect(await screen.findByText('Test User')).toBeInTheDocument();
      expect(screen.getByText('test@example.com')).toBeInTheDocument();
    });

    it('should show error message on login failure', async () => {
      vi.spyOn(browserApi, 'getUserProfile').mockRejectedValue(
        new Error('Not authenticated')
      );
      vi.spyOn(browserApi, 'getCalendars').mockRejectedValue(
        new Error('Not authenticated')
      );
      vi.spyOn(browserApi, 'getDefaultCalendar').mockResolvedValue(null);
      vi.spyOn(browserApi, 'getAuthToken').mockRejectedValue(
        new Error('Login failed')
      );

      const user = userEvent.setup();
      render(<Options />);
      await flushPromises();

      const loginButton = await screen.findByRole('button', { name: /Sign in with Google/i });

      await user.click(loginButton);
      await flushPromises();

      expect(await screen.findByText('Login failed')).toBeInTheDocument();
    });

    it('should show loading state during login', async () => {
      const user = userEvent.setup();
      vi.spyOn(browserApi, 'getUserProfile').mockRejectedValue(
        new Error('Not authenticated')
      );
      vi.spyOn(browserApi, 'getCalendars').mockRejectedValue(
        new Error('Not authenticated')
      );
      vi.spyOn(browserApi, 'getDefaultCalendar').mockResolvedValue(null);

      let resolveToken: (value: string) => void;
      const tokenPromise = new Promise<string>(resolve => {
        resolveToken = resolve;
      });
      vi.spyOn(browserApi, 'getAuthToken').mockReturnValue(tokenPromise);

      render(<Options />);
      await flushPromises();

      const loginButton = await screen.findByRole('button', { name: /Sign in with Google/i });

      await user.click(loginButton);

      expect(await screen.findByText(/Signing in.../i)).toBeInTheDocument();
      expect(loginButton).toBeDisabled();

      // Cleanup
      await act(async () => {
        resolveToken!('test_token');
        await flushPromises();
      });
    });
  });

  describe('Main options screen (authenticated)', () => {
    beforeEach(() => {
      vi.spyOn(browserApi, 'getUserProfile').mockResolvedValue(mockUserProfile);
      vi.spyOn(browserApi, 'getCalendars').mockResolvedValue(mockCalendars);
      vi.spyOn(browserApi, 'getDefaultCalendar').mockResolvedValue(null);
    });

    it('should display user profile information', async () => {
      render(<Options />);
      await flushPromises();

      expect(await screen.findByText('Test User')).toBeInTheDocument();
      expect(screen.getByText('test@example.com')).toBeInTheDocument();

      const profileImage = screen.getByAltText('Test User');
      expect(profileImage).toHaveAttribute('src', 'https://example.com/photo.jpg');
    });

    it('should display calendar selector with all calendars', async () => {
      render(<Options />);
      await flushPromises();

      const calendarSelect = await screen.findByLabelText(/Default Calendar/i);
      expect(calendarSelect).toBeInTheDocument();

      const options = screen.getAllByRole('option');
      expect(options).toHaveLength(3);
      expect(options[0]).toHaveTextContent('Primary Calendar (Primary)');
      expect(options[1]).toHaveTextContent('Work Calendar');
      expect(options[2]).toHaveTextContent('Personal Calendar');
    });

    it('should select primary calendar by default when no saved preference', async () => {
      render(<Options />);
      await flushPromises();

      const calendarSelect = await screen.findByLabelText(/Default Calendar/i) as HTMLSelectElement;
      expect(calendarSelect.value).toBe('primary');
    });

    it('should use saved default calendar preference', async () => {
      vi.spyOn(browserApi, 'getDefaultCalendar').mockResolvedValue('work@example.com');

      render(<Options />);
      await flushPromises();

      const calendarSelect = await screen.findByLabelText(/Default Calendar/i) as HTMLSelectElement;
      expect(calendarSelect.value).toBe('work@example.com');
    });

    it('should save calendar selection when changed', async () => {
      const setDefaultCalendarSpy = vi.spyOn(browserApi, 'setDefaultCalendar')
        .mockResolvedValue();

      const user = userEvent.setup();
      render(<Options />);
      await flushPromises();

      const calendarSelect = await screen.findByLabelText(/Default Calendar/i);

      await user.selectOptions(calendarSelect, 'work@example.com');

      expect(setDefaultCalendarSpy).toHaveBeenCalledWith('work@example.com');
    });

    it('should handle logout successfully', async () => {
      vi.spyOn(browserApi, 'clearAuth').mockResolvedValue();

      const user = userEvent.setup();
      render(<Options />);
      await flushPromises();

      const logoutButton = await screen.findByRole('button', { name: 'Sign out' });

      await user.click(logoutButton);
      await flushPromises();

      expect(browserApi.clearAuth).toHaveBeenCalled();

      // Should show login screen
      expect(await screen.findByText(/You need to sign in/i)).toBeInTheDocument();
    });

    it('should handle clear data with confirmation', async () => {
      const user = userEvent.setup();
      render(<Options />);
      await flushPromises();

      const clearButton = await screen.findByRole('button', { name: /Clear All Data/i });

      await user.click(clearButton);

      expect(window.confirm).toHaveBeenCalledWith(
        expect.stringContaining('Are you sure')
      );
      expect(browser.storage.local.clear).toHaveBeenCalled();

      // Should show login screen after clearing
      await flushPromises();
      expect(await screen.findByText(/You need to sign in/i)).toBeInTheDocument();
    });

    it('should not clear data if user cancels confirmation', async () => {
      window.confirm = vi.fn(() => false);

      const user = userEvent.setup();
      render(<Options />);
      await flushPromises();

      const clearButton = await screen.findByRole('button', { name: /Clear All Data/i });

      await user.click(clearButton);

      expect(window.confirm).toHaveBeenCalled();
      expect(browser.storage.local.clear).not.toHaveBeenCalled();

      // Should still show main screen
      expect(screen.getByText('Test User')).toBeInTheDocument();
    });

    it('should display version information', async () => {
      render(<Options />);
      await flushPromises();

      expect(await screen.findByText(/Version:/i)).toBeInTheDocument();
      expect(screen.getByText('9.8.7')).toBeInTheDocument();
    });

    it('should display about information', async () => {
      render(<Options />);
      await flushPromises();

      expect(await screen.findByText(/Chronicler is a browser extension/i)).toBeInTheDocument();
    });

    it('should handle error when saving calendar preference fails', async () => {
      vi.spyOn(browserApi, 'setDefaultCalendar').mockRejectedValue(
        new Error('Failed to save')
      );

      const user = userEvent.setup();
      render(<Options />);
      await flushPromises();

      const calendarSelect = await screen.findByLabelText(/Default Calendar/i);

      await user.selectOptions(calendarSelect, 'work@example.com');
      await flushPromises();

      expect(await screen.findByText('Failed to save')).toBeInTheDocument();
    });

    it('should handle error when logout fails', async () => {
      vi.spyOn(browserApi, 'clearAuth').mockRejectedValue(
        new Error('Logout failed')
      );

      const user = userEvent.setup();
      render(<Options />);
      await flushPromises();

      const logoutButton = await screen.findByRole('button', { name: 'Sign out' });

      await user.click(logoutButton);
      await flushPromises();

      expect(await screen.findByText('Logout failed')).toBeInTheDocument();
    });

    it('should handle error when clear data fails', async () => {
      vi.mocked(browser.storage.local.clear).mockRejectedValue(
        new Error('Clear failed')
      );

      const user = userEvent.setup();
      render(<Options />);
      await flushPromises();

      const clearButton = await screen.findByRole('button', { name: /Clear All Data/i });

      await user.click(clearButton);
      await flushPromises();

      expect(await screen.findByText('Clear failed')).toBeInTheDocument();
    });
  });

  describe('Calendar Links', () => {
    const checkbox = (): Promise<HTMLElement> =>
      screen.findByRole('checkbox', { name: /Open .ics downloads in Chronicler/i });

    beforeEach(() => {
      vi.spyOn(browserApi, 'getUserProfile').mockResolvedValue(mockUserProfile);
      vi.spyOn(browserApi, 'getCalendars').mockResolvedValue(mockCalendars);
      vi.spyOn(browserApi, 'getDefaultCalendar').mockResolvedValue(null);
      vi.spyOn(browserApi, 'getDownloadInterception').mockResolvedValue(false);
    });

    it('should show the saved setting', async () => {
      vi.spyOn(browserApi, 'getDownloadInterception').mockResolvedValue(true);

      render(<Options />);
      await flushPromises();

      expect(await checkbox()).toBeChecked();
    });

    it('should turn the setting on when access is granted', async () => {
      const setSpy = vi.spyOn(browserApi, 'setDownloadInterception').mockResolvedValue(true);

      const user = userEvent.setup();
      render(<Options />);
      await flushPromises();

      await user.click(await checkbox());

      expect(setSpy).toHaveBeenCalledWith(true);
      expect(await checkbox()).toBeChecked();
    });

    it('should leave the setting off and explain why when access is refused', async () => {
      vi.spyOn(browserApi, 'setDownloadInterception').mockResolvedValue(false);

      const user = userEvent.setup();
      render(<Options />);
      await flushPromises();

      await user.click(await checkbox());

      expect(await screen.findByText(
        'Chronicler needs access to your downloads and to all sites to open .ics downloads, so the setting is still off.'
      )).toBeInTheDocument();
      expect(await checkbox()).not.toBeChecked();
    });

    it('should turn the setting off', async () => {
      vi.spyOn(browserApi, 'getDownloadInterception').mockResolvedValue(true);
      const setSpy = vi.spyOn(browserApi, 'setDownloadInterception').mockResolvedValue(false);

      const user = userEvent.setup();
      render(<Options />);
      await flushPromises();

      await user.click(await checkbox());

      expect(setSpy).toHaveBeenCalledWith(false);
      expect(await checkbox()).not.toBeChecked();
    });

    it('should show the error when the setting cannot be changed', async () => {
      vi.spyOn(browserApi, 'setDownloadInterception').mockRejectedValue(new Error('Permissions unavailable'));

      const user = userEvent.setup();
      render(<Options />);
      await flushPromises();

      await user.click(await checkbox());

      expect(await screen.findByText('Permissions unavailable')).toBeInTheDocument();
    });

    it('should still load the page when the setting cannot be read', async () => {
      vi.spyOn(browserApi, 'getDownloadInterception').mockRejectedValue(new Error('Permissions unavailable'));
      vi.spyOn(console, 'error').mockImplementation(() => {});

      render(<Options />);
      await flushPromises();

      expect(await screen.findByText('Test User')).toBeInTheDocument();
      expect(await checkbox()).not.toBeChecked();
    });
  });

  describe('Error handling on initial load', () => {
    it('should display error message when data loading fails (non-auth error)', async () => {
      vi.spyOn(browserApi, 'getUserProfile').mockRejectedValue(
        new Error('Network error')
      );
      vi.spyOn(browserApi, 'getCalendars').mockResolvedValue([]);
      vi.spyOn(browserApi, 'getDefaultCalendar').mockResolvedValue(null);

      render(<Options />);
      await flushPromises();

      expect(await screen.findByText('Network error')).toBeInTheDocument();
    });
  });
});
