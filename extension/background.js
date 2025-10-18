// Example privateKey - in practice, store securely and retrieve properly
const privateKey = "YOUR_PRIVATE_KEY_HERE"; // Example only!

// Initialize replacementText in storage if not set
browser.storage.local.get('replacementText').then((result) => {
  if (!result.replacementText) {
    browser.storage.local.set({ replacementText: { } });
  }
});

console.log("Background script loaded");

if (!browser.browserAction)
  console.error('browser.browserAction not found. We should be using manifest version 2 with persistent background: true');

browser.browserAction.onClicked.addListener(() => {
  console.log('Trying browser.browserAction.openPopup');  
  browser.browserAction.openPopup().catch(console.error);
});

// Unified message listener
browser.runtime.onMessage.addListener(async (message, sender) => {
  switch (message.action) {
    case 'metaMaskStatus': {
      console.log('Background received MetaMask status:', message.data);
      if (sender.tab && sender.tab.id) {
        browser.tabs.sendMessage(sender.tab.id, { action: 'backgroundAck', text: 'Status received in background' })
          .then(() => console.log('Background sent acknowledgment to content script'))
          .catch(console.error);
      }
      // return true keeps message channel open for async response)
      return true;
    }
    case 'storeTexts':
      // Store texts in browser storage for persistence
      await browser.storage.local.set({ faceblockedElements: message.texts });
      console.log('Stored flagged texts:', message.texts);
      break;

    case 'getStoredTexts':
      // Retrieve texts from storage and return Promise for popup to receive
      const result = await browser.storage.local.get('faceblockedElements');
      return Promise.resolve(result.faceblockedElements || []);

    case 'decryptedTexts':
      // Forward decrypted mapping from popup to content script
      if (sender.tab && sender.tab.id) {
        browser.tabs.sendMessage(sender.tab.id, { action: 'decryptedTexts', mapping: message.mapping });
      }
      break;

    case 'authAndDecrypt':
      console.log('authAndDecrypt');
      
      try {
        const decryptedArray = await Promise.all(
          message.texts.map(el => decryptMixedElement(el))
        );
        const mapping = {};
        message.texts.forEach((el, i) => {
          mapping[el] = decryptedArray[i];
        });
        if (sender.tab && sender.tab.id) {
          browser.tabs.sendMessage(sender.tab.id, { action: 'decryptedTexts', mapping });
        }
      } catch (err) {
        console.error('authAndDecrypt failed:', err);
      }
      break;
  
    default:
      console.warn('Unknown message action:', message.action);
  }
});




async function decryptMixedElement(element, privkey) {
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
