const http = require('http');
const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');  // Add ethers dependency

const port = 8000;
const baseFolder = path.resolve(__dirname);

const mimeTypes = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const SEPOLIA_RPC_URL = 'https://sepolia.drpc.org ';
// const SEPOLIA_RPC_URL = 'https://rpc2.sepolia.org';
const PUBKEY_SECP256K1 = 'PUBKEY_SECP256K1';
const provider = new ethers.JsonRpcProvider(SEPOLIA_RPC_URL);

const resolverAbi = [
  {
    inputs: [
      { internalType: 'bytes32', name: 'node', type: 'bytes32' },
      { internalType: 'string', name: 'key', type: 'string' },
    ],
    name: 'text',
    outputs: [{ internalType: 'string', name: '', type: 'string' }],
    stateMutability: 'view',
    type: 'function',
  },
];

const server = http.createServer(async (req, res) => {
  console.log(`${Math.floor(Math.random()*99)}: ${req.url}`);

  if (req.url.startsWith('/resolveEns/')) {
    const ensName = decodeURIComponent(req.url.split('/resolveEns/')[1]);
    console.log(`Incoming ENS resolve request for: ${ensName}`);

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Access-Control-Allow-Origin', '*');

    try {
      console.log('Calling provider.getResolver...');
      const resolver = await provider.getResolver(ensName);
      console.log('Got resolver:', resolver);

      if (!resolver) throw new Error('No resolver found');

      const resolverAddress = resolver.address;
      console.log('Resolver address:', resolverAddress);

      if (resolverAddress === ethers.ZeroAddress) throw new Error('No resolver found');

      const node = ethers.namehash(ensName);
      console.log('Computed namehash:', node);

      const contract = new ethers.Contract(resolverAddress, resolverAbi, provider);
      console.log('Calling contract.text...');
      const value = await contract.text(node, PUBKEY_SECP256K1);
      console.log('Got value:', value);

      res.writeHead(200);
      res.end(JSON.stringify({ result: value || '(No record found)' }));
      console.log('Response sent successfully.');
    } catch (error) {
      console.error('Error in ENS resolution:', error);
      if (!res.writableEnded) {
        res.writeHead(500);
        res.end(JSON.stringify({ error: error.message }));
        console.log('Error response sent.');
      }
    }
    return;
  }

  // Serve static files for other requests
  let filePath = path.join(baseFolder, req.url === '/' ? '/test.html' : decodeURIComponent(req.url));
  if (!filePath.startsWith(baseFolder)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404);
      return res.end('Not Found');
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = mimeTypes[ext] || 'application/octet-stream';

    res.writeHead(200, { 'Content-Type': contentType });
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(port, () => {
  console.log(`Server running at http://localhost:${port}/`);
});
