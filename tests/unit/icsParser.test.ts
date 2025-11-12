import { describe, it, expect, beforeEach } from 'vitest';
import { parseICSFile, parseICSContent } from '../../src/utils/icsParser';

describe('icsParser', () => {
  describe('parseICSFile', () => {
    it('should parse a valid ICS file', async () => {
      const icsContent = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Test//Test//EN
BEGIN:VEVENT
UID:test-event-1@example.com
DTSTART:20240115T100000Z
DTEND:20240115T110000Z
SUMMARY:Test Event
DESCRIPTION:This is a test event
LOCATION:Test Location
STATUS:CONFIRMED
END:VEVENT
END:VCALENDAR`;

      const file = new File([icsContent], 'test.ics', { type: 'text/calendar' });
      const result = await parseICSFile(file);

      expect(result.fileName).toBe('test.ics');
      expect(result.totalEvents).toBe(1);
      expect(result.events).toHaveLength(1);
      expect(result.events[0].summary).toBe('Test Event');
      expect(result.events[0].description).toBe('This is a test event');
      expect(result.events[0].location).toBe('Test Location');
      expect(result.events[0].status).toBe('confirmed');
    });

    it('should handle empty file', async () => {
      const file = new File([''], 'empty.ics', { type: 'text/calendar' });

      await expect(parseICSFile(file)).rejects.toThrow('Failed to parse ICS file');
    });

    it('should handle file read error', async () => {
      const badFile = new File([], 'bad.ics', { type: 'text/calendar' });
      // Override text() to throw error
      Object.defineProperty(badFile, 'text', {
        value: () => Promise.reject(new Error('Read error'))
      });

      await expect(parseICSFile(badFile)).rejects.toThrow('Failed to read file');
    });
  });

  describe('parseICSContent', () => {
    it('should parse timed event with timezone', () => {
      const icsContent = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Test//Test//EN
BEGIN:VEVENT
UID:timed-event@example.com
DTSTART;TZID=America/New_York:20240115T100000
DTEND;TZID=America/New_York:20240115T110000
SUMMARY:Timed Event
END:VEVENT
END:VCALENDAR`;

      const result = parseICSContent(icsContent, 'test.ics');

      expect(result.totalEvents).toBe(1);
      expect(result.events[0].summary).toBe('Timed Event');
      expect(result.events[0].start.dateTime).toBeDefined();
      expect(result.events[0].end.dateTime).toBeDefined();
    });

    it('should parse all-day event', () => {
      const icsContent = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Test//Test//EN
BEGIN:VEVENT
UID:allday-event@example.com
DTSTART;VALUE=DATE:20240115
DTEND;VALUE=DATE:20240116
SUMMARY:All Day Event
END:VEVENT
END:VCALENDAR`;

      const result = parseICSContent(icsContent, 'test.ics');

      expect(result.totalEvents).toBe(1);
      expect(result.events[0].summary).toBe('All Day Event');
      expect(result.events[0].start.date).toBe('2024-01-15');
      expect(result.events[0].end.date).toBe('2024-01-16');
      expect(result.events[0].start.dateTime).toBeUndefined();
      expect(result.events[0].end.dateTime).toBeUndefined();
    });

    it('should parse recurring event', () => {
      const icsContent = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Test//Test//EN
BEGIN:VEVENT
UID:recurring-event@example.com
DTSTART:20240115T100000Z
DTEND:20240115T110000Z
SUMMARY:Weekly Meeting
RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR
END:VEVENT
END:VCALENDAR`;

      const result = parseICSContent(icsContent, 'test.ics');

      expect(result.totalEvents).toBe(1);
      expect(result.events[0].summary).toBe('Weekly Meeting');
      expect(result.events[0].recurrence).toBeDefined();
      expect(result.events[0].recurrence?.[0]).toContain('RRULE:');
      expect(result.events[0].recurrence?.[0]).toContain('FREQ=WEEKLY');
    });

    it('should parse event with attendees', () => {
      const icsContent = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Test//Test//EN
BEGIN:VEVENT
UID:attendees-event@example.com
DTSTART:20240115T100000Z
DTEND:20240115T110000Z
SUMMARY:Team Meeting
ATTENDEE;CN=John Doe:mailto:john@example.com
ATTENDEE;CN=Jane Smith:mailto:jane@example.com
ATTENDEE:mailto:bob@example.com
END:VEVENT
END:VCALENDAR`;

      const result = parseICSContent(icsContent, 'test.ics');

      expect(result.totalEvents).toBe(1);
      expect(result.events[0].attendees).toBeDefined();
      expect(result.events[0].attendees).toHaveLength(3);
      expect(result.events[0].attendees?.[0].email).toBe('john@example.com');
      expect(result.events[0].attendees?.[0].displayName).toBe('John Doe');
      expect(result.events[0].attendees?.[1].email).toBe('jane@example.com');
      expect(result.events[0].attendees?.[1].displayName).toBe('Jane Smith');
      expect(result.events[0].attendees?.[2].email).toBe('bob@example.com');
      expect(result.events[0].attendees?.[2].displayName).toBeUndefined();
    });

    it('should parse event with organizer', () => {
      const icsContent = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Test//Test//EN
BEGIN:VEVENT
UID:organizer-event@example.com
DTSTART:20240115T100000Z
DTEND:20240115T110000Z
SUMMARY:Organized Event
ORGANIZER;CN=Event Organizer:mailto:organizer@example.com
END:VEVENT
END:VCALENDAR`;

      const result = parseICSContent(icsContent, 'test.ics');

      expect(result.totalEvents).toBe(1);
      expect(result.events[0].organizer).toBeDefined();
      expect(result.events[0].organizer?.email).toBe('organizer@example.com');
      expect(result.events[0].organizer?.displayName).toBe('Event Organizer');
    });

    it('should parse multiple events', () => {
      const icsContent = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Test//Test//EN
BEGIN:VEVENT
UID:event-1@example.com
DTSTART:20240115T100000Z
DTEND:20240115T110000Z
SUMMARY:Event 1
END:VEVENT
BEGIN:VEVENT
UID:event-2@example.com
DTSTART:20240116T100000Z
DTEND:20240116T110000Z
SUMMARY:Event 2
END:VEVENT
BEGIN:VEVENT
UID:event-3@example.com
DTSTART:20240117T100000Z
DTEND:20240117T110000Z
SUMMARY:Event 3
END:VEVENT
END:VCALENDAR`;

      const result = parseICSContent(icsContent, 'test.ics');

      expect(result.totalEvents).toBe(3);
      expect(result.events).toHaveLength(3);
      expect(result.events[0].summary).toBe('Event 1');
      expect(result.events[1].summary).toBe('Event 2');
      expect(result.events[2].summary).toBe('Event 3');
    });

    it('should handle event without summary', () => {
      const icsContent = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Test//Test//EN
BEGIN:VEVENT
UID:no-summary@example.com
DTSTART:20240115T100000Z
DTEND:20240115T110000Z
END:VEVENT
END:VCALENDAR`;

      const result = parseICSContent(icsContent, 'test.ics');

      expect(result.totalEvents).toBe(1);
      expect(result.events[0].summary).toBe('Untitled Event');
    });

    it('should handle malformed ICS content', () => {
      const badContent = 'This is not valid ICS content';

      expect(() => parseICSContent(badContent, 'bad.ics')).toThrow('Failed to parse ICS file');
    });

    it('should handle empty ICS calendar', () => {
      const icsContent = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Test//Test//EN
END:VCALENDAR`;

      const result = parseICSContent(icsContent, 'empty.ics');

      expect(result.totalEvents).toBe(0);
      expect(result.events).toHaveLength(0);
    });
  });
});
