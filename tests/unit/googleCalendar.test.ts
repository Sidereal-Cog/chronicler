import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  importEventsToCalendar,
  createCalendarEvent,
  listCalendars,
  testCalendarAccess
} from '../../src/utils/googleCalendar';
import type { CalendarEvent } from '../../src/types';

describe('googleCalendar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn();
  });

  describe('createCalendarEvent', () => {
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

      await expect(
        createCalendarEvent(mockEvent, 'test_token', 'primary')
      ).rejects.toThrow('HTTP 500: Internal Server Error');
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
        status: 401,
        statusText: 'Unauthorized',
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
});
