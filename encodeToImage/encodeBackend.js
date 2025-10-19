import fs from 'fs';
import 'dotenv/config';
import sharp from 'sharp';
import crypto from 'node:crypto';
import { createCanvas, ImageData } from '@napi-rs/canvas';
import { generateEphemeralKeys, deriveSharedSecret, deriveSymmetricKey, encrypt, decrypt, logHex } from './encrypt-bls.js';

import { Buffer } from 'buffer';

const recipientPublicKeyHex = process.env.RECIPIENT_PUBLIC_KEY;
const recipientPublicKey = Uint8Array.from(Buffer.from(recipientPublicKeyHex, 'hex'));
logHex('Recipient Public Key', recipientPublicKey);

const inputImageA = ['imagePairs/','shawn','.jpg'];
let inputImageB = inputImageA.map(x=>x);
inputImageB[1] = inputImageB[1]+'cloaked';

const doDiff = true;

// const byteString = 'Hello, snake border!';
const byteString = createSnakeByteString(1000)
// const dataPixelSize = ;

// Detect format and get normalized raw RGBA pixel data
async function getNormalizedImageData(inputBuffer) {
  let image = sharp(inputBuffer);

  // Check alpha channel exists for consistent 4 channels (RGBA)
  const metadata = await image.metadata();
  if (!metadata.hasAlpha) {
    image = image.ensureAlpha();
  }

  // Extract raw RGBA buffer and dimensions
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });

  return {
    data: new Uint8ClampedArray(data),
    width: info.width,
    height: info.height,
  };
}

function toByteArray(input) {
  if (typeof input === 'string') {
    return new TextEncoder().encode(input);
  } else if (input instanceof Uint8Array) {
    return input;
  } else if (Array.isArray(input)) {
    return Uint8Array.from(input);
  }
  throw new Error('Invalid input type for byte array');
}

// ________________________________________________________________________________
// REENCODE IMAGE

