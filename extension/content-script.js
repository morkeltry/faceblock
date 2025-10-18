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
