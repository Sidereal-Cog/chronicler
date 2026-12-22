// Tests for catching .ics downloads in Firefox, which has no
// downloads.onDeterminingFilename, so the background script uses onCreated
// while the download is already running. Kept apart from background.test.ts
// because the script picks its listener when it's imported, and each test file
// gets its own copy of the browser mock.
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import browser from 'webextension-polyfill';
import type { Downloads } from 'webextension-polyfill';
import { clearMockStorage, getMockSessionStorage, setMockStorage } from '../setup';

type CreatedListener = (item: Downloads.DownloadItem) => void;

const CALENDAR = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n';

/** A successful fetch response holding a calendar file. */
const calendarResponse = (): Response => ({
  ok: true,
  status: 200,
  url: '',
  headers: new Headers(),
  text: () => Promise.resolve(CALENDAR)
} as unknown as Response);

/** A running Firefox download of invite.ics, which has a full path as its file name. */
const download = (): Downloads.DownloadItem => ({
  id: 3,
  url: 'https://example.com/invite.ics',
  filename: '/home/user/Downloads/invite.ics',
  mime: 'text/calendar',
  incognito: false
} as Downloads.DownloadItem);

describe('background downloads in Firefox', () => {
  let onCreated: CreatedListener;

  beforeAll(async () => {
    // Firefox has no onDeterminingFilename
    delete (browser.downloads as unknown as Record<string, unknown>).onDeterminingFilename;
    await import('../../src/background');
    onCreated = vi.mocked(browser.downloads.onCreated.addListener).mock.calls[0][0] as CreatedListener;
  });

  beforeEach(() => {
    clearMockStorage();
    vi.clearAllMocks();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    setMockStorage({ intercept_downloads: true });
  });

  it('should fetch the file, cancel the download, and open the main window', async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(calendarResponse());

    onCreated(download());

    await vi.waitFor(() => expect(browser.windows.create).toHaveBeenCalled());
    expect(browser.downloads.cancel).toHaveBeenCalledWith(3);
    expect(browser.downloads.erase).toHaveBeenCalledWith({ id: 3 });
    expect(getMockSessionStorage()).toEqual({
      pending_import: { status: 'ready', fileName: 'invite.ics', content: CALENDAR, sourceHost: 'example.com' }
    });
  });

  it('should keep a download that finished first and open the file anyway', async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(calendarResponse());
    vi.mocked(browser.downloads.cancel).mockRejectedValueOnce(new Error('Download 3 is not in progress'));

    onCreated(download());

    await vi.waitFor(() => expect(browser.windows.create).toHaveBeenCalled());
    expect(browser.downloads.erase).not.toHaveBeenCalled();
  });

  it('should leave the download alone when the fetch fails', async () => {
    vi.mocked(global.fetch).mockRejectedValueOnce(new TypeError('NetworkError when attempting to fetch resource.'));

    onCreated(download());

    await vi.waitFor(() => expect(console.log).toHaveBeenCalledWith(
      'Leaving the calendar download as it is:', expect.any(Error)
    ));
    expect(browser.downloads.cancel).not.toHaveBeenCalled();
    expect(browser.windows.create).not.toHaveBeenCalled();
  });
});
