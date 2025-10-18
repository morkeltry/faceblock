
import 'fs';
import sharp from 'sharp';
import { createCanvas, ImageData } from '@napi-rs/canvas';

// async function loadImageData(url) {
//   return new Promise((resolve, reject) => {
//     const img = new Image();
//     img.crossOrigin = "anonymous";
//     img.onload = () => {
//       const canvas = document.createElement('canvas');
//       canvas.width = img.width;
//       canvas.height = img.height;
//       const ctx = canvas.getContext('2d');
//       ctx.drawImage(img, 0, 0);
//       const imageData = ctx.getImageData(0, 0, img.width, img.height);
//       resolve({ data: imageData.data, width: imageData.width, height: imageData.height, ctx, canvas });
//     };
//     img.onerror = () => reject('Failed to load image.');
//     img.src = url; 
//   });
// }


async function loadImageData(filePath) {
  const image = sharp(filePath);
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

// Convert string/byte array to Uint8Array
function toByteArray(input) {
  if (typeof input === 'string') {
    // Encode string as UTF-8 bytes
    return new TextEncoder().encode(input);
  } else if (input instanceof Uint8Array) {
    return input;
  } else if (Array.isArray(input)) {
    return Uint8Array.from(input);
  }
  throw new Error('Invalid input type for byte array');
}

// Compute the size needed for the snake border
function computeBorderSize(byteLength, dataPixelSize, width, height) {
  // length = bytes * dataPixelSize, the pattern repeats every
  const W = width;
  const H = height;
  const D = dataPixelSize;
  
  // Calculate the minimum number of border rows/cols needed
  let length = byteLength * D;
  let maxPerRound = 2 * (W + 2*D) + 2 * (H + 2*D);
  
  // Number of border "rings" needed
  let rings = Math.ceil(length / maxPerRound);
  
  return { newWidth: W + rings * 2 * D, newHeight: H + rings * 2 * D, rings };
}

// Draw snake pattern of black and white pixel blocks around the image data
function addSnakeBorder(imageData, width, height, byteStream, dataPixelSize = 4) {
  const bytes = toByteArray(byteStream);
  const byteLength = bytes.length;
  const D = dataPixelSize;
  const { newWidth, newHeight, rings } = computeBorderSize(byteLength, D, width, height);

  // Create new canvas & ImageData for extended image
  const canvas = document.createElement('canvas');
  canvas.width = newWidth;
  canvas.height = newHeight;
  const ctx = canvas.getContext('2d');
  const newImageData = ctx.createImageData(newWidth, newHeight);
  const newData = newImageData.data;

  // Copy original image into center of new image data
  const offsetX = rings * D;
  const offsetY = rings * D;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const srcIdx = (y * width + x) * 4;
      const dstIdx = ((y + offsetY) * newWidth + (x + offsetX)) * 4;
      for (let i = 0; i < 4; i++) {
        newData[dstIdx + i] = imageData[srcIdx + i];
      }
    }
  }

  // Function to set a block of pixels with a color (black or white)
  function setBlock(x, y, color) {
    const startX = x * D;
    const startY = y * D;
    for (let dy = 0; dy < D; dy++) {
      for (let dx = 0; dx < D; dx++) {
        const px = (startY + dy) * newWidth + (startX + dx);
        const idx = px * 4;
        if (color === 0) {
          // black
          newData[idx] = 0;
          newData[idx + 1] = 0;
          newData[idx + 2] = 0;
          newData[idx + 3] = 255;
        } else {
          // white
          newData[idx] = 255;
          newData[idx + 1] = 255;
          newData[idx + 2] = 255;
          newData[idx + 3] = 255;
        }
      }
    }
  }

  // Helper function to draw one ring level offset by ring index
  function drawRing(ringIndex, bytes, byteOffset) {
    let lengthNeeded = (bytes.length - byteOffset) * D;
    if (lengthNeeded <= 0) return 0;

    const W = width + 2 * D * ringIndex;
    const H = height + 2 * D * ringIndex;
    const startX = ringIndex * D;
    const startY = ringIndex * D;

    // Calculate perimeter for this ring
    const perimeter = 2 * (W + H);

    // Actual number of blocks we can put
    const blocksToDraw = Math.min(lengthNeeded / D, perimeter / D);

    let byteIndex = byteOffset;
    let blocksPlaced = 0;

    // Snake path clockwise:
    // top side (left to right)
    for (let i = 0; i < W / D && blocksPlaced < blocksToDraw; i++, blocksPlaced++) {
      setBlock(startX / D + i, startY / D, bytes[byteIndex] % 2);
      byteIndex++;
    }
    // right side (top to bottom)
    for (let i = 1; i < H / D - 1 && blocksPlaced < blocksToDraw; i++, blocksPlaced++) {
      setBlock(startX / D + W / D - 1, startY / D + i, bytes[byteIndex] % 2);
      byteIndex++;
    }
    // bottom side (right to left)
    for (let i = W / D - 1; i >= 0 && blocksPlaced < blocksToDraw; i--, blocksPlaced++) {
      setBlock(startX / D + i, startY / D + H / D - 1, bytes[byteIndex] % 2);
      byteIndex++;
    }
    // left side (bottom to top)
    for (let i = H / D - 2; i >= 1 && blocksPlaced < blocksToDraw; i--, blocksPlaced++) {
      setBlock(startX / D, startY / D + i, bytes[byteIndex] % 2);
      byteIndex++;
    }

    return byteIndex;
  }

  // Draw all rings
  let byteOffset = 0;
  for (let ring = 0; ring < rings; ring++) {
    byteOffset = drawRing(ring, bytes, byteOffset);
  }

  // Return canvas and image data for output usage
  ctx.putImageData(newImageData, 0, 0);
  return { canvas, width: newWidth, height: newHeight };
}

// Convert canvas to WebP blob or data URL for saving or display
function canvasToWebP(canvas, quality = 0.8) {
  return new Promise(resolve => {
    canvas.toBlob(blob => {
      resolve(blob);
    }, 'image/webp', quality);
  });
}

// Example usage:
// loadImageData('image.webp').then(({data, width, height}) => {
//   const byteStream = 'Hello!'; // or Uint8Array for binary
//   const encoded = addSnakeBorder(data, width, height, byteStream, 4);
//   document.body.appendChild(encoded.canvas); // display on screen
//   // Or save as WebP blob:
//   canvasToWebP(encoded.canvas).then(blob => {
//     // save or upload the blob
//   });
// });

const canvas = await loadImageData('input.webp').then(({data, width, height}) => {
  const byteStream = 'Hello!'; // or Uint8Array for binary
  const encoded = addSnakeBorder(data, width, height, byteStream, 4);
});

await canvasToWebP(canvas)
  // .then(async blob => {
  //   const buffer = Buffer.from(await blob.arrayBuffer());
  //   fs.writeFileSync('output.webp', buffer);
  //   console.log('Image saved as output.webp');
  // })
  .then (async blob => {
    const buffer = Buffer.from(await blob.arrayBuffer());
    const webpFile=  await sharp(outputRawBuffer, { raw: { width: newWidth, height: newHeight, channels: 4 } })
      .toFile('output.webp');
    console.log('Image saved as output.webp');
  });


  

