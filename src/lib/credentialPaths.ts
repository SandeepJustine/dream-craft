/**
 * Credential Path Requirements
 *
 * DreamCraft Christian Institute awards three official ministry credentials
 * based on the number of courses a student completes on each path:
 *
 *   • Certificate in Ministry  →  7 courses on the `certPath`
 *   • Diploma in Ministry      → 15 courses on the `diplomaPath`
 *   • Degree in Ministry       → 21 courses on the `degreePath`
 *
 * Certificate in Life Coaching is a separate single-course credential and is
 * intentionally NOT subject to these multi-course requirements.
 */

export type CredentialPathType = 'certificate' | 'diploma' | 'degree'

export const CERT_REQUIRED_COURSES = 7
export const DIPLOMA_REQUIRED_COURSES = 15
export const DEGREE_REQUIRED_COURSES = 21

/** Human-readable labels for each official credential. */
export const PATH_LABELS: Record<string, string> = {
  certificate: 'Certificate in Ministry',
  diploma: 'Diploma in Ministry',
  degree: 'Degree in Ministry',
  life_coaching: 'Certificate in Life Coaching',
}

/** Short descriptions shown in the progress UI. */
export const PATH_DESCRIPTIONS: Record<CredentialPathType, string> = {
  certificate: 'Complete 7 courses on the Certificate path to earn your Certificate in Ministry.',
  diploma: 'Complete 15 courses on the Diploma path to earn your Diploma in Ministry.',
  degree: 'Complete 21 courses on the Degree path to earn your Degree in Ministry.',
}

/**
 * Return the number of courses a student must complete on the given path
 * before they are eligible to order the official credential.
 */
export function getRequiredCount(type: string): number {
  switch (type) {
    case 'degree':
      return DEGREE_REQUIRED_COURSES
    case 'diploma':
      return DIPLOMA_REQUIRED_COURSES
    case 'certificate':
      return CERT_REQUIRED_COURSES
    default:
      // life_coaching and any future single-course credentials
      return 1
  }
}

/**
 * Pricing (USD). Kept here so both the API and the UI reference a single source
 * of truth.
 */
export const CERT_PRICE_USD = 25
export const LIFE_COACHING_PRICE_USD = 25
export const DIPLOMA_PRICE_USD = 50
export const DEGREE_PRICE_USD = 100

/** MWK conversion rate: $1 = MK 1,750 */
export const MWK_RATE = 1750

export function getPriceUSD(type: string): number {
  switch (type) {
    case 'degree':
      return DEGREE_PRICE_USD
    case 'diploma':
      return DIPLOMA_PRICE_USD
    case 'life_coaching':
      return LIFE_COACHING_PRICE_USD
    default:
      return CERT_PRICE_USD
  }
}

export function getPriceMWK(type: string): number {
  return getPriceUSD(type) * MWK_RATE
}
