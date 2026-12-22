// Fetches .ics files from links and recognizes calendar downloads. Used by the
// background script for the "Import with Chronicler" menu item and for
// catching .ics downloads. An extension can't read a downloaded file from disk,
// so both fetch the file's URL again instead.

/** Largest file accepted, in bytes. Matches the limit in handleFile in App.tsx. */
export const MAX_CALENDAR_FILE_BYTES = 10 * 1024 * 1024;

/** File name used when neither the response nor the URL gives one. */
const DEFAULT_FILE_NAME = 'calendar.ics';

// A name ending in .ics or .ical, any case
const CALENDAR_EXTENSION = /\.(ics|ical)$/i;

// RFC 6266 forms of the Content-Disposition file name. filename* holds a
// percent-encoded name after a charset and optional language, as in
// filename*=UTF-8''my%20invite.ics. filename is quoted or bare.
const ENCODED_FILENAME = /filename\*\s*=\s*[\w-]*'[^']*'([^;]+)/i;
const PLAIN_FILENAME = /filename\s*=\s*(?:"([^"]*)"|([^;]+))/i;

/** A calendar file fetched from a link. */
export interface FetchedCalendar {
  fileName: string;
  content: string;
  /** Host name of the link, shown in the status message. */
  sourceHost: string;
}

/** The download fields used to recognize a calendar file. */
export interface DownloadDetails {
  url: string;
  /** Chrome only: the URL after redirects. */
  finalUrl?: string;
  mime?: string;
  /** Chrome gives a bare name, Firefox a full path. Either may be empty. */
  filename?: string;
}

/** Returns true for http: and https: URLs, the only ones Chronicler can fetch. */
export const isHttpUrl = (url: string): boolean => {
  try {
    const { protocol } = new URL(url);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
};

/** Returns the last part of a file path, which may use / or \ separators. */
const baseName = (path: string): string => path.split(/[/\\]/).pop() ?? '';

/** Returns the decoded last segment of a URL's path, or '' for an invalid URL. */
const urlFileName = (url: string): string => {
  try {
    const segment = baseName(new URL(url).pathname);
    try {
      return decodeURIComponent(segment);
    } catch {
      // A malformed escape such as %E0 is kept as it is
      return segment;
    }
  } catch {
    return '';
  }
};

/**
 * Returns true when a download looks like a calendar file: a text/calendar MIME
 * type, or a file name or URL path ending in .ics or .ical. The query string
 * is ignored, so https://example.com/invite.ics?token=1 counts.
 */
export const isCalendarDownload = (item: DownloadDetails): boolean => {
  if (item.mime?.toLowerCase().startsWith('text/calendar')) {
    return true;
  }

  const names = [
    baseName(item.filename ?? ''),
    urlFileName(item.url),
    item.finalUrl ? urlFileName(item.finalUrl) : ''
  ];
  return names.some(name => CALENDAR_EXTENSION.test(name));
};

/**
 * Chooses a file name for a fetched calendar: the Content-Disposition file
 * name, then the last part of the URL path, then "calendar.ics".
 *
 * The result always ends in a lowercase .ics or .ical, because handleFile in
 * App.tsx rejects any other extension. A name without one gets ".ics" added.
 *
 * @param url - The URL the file came from, after redirects when known.
 * @param contentDisposition - The response's Content-Disposition header, if any.
 */
export const deriveFileName = (url: string, contentDisposition: string | null): string => {
  let name = '';

  if (contentDisposition) {
    const encoded = ENCODED_FILENAME.exec(contentDisposition);
    const plain = PLAIN_FILENAME.exec(contentDisposition);
    if (encoded) {
      try {
        name = decodeURIComponent(encoded[1].trim());
      } catch {
        name = '';
      }
    }
    if (!name && plain) {
      name = (plain[1] ?? plain[2] ?? '').trim();
    }
    // A header name could contain a path, which isn't part of the file name
    name = baseName(name);
  }

  if (!name) {
    name = urlFileName(url).trim();
  }

  if (!name) {
    return DEFAULT_FILE_NAME;
  }

  return CALENDAR_EXTENSION.test(name)
    ? name.replace(CALENDAR_EXTENSION, extension => extension.toLowerCase())
    : `${name}.ics`;
};

/**
 * Downloads a calendar file from a link, sending the browser's cookies for that
 * site so links that need a sign-in still work. The extension needs host
 * permission for the URL's site.
 *
 * @throws Error with a message to show the user when the URL isn't http(s),
 *   the request fails, the file is over 10 MB, or the response isn't a
 *   calendar (for example a sign-in page).
 */
export const fetchCalendarFile = async (url: string): Promise<FetchedCalendar> => {
  if (!isHttpUrl(url)) {
    throw new Error('Chronicler can only import links that start with http or https.');
  }

  const sourceHost = new URL(url).hostname;

  let response: Response;
  try {
    response = await fetch(url, { credentials: 'include' });
  } catch {
    throw new Error(`Couldn't download the calendar file from ${sourceHost}. Check your connection and try again.`);
  }

  if (!response.ok) {
    throw new Error(`${sourceHost} returned an error (${response.status}) for this calendar file.`);
  }

  const tooLarge = (bytes: number): Error => new Error(
    `File too large (${(bytes / 1024 / 1024).toFixed(1)}MB). Maximum file size is 10MB.`
  );

  // Check the declared size first, so a large file isn't read into memory
  const declaredSize = Number(response.headers.get('content-length'));
  if (declaredSize > MAX_CALENDAR_FILE_BYTES) {
    throw tooLarge(declaredSize);
  }

  const content = await response.text();
  // The header can be missing or wrong, so check the size actually received
  const size = new TextEncoder().encode(content).byteLength;
  if (size > MAX_CALENDAR_FILE_BYTES) {
    throw tooLarge(size);
  }

  if (!/BEGIN:VCALENDAR/i.test(content)) {
    throw new Error(`The link didn't return a calendar file. ${sourceHost} may need you to sign in first.`);
  }

  return {
    // response.url is the address after redirects, which often has the real name
    fileName: deriveFileName(response.url || url, response.headers.get('content-disposition')),
    content,
    sourceHost
  };
};
