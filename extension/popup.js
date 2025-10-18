async function authenticateAndDecrypt(texts) {
  try {
    const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
    const msg = "Authorize to decrypt content";
    const signature = await window.ethereum.request({
      method: 'personal_sign',
      params: [msg, accounts[0]],
    });
    // Verify signature if needed

    const storage = await browser.storage.local.get('replacementText');
    const replacementText = storage.replacementText || {};
    const mapping = {};
    for (const text of texts) {
      mapping[text] = replacementText[text] || text;
    }
    // Send decrypted mapping back to content script
    const [tab] = await browser.tabs.query({active: true, currentWindow: true});
    browser.tabs.sendMessage(tab.id, {action: 'decryptedTexts', mapping});
  } catch (err) {
    console.error('Wallet connection or signature failed', err);
  }
}
