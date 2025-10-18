import fs from 'fs';
import sharp from 'sharp';
import { createCanvas, ImageData } from '@napi-rs/canvas';

const inputImage = 'input.jpeg';
// const byteString = 'Hello, snake border!';
const byteString = createSnakeByteString(1000)
// const dataPixelSize = ;

// Function to detect format and get normalized raw RGBA pixel data
async function getNormalizedImageData(inputBuffer) {
  let image = sharp(inputBuffer);

  // Read metadata to check alpha channel presence
  const metadata = await image.metadata();

  // Ensure alpha channel exists for consistent 4 channels (RGBA)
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
  const D = dataPixelSize;
  const { newWidth, newHeight, rings, sides } = computeBorderSides(bytes.length, D, width, height);

  const canvas = createCanvas(newWidth, newHeight);
  const ctx = canvas.getContext('2d');

  console.log({ newWidth, newHeight, rings, sides });
  
  const originalImageData = new ImageData(new Uint8ClampedArray(imageData), width, height);
  ctx.putImageData(originalImageData, rings * D, rings * D);

  // function setBlock(x, y, color) {
  //   const startX = x * D;
  //   const startY = y * D;
  //   ctx.fillStyle = color === 0 ? 'black' : 'white';
  //   ctx.fillRect(startX, startY, D, D);
  // }

  let byteIndex = 0;
  let blocksdrawn = 0;
  // Starting coordinates for the first top side as (0,0)
  // These will move according to your description of side offsets
  let currentX = (rings-1) * D;
  let currentY = (rings-1) * D;

  sides.forEach((sideLen, idx)=> {
    let blocksToDraw = Math.min(sideLen, bytes.length - byteIndex); 
    if (blocksToDraw !== sideLen)
      console.log('side lengths mismatch :/');

    const dx = [D, 0, -D, 0][idx%4];
    const dy = [0, D, 0, -D][idx%4];
    const endDx = [0, -D, 0, -D][idx%4];
    const endDy = [D, 0, -D, -2*D][idx%4];

    while (blocksToDraw--) {
      ctx.fillStyle = (bytes[byteIndex++] % 2) === 0 
        ? 'black' 
        : 'white';
      ctx.fillRect(currentX, currentY, D, D);

      blocksdrawn++;
      currentX += blocksToDraw ? dx : endDx;
      currentY += blocksToDraw ? dy : endDy;
    }
  } )
  // for (let i = 0; i < sides.length && byteIndex < bytes.length; i++) {
      
  //     for (let p = 0; p < blocksToDraw; p++) {
  //       setBlock(currentX / D + p, currentY / D, bytes[byteIndex++] % 2);
  //     }
  // }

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

// ________________________________________________________________________________

// Adjusted main function to use getNormalizedImageData
async function main() {
  try {
    // Read image file as buffer
    const inputBuffer = fs.readFileSync(inputImage);

    // Get normalized raw RGBA data
    const { data, width, height } = await getNormalizedImageData(inputBuffer);

    console.log(`Width: ${width}, Height: ${height}, Data length: ${data.length} `);

    // Apply snake border
    const encodedCanvas = addSnakeBorder(data, width, height, byteString, 4);

    await saveCanvasAsWebP(encodedCanvas, 'output.webp');
  } catch (err) {
    console.error('Error:', err);
  }
}

async function saveCanvasAsWebP(canvas, path) {
  const buffer = canvas.toBuffer('image/webp');
  fs.writeFileSync(path, buffer);
  console.log(`Saved image as ${path}`);
}

main();
