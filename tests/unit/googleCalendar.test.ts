import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import {
  AuthError,
  importEventsToCalendar,
  createCalendarEvent,
  listCalendars,
  testCalendarAccess,
  detectDuplicates
} from '../../src/utils/googleCalendar';
import type { CalendarEvent } from '../../src/types';

describe('googleCalendar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn();
  });

  describe('createCalendarEvent', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('should create event successfully', async () => {
      const mockEvent: CalendarEvent = {
        summary: 'Test Event',
        start: { dateTime: '2024-01-15T10:00:00Z' },
        end: { dateTime: '2024-01-15T11:00:00Z' }
      };

      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ id: 'event_123', status: 'confirmed' })
      } as Response);

      await createCalendarEvent(mockEvent, 'test_token', 'primary');

      expect(global.fetch).toHaveBeenCalledWith(
        'https://www.googleapis.com/calendar/v3/calendars/primary/events',
        {
          method: 'POST',
          headers: {
            'Authorization': 'Bearer test_token',
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(mockEvent)
        }
      );
    });

    it('should create event in custom calendar', async () => {
      const mockEvent: CalendarEvent = {
        summary: 'Test Event',
        start: { dateTime: '2024-01-15T10:00:00Z' },
        end: { dateTime: '2024-01-15T11:00:00Z' }
      };

      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ id: 'event_123' })
      } as Response);

      await createCalendarEvent(mockEvent, 'test_token', 'custom@example.com');

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('calendars/custom%40example.com/events'),
        expect.any(Object)
      );
    });

    it('should throw error when API returns error response', async () => {
      const mockEvent: CalendarEvent = {
        summary: 'Test Event',
        start: { dateTime: '2024-01-15T10:00:00Z' },
        end: { dateTime: '2024-01-15T11:00:00Z' }
      };

      vi.mocked(global.fetch).mockResolvedValue({
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        json: () => Promise.resolve({
          error: { message: 'Invalid event data' }
        })
      } as Response);

      await expect(
        createCalendarEvent(mockEvent, 'test_token', 'primary')
      ).rejects.toThrow('Invalid event data');
    });

    it('should throw error with status text when no error message in response', async () => {
      // A 500 is retried with backoff, so skip the waits instead of sleeping 7s
      vi.useFakeTimers();
      const mockEvent: CalendarEvent = {
        summary: 'Test Event',
        start: { dateTime: '2024-01-15T10:00:00Z' },
        end: { dateTime: '2024-01-15T11:00:00Z' }
      };

      vi.mocked(global.fetch).mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        json: () => Promise.reject(new Error('Parse error'))
      } as Response);

      // Attach the assertion before advancing, so the rejection is never unhandled
      const assertion = expect(
        createCalendarEvent(mockEvent, 'test_token', 'primary')
      ).rejects.toThrow('HTTP 500: Internal Server Error');

      // Three retries: 1s + 2s + 4s
      await vi.advanceTimersByTimeAsync(7000);
      await assertion;
    });
  });

  describe('createCalendarEvent with retry logic', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('should retry on 429 rate limit error and succeed', async () => {
      vi.useFakeTimers();
      const mockEvent: CalendarEvent = {
        summary: 'Test Event',
        start: { dateTime: '2024-01-15T10:00:00Z' },
        end: { dateTime: '2024-01-15T11:00:00Z' }
      };

      // First call fails with 429, second succeeds
      vi.mocked(global.fetch)
        .mockResolvedValueOnce({
          ok: false,
          status: 429,
          statusText: 'Too Many Requests',
          json: () => Promise.resolve({ error: { message: 'HTTP 429: Rate limit exceeded' } })
        } as Response)
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'event_123' })
        } as Response);

      const promise = createCalendarEvent(mockEvent, 'test_token');

      // Fast-forward through the retry delay (1 second)
      await vi.advanceTimersByTimeAsync(1000);

      await promise;

      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('should retry on 500 server error with exponential backoff', async () => {
      vi.useFakeTimers();
      const mockEvent: CalendarEvent = {
        summary: 'Test Event',
        start: { dateTime: '2024-01-15T10:00:00Z' },
        end: { dateTime: '2024-01-15T11:00:00Z' }
      };

      // Fail twice, succeed on third
      vi.mocked(global.fetch)
        .mockResolvedValueOnce({
          ok: false,
          status: 500,
          statusText: 'Internal Server Error',
          json: () => Promise.resolve({ error: { message: 'HTTP 500: Server error' } })
        } as Response)
        .mockResolvedValueOnce({
          ok: false,
          status: 500,
          statusText: 'Internal Server Error',
          json: () => Promise.resolve({ error: { message: 'HTTP 500: Server error' } })
        } as Response)
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'event_123' })
        } as Response);

      const promise = createCalendarEvent(mockEvent, 'test_token');

      // First retry after 1 second
      await vi.advanceTimersByTimeAsync(1000);
      // Second retry after 2 seconds (exponential backoff)
      await vi.advanceTimersByTimeAsync(2000);

      await promise;

      expect(global.fetch).toHaveBeenCalledTimes(3);
    });

    it('should retry on 502 bad gateway error', async () => {
      vi.useFakeTimers();
      const mockEvent: CalendarEvent = {
        summary: 'Test Event',
        start: { dateTime: '2024-01-15T10:00:00Z' },
        end: { dateTime: '2024-01-15T11:00:00Z' }
      };

      vi.mocked(global.fetch)
        .mockResolvedValueOnce({
          ok: false,
          status: 502,
          statusText: 'Bad Gateway',
          json: () => Promise.resolve({ error: { message: 'HTTP 502: Bad gateway' } })
        } as Response)
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'event_123' })
        } as Response);

      const promise = createCalendarEvent(mockEvent, 'test_token');
      await vi.advanceTimersByTimeAsync(1000);
      await promise;

      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('should retry on 503 service unavailable error', async () => {
      vi.useFakeTimers();
      const mockEvent: CalendarEvent = {
        summary: 'Test Event',
        start: { dateTime: '2024-01-15T10:00:00Z' },
        end: { dateTime: '2024-01-15T11:00:00Z' }
      };

      vi.mocked(global.fetch)
        .mockResolvedValueOnce({
          ok: false,
          status: 503,
          statusText: 'Service Unavailable',
          json: () => Promise.resolve({ error: { message: 'HTTP 503: Service unavailable' } })
        } as Response)
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'event_123' })
        } as Response);

      const promise = createCalendarEvent(mockEvent, 'test_token');
      await vi.advanceTimersByTimeAsync(1000);
      await promise;

      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('should retry on network error (Failed to fetch)', async () => {
      vi.useFakeTimers();
      const mockEvent: CalendarEvent = {
        summary: 'Test Event',
        start: { dateTime: '2024-01-15T10:00:00Z' },
        end: { dateTime: '2024-01-15T11:00:00Z' }
      };

      vi.mocked(global.fetch)
        .mockRejectedValueOnce(new Error('Failed to fetch'))
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'event_123' })
        } as Response);

      const promise = createCalendarEvent(mockEvent, 'test_token');
      await vi.advanceTimersByTimeAsync(1000);
      await promise;

      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('should retry on NetworkError', async () => {
      vi.useFakeTimers();
      const mockEvent: CalendarEvent = {
        summary: 'Test Event',
        start: { dateTime: '2024-01-15T10:00:00Z' },
        end: { dateTime: '2024-01-15T11:00:00Z' }
      };

      vi.mocked(global.fetch)
        .mockRejectedValueOnce(new Error('NetworkError when attempting to fetch'))
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'event_123' })
        } as Response);

      const promise = createCalendarEvent(mockEvent, 'test_token');
      await vi.advanceTimersByTimeAsync(1000);
      await promise;

      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('should NOT retry on 400 bad request error', async () => {
      const mockEvent: CalendarEvent = {
        summary: 'Test Event',
        start: { dateTime: '2024-01-15T10:00:00Z' },
        end: { dateTime: '2024-01-15T11:00:00Z' }
      };

      vi.mocked(global.fetch).mockResolvedValue({
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        json: () => Promise.resolve({ error: { message: 'Invalid request' } })
      } as Response);

      await expect(
        createCalendarEvent(mockEvent, 'test_token')
      ).rejects.toThrow('Invalid request');

      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it('should NOT retry on 401 unauthorized error', async () => {
      const mockEvent: CalendarEvent = {
        summary: 'Test Event',
        start: { dateTime: '2024-01-15T10:00:00Z' },
        end: { dateTime: '2024-01-15T11:00:00Z' }
      };

      vi.mocked(global.fetch).mockResolvedValue({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        json: () => Promise.resolve({ error: { message: 'Unauthorized' } })
      } as Response);

      await expect(
        createCalendarEvent(mockEvent, 'test_token')
      ).rejects.toThrow('Unauthorized');

      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it('should NOT retry on 403 forbidden error', async () => {
      const mockEvent: CalendarEvent = {
        summary: 'Test Event',
        start: { dateTime: '2024-01-15T10:00:00Z' },
        end: { dateTime: '2024-01-15T11:00:00Z' }
      };

      vi.mocked(global.fetch).mockResolvedValue({
        ok: false,
        status: 403,
        statusText: 'Forbidden',
        json: () => Promise.resolve({ error: { message: 'Access denied' } })
      } as Response);

      await expect(
        createCalendarEvent(mockEvent, 'test_token')
      ).rejects.toThrow('Access denied');

      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it('should NOT retry on 404 not found error', async () => {
      const mockEvent: CalendarEvent = {
        summary: 'Test Event',
        start: { dateTime: '2024-01-15T10:00:00Z' },
        end: { dateTime: '2024-01-15T11:00:00Z' }
      };

      vi.mocked(global.fetch).mockResolvedValue({
        ok: false,
        status: 404,
        statusText: 'Not Found',
        json: () => Promise.resolve({ error: { message: 'Calendar not found' } })
      } as Response);

      await expect(
        createCalendarEvent(mockEvent, 'test_token')
      ).rejects.toThrow('Calendar not found');

      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it('should exhaust all retries and throw final error', async () => {
      vi.useFakeTimers();
      const mockEvent: CalendarEvent = {
        summary: 'Test Event',
        start: { dateTime: '2024-01-15T10:00:00Z' },
        end: { dateTime: '2024-01-15T11:00:00Z' }
      };

      // All attempts fail with retryable error
      vi.mocked(global.fetch).mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        json: () => Promise.resolve({ error: { message: 'HTTP 500: Persistent server error' } })
      } as Response);

      const promise = createCalendarEvent(mockEvent, 'test_token');

      // Capture the rejection expectation first
      const rejectionPromise = expect(promise).rejects.toThrow('HTTP 500: Persistent server error');

      // Run all pending timers to completion
      await vi.runAllTimersAsync();

      // Wait for the rejection to be validated
      await rejectionPromise;

      // Should try 4 times total (initial + 3 retries)
      expect(global.fetch).toHaveBeenCalledTimes(4);
    });

    it('should succeed on first attempt without retrying', async () => {
      const mockEvent: CalendarEvent = {
        summary: 'Test Event',
        start: { dateTime: '2024-01-15T10:00:00Z' },
        end: { dateTime: '2024-01-15T11:00:00Z' }
      };

      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ id: 'event_123' })
      } as Response);

      await createCalendarEvent(mockEvent, 'test_token');

      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it('should verify exponential backoff timing progression', async () => {
      vi.useFakeTimers();
      const mockEvent: CalendarEvent = {
        summary: 'Test Event',
        start: { dateTime: '2024-01-15T10:00:00Z' },
        end: { dateTime: '2024-01-15T11:00:00Z' }
      };

      let attempt = 0;
      const attemptTimes: number[] = [];

      vi.mocked(global.fetch).mockImplementation(async () => {
        attemptTimes.push(Date.now());
        attempt++;

        if (attempt <= 3) {
          return {
            ok: false,
            status: 429,
            statusText: 'Too Many Requests',
            json: () => Promise.resolve({ error: { message: 'HTTP 429: Rate limit' } })
          } as Response;
        }

        return {
          ok: true,
          json: () => Promise.resolve({ id: 'event_123' })
        } as Response;
      });

      const promise = createCalendarEvent(mockEvent, 'test_token');

      // Advance through delays and verify timing
      await vi.advanceTimersByTimeAsync(1000); // 1st retry after 1s
      await vi.advanceTimersByTimeAsync(2000); // 2nd retry after 2s
      await vi.advanceTimersByTimeAsync(4000); // 3rd retry after 4s

      await promise;

      expect(global.fetch).toHaveBeenCalledTimes(4);

      // Verify exponential backoff delays (1s, 2s, 4s)
      expect(attemptTimes[1] - attemptTimes[0]).toBe(1000);
      expect(attemptTimes[2] - attemptTimes[1]).toBe(2000);
      expect(attemptTimes[3] - attemptTimes[2]).toBe(4000);
    });
  });

  describe('listCalendars', () => {
    it('should list calendars successfully', async () => {
      const mockApiResponse = [
        { id: 'primary', summary: 'Primary Calendar', primary: true },
        { id: 'test@example.com', summary: 'Test Calendar', primary: false }
      ];

      const expectedResult = [
        { id: 'primary', summary: 'Primary Calendar' },
        { id: 'test@example.com', summary: 'Test Calendar' }
      ];

      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ items: mockApiResponse })
      } as Response);

      const calendars = await listCalendars('test_token');

      expect(calendars).toEqual(expectedResult);
      expect(global.fetch).toHaveBeenCalledWith(
        'https://www.googleapis.com/calendar/v3/users/me/calendarList',
        {
          headers: {
            'Authorization': 'Bearer test_token'
          }
        }
      );
    });

    it('should return empty array when no calendars', async () => {
      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({})
      } as Response);

      const calendars = await listCalendars('test_token');

      expect(calendars).toEqual([]);
    });

    it('should throw error when API request fails', async () => {
      vi.mocked(global.fetch).mockResolvedValue({
        ok: false,
        statusText: 'Unauthorized'
      } as Response);

      await expect(listCalendars('test_token')).rejects.toThrow(
        'Failed to fetch calendars: Unauthorized'
      );
    });
  });

  describe('importEventsToCalendar', () => {
    it('should import all events successfully', async () => {
      const mockEvents: CalendarEvent[] = [
        {
          summary: 'Event 1',
          start: { dateTime: '2024-01-15T10:00:00Z' },
          end: { dateTime: '2024-01-15T11:00:00Z' }
        },
        {
          summary: 'Event 2',
          start: { dateTime: '2024-01-16T10:00:00Z' },
          end: { dateTime: '2024-01-16T11:00:00Z' }
        },
        {
          summary: 'Event 3',
          start: { dateTime: '2024-01-17T10:00:00Z' },
          end: { dateTime: '2024-01-17T11:00:00Z' }
        }
      ];

      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ id: 'event_123' })
      } as Response);

      const result = await importEventsToCalendar(mockEvents, 'test_token');

      expect(result.success).toBe(true);
      expect(result.imported).toBe(3);
      expect(result.failed).toBe(0);
      expect(result.errors).toHaveLength(0);
      expect(global.fetch).toHaveBeenCalledTimes(3);
    });

    it('should track progress with callback', async () => {
      const mockEvents: CalendarEvent[] = [
        {
          summary: 'Event 1',
          start: { dateTime: '2024-01-15T10:00:00Z' },
          end: { dateTime: '2024-01-15T11:00:00Z' }
        },
        {
          summary: 'Event 2',
          start: { dateTime: '2024-01-16T10:00:00Z' },
          end: { dateTime: '2024-01-16T11:00:00Z' }
        }
      ];

      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ id: 'event_123' })
      } as Response);

      const progressCallback = vi.fn();
      await importEventsToCalendar(
        mockEvents,
        'test_token',
        'primary',
        progressCallback
      );

      expect(progressCallback).toHaveBeenCalledTimes(2);
      expect(progressCallback).toHaveBeenNthCalledWith(1, 1, 2);
      expect(progressCallback).toHaveBeenNthCalledWith(2, 2, 2);
    });

    it('should use custom calendar ID', async () => {
      const mockEvents: CalendarEvent[] = [{
        summary: 'Event 1',
        start: { dateTime: '2024-01-15T10:00:00Z' },
        end: { dateTime: '2024-01-15T11:00:00Z' }
      }];

      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ id: 'event_123' })
      } as Response);

      await importEventsToCalendar(mockEvents, 'test_token', 'custom@example.com');

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('calendars/custom%40example.com/events'),
        expect.any(Object)
      );
    });

    it('should handle partial failures', async () => {
      const mockEvents: CalendarEvent[] = [
        {
          summary: 'Event 1',
          start: { dateTime: '2024-01-15T10:00:00Z' },
          end: { dateTime: '2024-01-15T11:00:00Z' }
        },
        {
          summary: 'Event 2',
          start: { dateTime: '2024-01-16T10:00:00Z' },
          end: { dateTime: '2024-01-16T11:00:00Z' }
        },
        {
          summary: 'Event 3',
          start: { dateTime: '2024-01-17T10:00:00Z' },
          end: { dateTime: '2024-01-17T11:00:00Z' }
        }
      ];

      // First and third succeed, second fails
      vi.mocked(global.fetch)
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'event_1' })
        } as Response)
        .mockResolvedValueOnce({
          ok: false,
          status: 400,
          statusText: 'Bad Request',
          json: () => Promise.resolve({ error: { message: 'Invalid event' } })
        } as Response)
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'event_3' })
        } as Response);

      const result = await importEventsToCalendar(mockEvents, 'test_token');

      expect(result.success).toBe(false);
      expect(result.imported).toBe(2);
      expect(result.failed).toBe(1);
      expect(result.errors).toHaveLength(1);
      expect(result.errors?.[0]).toContain('Event 2');
      expect(result.errors?.[0]).toContain('Invalid event');
    });

    it('should handle all events failing', async () => {
      const mockEvents: CalendarEvent[] = [
        {
          summary: 'Event 1',
          start: { dateTime: '2024-01-15T10:00:00Z' },
          end: { dateTime: '2024-01-15T11:00:00Z' }
        },
        {
          summary: 'Event 2',
          start: { dateTime: '2024-01-16T10:00:00Z' },
          end: { dateTime: '2024-01-16T11:00:00Z' }
        }
      ];

      vi.mocked(global.fetch).mockResolvedValue({
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        json: () => Promise.reject(new Error('Parse error'))
      } as Response);

      const result = await importEventsToCalendar(mockEvents, 'test_token');

      expect(result.success).toBe(false);
      expect(result.imported).toBe(0);
      expect(result.failed).toBe(2);
      expect(result.errors).toHaveLength(2);
    });

    it('should handle empty events array', async () => {
      const result = await importEventsToCalendar([], 'test_token');

      expect(result.success).toBe(true);
      expect(result.imported).toBe(0);
      expect(result.failed).toBe(0);
      expect(result.errors).toHaveLength(0);
      expect(global.fetch).not.toHaveBeenCalled();
    });
  });

  describe('importEventsToCalendar cancellation and expired tokens', () => {
    const events: CalendarEvent[] = ['One', 'Two', 'Three'].map(summary => ({
      summary,
      start: { dateTime: '2024-01-15T10:00:00Z' },
      end: { dateTime: '2024-01-15T11:00:00Z' }
    }));
    const okResponse = { ok: true, json: () => Promise.resolve({ id: 'id' }) } as Response;
    const unauthorizedResponse = {
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      json: () => Promise.resolve({ error: { message: 'Invalid Credentials' } })
    } as Response;

    const posted = () => vi.mocked(global.fetch).mock.calls.map(([, init]) => [
      JSON.parse(init?.body as string).summary,
      (init?.headers as Record<string, string>).Authorization
    ]);

    beforeEach(() => {
      vi.mocked(global.fetch).mockReset();
      vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    it('should stop before the next event when aborted', async () => {
      vi.mocked(global.fetch).mockResolvedValue(okResponse);
      const controller = new AbortController();

      const result = await importEventsToCalendar(events, 'old', 'primary', (current) => {
        if (current === 2) controller.abort();
      }, { signal: controller.signal });

      expect(result).toEqual({ success: true, imported: 2, failed: 0, cancelled: true, errors: [] });
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('should retry only the rejected event with the new token', async () => {
      vi.mocked(global.fetch)
        .mockResolvedValueOnce(okResponse)
        .mockResolvedValueOnce(unauthorizedResponse)
        .mockResolvedValue(okResponse);
      const refreshToken = vi.fn().mockResolvedValue('new');

      const result = await importEventsToCalendar(events, 'old', 'primary', undefined, { refreshToken });

      expect(result).toEqual({ success: true, imported: 3, failed: 0, errors: [] });
      expect(refreshToken).toHaveBeenCalledTimes(1);
      expect(posted()).toEqual([
        ['One', 'Bearer old'],
        ['Two', 'Bearer old'],
        ['Two', 'Bearer new'],
        ['Three', 'Bearer new']
      ]);
    });

    it('should not retry if cancelled while signing in', async () => {
      vi.mocked(global.fetch).mockResolvedValue(unauthorizedResponse);
      const controller = new AbortController();
      const refreshToken = vi.fn(async () => {
        controller.abort();
        return 'new';
      });

      const result = await importEventsToCalendar(events, 'old', 'primary', undefined, {
        signal: controller.signal,
        refreshToken
      });

      expect(result).toMatchObject({ imported: 0, failed: 0, cancelled: true });
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it('should throw AuthError on a second 401', async () => {
      vi.mocked(global.fetch).mockResolvedValue(unauthorizedResponse);
      const refreshToken = vi.fn().mockResolvedValue('new');

      await expect(
        importEventsToCalendar(events, 'old', 'primary', undefined, { refreshToken })
      ).rejects.toBeInstanceOf(AuthError);
      expect(refreshToken).toHaveBeenCalledTimes(1);
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('should throw AuthError when the refresh fails', async () => {
      vi.mocked(global.fetch).mockResolvedValue(unauthorizedResponse);
      const refreshToken = vi.fn().mockRejectedValue(new Error('User closed the window'));

      await expect(
        importEventsToCalendar(events, 'old', 'primary', undefined, { refreshToken })
      ).rejects.toBeInstanceOf(AuthError);
    });

    it('should throw AuthError on a 401 without refreshToken', async () => {
      vi.mocked(global.fetch).mockResolvedValue(unauthorizedResponse);

      await expect(importEventsToCalendar(events, 'old')).rejects.toBeInstanceOf(AuthError);
    });

    it('should not count an event as failed when onProgress throws', async () => {
      vi.mocked(global.fetch).mockResolvedValue(okResponse);

      await expect(importEventsToCalendar(events, 'old', 'primary', () => {
        throw new Error('Progress error');
      })).rejects.toThrow('Progress error');
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it('should report progress for failed events', async () => {
      vi.mocked(global.fetch).mockResolvedValue({
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        json: () => Promise.resolve(null)
      } as Response);
      const onProgress = vi.fn();

      const result = await importEventsToCalendar(events, 'old', 'primary', onProgress);

      expect(result.failed).toBe(3);
      expect(onProgress).toHaveBeenLastCalledWith(3, 3);
    });
  });

  describe('testCalendarAccess', () => {
    it('should return true when calendar access succeeds', async () => {
      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ items: [] })
      } as Response);

      const hasAccess = await testCalendarAccess('test_token');

      expect(hasAccess).toBe(true);
    });

    it('should return false when calendar access fails', async () => {
      vi.mocked(global.fetch).mockResolvedValue({
        ok: false,
        statusText: 'Forbidden'
      } as Response);

      const hasAccess = await testCalendarAccess('test_token');

      expect(hasAccess).toBe(false);
    });

    it('should return false when network error occurs', async () => {
      vi.mocked(global.fetch).mockRejectedValue(new Error('Network error'));

      const hasAccess = await testCalendarAccess('test_token');

      expect(hasAccess).toBe(false);
    });
  });

  describe('detectDuplicates and eventsAreEqual', () => {
    const createEvent = (summary: string, start: string, end: string): CalendarEvent => ({
      summary,
      start: { dateTime: start },
      end: { dateTime: end }
    });

    it('should detect no duplicates when calendar is empty', async () => {
      const eventsToImport = [
        createEvent('Meeting', '2024-01-15T10:00:00Z', '2024-01-15T11:00:00Z')
      ];

      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ items: [] })
      } as Response);

      const result = await detectDuplicates(eventsToImport, 'test_token');

      expect(result.duplicates).toEqual([]);
      expect(result.total).toBe(0);
    });

    it('should detect exact duplicate (same summary, start, end)', async () => {
      const eventToImport = createEvent('Team Meeting', '2024-01-15T10:00:00Z', '2024-01-15T11:00:00Z');
      const existingEvent = createEvent('Team Meeting', '2024-01-15T10:00:00Z', '2024-01-15T11:00:00Z');

      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ items: [existingEvent] })
      } as Response);

      const result = await detectDuplicates([eventToImport], 'test_token');

      expect(result.duplicates).toEqual([0]);
      expect(result.total).toBe(1);
    });

    it('should detect duplicate with case-insensitive summary matching', async () => {
      const eventToImport = createEvent('team meeting', '2024-01-15T10:00:00Z', '2024-01-15T11:00:00Z');
      const existingEvent = createEvent('TEAM MEETING', '2024-01-15T10:00:00Z', '2024-01-15T11:00:00Z');

      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ items: [existingEvent] })
      } as Response);

      const result = await detectDuplicates([eventToImport], 'test_token');

      expect(result.duplicates).toEqual([0]);
      expect(result.total).toBe(1);
    });

    it('should NOT detect duplicate when summary differs', async () => {
      const eventToImport = createEvent('Team Meeting', '2024-01-15T10:00:00Z', '2024-01-15T11:00:00Z');
      const existingEvent = createEvent('Staff Meeting', '2024-01-15T10:00:00Z', '2024-01-15T11:00:00Z');

      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ items: [existingEvent] })
      } as Response);

      const result = await detectDuplicates([eventToImport], 'test_token');

      expect(result.duplicates).toEqual([]);
      expect(result.total).toBe(0);
    });

    it('should NOT detect duplicate when start time differs', async () => {
      const eventToImport = createEvent('Team Meeting', '2024-01-15T10:00:00Z', '2024-01-15T11:00:00Z');
      const existingEvent = createEvent('Team Meeting', '2024-01-15T14:00:00Z', '2024-01-15T15:00:00Z');

      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ items: [existingEvent] })
      } as Response);

      const result = await detectDuplicates([eventToImport], 'test_token');

      expect(result.duplicates).toEqual([]);
      expect(result.total).toBe(0);
    });

    it('should NOT detect duplicate when end time differs', async () => {
      const eventToImport = createEvent('Team Meeting', '2024-01-15T10:00:00Z', '2024-01-15T11:00:00Z');
      const existingEvent = createEvent('Team Meeting', '2024-01-15T10:00:00Z', '2024-01-15T12:00:00Z');

      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ items: [existingEvent] })
      } as Response);

      const result = await detectDuplicates([eventToImport], 'test_token');

      expect(result.duplicates).toEqual([]);
      expect(result.total).toBe(0);
    });

    it('should detect duplicates for all-day events (using date field)', async () => {
      const eventToImport: CalendarEvent = {
        summary: 'Birthday',
        start: { date: '2024-01-15' },
        end: { date: '2024-01-16' }
      };
      const existingEvent: CalendarEvent = {
        summary: 'Birthday',
        start: { date: '2024-01-15' },
        end: { date: '2024-01-16' }
      };

      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ items: [existingEvent] })
      } as Response);

      const result = await detectDuplicates([eventToImport], 'test_token');

      expect(result.duplicates).toEqual([0]);
      expect(result.total).toBe(1);
    });

    it('should detect multiple duplicates in batch import', async () => {
      const eventsToImport = [
        createEvent('Meeting 1', '2024-01-15T10:00:00Z', '2024-01-15T11:00:00Z'),
        createEvent('Meeting 2', '2024-01-16T10:00:00Z', '2024-01-16T11:00:00Z'),
        createEvent('Meeting 3', '2024-01-17T10:00:00Z', '2024-01-17T11:00:00Z')
      ];

      const existingEvents = [
        createEvent('Meeting 1', '2024-01-15T10:00:00Z', '2024-01-15T11:00:00Z'),
        createEvent('Meeting 3', '2024-01-17T10:00:00Z', '2024-01-17T11:00:00Z')
      ];

      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ items: existingEvents })
      } as Response);

      const result = await detectDuplicates(eventsToImport, 'test_token');

      expect(result.duplicates).toEqual([0, 2]);
      expect(result.total).toBe(2);
    });

    it('should handle empty events to import array', async () => {
      const result = await detectDuplicates([], 'test_token');

      expect(result.duplicates).toEqual([]);
      expect(result.total).toBe(0);
    });

    it('should use correct date range for API query', async () => {
      const eventsToImport = [
        createEvent('Early Event', '2024-01-10T10:00:00Z', '2024-01-10T11:00:00Z'),
        createEvent('Middle Event', '2024-01-15T10:00:00Z', '2024-01-15T11:00:00Z'),
        createEvent('Late Event', '2024-01-20T10:00:00Z', '2024-01-20T11:00:00Z')
      ];

      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ items: [] })
      } as Response);

      await detectDuplicates(eventsToImport, 'test_token');

      const fetchCall = vi.mocked(global.fetch).mock.calls[0][0] as string;
      expect(fetchCall).toContain('timeMin=');
      expect(fetchCall).toContain('timeMax=');
      expect(fetchCall).toContain('2024-01-10');
      expect(fetchCall).toContain('2024-01-20');
    });

    it('should use custom calendar ID when provided', async () => {
      const eventsToImport = [
        createEvent('Meeting', '2024-01-15T10:00:00Z', '2024-01-15T11:00:00Z')
      ];

      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ items: [] })
      } as Response);

      await detectDuplicates(eventsToImport, 'test_token', 'custom@example.com');

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('calendars/custom%40example.com/events'),
        expect.any(Object)
      );
    });

    it('should throw error when listCalendarEvents fails', async () => {
      const eventsToImport = [
        createEvent('Meeting', '2024-01-15T10:00:00Z', '2024-01-15T11:00:00Z')
      ];

      vi.mocked(global.fetch).mockResolvedValue({
        ok: false,
        statusText: 'Unauthorized'
      } as Response);

      await expect(
        detectDuplicates(eventsToImport, 'test_token')
      ).rejects.toThrow('Failed to fetch events: Unauthorized');
    });
  });
});
