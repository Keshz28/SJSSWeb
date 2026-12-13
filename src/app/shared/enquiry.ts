/**
 * Saves a booking or quote request to the admin's Bookings page.
 *
 * Fire-and-forget, called right after WhatsApp opens: WhatsApp stays the main
 * channel, this is the backup copy in case the visitor never presses send there.
 * `keepalive` lets the request finish even if the page is closed straight away.
 */
export interface EnquiryPayload {
  kind: 'booking' | 'quote';
  name: string;
  phone?: string;
  area?: string;
  propertyType?: string;
  work?: string[];
  visitDate?: string;
  visitSlot?: 'morning' | 'midday' | 'afternoon';
  notes?: string;
  lang: 'en' | 'ms';
}

export function saveEnquiry(payload: EnquiryPayload): void {
  if (typeof fetch === 'undefined') return;
  fetch('/api/enquiries', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    keepalive: true,
  }).catch(() => { /* WhatsApp already has the message; nothing more to do */ });
}
