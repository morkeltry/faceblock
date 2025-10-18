// Example privateKey - in practice, store securely and retrieve properly
const privateKey = "YOUR_PRIVATE_KEY_HERE"; // Example only!
browser.storage.local.set({ replacementText: "DEBLOCKED!" });
console.log("Background script loaded");

// Mock decrypt function using replacementText object stored in extension storage
async function decryptText(originalText) {
  return new Promise((resolve) => {
    browser.storage.local.get('replacementText').then((result) => {
      const replacementText = result.replacementText || {};
      resolve(replacementText[originalText] || originalText);
    });
  });
}

console.log('browser.action', (browser.action));
console.log('browser.browserAction', (browser.browserAction));

browser.browserAction.onClicked.addListener(() => {
  console.log('Trying browser.browserAction.openPopup');  
  browser.browserAction.openPopup().catch(console.error);
})

browser.runtime.onMessage.addListener((message, sender) => {
  if (message.action === 'storeTexts') {
    storedTexts = message.texts;
  }
  // else if (message.action === 'openPopup') {
  //   // This call MUST be done synchronously in response to user click event -
  //   // because this message comes directly from user click handler,
  //   // this satisfies user gesture requirement
  //   console.log('Fail! tried to call popup ansynchronously.');
    
  //   // browser.browserAction.openPopup().catch(console.error);
  // }
});


// Listen for messages from popup.js to get decrypted text and relay to content script
browser.runtime.onMessage.addListener((message, sender) => {
  if (message.action === 'decryptedTexts' && sender.tab && sender.tab.id) {
    browser.tabs.sendMessage(sender.tab.id, { action: 'decryptedTexts', mapping: message.mapping });
  }
});

// superceded by storeTexts / openPopup / decryptedTexts
browser.runtime.onMessage.addListener((message, sender) => {
  if (message.action === 'authAndDecrypt') {
    browser.browserAction.openPopup(); // opens popup.html where wallet code runs
    // browser.action.openPopup(); // newer API
    return true; /// debugging - in case of async probs
  }
});

// browser.runtime.onMessage.addListener(async (message, sender) => {
//   if (message.action === 'authAndDecrypt') {
//     try {
//       // Request wallet connection
//       const [account] = await window.ethereum.request({ method: 'eth_requestAccounts' });
//       console.log("window.ethereum.request seems to be available");      
      
//       // Ask user to sign a message (could be a nonce)
//       const msg = "Authorize to decrypt flagged content";
//       const signature = await window.ethereum.request({
//         method: 'personal_sign',
//         params: [msg, account],
//       });

//       // Verify signature here if needed (omitted for brevity)

//       // Decrypt each flagged div text
//       let mapping = {};
//       for (const text of message.texts) {
//         mapping[text] = await decryptText(text);
//       }

//       // Send decrypted mappings back to content script
//       if (sender.tab && sender.tab.id) {
//         browser.tabs.sendMessage(sender.tab.id, { action: 'decryptedTexts', mapping });
//       }
//     } catch (e) {
//       console.error('Wallet connection or signature failed', e);
//     }
//   }
// });


