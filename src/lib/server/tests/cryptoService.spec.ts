import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
	encrypt,
	decrypt,
	encryptConfig,
	decryptConfig,
	isSensitiveField,
	setSensitiveFields,
	isEncryptedValue,
	redactConfig,
	isUsingEphemeralKey,
	_resetKey
} from '$lib/server/crypto';

/**
 * TDD RED Phase - setup-004
 * Tests for credential encryption service using AES-256-GCM.
 */

// Helper to check if we're in a test environment without the env var set
function isEphemeralMode() {
	return !process.env.DATAWREN_ENCRYPTION_KEY;
}

describe('setup-004: Credential Encryption Service', () => {
	beforeEach(() => {
		_resetKey();
	});

	afterEach(() => {
		_resetKey();
	});

	describe('TDD: Basic encrypt/decrypt', () => {
		it('TDD: encrypt("hello") produces different string each call due to random IV', () => {
			const ciphertext1 = encrypt('hello');
			const ciphertext2 = encrypt('hello');

			// Same plaintext should produce different ciphertext due to random IV
			expect(ciphertext1).not.toBe(ciphertext2);

			// But both should contain the expected format (iv:authTag:ciphertext)
			expect(ciphertext1.split(':')).toHaveLength(3);
			expect(ciphertext2.split(':')).toHaveLength(3);
		});

		it('TDD: decrypt returns original plaintext', () => {
			const plaintext = 'secret123';
			const ciphertext = encrypt(plaintext);
			const decrypted = decrypt(ciphertext);

			expect(decrypted).toBe(plaintext);
		});

		it('TDD: decrypt works with various string contents', () => {
			const testStrings = [
				'',
				'simple',
				'with spaces',
				'with/slashes',
				'with=equals',
				'with:colons',
				'unicode: 你好',
				'special: !@#$%^&*()'
			];

			for (const str of testStrings) {
				const ciphertext = encrypt(str);
				const decrypted = decrypt(ciphertext);
				expect(decrypted).toBe(str);
			}
		});

		it('TDD: decrypt with wrong key throws structured error', () => {
			const ciphertext = encrypt('secret');

			// Set a different key
			process.env.DATAWREN_ENCRYPTION_KEY = 'different-key';
			_resetKey();

			expect(() => decrypt(ciphertext)).toThrow();
		});

		it('TDD: decrypt with tampered ciphertext throws error', () => {
			const ciphertext = encrypt('secret');

			// Tamper with the ciphertext
			const parts = ciphertext.split(':');
			parts[2] = Buffer.from('tampered').toString('base64');
			const tampered = parts.join(':');

			expect(() => decrypt(tampered)).toThrow();
		});

		it('TDD: decrypt with invalid format throws descriptive error', () => {
			expect(() => decrypt('not-valid-format')).toThrow('Invalid ciphertext format');
			expect(() => decrypt('only-two-parts')).toThrow('Invalid ciphertext format');
			expect(() => decrypt('')).toThrow('Invalid ciphertext format');
		});
	});

	describe('TDD: encryptConfig and decryptConfig', () => {
		it('TDD: encryptConfig encrypts password but keeps host as plaintext', () => {
			const config = {
				host: 'localhost',
				port: 5432,
				password: 'secret123'
			};

			const encrypted = encryptConfig(config);

			// Non-sensitive fields should be unchanged
			expect(encrypted.host).toBe('localhost');
			expect(encrypted.port).toBe(5432);

			// Sensitive field should be encrypted
			expect(encrypted.password).not.toBe('secret123');
			expect(typeof encrypted.password).toBe('string');
			expect((encrypted.password as string).split(':')).toHaveLength(3);
		});

		it('TDD: decryptConfig correctly restores encrypted config', () => {
			const original = {
				host: 'localhost',
				port: 5432,
				password: 'secret123'
			};

			const encrypted = encryptConfig(original);
			const decrypted = decryptConfig(encrypted);

			expect(decrypted.host).toBe('localhost');
			expect(decrypted.port).toBe(5432);
			expect(decrypted.password).toBe('secret123');
		});

		it('TDD: encryptConfig handles multiple sensitive field names', () => {
			const config = {
				password: 'pass123',
				apiKey: 'key456',
				secret: 'shh',
				token: 'tok789',
				privateKey: 'private',
				accessKey: 'access',
				host: 'localhost',
				database: 'mydb'
			};

			const encrypted = encryptConfig(config);

			// All sensitive fields should be encrypted
			expect(encrypted.password).not.toBe('pass123');
			expect(encrypted.apiKey).not.toBe('key456');
			expect(encrypted.secret).not.toBe('shh');
			expect(encrypted.token).not.toBe('tok789');
			expect(encrypted.privateKey).not.toBe('private');
			expect(encrypted.accessKey).not.toBe('access');

			// Non-sensitive fields should be unchanged
			expect(encrypted.host).toBe('localhost');
			expect(encrypted.database).toBe('mydb');
		});

		it('TDD: encryptConfig handles nested objects recursively', () => {
			const config = {
				outer: {
					nested: {
						password: 'deep_secret'
					}
				},
				host: 'localhost'
			};

			const encrypted = encryptConfig(config);

			expect((encrypted.outer as any).nested.password).not.toBe('deep_secret');
			expect((encrypted.outer as any).host).toBeUndefined(); // Only nested password encrypted
		});

		it('TDD: decryptConfig handles nested objects recursively', () => {
			const original = {
				outer: {
					nested: {
						password: 'deep_secret'
					}
				}
			};

			const encrypted = encryptConfig(original);
			const decrypted = decryptConfig(encrypted);

			expect((decrypted.outer as any).nested.password).toBe('deep_secret');
		});

		it('TDD: encryptConfig preserves non-object values', () => {
			const config = {
				count: 42,
				enabled: true,
				ratio: 3.14,
				nothing: null
			};

			const encrypted = encryptConfig(config);

			expect(encrypted.count).toBe(42);
			expect(encrypted.enabled).toBe(true);
			expect(encrypted.ratio).toBe(3.14);
			expect(encrypted.nothing).toBeNull();
		});
	});

	describe('TDD: Sensitive field detection', () => {
		it('TDD: isSensitiveField returns true for password', () => {
			expect(isSensitiveField('password')).toBe(true);
			expect(isSensitiveField('PASSWORD')).toBe(true);
			expect(isSensitiveField('Password')).toBe(true);
		});

		it('TDD: isSensitiveField returns true for apiKey variants', () => {
			expect(isSensitiveField('apiKey')).toBe(true);
			expect(isSensitiveField('api_key')).toBe(true);
			expect(isSensitiveField('APIKEY')).toBe(true);
		});

		it('TDD: isSensitiveField returns true for secret/token', () => {
			expect(isSensitiveField('secret')).toBe(true);
			expect(isSensitiveField('token')).toBe(true);
		});

		it('TDD: isSensitiveField returns false for non-sensitive fields', () => {
			expect(isSensitiveField('host')).toBe(false);
			expect(isSensitiveField('port')).toBe(false);
			expect(isSensitiveField('database')).toBe(false);
			expect(isSensitiveField('username')).toBe(false);
		});

		it('TDD: setSensitiveFields updates the sensitive field list', () => {
			setSensitiveFields(['customSecret', 'myKey']);

			expect(isSensitiveField('customSecret')).toBe(true);
			expect(isSensitiveField('myKey')).toBe(true);
			expect(isSensitiveField('password')).toBe(false); // Reset

			// Reset for other tests
			setSensitiveFields(['password', 'apiKey', 'secret', 'token', 'privateKey', 'accessKey']);
		});
	});

	describe('TDD: Ephemeral key warning', () => {
		it('TDD: isUsingEphemeralKey returns true when env var not set', () => {
			// Ensure env var is not set
			delete process.env.DATAWREN_ENCRYPTION_KEY;
			_resetKey();

			// Trigger key initialization
			isUsingEphemeralKey();

			expect(isUsingEphemeralKey()).toBe(true);
		});

		it('TDD: isUsingEphemeralKey returns false when env var is set', () => {
			process.env.DATAWREN_ENCRYPTION_KEY = 'test-key-123';
			_resetKey();

			expect(isUsingEphemeralKey()).toBe(false);

			// Cleanup
			delete process.env.DATAWREN_ENCRYPTION_KEY;
		});
	});

	describe('TDD: Encrypted value detection', () => {
		it('TDD: isEncryptedValue returns true for valid encrypted format', () => {
			const ciphertext = encrypt('test');
			expect(isEncryptedValue(ciphertext)).toBe(true);
		});

		it('TDD: isEncryptedValue returns false for plaintext', () => {
			expect(isEncryptedValue('just some text')).toBe(false);
			expect(isEncryptedValue('localhost:5432')).toBe(false); // Looks like host:port
		});

		it('TDD: isEncryptedValue returns false for random base64 strings', () => {
			// Valid base64 but not our encrypted format
			expect(isEncryptedValue('YWJjZGVm')).toBe(false);
		});

		it('TDD: isEncryptedValue handles edge cases', () => {
			expect(isEncryptedValue('')).toBe(false);
			expect(isEncryptedValue('a:b')).toBe(false); // Only 2 parts
		});
	});

	describe('TDD: redactConfig', () => {
		it('TDD: redactConfig replaces sensitive fields with [REDACTED]', () => {
			const config = {
				host: 'localhost',
				password: 'secret123',
				apiKey: 'key456'
			};

			const redacted = redactConfig(config);

			expect(redacted.host).toBe('localhost');
			expect(redacted.password).toBe('[REDACTED]');
			expect(redacted.apiKey).toBe('[REDACTED]');
		});

		it('TDD: redactConfig handles nested objects', () => {
			const config = {
				outer: {
					password: 'secret'
				}
			};

			const redacted = redactConfig(config);

			expect((redacted.outer as any).password).toBe('[REDACTED]');
		});

		it('TDD: redactConfig does not modify original object', () => {
			const config = {
				host: 'localhost',
				password: 'secret'
			};

			const redacted = redactConfig(config);

			expect(config.password).toBe('secret');
			expect(redacted.password).toBe('[REDACTED]');
		});
	});

	describe('TDD: Round-trip encryption', () => {
		it('TDD: encrypt/decrypt round-trip works for DatabaseConfig', () => {
			const original = {
				host: 'db.example.com',
				port: 5432,
				database: 'production',
				username: 'admin',
				password: 'super-secret-password'
			};

			const encrypted = encryptConfig(original);
			const decrypted = decryptConfig(encrypted);

			expect(decrypted).toEqual(original);
		});

		it('TDD: encrypt/decrypt round-trip works for ApiConfig', () => {
			const original = {
				url: 'https://api.example.com/data',
				method: 'POST',
				headers: {
					Authorization: 'Bearer token123',
					'X-API-Key': 'api-key-456'
				},
				body: '{"key":"value"}'
			};

			const encrypted = encryptConfig(original);
			const decrypted = decryptConfig(encrypted);

			expect(decrypted).toEqual(original);
		});
	});
});
