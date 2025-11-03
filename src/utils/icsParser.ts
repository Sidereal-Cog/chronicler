import ICAL from 'ical.js';
import type { CalendarEvent, ParsedICS } from '../types';

// Parse ICS file content and convert to Google Calendar format

export const parseICSFile = async (file: File): Promise<ParsedICS> => {
  try {
    const content = await file.text();
    return parseICSContent(content, file.name);
  } catch (error) {
    console.error('Error reading file:', error);
    throw new Error(`Failed to read file: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
};

export const parseICSContent = (content: string, fileName: string): ParsedICS => {
  try {
    const jcalData = ICAL.parse(content);
    const comp = new ICAL.Component(jcalData);
    const vevents = comp.getAllSubcomponents('vevent');

    const events: CalendarEvent[] = vevents.map((vevent) => {
      const event = new ICAL.Event(vevent);

      // Parse start time
      const startDate = event.startDate;
      const endDate = event.endDate;

      const start: CalendarEvent['start'] = {};
      const end: CalendarEvent['end'] = {};

      if (startDate.isDate) {
        // All-day event
        start.date = startDate.toString().split('T')[0];
      } else {
        start.dateTime = startDate.toJSDate().toISOString();
        // Type assertion for timezone property
        const timezone = (startDate as { timezone?: string }).timezone;
        if (timezone) {
          start.timeZone = timezone;
        }
      }

      if (endDate.isDate) {
        end.date = endDate.toString().split('T')[0];
      } else {
        end.dateTime = endDate.toJSDate().toISOString();
        // Type assertion for timezone property
        const timezone = (endDate as { timezone?: string }).timezone;
        if (timezone) {
          end.timeZone = timezone;
        }
      }

      // Build the calendar event
      const statusValue = event.component.getFirstPropertyValue('status');
      const calEvent: CalendarEvent = {
        summary: event.summary || 'Untitled Event',
        description: event.description || undefined,
        location: event.location || undefined,
        start,
        end,
        status: typeof statusValue === 'string' ? statusValue.toLowerCase() : undefined,
      };

      // Parse recurrence rules if present
      const rrule = event.component.getFirstPropertyValue('rrule');
      if (rrule) {
        calEvent.recurrence = [`RRULE:${rrule.toString()}`];
      }

      // Parse attendees
      const attendeeProp = event.component.getAllProperties('attendee');
      if (attendeeProp.length > 0) {
        calEvent.attendees = attendeeProp.map((prop) => {
          const email = prop.getFirstValue()?.toString().replace('mailto:', '') || '';
          const cn = prop.getParameter('cn');
          return {
            email,
            displayName: typeof cn === 'string' ? cn : undefined,
          };
        });
      }

      // Parse organizer
      const organizerProp = event.component.getFirstProperty('organizer');
      if (organizerProp) {
        const email = organizerProp.getFirstValue()?.toString().replace('mailto:', '') || '';
        const cn = organizerProp.getParameter('cn');
        calEvent.organizer = {
          email,
          displayName: typeof cn === 'string' ? cn : undefined,
        };
      }

      return calEvent;
    });

    return {
      events,
      totalEvents: events.length,
      fileName,
    };
  } catch (error) {
    console.error('Error parsing ICS:', error);
    throw new Error(`Failed to parse ICS file: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
};
