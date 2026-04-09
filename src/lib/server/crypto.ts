/**
 * Crypto Service - Credential Encryption for DataWren
 * Phase: Setup (setup-004)
 *
 * Provides AES-256-GCM encryption for sensitive credential fields.
 * Key is loaded from DATAWREN_ENCRYPTION_KEY env var.
 * If not set, generates an ephemeral key and logs a warning.
 */

import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // 96 bits for GCM
const AUTH_TAG_LENGTH = 16;
const KEY_LENGTH = 32; // 256 bits
const SALT_LENGTH = 16;

// ============================================================================
// Key Management
// ============================================================================

/** The derived encryption key (derived from env var using scrypt) */
let encryptionKey: Buffer | null = null;

/** Whether we are using an ephemeral key (not persisted) */
let usingEphemeralKey = false;

/**
 * Gets or creates the encryption key.
 * If DATAWREN_ENCRYPTION_KEY env var is set, derives a key from it.
 * Otherwise, generates an ephemeral key and logs a warning.
 *
 * @returns The encryption key (32 bytes)
 */
function getOrCreateKey(): Buffer {
	if (encryptionKey) {
		return encryptionKey;
	}

	const envKey = process.env.DATAWREN_ENCRYPTION_KEY;

	if (envKey) {
		// Derive a 32-byte key from the env var using scrypt
		// scrypt is a memory-hard function, resistant to brute-force
		encryptionKey = scryptSync(envKey, 'datawren-salt-v1', KEY_LENGTH, {
			N: 2 ** 14,
			r: 8,
			p: 1
		});
		usingEphemeralKey = false;
		console.log('[crypto] Using encryption key from DATAWREN_ENCRYPTION_KEY env var');
	} else {
		// Generate random key for this session
		encryptionKey = randomBytes(KEY_LENGTH);
		usingEphemeralKey = true;
		console.warn(
			'[crypto] WARNING: DATAWREN_ENCRYPTION_KEY not set. ' +
				'Using ephemeral key. Credentials will NOT survive a server restart with a different key.'
		);
	}

	return encryptionKey;
}

/**
 * Checks if we are using an ephemeral (non-persistent) encryption key.
 *
 * @returns true if using ephemeral key, false otherwise
 */
export function isUsingEphemeralKey(): boolean {
	getOrCreateKey(); // Ensure key is initialized
	return usingEphemeralKey;
}

/**
 * Resets the encryption key (for testing purposes only).
 *
 * @internal
 */
export function _resetKey(): void {
	encryptionKey = null;
	usingEphemeralKey = false;
}

// ============================================================================
// Core Encryption/Decryption
// ============================================================================

/**
 * Encrypts a plaintext string using AES-256-GCM.
 * The returned ciphertext includes the IV and auth tag, formatted as: iv:authTag:ciphertext
 * Each call produces different output due to random IV.
 *
 * @param plaintext - The string to encrypt
 * @returns The encrypted ciphertext (iv:authTag:ciphertext in base64)
 * @throws Error if encryption fails
 */
export function encrypt(plaintext: string): string {
	const key = getOrCreateKey();
	const iv = randomBytes(IV_LENGTH);

	const cipher = createCipheriv(ALGORITHM, key, iv, {
		authTagLength: AUTH_TAG_LENGTH
	});

	let ciphertext = cipher.update(plaintext, 'utf8', 'base64');
	ciphertext += cipher.final('base64');

	const authTag = cipher.getAuthTag();

	// Format: iv:authTag:ciphertext (all base64)
	return `${iv.toString('base64')}:${authTag.toString('base64')}:${ciphertext}`;
}

/**
 * Decrypts a ciphertext produced by encrypt().
 * Expects format: iv:authTag:ciphertext (all base64)
 *
 * @param ciphertext - The encrypted ciphertext string
 * @returns The decrypted plaintext
 * @throws Error if decryption fails (wrong key, tampered data, etc.)
 */
export function decrypt(ciphertext: string): string {
	const key = getOrCreateKey();

	const parts = ciphertext.split(':');
	if (parts.length !== 3) {
		throw new Error('Invalid ciphertext format. Expected iv:authTag:ciphertext');
	}

	const [ivBase64, authTagBase64, encryptedBase64] = parts;

	const iv = Buffer.from(ivBase64, 'base64');
	const authTag = Buffer.from(authTagBase64, 'base64');

	if (iv.length !== IV_LENGTH) {
		throw new Error(`Invalid IV length. Expected ${IV_LENGTH}, got ${iv.length}`);
	}

	if (authTag.length !== AUTH_TAG_LENGTH) {
		throw new Error(`Invalid auth tag length. Expected ${AUTH_TAG_LENGTH}, got ${authTag.length}`);
	}

	const decipher = createDecipheriv(ALGORITHM, key, iv, {
		authTagLength: AUTH_TAG_LENGTH
	});

	decipher.setAuthTag(authTag);

	let plaintext = decipher.update(encryptedBase64, 'base64', 'utf8');
	plaintext += decipher.final('utf8');

	return plaintext;
}

