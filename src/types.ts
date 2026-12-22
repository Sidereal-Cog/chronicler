// TypeScript interfaces for the extension

export interface CalendarEvent {
  summary: string;
  description?: string;
  location?: string;
  start: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  };
  end: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  };
  recurrence?: string[];
  attendees?: Array<{
    email: string;
    displayName?: string;
    responseStatus?: string;
  }>;
  organizer?: {
    email: string;
    displayName?: string;
  };
  status?: string;
  transparency?: string;
}

export interface ParsedICS {
  events: CalendarEvent[];
  totalEvents: number;
  fileName: string;
}

export interface ImportResult {
  success: boolean;
  imported: number;
  failed: number;
  cancelled?: boolean;
  errors?: string[];
}

export interface StoredAuth {
  accessToken: string;
  expiresAt: number;
}

export interface ImportStatus {
  status: 'idle' | 'parsing' | 'authenticating' | 'importing' | 'complete' | 'error';
  message: string;
  progress?: number;
  total?: number;
  currentEvent?: string;
  estimatedTimeRemaining?: number;
}

export type AuthState = 'checking' | 'authenticated' | 'unauthenticated' | 'error';

export interface UserProfile {
  email: string;
  name?: string;
  picture?: string;
}

export interface Calendar {
  id: string;
  summary: string;
  primary?: boolean;
}

/**
 * A calendar file from a link (the right-click menu or a caught download),
 * passed from the background script to the main window in
 * browser.storage.session. `error` carries a message to show when the file
 * couldn't be fetched.
 */
export type PendingImport =
  | { status: 'ready'; fileName: string; content: string; sourceHost: string }
  | { status: 'error'; message: string };

export interface BackgroundMessage {
  type: 'IMPORT_EVENTS' | 'GET_AUTH_TOKEN' | 'CLEAR_AUTH' | 'CHECK_AUTH_STATUS' | 'GET_USER_PROFILE' | 'GET_CALENDARS';
  payload?: unknown;
}

export interface BackgroundResponse {
  success: boolean;
  data?: unknown;
  error?: string;
}
