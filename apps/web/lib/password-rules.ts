/**
 * Password length rules (THREAT_MODEL T-12, TECHNICAL_ARCHITECTURE §5). At least 15 characters
 * (NIST SP 800-63B-4, single factor); at most 72 bytes because Supabase Auth hashes with bcrypt,
 * which ignores anything past 72 bytes. No composition rules.
 */
export const PASSWORD_MIN = 15;
export const PASSWORD_MAX = 72;