// ============================================================================
// Config-Level Encryption Helpers
// ============================================================================

/** Fields that are considered sensitive and should be encrypted */
const SENSITIVE_FIELDS = ['password', 'apiKey', 'secret', 'token', 'privateKey', 'accessKey'];

/**
 * Sets the list of field names considered sensitive.
 * Default: ['password', 'apiKey', 'secret', 'token', 'privateKey', 'accessKey']
 *
 * @param fields - Array of field names to treat as sensitive
 */
export function setSensitiveFields(fields: string[]): void {
	SENSITIVE_FIELDS.length = 0;
	SENSITIVE_FIELDS.push(...fields);
}

/**
 * Checks if a field name is considered sensitive.
 *
 * @param fieldName - The field name to check
 * @returns true if the field is sensitive, false otherwise
 */
export function isSensitiveField(fieldName: string): boolean {
	const lower = fieldName.toLowerCase();
	return SENSITIVE_FIELDS.some(
		(sf) => lower === sf.toLowerCase() || lower.includes(sf.toLowerCase())
	);
}

/**
 * Encrypts a config object by encrypting sensitive fields.
 * Sensitive fields are identified by their name (case-insensitive check against:
 * password, apiKey, secret, token, privateKey, accessKey).
 * Non-sensitive fields are kept as plaintext.
 *
 * @param config - The config object to encrypt
 * @returns A new object with sensitive fields encrypted
 * @example
 * ```ts
 * const config = { host: 'localhost', password: 'secret123' };
 * const encrypted = encryptConfig(config);
 * // { host: 'localhost', password: 'enc$iv:tag:ciphertext' }
 * ```
 */
export function encryptConfig(config: Record<string, unknown>): Record<string, unknown> {
	const result: Record<string, unknown> = {};

	for (const [key, value] of Object.entries(config)) {
		if (isSensitiveField(key) && typeof value === 'string') {
			result[key] = encrypt(value);
		} else if (typeof value === 'object' && value !== null) {
			// Recursively encrypt nested objects
			result[key] = encryptConfig(value as Record<string, unknown>);
		} else {
			result[key] = value;
		}
	}

	return result;
}

/**
 * Decrypts a config object that was encrypted with encryptConfig().
 * Only decrypts fields that were encrypted (contain our ciphertext format).
 *
 * @param config - The config object to decrypt
 * @returns A new object with sensitive fields decrypted
 * @example
 * ```ts
 * const encrypted = { host: 'localhost', password: 'enc$iv:tag:ciphertext' };
 * const decrypted = decryptConfig(encrypted);
 * // { host: 'localhost', password: 'secret123' }
 * ```
 */
export function decryptConfig(config: Record<string, unknown>): Record<string, unknown> {
	const result: Record<string, unknown> = {};

	for (const [key, value] of Object.entries(config)) {
		if (typeof value === 'string' && isEncryptedValue(value)) {
			try {
				result[key] = decrypt(value);
			} catch {
				// If decryption fails, leave the value as-is
				// (it might not have been encrypted by us)
				result[key] = value;
			}
		} else if (typeof value === 'object' && value !== null) {
			// Recursively decrypt nested objects
			result[key] = decryptConfig(value as Record<string, unknown>);
		} else {
			result[key] = value;
		}
	}

	return result;
}

/**
 * Checks if a string appears to be an encrypted value from our encrypt() function.
 * Checks for the iv:authTag:ciphertext format.
 *
 * @param value - The string to check
 * @returns true if it looks like an encrypted value, false otherwise
 */
export function isEncryptedValue(value: string): boolean {
	if (!value.includes(':')) {
		return false;
	}

	const parts = value.split(':');
	if (parts.length !== 3) {
		return false;
	}

	// Check that each part is valid base64
	try {
		const [iv, authTag, ciphertext] = parts;
		Buffer.from(iv, 'base64');
		Buffer.from(authTag, 'base64');
		Buffer.from(ciphertext, 'base64');
		return true;
	} catch {
		return false;
	}
}

/**
 * Strips all sensitive fields from a config object for safe display/logging.
 * Returns a new object with sensitive fields replaced by [REDACTED].
 *
 * @param config - The config object to redact
 * @returns A new object with sensitive fields redacted
 */
export function redactConfig(config: Record<string, unknown>): Record<string, unknown> {
	const result: Record<string, unknown> = {};

	for (const [key, value] of Object.entries(config)) {
		if (isSensitiveField(key)) {
			result[key] = '[REDACTED]';
		} else if (typeof value === 'object' && value !== null) {
			result[key] = redactConfig(value as Record<string, unknown>);
		} else {
			result[key] = value;
		}
	}

	return result;
}
