const PUBKEY_SECP256K1 = "PUBKEY_SECP256K1";
const SERVER_BASE_URL = "http://localhost:8000"; // your server's base URL

window.readTextRecord = function() {
  const ensInput = document.getElementById("ensInput");
  const output = document.getElementById("output");
  const ensName = ensInput.value.trim();

  if (!ensName) {
    output.textContent = "Please enter a valid ENS name.";
    return;
  }

  fetch(`${SERVER_BASE_URL}/resolveEns/${encodeURIComponent(ensName)}`)
    .then(response => {
      if (!response.ok) {
        return response.json().then(err => { throw new Error(err.error || "Server error"); });
      }
      return response.json();
    })
    .then(data => {
      output.textContent = data.result || "(No record found)";
    })
    .catch(error => {
      output.textContent = `Error: ${error.message}`;
    });
}
