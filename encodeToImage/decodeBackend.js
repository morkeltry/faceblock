import fs from 'fs';
import 'dotenv/config';
import sharp from 'sharp';
import crypto from 'node:crypto';
import * as bls from '@noble/bls12-381'; 
import { Canvas, ImageData } from '@napi-rs/canvas';
import { saveCanvasAsWebP } from './encodeBackend.js'
import { deriveSharedSecret, deriveSymmetricKey, decrypt, logHex } from './encrypt-bls.js';

const recipientPublicKeyHex = process.env.RECIPIENT_PUBLIC_KEY;
const recipientPublicKey = Uint8Array.from(Buffer.from(recipientPublicKeyHex, 'hex'));
const recipientPrivateKeyHex = process.env.RECIPIENT_PRIVATE_KEY;
const recipientPrivateKey = Uint8Array.from(Buffer.from(recipientPrivateKeyHex, 'hex'));
logHex('Recipient Private Key', recipientPrivateKey);
logHex('Expected Recipient Public Key', recipientPublicKey);

const imagePath = 'output.webp';
const bitLength = 1000;
const dataPixelSize = 4;

const hardcWidth = 183;
const hardcHeight = 275;

function computeBorderSides(byteLength, dataPixelSize, width = hardcWidth, height = hardcHeight) {
  let W = Math.floor(width/dataPixelSize);
  const WExtra = width-(W*dataPixelSize);
  let H = Math.floor(height/dataPixelSize);
  const HExtra = width-(H*dataPixelSize);
  const D = dataPixelSize;

  let sides = [[],[]];
  let ring = 1;  // 1-indexed as it's a count
  let side = 0;  // b00 = top; b01 = right; b10 = bottom; b11 = left

  while (byteLength> 0) {
    switch (side%2) {
      case 0: {        
        if (byteLength <= W) {
          sides[0].push (byteLength);
          byteLength = 0; 
        } else if (byteLength === W+1) {
          sides[0].push (byteLength);
          byteLength = 0; 
        } else if (side === 0) {
          sides[0].push(W+2);
          byteLength -= (W+2); 
        } else {
          sides[0].push (W+1);
          byteLength -= (W+1);
        }
        break;
      }
      case 1: {
        if (byteLength <= H) {
          sides[1].push (byteLength);
          byteLength = 0; 
        } else if (byteLength === H+1 && side===1) {
          byteLength = 0; 
        } else if (side===1) {
          sides[1].push (H+1);
          byteLength -= (H+1);
        } else {
          sides[1].push (H);
          byteLength -= (H);
        }
        break;
      }
      // TODO: misses an edge case of eg length 349
    }
    if (side===2)
      W += 2;
    if (side===3)      
      H += 2;
    side = (side+1)%4;
    if (side===0)
      ring ++;
  }

  console.log(sides); 

  let maxSide0, maxSide1;
  for (let i = 0; i < ring; i++) {
    if (sides[0][i] > (maxSide0 || 0)) maxSide0 = sides[0][i];
    if (sides[1][i] > (maxSide1 || 0)) maxSide1 = sides[1][i];
  }
  const newWidth = maxSide0 * dataPixelSize + WExtra +100;
  const newHeight = maxSide1 * dataPixelSize + HExtra +100;

  const newSides = [];
  for (let i=0; (sides[0].length && sides[1].length); i++) {
    if (sides[0].length)
      newSides.push(sides[0].shift());
    if (sides[1].length)
      newSides.push(sides[1].shift());  
  }
  console.log(newSides);
  

  return { newWidth, newHeight, rings: ring, sides:newSides };
}