function computeBorderSides(byteLength, dataPixelSize, width, height) {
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

function addSnakeBorder(imageData, width, height, byteStream, dataPixelSize = 4) {
  const bytes = toByteArray(byteStream);
  logBytes('Bytes to encode', bytes);
  const bits = bytesToBits(bytes);
  const D = dataPixelSize;
  const { newWidth, newHeight, rings, sides } = computeBorderSides(bits.length, D, width, height);

  const canvas = createCanvas(newWidth, newHeight);
  const ctx = canvas.getContext('2d');

  console.log({ newWidth, newHeight, rings, sides });
  
  const originalImageData = new ImageData(new Uint8ClampedArray(imageData), width, height);
  ctx.putImageData(originalImageData, rings * D, rings * D);

  let byteIndex = 0;
  let blocksdrawn = 0;
  // Starting coordinates for the first top side as (0,0)
  // Traverses position step by step
  let currentX = (rings-1) * D;
  let currentY = (rings-1) * D;

  sides.forEach((sideLen, idx)=> {
    let blocksToDraw = Math.min(sideLen, bits.length - byteIndex); 
    if (blocksToDraw !== sideLen)
      console.log('side lengths mismatch :/');

    const dx = [D, 0, -D, 0][idx%4];
    const dy = [0, D, 0, -D][idx%4];
    const endDx = [0, -D, 0, -D][idx%4];
    const endDy = [D, 0, -D, -2*D][idx%4];

    while (blocksToDraw--) {
      ctx.fillStyle = (bits[byteIndex++] % 2) === 0 
        ? 'black' 
        : 'white';
      ctx.fillRect(currentX, currentY, D, D);

      blocksdrawn++;
      currentX += blocksToDraw ? dx : endDx;
      currentY += blocksToDraw ? dy : endDy;
    }
  })

  console.log({blocksdrawn, });  
  return canvas;
}

function createSnakeByteString(n) {
  const pattern = 'bwbbwwbbbwwwbbbbwwww';
  const patternLength = pattern.length;
  const output = [];

  for (let i = 0; i < n; i++) {
    const char = pattern[i % patternLength];
    output.push(char === 'b' ? 0 : 1);
  }

  return Uint8Array.from(output);
}

function bytesToBits(byteArray) {
  const bits = new Uint8Array(byteArray.length * 8);
  for (let i = 0; i < byteArray.length; i++) {
    for (let bit = 0; bit < 8; bit++) {
      // Extract bit starting from most significant bit (bit 7) down to bit 0
      bits[i * 8 + bit] = (byteArray[i] >> (7 - bit)) & 1;
    }
  }
  return bits;
}

function logBytes(label, bytes) {
  const hexString = Buffer.from(bytes).toString('hex');
  console.log(`${label}: ${hexString}`);
}

export function hashBuffer(buffer, algorithm = 'sha256') {
  return crypto.createHash(algorithm).update(buffer).digest('hex');
}

// ________________________________________________________________________________
// DIFF IMAGE

async function createDiffCanvas(bufferA, bufferB, similarityThreshold = 0.97) {
  // Get normalized raw RGBA pixel data for both images
  const imgA = await getNormalizedImageData(bufferA);
  const imgB = await getNormalizedImageData(bufferB);

  if (imgA.width !== imgB.width || imgA.height !== imgB.height)
    throw new Error('Diff images must be of the same dimensions');

  const { width, height } = imgA;
  const diffData = new Uint8ClampedArray(width * height * 4);

  // Helper to compute per-pixel similarity (RGBA)
  function pixelSimilarity(i) {
    let diff = 0;
    for (let c = 0; c < 3; c++) { // only RGB channels
      diff += Math.abs(imgA.data[i + c] - imgB.data[i + c]) / 255;
    }
    return 1 - diff / 3; // similarity normalized 0..1
  }

  // Build diff pixel data with transparency threshold
  for (let i = 0; i < width * height * 4; i += 4) {
    const sim = pixelSimilarity(i);
    if (sim >= similarityThreshold) {
      // Fully transparent pixel
      diffData[i] = 0;
      diffData[i + 1] = 0;
      diffData[i + 2] = 0;
      diffData[i + 3] = 0; // alpha 0 means transparent
    } else {
      // Show the difference color (absolute difference)
      diffData[i] = Math.abs(imgA.data[i] - imgB.data[i]);
      diffData[i + 1] = Math.abs(imgA.data[i + 1] - imgB.data[i + 1]);
      diffData[i + 2] = Math.abs(imgA.data[i + 2] - imgB.data[i + 2]);
      diffData[i + 3] = 255; // fully opaque
    }
  }

  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const diffImageData = new ImageData(diffData, width, height);
  ctx.putImageData(diffImageData, 0, 0);

  return canvas;
}




// ________________________________________________________________________________
// RUN IT!

async function main() {
  try {
    const inputBufferA = fs.readFileSync(inputImageA.join(''));
    const inputBufferB = fs.readFileSync(inputImageB.join(''));
    // Get normalized raw RGBA data from original
    const { data, width, height } = await getNormalizedImageData(inputBufferA);
    const checkBSize =  await getNormalizedImageData(inputBufferB);
    if (checkBSize.height !=height  || checkBSize.height != height)
      throw new Error ('image sizes must be exactly the same');

    console.log(`Width: ${width}, Height: ${height}, Data length: ${data.length} `);

    const diffCanvas = await createDiffCanvas(inputBufferA, inputBufferB);
    const diffBuffer = await diffCanvas.encode('webp');
    await saveCanvasAsWebP(diffCanvas, 'diff_output.webp');


    // Generate ephemeral AES-GCM-IV keys
    const { ephemeralPrivateKey, ephemeralPublicKey } = await generateEphemeralKeys();

    // Derive shared secret & symmetric key
    const sharedSecret = await deriveSharedSecret(ephemeralPrivateKey, recipientPublicKey);
    const symmetricKey = deriveSymmetricKey(sharedSecret);

    const encryptedDiff = encrypt(symmetricKey, diffBuffer);
    const combinedPayload = Buffer.concat([Buffer.from(ephemeralPublicKey), encryptedDiff]);

    // Apply snake border
    const encodedCanvas = addSnakeBorder(data, width, height, combinedPayload, 4);

    // logging
    const ctx = encodedCanvas.getContext('2d');
    const imageData = ctx.getImageData(0, 0, encodedCanvas.width, encodedCanvas.height);
    const pixelBuffer = imageData.data;  // Uint8ClampedArray of raw pixels
    const hashAfter = hashBuffer(pixelBuffer);  // Use pixelBuffer here
    console.log('SHA-256 hash of raw pixels after reading:', hashAfter);



    await saveCanvasAsWebP(encodedCanvas, 'output.webp');
  } catch (err) {
    console.error('Error:', err);
  }
}

export async function saveCanvasAsWebP(canvas, path) {
  const buffer = canvas.toBuffer('image/webp');
  fs.writeFileSync(path, buffer);
  console.log(`Saved image as ${path}`);
}

main();
