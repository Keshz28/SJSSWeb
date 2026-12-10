/**
 * Canonical site identity used for SEO tags and structured data.
 *
 * TODO(deploy): replace SITE_URL with the live domain once it is registered.
 * Until then `resolveSiteUrl()` keeps local development honest by using the
 * actual origin, so canonical/OG URLs on localhost point at localhost.
 */
export const SITE_URL = 'https://sjsunriseservices.com';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/**
 * The origin to use for canonical and Open Graph URLs. Falls back to SITE_URL
 * during server-side rendering, where there is no window to read.
 */
export function resolveSiteUrl(location?: Location): string {
  if (location && LOCAL_HOSTS.includes(location.hostname)) return location.origin;
  return SITE_URL;
}

export const SITE_NAME = 'SJ Sunrise Services & Sinar Jasa Trading';

export const DEFAULT_OG_IMAGE = '/assets/Images/renovation_img.jpg';

/**
 * Registration details, shown as selectable text rather than only as scanned
 * images. Search engines and customers both look for these; an image of a
 * certificate is invisible to one and unverifiable at a glance to the other.
 *
 * TODO(content): fill these in from the actual SSM and CIDB documents. Any
 * entry left blank is omitted from the page rather than shown empty — nothing
 * here is invented.
 */
export interface Credential {
  label: string;
  /** Registration or licence number, exactly as issued. */
  value: string;
  /** Optional qualifier, e.g. a CIDB grade or expiry year. */
  note?: string;
}

export const CREDENTIALS: Credential[] = [
  { label: 'SJ Sunrise Services — SSM No.', value: '' },
  { label: 'Sinar Jasa Trading — SSM No.', value: '' },
  { label: 'CIDB Registration No.', value: '', note: '' },
];

/** Districts covered, used by the service-area section. */
export const SERVICE_AREAS = [
  'Kuala Lumpur',
  'Puchong',
  'Rawang',
  'Sentul',
  'Petaling Jaya',
  'Shah Alam',
  'Subang Jaya',
  'Klang',
  'Damansara',
  'Kuala Kubu Bharu',
] as const;

export const BUSINESS = {
  phone: '+60193777755',
  whatsapp: 'https://wa.me/60193777755',
  email: 'sjsunriseservices@gmail.com',
  street: 'No 23, Jalan PP 4/15, Taman Putra Prima',
  city: 'Puchong',
  region: 'Selangor',
  postcode: '47130',
  country: 'MY',
} as const;
