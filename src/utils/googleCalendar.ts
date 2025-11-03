import type { CalendarEvent, ImportResult } from '../types';

const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3';

// Google Calendar API integration

export const importEventsToCalendar = async (
  events: CalendarEvent[],
  accessToken: string,
  calendarId: string = 'primary',
  onProgress?: (current: number, total: number) => void
): Promise<ImportResult> => {
  const result: ImportResult = {
    success: true,
    imported: 0,
    failed: 0,
    errors: []
  };

  for (let i = 0; i < events.length; i++) {
    try {
      await createCalendarEvent(events[i], accessToken, calendarId);
      result.imported++;

      if (onProgress) {
        onProgress(i + 1, events.length);
      }
    } catch (error) {
      result.failed++;
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      result.errors?.push(`Event "${events[i].summary}": ${errorMsg}`);
      console.error(`Failed to import event ${i}:`, error);
    }
  }

  result.success = result.failed === 0;
  return result;
};

export const createCalendarEvent = async (
  event: CalendarEvent,
  accessToken: string,
  calendarId: string = 'primary'
): Promise<void> => {
  const url = `${CALENDAR_API_BASE}/calendars/${encodeURIComponent(calendarId)}/events`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(event)
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);
    throw new Error(
      errorData?.error?.message ||
      `HTTP ${response.status}: ${response.statusText}`
    );
  }
};

export const listCalendars = async (accessToken: string): Promise<Array<{ id: string; summary: string }>> => {
  const url = `${CALENDAR_API_BASE}/users/me/calendarList`;

  const response = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${accessToken}`
    }
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch calendars: ${response.statusText}`);
  }

  const data = await response.json();

  return (data.items || []).map((item: { id: string; summary: string }) => ({
    id: item.id,
    summary: item.summary
  }));
};

export const testCalendarAccess = async (accessToken: string): Promise<boolean> => {
  try {
    await listCalendars(accessToken);
    return true;
  } catch (error) {
    console.error('Calendar access test failed:', error);
    return false;
  }
};