// The decoding function reads pixels following the snake traversal exactly as encoding did, but reads pixel colors instead of writing
async function decodeSnakeBorder(imagePath, bitLength, dataPixelSize) {
  const D = dataPixelSize;
  // Load image and get raw RGBA data
  const { data, info } = await sharp(imagePath)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  
  const pixelDataHash = hashBuffer(data, 'sha256');
  console.log('SHA-256 hash of raw pixel data:', pixelDataHash);

  // Get sides and rings from computeBorderSides
  const { rings, sides } = computeBorderSides(bitLength, D);

  const bits = new Uint8Array(bitLength);
  let byteIndex = 0;

  // Starting coordinates for first top side as per encoding logic (offset for rings)
  let currentX = (rings - 1) * D;
  let currentY = (rings - 1) * D;

  // Direction vectors matching encoder
  const dx = [D, 0, -D, 0];
  const dy = [0, D, 0, -D];
  const endDx = [0, -D, 0, 0];
  const endDy = [D, 0, 0, -D];

  // Helper to get bit from pixel color at canvas coordinates
  function getBit(x, y) {
    if (x < 0 || x >= width || y < 0 || y >= height) return 1; // Out of bounds => white
    const idx = (y * width + x) * 4;
    const r = data[idx], g = data[idx + 1], b = data[idx + 2];
    // Use brightness threshold to decide black or white
    const brightness = 0.299 * r + 0.587 * g + 0.114 * b;
    return brightness < 128 ? 0 : 1;
  }

  // Iterate all sides in order precisely like encoding
  for (let idx = 0; idx < sides.length && byteIndex < bitLength; idx++) {
    let blocksToRead = Math.min(sides[idx], bitLength - byteIndex);

    for (let p = 0; p < blocksToRead; p++) {
      // Read bit at current position
      bits[byteIndex++] = getBit(currentX, currentY);
      // Move cursor or finish side
      if (p < blocksToRead - 1) {
        currentX += dx[idx % 4];
        currentY += dy[idx % 4];
      } else {
        currentX += endDx[idx % 4];
        currentY += endDy[idx % 4];
      }
    }
  }

  const bytes = bitsToBytes(bits);
  return bytes;
}

function bitsToBytes(bits) {
  const bytes = new Uint8Array(Math.ceil(bits.length / 8));
  for (let i = 0; i < bits.length; i++) {
    const byteIndex = Math.floor(i / 8);
    bytes[byteIndex] <<= 1;
    bytes[byteIndex] |= bits[i] & 1;
  }
  return Buffer.from(bytes);
}

function logBytes(label, bytes) {
  const hexString = Buffer.from(bytes).toString('hex');
  console.log(`${label}: ${hexString}`);
}

export function hashBuffer(buffer, algorithm = 'sha256') {
  return crypto.createHash(algorithm).update(buffer).digest('hex');
}

// _________________________________________________________________________
// CANVAS OPERATIONS




// _________________________________________________________________________
// CRYPTO

async function decryptDiff(combinedPayload, recipientPrivateKey) {
  // Extract ephemeral public key (48 bytes)
  const ephemeralPublicKey = combinedPayload.slice(0, 48);
  // Extract the encrypted diff (rest)
  const encryptedDiff = combinedPayload.slice(48);

  logHex('Ephemeral Public Key', ephemeralPublicKey);
  logHex('Encrypted Diff', encryptedDiff);

  // Derive shared secret using imported function
  const sharedSecret = await deriveSharedSecret(recipientPrivateKey, ephemeralPublicKey);
  logHex('Shared Secret (raw)', sharedSecret);

  // Derive symmetric key using imported function
  const symmetricKey = deriveSymmetricKey(sharedSecret);
  logHex('Derived Symmetric Key (SHA-256)', symmetricKey);

  // Decrypt AES-GCM encrypted diff using imported decrypt function
  const decryptedDiff = decrypt(symmetricKey, encryptedDiff);
  logHex('Decrypted Diff', decryptedDiff);

  return decryptedDiff;
}
// _________________________________________________________________________
// RUN IT!!

async function main() {
  const decodedBytes = await decodeSnakeBorder(imagePath, bitLength, dataPixelSize);
  logBytes('Decoded bytes', decodedBytes);
  console.log('Decoded text:', new TextDecoder().decode(decodedBytes));

  const diffBuffer = await decryptDiff(decodedBytes, recipientPrivateKey);
  
  const canvas = new Canvas(width, height);
  const ctx = canvas.getContext('2d');
  await saveCanvasAsWebP(diffBuffer, 'decrypted_diff.webp');
}

main().catch(console.error);
