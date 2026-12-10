
const crypto = require('crypto');

const getEncryptionKey = () => {
  const key = Buffer.from(
    process.env.KYC_ENCRYPTION_KEY || '',
    'base64'
  );

  if (key.length !== 32) {
    throw new Error(
      'KYC_ENCRYPTION_KEY must be a valid base64-encoded 32-byte key.'
    );
  }

  return key;
};

// Encrypt a value using AES-256-GCM
const encryptValue = (value) => {
  if (!value) return '';

  const iv = crypto.randomBytes(12);

  const cipher = crypto.createCipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    iv
  );

  const encrypted = Buffer.concat([
    cipher.update(String(value), 'utf8'),
    cipher.final(),
  ]);

  const authTag = cipher.getAuthTag();

  return [
    iv.toString('base64'),
    authTag.toString('base64'),
    encrypted.toString('base64'),
  ].join(':');
};

// Decrypt an AES-256-GCM encrypted value
const decryptValue = (value) => {
  if (!value) return '';

  const [ivText, tagText, encryptedText] = value.split(':');

  if (!ivText || !tagText || !encryptedText) {
    throw new Error('Invalid encrypted profile value.');
  }

  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    Buffer.from(ivText, 'base64')
  );

  decipher.setAuthTag(Buffer.from(tagText, 'base64'));

  return Buffer.concat([
    decipher.update(Buffer.from(encryptedText, 'base64')),
    decipher.final(),
  ]).toString('utf8');
};

module.exports = {
  encryptValue,
  decryptValue,
};
