async function fetchStoredTexts() {
  try {
    const texts = await browser.runtime.sendMessage({ action: 'getStoredTexts' });
    console.log('Stored texts fetched:', texts);
    return texts || [];
  } catch (err) {
    console.error('Failed to get stored texts:', err);
    return [];
  }
}

async function connectWalletAndSign() {
  if (!window.ethereum) {
    alert('Ethereum wallet not detected');
    return null;
  }
  try {
    console.log('Attempting wallet connection');
    const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
    console.log('window.ethereum.request eth_requestAccounts responded');

    const message = 'Authorize decryption';
    console.log('Attempting to obtain signature');
    const signature = await window.ethereum.request({
      method: 'personal_sign',
      params: [message, accounts[0]],
    });

    return { accounts, signature };
  } catch (err) {
    console.error('Wallet connection/signing failed:', err);
    alert('Failed to connect wallet or sign message');
    return null;
  }
}

function decryptTexts(texts, replacementMapping) {
  const mapping = {};
  for (const t of texts) {
    mapping[t] = replacementMapping[t] || t;
  }
  return mapping;
}

async function sendDecryptedToContent(mapping) {
  try {
    await browser.runtime.sendMessage({ action: 'decryptedTexts', mapping });
    console.log('Decrypted texts sent to content script.');
  } catch (err) {
    console.error('Failed to send decrypted texts:', err);
  }
}

async function main() {
  const texts = await fetchStoredTexts();
  if (texts.length === 0) {
    alert('No flagged texts found to decrypt.');
    // return;
  }

  const walletInfo = await connectWalletAndSign();
  if (!walletInfo) {
    console.log('No wallet info :/');
    return;
  }

  const storage = await browser.storage.local.get('replacementText');
  const replacementText = storage.replacementText || {};

  const decryptedMapping = decryptTexts(texts, replacementText);
  console.log('Decrypted mapping:', decryptedMapping);

  await sendDecryptedToContent(decryptedMapping);
}

document.addEventListener('DOMContentLoaded', main);
