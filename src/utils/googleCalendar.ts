import type { CalendarEvent, ImportResult } from '../types';

const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3';
const MAX_RETRIES = 3;
const INITIAL_RETRY_DELAY = 1000; // 1 second

// Google Calendar API integration

// Thrown when Google rejects the access token
export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthError';
  }
}

interface ImportOptions {
  // Stops the import before the next event
  signal?: AbortSignal;
  // Returns a new access token. Called at most once per import.
  refreshToken?: () => Promise<string>;
}

// Retry wrapper with exponential backoff
async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  retries: number = MAX_RETRIES,
  delay: number = INITIAL_RETRY_DELAY
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    // Check if error is retryable (network error or rate limit)
    const isRetryable = error instanceof Error && (
      error.message.includes('429') || // Rate limit
      error.message.includes('500') || // Server error
      error.message.includes('502') || // Bad gateway
      error.message.includes('503') || // Service unavailable
      error.message.includes('Failed to fetch') || // Network error
      error.message.includes('NetworkError')
    );

    if (!isRetryable || retries <= 0) {
      throw error;
    }

    // Wait with exponential backoff
    await new Promise(resolve => setTimeout(resolve, delay));

    // Retry with double the delay
    return retryWithBackoff(fn, retries - 1, delay * 2);
  }
}

export const importEventsToCalendar = async (
  events: CalendarEvent[],
  accessToken: string,
  calendarId: string = 'primary',
  onProgress?: (current: number, total: number) => void,
  { signal, refreshToken }: ImportOptions = {}
): Promise<ImportResult> => {
  let token = accessToken;
  let hasRefreshed = false;
  const result: ImportResult = {
    success: true,
    imported: 0,
    failed: 0,
    errors: []
  };

  for (let i = 0; i < events.length; i++) {
    if (signal?.aborted) {
      result.cancelled = true;
      break;
    }

    try {
      await createCalendarEvent(events[i], token, calendarId);
      result.imported++;
    } catch (error) {
      if (error instanceof AuthError) {
        if (!refreshToken || hasRefreshed) {
          throw error;
        }

        hasRefreshed = true;
        try {
          token = await refreshToken();
        } catch (refreshError) {
          console.error('Re-authentication failed:', refreshError);
          throw error;
        }

        // Retry only this event, so events already imported aren't created again
        i--;
        continue;
      }

      result.failed++;
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      result.errors?.push(`Event "${events[i].summary}": ${errorMsg}`);
      console.error(`Failed to import event ${i}:`, error);
    }

    onProgress?.(i + 1, events.length);
  }

  result.success = result.failed === 0;
  return result;
};

export const createCalendarEvent = async (
  event: CalendarEvent,
  accessToken: string,
  calendarId: string = 'primary'
): Promise<void> => {
  return retryWithBackoff(async () => {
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
      const message = errorData?.error?.message ||
        `HTTP ${response.status}: ${response.statusText}`;
      throw response.status === 401 ? new AuthError(message) : new Error(message);
    }
  });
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

export const listCalendarEvents = async (
  accessToken: string,
  calendarId: string = 'primary',
  timeMin?: string,
  timeMax?: string
): Promise<CalendarEvent[]> => {
  const params = new URLSearchParams();
  if (timeMin) params.set('timeMin', timeMin);
  if (timeMax) params.set('timeMax', timeMax);
  params.set('singleEvents', 'true');
  params.set('maxResults', '2500');

  const url = `${CALENDAR_API_BASE}/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`;

  const response = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${accessToken}`
    }
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch events: ${response.statusText}`);
  }

  const data = await response.json();
  return data.items || [];
};

const eventsAreEqual = (event1: CalendarEvent, event2: CalendarEvent): boolean => {
  // Compare summary (case-insensitive)
  if (event1.summary.toLowerCase() !== event2.summary.toLowerCase()) {
    return false;
  }

  // Compare start time
  const start1 = event1.start.dateTime || event1.start.date;
  const start2 = event2.start.dateTime || event2.start.date;
  if (start1 !== start2) {
    return false;
  }

  // Compare end time
  const end1 = event1.end.dateTime || event1.end.date;
  const end2 = event2.end.dateTime || event2.end.date;
  if (end1 !== end2) {
    return false;
  }

  return true;
};

export const detectDuplicates = async (
  eventsToImport: CalendarEvent[],
  accessToken: string,
  calendarId: string = 'primary'
): Promise<{ duplicates: number[]; total: number }> => {
  // Early return for empty array
  if (eventsToImport.length === 0) {
    return { duplicates: [], total: 0 };
  }

  // Find date range of events to import
  const dates = eventsToImport.map(e => {
    const start = e.start.dateTime || e.start.date;
    return start ? new Date(start).getTime() : Date.now();
  });

  const timeMin = new Date(Math.min(...dates)).toISOString();
  const timeMax = new Date(Math.max(...dates)).toISOString();

  // Fetch existing events in that range
  const existingEvents = await listCalendarEvents(accessToken, calendarId, timeMin, timeMax);

  // Check which events are duplicates
  const duplicateIndices: number[] = [];

  eventsToImport.forEach((eventToImport, index) => {
    const isDuplicate = existingEvents.some(existingEvent =>
      eventsAreEqual(eventToImport, existingEvent)
    );
    if (isDuplicate) {
      duplicateIndices.push(index);
    }
  });

  return {
    duplicates: duplicateIndices,
    total: duplicateIndices.length
  };
};
