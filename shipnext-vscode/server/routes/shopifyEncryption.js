
const crypto = require('crypto');

function getEncryptionKey() {
  const key = Buffer.from(
    process.env.SHOPIFY_ENCRYPTION_KEY || '',
    'base64'
  );

  if (key.length !== 32) {
    throw new Error('Shopify encryption key is missing or invalid.');
  }

  return key;
}

function encryptShopifyToken(token) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    iv
  );

  const encrypted = Buffer.concat([
    cipher.update(token, 'utf8'),
    cipher.final()
  ]);

  return [
    iv.toString('hex'),
    cipher.getAuthTag().toString('hex'),
    encrypted.toString('hex')
  ].join(':');
}

function decryptShopifyToken(encryptedToken) {
  const [ivHex, authTagHex, encryptedHex] =
    String(encryptedToken).split(':');

  if (!ivHex || !authTagHex || !encryptedHex) {
    throw new Error('Invalid encrypted Shopify token.');
  }

  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    Buffer.from(ivHex, 'hex')
  );

  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));

  return Buffer.concat([
    decipher.update(Buffer.from(encryptedHex, 'hex')),
    decipher.final()
  ]).toString('utf8');
}

module.exports = {
  encryptShopifyToken,
  decryptShopifyToken
};
