import * as bls from '@noble/bls12-381';
import crypto from 'crypto';

// Helper to log buffers as hex with labels
export function logHex(label, buf) {
  console.log(`${label}: ${Buffer.from(buf).toString('hex')}`);
}

// Generate ephemeral key pair
export async function generateEphemeralKeys() {
  const ephemeralPrivateKey = bls.utils.randomPrivateKey(); // Uint8Array
  const ephemeralPublicKey = await bls.getPublicKey(ephemeralPrivateKey);
  logHex('Ephemeral Private Key', ephemeralPrivateKey);
  logHex('Ephemeral Public Key', ephemeralPublicKey);
  return { ephemeralPrivateKey, ephemeralPublicKey };
}

// Derive shared secret using scalar multiplication
export async function deriveSharedSecret(privateKey, publicKey) {
  const pubPoint = bls.PointG1.fromHex(publicKey);
  const scalar = BigInt('0x' + Buffer.from(privateKey).toString('hex'));
  const sharedPoint = pubPoint.multiply(scalar);
  const sharedBytes = sharedPoint.toRawBytes(true).slice(0, 32);
  logHex('Shared Secret (raw)', sharedBytes);
  return sharedBytes;
}

// Hash to derive symmetric key
export function deriveSymmetricKey(sharedSecret) {
  const key = crypto.createHash('sha256').update(sharedSecret).digest();
  logHex('Derived Symmetric Key (SHA-256)', key);
  return key.slice(0, 32);
}

// AES-GCM encrypt
export function encrypt(symmetricKey, plaintext) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', symmetricKey, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  logHex('AES-GCM IV', iv);
  logHex('AES-GCM Auth Tag', tag);
  logHex('Ciphertext', encrypted);
  return Buffer.concat([iv, tag, encrypted]);
}

// AES-GCM decrypt
export function decrypt(symmetricKey, ciphertext) {
  const iv = ciphertext.slice(0, 12);
  const tag = ciphertext.slice(12, 28);
  const encryptedData = ciphertext.slice(28);
  logHex('AES-GCM IV (decrypt)', iv);
  logHex('AES-GCM Auth Tag (decrypt)', tag);
  logHex('Ciphertext (decrypt)', encryptedData);
  const decipher = crypto.createDecipheriv('aes-256-gcm', symmetricKey, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(encryptedData), decipher.final()]);
  logHex('Decrypted Plaintext', decrypted);
  return decrypted;
}

// async function demo() {
//   const recipientPrivateKey = bls.utils.randomPrivateKey();
//   const recipientPublicKey = await bls.getPublicKey(recipientPrivateKey);
//   logHex('Recipient Private Key', recipientPrivateKey);
//   logHex('Recipient Public Key', recipientPublicKey);

//   const { ephemeralPrivateKey, ephemeralPublicKey } = await generateEphemeralKeys();

//   const sharedSecretSender = await deriveSharedSecret(ephemeralPrivateKey, recipientPublicKey);
//   const symmetricKey = deriveSymmetricKey(sharedSecretSender);

//   const plaintext = Buffer.from('Example diff image bytes here');
//   logHex('Plaintext', plaintext);

//   const ciphertext = encrypt(symmetricKey, plaintext);

//   const sharedSecretRecipient = await deriveSharedSecret(recipientPrivateKey, ephemeralPublicKey);
//   const symmetricKeyRecipient = deriveSymmetricKey(sharedSecretRecipient);

//   const decrypted = decrypt(symmetricKeyRecipient, ciphertext);

//   console.log('Decryption successful:', decrypted.toString() === plaintext.toString());
// }

// demo();
