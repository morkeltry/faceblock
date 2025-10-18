if (!window.__metaMaskCallDone && !window.__metaMaskCallInProgress) {
  window.__metaMaskCallInProgress = true; // Mark call as in-progress

  (async function waitForEthereum(timeout = 3000, interval = 500) {
    return new Promise((resolve, reject) => {
      let elapsed = 0;
      const tryFind = () => {
        if (window.ethereum) {
          console.log('MetaMask detected');
          resolve(window.ethereum);
        } else if (elapsed >= timeout) {
          console.log('MetaMask not detected after ' + timeout + 'ms');
          reject(new Error('MetaMask not detected in page'));
        } else {
          console.log('Waiting for MetaMask... ' + elapsed + 'ms elapsed');
          elapsed += interval;
          setTimeout(tryFind, interval);
        }
      };
      tryFind();
    });
  })()
    .then(async (ethereum) => {
      try {
        const accounts = await ethereum.request({ method: 'eth_requestAccounts' });
        console.log('Accounts:', accounts);
        const message = 'Authorize Decryption';
        const signature = await ethereum.request({
          method: 'personal_sign',
          params: [message, accounts[0]],
        });
        console.log('Signature:', signature);
        window.__metaMaskCallDone = true;         // Mark call done only on success
        window.__metaMaskCallInProgress = false;  // Reset in-progress flag
        window.postMessage({ type: 'FROM_PAGE', text: 'MetaMask call succeeded', accounts, signature }, '*');
      } catch (err) {
        console.error('MetaMask request error:', err.message);
        window.__metaMaskCallInProgress = false;  // Reset in-progress flag on error
        window.postMessage({ type: 'FROM_PAGE', text: 'MetaMask call failed', error: err.message }, '*');
      }
    })
    .catch((err) => {
      window.__metaMaskCallInProgress = false;    // Reset flag on wait error
      console.error(err.message);
      window.postMessage({ type: 'FROM_PAGE', text: 'MetaMask not detected', error: err.message }, '*');
    });
}
