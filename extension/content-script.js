// Scan for flaggeddiv and inject "deblock" button
function scanAndInjectButton() {
  const flaggedDivs = document.querySelectorAll('div.flaggeddiv');
  if (flaggedDivs.length > 0 && !document.getElementById('deblock-btn')) {
    const btn = document.createElement('button');
    btn.id = 'deblock-btn';
    btn.textContent = 'deblock';
    document.body.appendChild(btn);

    btn.addEventListener('click', () => {
      let texts = Array.from(flaggedDivs).map(div => div.textContent);
      // Send all flagged div texts for auth and decryption
      console.log({texts});      
      // browser.runtime.sendMessage({ action: 'authAndDecrypt', texts });
      browser.runtime.sendMessage({ action: 'storeTexts', texts });
      // start popup here
    });
  }
}

scanAndInjectButton();

function injectScriptFromFile(filePath) {
  const script = document.createElement('script');
  script.src = browser.runtime.getURL(filePath); // Chrome: chrome.runtime.getURL
  script.onload = function() {
    this.remove();
  };
  (document.head || document.documentElement).appendChild(script);
}

injectScriptFromFile('injectWallet.js');

window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  if (event.data?.type === 'FROM_PAGE') {
    console.log('Content script received:', event.data.text);
    browser.runtime.sendMessage({ action: 'metaMaskStatus', data: event.data })
      .then(() => console.log('Message forwarded to background'))
      .catch(console.error);
  }
});

browser.runtime.onMessage.addListener((message) => {
  if (message.action === 'decryptedTexts') {
    const flaggedDivs = document.querySelectorAll('div.flaggeddiv');
    flaggedDivs.forEach((div, i) => {
      if (message.mapping && message.mapping[div.textContent]) {
        const replacement = message.mapping[div.textContent];
        if (replacement) {
          div.textContent = replacement;
          div.classList.replace('flaggeddiv', 'deblockeddiv');
        }
      }
    });
    // // Remove the button after deblocking
    // const btn = document.getElementById('deblock-btn');
    // if (btn) btn.remove();
  }
});
