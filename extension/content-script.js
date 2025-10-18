// content-script.js

// Create and style the green "deblock" button
const btn = document.createElement('button');
btn.textContent = 'deblock';
btn.style.position = 'fixed';
btn.style.top = '10px';
btn.style.right = '10px';
btn.style.zIndex = '9999';
btn.style.backgroundColor = 'green';
btn.style.color = 'white';
btn.style.border = 'none';
btn.style.padding = '8px 12px';
btn.style.cursor = 'pointer';
btn.style.borderRadius = '5px';
document.body.appendChild(btn);

function highlightElements() {
  // Highlight images over 150px by 150px with red border
  const images = document.querySelectorAll('img');
  images.forEach(img => {
    if (img.naturalWidth > 150 && img.naturalHeight > 150) {
      img.style.border = "3px solid red";
    }
  });

  // Highlight divs with class flaggeddiv
  const flaggedDivs = document.querySelectorAll('div.flaggeddiv');
  flaggedDivs.forEach(div => {
    div.style.border = "3px solid red";
  });
}

function waitForEthereumProvider() {
  return new Promise((resolve) => {
    if (typeof window.ethereum !== 'undefined') {
      resolve(window.ethereum);
    } else {
      window.addEventListener('ethereum#initialized', () => {
        resolve(window.ethereum);
      }, { once: true });

      // Fallback in case event missed (wait up to 3 seconds)
      setTimeout(() => {
        if (typeof window.ethereum !== 'undefined') {
          resolve(window.ethereum);
        } else {
          resolve(null);
        }
      }, 3000);
    }
  });
}

window.addEventListener('load', async () => {
  const ethereum = await waitForEthereumProvider();

  if (!ethereum) {
    console.error('MetaMask provider (window.ethereum) not found.');
    return;
  }

  try {
    // Now safe to call window.ethereum.request or ethereum.request
    const result = await ethereum.request({
      method: 'wallet_requestSnaps',
      params: { /* your snap params */ },
    });
    // Continue with invoking snap methods...
  } catch (error) {
    console.error('Error connecting or calling snap:', error);
  }
});


btn.addEventListener('click', async () => {
  const ethereum = await waitForEthereumProvider();
  try {
    // Request permission to run the snap (replace with your snap id)
    await ethereum.request({
      method: 'wallet_requestSnaps',
      params: {
        [YOUR_SNAP_ID]: {}
      }
    });

    // Call the snap to do the highlighting (replace 'highlight' with your method)
    const result = await ethereum.request({
      method: 'wallet_invokeSnap',
      params: {
        snapId: YOUR_SNAP_ID,
        request: {
          method: 'highlightElements',
          params: {}
        }
      }
    });

    if (result) {
      console.log('Highlighting done by snap:', result);
    } else {
      console.log('Highlighting snap result was empty or undefined');
    }
    btn.disabled = true;
    btn.style.backgroundColor = 'gray';
    btn.style.cursor = 'default';
  } catch (error) {
    console.error('Error connecting or calling snap:', error);
  }
});
