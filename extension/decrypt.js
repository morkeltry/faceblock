// ?? TODO use background.html format to allow import

export async function decryptMixedElement(element, privkey) {
  if (typeof element === 'string') {
    return decryptText(element);
  }
  else if (element instanceof HTMLDivElement) {
    return decryptText(element.textContent);
  }
  else if (element instanceof HTMLImageElement) {
    return decryptImage(element);
  }
  else if (element instanceof Blob) {
    return decryptBlob(element);
  } else {
    return decryptText(String(element));
  }
}

async function decryptText(text) {
  // Dummy example decryption - replace with real logic
  return text + ' [decrypted]';
}

async function decryptImage(img) {
  return img.alt ? img.alt + ' [decrypted]' : '[image decrypted]';
}

async function decryptBlob(blob) {
  return '[blob decrypted]';
}
