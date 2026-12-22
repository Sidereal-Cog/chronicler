// Tests for the main UI: sign-in states, loading a file by picker or drop or
// from a link, file validation, duplicate checks, importing, cancelling, and
// signing out.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, act, fireEvent, waitFor } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { App } from '../../src/App';
import * as browserApi from '../../src/utils/browserApi';
import * as icsParser from '../../src/utils/icsParser';
import * as googleCalendar from '../../src/utils/googleCalendar';
import type { CalendarEvent } from '../../src/types';
import browser from 'webextension-polyfill';
import { clearMockStorage, getMockSessionStorage, setMockSessionStorage } from '../setup';

// Helper to flush all promises
const flushPromises = () => act(async () => {
  await new Promise(resolve => setTimeout(resolve, 0));
});

// Helper to create a mock file
const createMockFile = (content: string, fileName: string = 'test.ics'): File => {
  return new File([content], fileName, { type: 'text/calendar' });
};

// fireEvent assigns dataTransfer itself. happy-dom ignores it in `new DragEvent()`.
const dropFiles = (element: Element, ...files: File[]): void => {
  const dataTransfer = { files, types: ['Files'] };
  fireEvent.dragOver(element, { dataTransfer });
  fireEvent.drop(element, { dataTransfer });
};

/** Selects a file with the hidden file input, as the file picker would. */
const uploadFile = async (user: UserEvent, file: File): Promise<void> => {
  await user.upload(document.querySelector('input[type="file"]') as HTMLInputElement, file);
};

/** Events named "Event 1", "Event 2" and so on, one per day. */
const makeEvents = (count: number): CalendarEvent[] => Array.from({ length: count }, (_, i) => ({
  summary: `Event ${i + 1}`,
  start: { dateTime: new Date(Date.UTC(2024, 0, 15 + i, 10)).toISOString() },
  end: { dateTime: new Date(Date.UTC(2024, 0, 15 + i, 11)).toISOString() }
}));

/** Makes parseICSFile return `count` events from `fileName`. */
const mockParse = (count: number, fileName: string = 'test.ics') =>
  vi.spyOn(icsParser, 'parseICSFile').mockResolvedValue({
    events: makeEvents(count),
    totalEvents: count,
    fileName
  });

/** Renders App signed in and waits for the main screen. */
const renderSignedIn = async (options?: Parameters<typeof userEvent.setup>[0]): Promise<UserEvent> => {
  vi.spyOn(browserApi, 'checkAuthStatus').mockResolvedValue(true);
  vi.spyOn(browserApi, 'getDefaultCalendar').mockResolvedValue('primary');
  const user = userEvent.setup(options);
  render(<App />);
  await flushPromises();
  return user;
};

const dropZone = (): HTMLElement => screen.getByRole('button', { name: /Drop your .ics file here/i });

