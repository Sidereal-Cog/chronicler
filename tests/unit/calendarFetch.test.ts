// Tests for fetching .ics files from links: which downloads count as calendar
// files, how the file name is chosen, and what is rejected (non-http links,
// failed requests, files over 10 MB, and responses that aren't calendars).
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  MAX_CALENDAR_FILE_BYTES,
  deriveFileName,
  fetchCalendarFile,
  isCalendarDownload,
  isHttpUrl
} from '../../src/utils/calendarFetch';

const CALENDAR = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n';

/** A fetch response with a text body, status, headers, and final URL. */
const mockResponse = (
  body: string,
  { status = 200, headers = {}, url = '' }: { status?: number; headers?: Record<string, string>; url?: string } = {}
): Response => ({
  ok: status >= 200 && status < 300,
  status,
  url,
  headers: new Headers(headers),
  text: () => Promise.resolve(body)
} as unknown as Response);

describe('calendarFetch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('isHttpUrl', () => {
    it.each([
      ['https://example.com/a.ics', true],
      ['http://example.com/a.ics', true],
      ['blob:https://example.com/1234', false],
      ['data:text/calendar,BEGIN:VCALENDAR', false],
      ['webcal://example.com/a.ics', false],
      ['not a url', false]
    ])('should return %s for %s', (url, expected) => {
      expect(isHttpUrl(url)).toBe(expected);
    });
  });

  describe('isCalendarDownload', () => {
    it.each([
      ['a text/calendar MIME type', { url: 'https://example.com/export', mime: 'text/calendar; charset=utf-8' }],
      ['a .ics URL', { url: 'https://example.com/invite.ics' }],
      ['an uppercase .ICAL URL', { url: 'https://example.com/INVITE.ICAL' }],
      ['a .ics URL with a query string', { url: 'https://example.com/invite.ics?token=abc' }],
      ['a .ics final URL after a redirect', { url: 'https://example.com/r/1', finalUrl: 'https://cdn.example.com/invite.ics' }],
      ['a bare .ics file name', { url: 'https://example.com/export', filename: 'invite.ics' }],
      ['a Windows path', { url: 'https://example.com/export', filename: 'C:\\Users\\me\\Downloads\\invite.ics' }]
    ])('should accept %s', (_, item) => {
      expect(isCalendarDownload(item)).toBe(true);
    });

    it.each([
      ['a PDF', { url: 'https://example.com/file.pdf', mime: 'application/pdf', filename: 'file.pdf' }],
      ['.ics only in the query string', { url: 'https://example.com/get?name=invite.ics' }],
      ['an empty file name', { url: 'https://example.com/export', filename: '' }]
    ])('should reject %s', (_, item) => {
      expect(isCalendarDownload(item)).toBe(false);
    });
  });

  describe('deriveFileName', () => {
    it('should prefer the encoded Content-Disposition name', () => {
      expect(deriveFileName(
        'https://example.com/export',
        `attachment; filename="fallback.ics"; filename*=UTF-8''team%20meeting.ics`
      )).toBe('team meeting.ics');
    });

    it.each([
      ['quoted', 'attachment; filename="invite.ics"'],
      ['bare', 'attachment; filename=invite.ics']
    ])('should use a %s Content-Disposition name', (_, header) => {
      expect(deriveFileName('https://example.com/export', header)).toBe('invite.ics');
    });

    it('should drop a path from the Content-Disposition name', () => {
      expect(deriveFileName('https://example.com/x', 'attachment; filename="../../invite.ics"')).toBe('invite.ics');
    });

    it('should fall back to the decoded last part of the URL path', () => {
      expect(deriveFileName('https://example.com/cal/my%20invite.ics?x=1', null)).toBe('my invite.ics');
    });

    it('should use calendar.ics when there is no name', () => {
      expect(deriveFileName('https://example.com/', null)).toBe('calendar.ics');
    });

    it('should add .ics to a name without a calendar extension', () => {
      expect(deriveFileName('https://example.com/export', null)).toBe('export.ics');
    });

    it('should lowercase an uppercase extension, which handleFile rejects', () => {
      expect(deriveFileName('https://example.com/INVITE.ICS', null)).toBe('INVITE.ics');
    });
  });

  describe('fetchCalendarFile', () => {
    it('should return the file with its name and site', async () => {
      vi.mocked(global.fetch).mockResolvedValueOnce(mockResponse(CALENDAR, {
        url: 'https://cdn.example.com/files/invite.ics'
      }));

      expect(await fetchCalendarFile('https://example.com/r/1')).toEqual({
        fileName: 'invite.ics',
        content: CALENDAR,
        sourceHost: 'example.com'
      });
      expect(global.fetch).toHaveBeenCalledWith('https://example.com/r/1', { credentials: 'include' });
    });

    it('should reject a link that is not http or https without fetching', async () => {
      await expect(fetchCalendarFile('blob:https://example.com/1')).rejects.toThrow(
        'Chronicler can only import links that start with http or https.'
      );
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('should explain a network failure', async () => {
      vi.mocked(global.fetch).mockRejectedValueOnce(new TypeError('Failed to fetch'));

      await expect(fetchCalendarFile('https://example.com/a.ics')).rejects.toThrow(
        "Couldn't download the calendar file from example.com."
      );
    });

    it('should report an error status', async () => {
      vi.mocked(global.fetch).mockResolvedValueOnce(mockResponse('Not found', { status: 404 }));

      await expect(fetchCalendarFile('https://example.com/a.ics')).rejects.toThrow(
        'example.com returned an error (404) for this calendar file.'
      );
    });

    it('should reject a file declared over 10 MB without reading it', async () => {
      const response = mockResponse(CALENDAR, {
        headers: { 'content-length': String(MAX_CALENDAR_FILE_BYTES + 1) }
      });
      const text = vi.spyOn(response, 'text');
      vi.mocked(global.fetch).mockResolvedValueOnce(response);

      await expect(fetchCalendarFile('https://example.com/a.ics')).rejects.toThrow('Maximum file size is 10MB.');
      expect(text).not.toHaveBeenCalled();
    });

    it('should reject a body over 10 MB when the size header is missing', async () => {
      vi.mocked(global.fetch).mockResolvedValueOnce(
        mockResponse(CALENDAR + 'x'.repeat(MAX_CALENDAR_FILE_BYTES))
      );

      await expect(fetchCalendarFile('https://example.com/a.ics')).rejects.toThrow('Maximum file size is 10MB.');
    });

    it('should reject a response that is not a calendar, such as a sign-in page', async () => {
      vi.mocked(global.fetch).mockResolvedValueOnce(mockResponse('<html>Sign in</html>'));

      await expect(fetchCalendarFile('https://example.com/a.ics')).rejects.toThrow(
        "The link didn't return a calendar file. example.com may need you to sign in first."
      );
    });
  });
});