describe('App', () => {
  const mockIcsContent = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Test//Test//EN
BEGIN:VEVENT
UID:test-event@example.com
DTSTART:20240115T100000Z
DTEND:20240115T110000Z
SUMMARY:Test Event
END:VEVENT
END:VCALENDAR`;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  // Spies on module functions would otherwise carry into later suites, which
  // rely on the real import going through the mocked fetch
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Authentication states', () => {
    it('should show loading state while checking authentication', () => {
      vi.spyOn(browserApi, 'checkAuthStatus').mockImplementation(() =>
        new Promise(() => {}) // Never resolves
      );

      render(<App />);

      expect(screen.getByText('Loading...')).toBeInTheDocument();
    });

    it('should show login screen when not authenticated', async () => {
      vi.spyOn(browserApi, 'checkAuthStatus').mockResolvedValue(false);
      vi.spyOn(browserApi, 'getDefaultCalendar').mockResolvedValue(null);

      render(<App />);
      await flushPromises();

      expect(await screen.findByRole('heading', { name: 'Sign in with Google' })).toBeInTheDocument();
    });

    it('should show main interface when authenticated', async () => {
      vi.spyOn(browserApi, 'checkAuthStatus').mockResolvedValue(true);
      vi.spyOn(browserApi, 'getDefaultCalendar').mockResolvedValue('primary');

      render(<App />);
      await flushPromises();

      expect(await screen.findByText('Chronicler')).toBeInTheDocument();
      expect(screen.getByText(/Drop your .ics file here/i)).toBeInTheDocument();
    });

    it('should load default calendar preference on mount', async () => {
      const getDefaultCalendarSpy = vi.spyOn(browserApi, 'getDefaultCalendar')
        .mockResolvedValue('custom@example.com');
      vi.spyOn(browserApi, 'checkAuthStatus').mockResolvedValue(true);

      render(<App />);
      await flushPromises();

      expect(getDefaultCalendarSpy).toHaveBeenCalled();
    });
  });

  describe('Input validation', () => {
    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    /** A file whose reported size is `size` bytes, without allocating it. */
    const fileOfSize = (size: number, fileName: string): File => {
      const file = createMockFile('content', fileName);
      Object.defineProperty(file, 'size', { value: size });
      return file;
    };

    it('should reject file larger than 10MB', async () => {
      const parseSpy = mockParse(1);
      const user = await renderSignedIn();

      await uploadFile(user, fileOfSize(10 * 1024 * 1024 + 1, 'large.ics'));

      expect(await screen.findByText(/File too large \(10\.0MB\)\. Maximum file size is 10MB\./)).toBeInTheDocument();
      expect(parseSpy).not.toHaveBeenCalled();
    });

    it('should accept file at exactly 10MB', async () => {
      mockParse(1, 'exact.ics');
      const user = await renderSignedIn();

      await uploadFile(user, fileOfSize(10 * 1024 * 1024, 'exact.ics'));

      expect(await screen.findByText('Found 1 event in exact.ics')).toBeInTheDocument();
      expect(screen.queryByText(/File too large/i)).not.toBeInTheDocument();
    });

    it('should reject non-ICS file types', async () => {
      const parseSpy = mockParse(1);
      // The input's accept attribute would otherwise stop user-event selecting the file
      const user = await renderSignedIn({ applyAccept: false });

      await uploadFile(user, new File(['some content'], 'test.txt', { type: 'text/plain' }));

      expect(await screen.findByText('Invalid file type. Please select a .ics or .ical file.')).toBeInTheDocument();
      expect(parseSpy).not.toHaveBeenCalled();
    });

    it.each(['test.ics', 'test.ical'])('should accept %s', async (fileName) => {
      mockParse(1, fileName);
      const user = await renderSignedIn();

      await uploadFile(user, createMockFile(mockIcsContent, fileName));

      expect(await screen.findByText(`Found 1 event in ${fileName}`)).toBeInTheDocument();
    });

    it('should reject file with more than 1000 events', async () => {
      mockParse(1001, 'many.ics');
      const user = await renderSignedIn();

      await uploadFile(user, createMockFile(mockIcsContent, 'many.ics'));

      expect(await screen.findByText(
        'Too many events (1001). Maximum supported is 1000 events per file.'
      )).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Import 1001 Events/i })).not.toBeInTheDocument();
    });

    it('should accept file with exactly 1000 events', async () => {
      mockParse(1000, 'thousand.ics');
      const user = await renderSignedIn();

      await uploadFile(user, createMockFile(mockIcsContent, 'thousand.ics'));

      expect(await screen.findByText('Found 1000 events in thousand.ics')).toBeInTheDocument();
      expect(screen.queryByText(/Too many events/i)).not.toBeInTheDocument();
    });
  });

  describe('File handling', () => {
    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    it('should parse ICS file on drag and drop', async () => {
      const parseSpy = mockParse(1);
      await renderSignedIn();
      const file = createMockFile(mockIcsContent);

      dropFiles(dropZone(), file);

      expect(await screen.findByText('Found 1 event in test.ics')).toBeInTheDocument();
      expect(parseSpy).toHaveBeenCalledWith(file);
    });

    it('should parse ICS file on file input', async () => {
      const parseSpy = mockParse(1);
      const user = await renderSignedIn();
      const file = createMockFile(mockIcsContent);

      await uploadFile(user, file);

      expect(await screen.findByText('Found 1 event in test.ics')).toBeInTheDocument();
      expect(parseSpy).toHaveBeenCalledWith(file);
    });

    it('should show import button after parsing file', async () => {
      mockParse(1);
      await renderSignedIn();

      dropFiles(dropZone(), createMockFile(mockIcsContent));

      expect(await screen.findByRole('button', { name: 'Import 1 Event' })).toBeInTheDocument();
    });

    it('should handle multiple events', async () => {
      mockParse(3, 'events.ics');
      await renderSignedIn();

      dropFiles(dropZone(), createMockFile(mockIcsContent, 'events.ics'));

      expect(await screen.findByText('Found 3 events in events.ics')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Import 3 Events' })).toBeInTheDocument();
    });

    it('should reject non-ICS files', async () => {
      const parseSpy = mockParse(1);
      await renderSignedIn();

      dropFiles(dropZone(), new File(['test'], 'test.txt', { type: 'text/plain' }));

      expect(await screen.findByText('Please drop a valid .ics or .ical file')).toBeInTheDocument();
      expect(parseSpy).not.toHaveBeenCalled();
    });

    it('should show error message on parse failure', async () => {
      vi.spyOn(icsParser, 'parseICSFile').mockRejectedValue(new Error('Invalid ICS format'));
      await renderSignedIn();

      dropFiles(dropZone(), createMockFile('invalid content'));

      expect(await screen.findByText('Invalid ICS format')).toBeInTheDocument();
    });
  });

  describe('Import flow', () => {
    let importSpy: ReturnType<typeof vi.spyOn<typeof googleCalendar, 'importEventsToCalendar'>>;

    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.spyOn(browserApi, 'getAuthToken').mockResolvedValue('test_token');
      vi.spyOn(googleCalendar, 'detectDuplicates').mockResolvedValue({ duplicates: [], total: 0 });
      importSpy = vi.spyOn(googleCalendar, 'importEventsToCalendar').mockResolvedValue({
        success: true,
        imported: 1,
        failed: 0,
        errors: []
      });
    });

    /** Loads a file with `count` events and clicks its Import button. */
    const loadAndImport = async (count: number): Promise<UserEvent> => {
      mockParse(count);
      const user = await renderSignedIn();
      await uploadFile(user, createMockFile(mockIcsContent));
      const label = `Import ${count} Event${count !== 1 ? 's' : ''}`;
      await user.click(await screen.findByRole('button', { name: label }));
      return user;
    };

    it('should import events successfully', async () => {
      await loadAndImport(1);

      expect(await screen.findByText('Imported 1 event successfully')).toBeInTheDocument();
      expect(screen.getByText('Import Complete')).toBeInTheDocument();
      expect(importSpy).toHaveBeenCalledWith(
        makeEvents(1), 'test_token', 'primary', expect.any(Function), expect.any(Object)
      );
    });

    it('should track progress during import', async () => {
      // Report the first event, then stay in progress
      importSpy.mockImplementation(async (_events, _token, _calendarId, onProgress) => {
        onProgress?.(1, 3);
        return new Promise(() => {});
      });

      await loadAndImport(3);

      expect(await screen.findByText('Importing events (1/3)...')).toBeInTheDocument();
      expect(screen.getByText('Event 1')).toBeInTheDocument();
      expect(screen.getByText('33%')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Cancel Import' })).toBeInTheDocument();
    });

    it('should handle partial import failures', async () => {
      importSpy.mockResolvedValue({
        success: false,
        imported: 2,
        failed: 1,
        errors: ['Event "Event 3": Failed to create event']
      });

      await loadAndImport(3);

      expect(await screen.findByText('Imported 2 events, 1 failed')).toBeInTheDocument();
      expect(screen.getByText('Failed Events:')).toBeInTheDocument();
      expect(screen.getByText(/Event "Event 3": Failed to create event/)).toBeInTheDocument();
    });

    it('should handle authentication failure during import', async () => {
      vi.mocked(browserApi.getAuthToken).mockRejectedValue(new Error('Authentication failed'));

      await loadAndImport(1);

      expect(await screen.findByText('Authentication failed')).toBeInTheDocument();
      expect(importSpy).not.toHaveBeenCalled();
    });

    it('should still import when the duplicate check fails', async () => {
      vi.mocked(googleCalendar.detectDuplicates).mockRejectedValue(new Error('Failed to fetch'));

      await loadAndImport(1);

      expect(await screen.findByText('Imported 1 event successfully')).toBeInTheDocument();
      expect(importSpy).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['HTTP 429: Rate limit exceeded', 'Too many requests. Please wait a moment and try again.'],
      ['Failed to fetch', 'Network error. Please check your connection and try again.'],
      ['Daily quota exceeded', 'Calendar API quota exceeded. Please try again later.'],
      ['Insufficient permission', 'Calendar access denied. Please check your permissions.'],
      ['Something unexpected', 'Something unexpected']
    ])('should explain the error "%s"', async (error, shown) => {
      importSpy.mockRejectedValue(new Error(error));

      await loadAndImport(1);

      expect(await screen.findByText(shown)).toBeInTheDocument();
    });

    it('should show a general message when the error has no text', async () => {
      importSpy.mockRejectedValue('not an Error');

      await loadAndImport(1);

      expect(await screen.findByText('Failed to import events')).toBeInTheDocument();
    });

    describe('with duplicates', () => {
      // The second of three events may already be in the calendar
      beforeEach(() => {
        vi.mocked(googleCalendar.detectDuplicates).mockResolvedValue({ duplicates: [1], total: 1 });
      });

      it('should warn before importing', async () => {
        await loadAndImport(3);

        expect(await screen.findByText('Duplicate Events Detected')).toBeInTheDocument();
        expect(screen.getByText('1 event may already exist in your calendar.')).toBeInTheDocument();
        expect(screen.getByText('Found 3 events (1 may be duplicates)')).toBeInTheDocument();
        expect(importSpy).not.toHaveBeenCalled();
      });

      it('should import only the other events with Skip Duplicates', async () => {
        const user = await loadAndImport(3);

        await user.click(await screen.findByRole('button', { name: 'Skip Duplicates' }));

        expect(await screen.findByText('Imported 1 event successfully')).toBeInTheDocument();
        const [first, , third] = makeEvents(3);
        expect(importSpy).toHaveBeenCalledWith(
          [first, third], 'test_token', 'primary', expect.any(Function), expect.any(Object)
        );
      });

      it('should import every event with Import All', async () => {
        const user = await loadAndImport(3);

        await user.click(await screen.findByRole('button', { name: 'Import All' }));

        expect(await screen.findByText('Imported 1 event successfully')).toBeInTheDocument();
        expect(importSpy).toHaveBeenCalledWith(
          makeEvents(3), 'test_token', 'primary', expect.any(Function), expect.any(Object)
        );
      });

      it('should close the warning with Cancel', async () => {
        const user = await loadAndImport(3);

        await user.click(await screen.findByRole('button', { name: 'Cancel' }));

        expect(screen.queryByText('Duplicate Events Detected')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Import 3 Events' })).toBeInTheDocument();
        expect(importSpy).not.toHaveBeenCalled();
      });
    });
  });

  describe('Drop zone keyboard access', () => {
    beforeEach(() => {
      vi.spyOn(browserApi, 'checkAuthStatus').mockResolvedValue(true);
      vi.spyOn(browserApi, 'getDefaultCalendar').mockResolvedValue('primary');
    });

    it.each(['{Enter}', ' '])('should open the file picker with key "%s"', async (key) => {
      const user = userEvent.setup();
      render(<App />);
      await flushPromises();

      const dropZone = await screen.findByRole('button', { name: /Drop your .ics file here/i });
      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      const clickSpy = vi.spyOn(fileInput, 'click').mockImplementation(() => {});

      // Settings, Sign out, then the drop zone
      await user.tab();
      await user.tab();
      await user.tab();
      expect(dropZone).toHaveFocus();

      await user.keyboard(key);

      expect(clickSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('Import cancellation and expired token', () => {
    const events = ['One', 'Two', 'Three'].map((summary, i) => ({
      summary,
      start: { dateTime: `2024-01-1${i + 1}T10:00:00Z` },
      end: { dateTime: `2024-01-1${i + 1}T11:00:00Z` }
    }));
    const okResponse = { ok: true, json: () => Promise.resolve({ id: 'id' }) } as Response;
    const unauthorizedResponse = {
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      json: () => Promise.resolve({ error: { message: 'Invalid Credentials' } })
    } as Response;

    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.spyOn(browserApi, 'checkAuthStatus').mockResolvedValue(true);
      vi.spyOn(browserApi, 'getDefaultCalendar').mockResolvedValue('primary');
      vi.spyOn(browserApi, 'clearAuth').mockResolvedValue();
      vi.spyOn(browserApi, 'getAuthToken').mockResolvedValue('token');
      vi.spyOn(icsParser, 'parseICSFile').mockResolvedValue({ events, totalEvents: 3, fileName: 'test.ics' });
      vi.spyOn(googleCalendar, 'detectDuplicates').mockResolvedValue({ duplicates: [], total: 0 });
      vi.mocked(global.fetch).mockReset();
    });

    const startImport = async () => {
      const user = userEvent.setup();
      render(<App />);
      await flushPromises();
      await uploadFile(user, createMockFile(mockIcsContent));
      await user.click(await screen.findByRole('button', { name: 'Import 3 Events' }));
      return user;
    };

    const postedSummaries = () => vi.mocked(global.fetch).mock.calls.map(
      ([, init]) => JSON.parse(init?.body as string).summary
    );

    it('should stop after the current event when cancelled', async () => {
      let finishSecond: (response: Response) => void = () => {};
      vi.mocked(global.fetch)
        .mockResolvedValueOnce(okResponse)
        .mockImplementationOnce(() => new Promise(resolve => { finishSecond = resolve; }));

      const user = await startImport();
      await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(2));
      await user.click(await screen.findByRole('button', { name: 'Cancel Import' }));
      finishSecond(okResponse);

      expect(await screen.findByText('Import cancelled. Imported 2 of 3 events.')).toBeInTheDocument();
      expect(postedSummaries()).toEqual(['One', 'Two']);
    });

    it('should sign in again and continue without importing events twice', async () => {
      vi.mocked(global.fetch)
        .mockResolvedValueOnce(okResponse)
        .mockResolvedValueOnce(unauthorizedResponse)
        .mockResolvedValue(okResponse);

      await startImport();

      expect(await screen.findByText('Imported 3 events successfully')).toBeInTheDocument();
      expect(browserApi.clearAuth).toHaveBeenCalledTimes(1);
      expect(postedSummaries()).toEqual(['One', 'Two', 'Two', 'Three']);
    });

    it('should show the sign-in screen when signing in again fails', async () => {
      // Duplicate check, import, then the refresh
      vi.spyOn(browserApi, 'getAuthToken')
        .mockResolvedValueOnce('token')
        .mockResolvedValueOnce('token')
        .mockRejectedValueOnce(new Error('User closed the window'));
      vi.mocked(global.fetch).mockResolvedValue(unauthorizedResponse);

      const user = await startImport();

      expect(await screen.findByRole('heading', { name: 'Sign in with Google' })).toBeInTheDocument();
      expect(screen.getByText('Authentication failed. Please try signing in again.')).toBeInTheDocument();
      expect(postedSummaries()).toEqual(['One']);

      // After signing in, the error no longer applies and isn't shown
      vi.mocked(browserApi.getAuthToken).mockResolvedValue('new_token');
      await user.click(screen.getByRole('button', { name: /Sign in with Google/i }));

      expect(await screen.findByText(/Drop your .ics file here/i)).toBeInTheDocument();
      expect(screen.queryByText('Authentication failed. Please try signing in again.')).not.toBeInTheDocument();
    });
  });

  describe('Settings and logout', () => {
    beforeEach(() => {
      vi.spyOn(browserApi, 'checkAuthStatus').mockResolvedValue(true);
      vi.spyOn(browserApi, 'getDefaultCalendar').mockResolvedValue('primary');
    });

    it('should open options page on settings button click', async () => {
      const user = userEvent.setup();
      render(<App />);
      await flushPromises();

      await user.click(await screen.findByTitle('Settings'));

      expect(browser.runtime.openOptionsPage).toHaveBeenCalled();
    });

    it('should handle logout', async () => {
      vi.spyOn(browserApi, 'clearAuth').mockResolvedValue();

      const user = userEvent.setup();
      render(<App />);
      await flushPromises();

      await user.click(await screen.findByTitle('Sign out'));

      expect(browserApi.clearAuth).toHaveBeenCalled();

      // Should show login screen
      expect(await screen.findByRole('heading', { name: 'Sign in with Google' })).toBeInTheDocument();
    });

    it('should handle logout error', async () => {
      vi.spyOn(browserApi, 'clearAuth').mockRejectedValue(
        new Error('Logout failed')
      );

      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const user = userEvent.setup();
      render(<App />);
      await flushPromises();

      await user.click(await screen.findByTitle('Sign out'));

      await waitFor(() => expect(consoleErrorSpy).toHaveBeenCalledWith(
        'Logout error:',
        expect.any(Error)
      ));
    });
  });

  describe('Login from unauthenticated state', () => {
    it('should switch to main interface after successful login', async () => {
      const checkAuthStatusSpy = vi.spyOn(browserApi, 'checkAuthStatus')
        .mockResolvedValue(false);
      vi.spyOn(browserApi, 'getDefaultCalendar').mockResolvedValue(null);
      vi.spyOn(browserApi, 'getAuthToken').mockResolvedValue('test_token');

      const user = userEvent.setup();
      render(<App />);
      await flushPromises();

      expect(await screen.findByRole('heading', { name: 'Sign in with Google' })).toBeInTheDocument();

      // Mock becomes authenticated after login
      checkAuthStatusSpy.mockResolvedValue(true);

      await user.click(screen.getByRole('button', { name: /Sign in with Google/i }));

      // The component should show main interface after login callback
      expect(await screen.findByText(/Drop your .ics file here/i)).toBeInTheDocument();
    });
  });
  describe('Files from links', () => {
    beforeEach(() => {
      clearMockStorage();
    });

    it('should load a file sent from a link, name its site, and remove it', async () => {
      setMockSessionStorage({
        pending_import: { status: 'ready', fileName: 'invite.ics', content: mockIcsContent, sourceHost: 'example.com' }
      });
      const parseSpy = mockParse(2, 'invite.ics');

      await renderSignedIn();

      expect(await screen.findByText('Found 2 events in invite.ics from example.com')).toBeInTheDocument();
      const file = parseSpy.mock.calls[0][0];
      expect(file.name).toBe('invite.ics');
      expect(await file.text()).toBe(mockIcsContent);
      expect(getMockSessionStorage()).toEqual({});
    });

    it('should show the error when the link could not be fetched', async () => {
      setMockSessionStorage({
        pending_import: { status: 'error', message: 'Chronicler needs access to example.com to import this link.' }
      });

      await renderSignedIn();

      expect(await screen.findByText('Chronicler needs access to example.com to import this link.')).toBeInTheDocument();
    });

    it('should wait for sign-in before loading the file', async () => {
      const pending = { status: 'ready', fileName: 'invite.ics', content: mockIcsContent, sourceHost: 'example.com' };
      setMockSessionStorage({ pending_import: pending });
      const checkAuthStatusSpy = vi.spyOn(browserApi, 'checkAuthStatus').mockResolvedValue(false);
      vi.spyOn(browserApi, 'getDefaultCalendar').mockResolvedValue(null);
      vi.spyOn(browserApi, 'getAuthToken').mockResolvedValue('test_token');
      mockParse(1, 'invite.ics');

      const user = userEvent.setup();
      render(<App />);
      await flushPromises();

      expect(await screen.findByRole('heading', { name: 'Sign in with Google' })).toBeInTheDocument();
      expect(getMockSessionStorage()).toEqual({ pending_import: pending });

      checkAuthStatusSpy.mockResolvedValue(true);
      await user.click(screen.getByRole('button', { name: /Sign in with Google/i }));

      expect(await screen.findByText('Found 1 event in invite.ics from example.com')).toBeInTheDocument();
    });

    it('should ignore a malformed record', async () => {
      setMockSessionStorage({ pending_import: { status: 'ready', fileName: 'invite.ics' } });
      const parseSpy = mockParse(1);

      await renderSignedIn();

      expect(parseSpy).not.toHaveBeenCalled();
      expect(getMockSessionStorage()).toEqual({});
    });
  });
});
