import * as mcl from 'mcl-wasm';

async function demo() {
  await mcl.init(mcl.BLS12_381);

  // Setup (one-time) generators in G1 and G2
  const P = mcl.hashAndMapToG1(Uint8Array.from(Buffer.from('generator'))); // G1 generator P
  const Q = mcl.hashAndMapToG2(Uint8Array.from(Buffer.from('generator2'))); // G2 generator Q

  // User key gen: private x in Fr, public key Q_i = x * P (G1)
  function genUserKey() {
    const x = new mcl.Fr();
    x.setByCSPRNG();
    const pub = mcl.mul(P, x); // G1 point
    return { x, pub };
  }

  function genUserKeyFromPoly(coeffs, i) {
    const xi = evalPolyScalar(coeffs, i);  // Fr scalar
    const pub = mcl.mul(P, xi);             // G1 point
    return { x: xi, pub };                   // Store both
  }

  // Polynomial coeffs in G1 for threshold secret sharing: s*P + a1*P x + ...
  // Sample polynomial coefficients as scalars in Fr (degree = t-1)
  function samplePolyScalars(secretScalar, degree) {
    const coeffs = [secretScalar];
    for (let i = 1; i <= degree; i++) {
      const c = new mcl.Fr();
      c.setByCSPRNG();
      coeffs.push(c);
    }
    console.log('Polynomial scalar coefficients:', coeffs.map(c => toHex(c.serialize())));
    return coeffs;
  }

  // Evaluate polynomial F(x) at x (Fr scalar) in G1 using Horner's method
  function evalPoly(coeffs, x) {
    const scalarX = x instanceof mcl.Fr ? x : (() => { const fr = new mcl.Fr(); fr.setInt(x); return fr; })();
    let result = new mcl.G1();
    result.clear();
    for (let i = coeffs.length - 1; i >= 0; i--) {
      if (result.isZero()) {
        result = coeffs[i];
      } else {
        result = mcl.mul(result, scalarX);
        result = mcl.add(result, coeffs[i]);
      }
    }
    return result;
  }

  // Lagrange coefficients in Fr for reconstruction
  function lagrangeCoeffs(ids) {
    const coeffs = {};
    for (const i of ids) {
      let li = new mcl.Fr();
      li.setInt(1);
      for (const j of ids) {
        if (j !== i) {
          const zero = new mcl.Fr();
          zero.setInt(0);

          const valJ = new mcl.Fr();
          valJ.setInt(j);

          const numerator = new mcl.Fr();
          mcl.sub(numerator, zero, valJ);  // numerator = 0 - j

          const valI = new mcl.Fr();
          valI.setInt(i);

          const denominator = new mcl.Fr();
          mcl.sub(denominator, valI, valJ); // denominator = i - j

          mcl.div(numerator, numerator, denominator); // numerator /= denominator

          const newLi = new mcl.Fr();
          mcl.mul(newLi, li, numerator);
          li = newLi;
        }
      }
      coeffs[i] = li;
    }
    return coeffs;
  }

  function toHex(byteArray) {
    return Array.from(byteArray).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  // Secret scalar s and secret point s*P
  const secretScalar = new mcl.Fr();
  secretScalar.setByCSPRNG();
  console.log('Secret scalar s:', toHex(secretScalar.serialize()));
  const t = 2;

  // Participants' IDs and shares in G1
  const participants = [1, 2, 3];

  // Generate polynomial coefficients
  const polyScalars = samplePolyScalars(secretScalar, t - 1);
  // Generate user keypairs for participants (in G1)
  const userKeys = {};
    for (const i of participants) {
      userKeys[i] = genUserKeyFromPoly(polyScalars, i);
    }

  // Participants' shares in G1
  const shares = {};
    for (const i of participants) {
      shares[i] = mcl.mul(P, userKeys[i].x);  // userKeys[i].x is Fr scalar
      console.log(`Participant ${i} share S_i:`, toHex(shares[i].serialize()));
    }


  // Encryption by sender: choose random r, ciphertext C1 in G2 as r*Q
  const r = new mcl.Fr();
  r.setByCSPRNG();
  const C1 = mcl.mul(Q, r); // G2 point

  // Generate user keypairs for participants (in G1)
  // Evaluate polynomial over Fr at i to generate private scalar keys and public keys
  function evalPolyScalar(coeffs, i) {
    const x = new mcl.Fr();
    x.setInt(i);
    let result = new mcl.Fr();
    result = coeffs[coeffs.length - 1];
    for (let j = coeffs.length - 2; j >= 0; j--) {
      mcl.mul(result, result, x);
      mcl.add(result, result, coeffs[j]);
    }
    return result;
  }

  // Generate user keys from polynomial coefficients for participant i
  function genUserKeyFromPoly(coeffs, i) {
    const xi = evalPolyScalar(coeffs, i);
    const pub = mcl.mul(P, xi);
    console.log(`Participant ${i} private scalar x_i:`, toHex(xi.serialize()));
    console.log(`Participant ${i} public key Q_i:`, toHex(pub.serialize()));
    return { x: xi, pub };
  }

  // Encryption uses pairing e(Q_i, C1) where Q_i in G1, C1 in G2
  let pairingProduct = new mcl.GT();
  pairingProduct.setInt(1);
  const S = [1, 2]; // recipient subset
  for (const i of S) {
    console.log(`userKeys[${i}].pub isG1:`, userKeys[i].pub instanceof mcl.G1);
    console.log(`C1 isG2:`, C1 instanceof mcl.G2);
    
    const e = mcl.pairing(userKeys[i].pub, C1);
    pairingProduct = mcl.mul(pairingProduct, e);
  }

  const keyBytes = toHex(pairingProduct.serialize());

  // Encrypt message with XOR (demo only)
  const message = Buffer.from('Hello threshold encryption', 'utf8');
  console.log('Original cleartext message:', message.toString('hex'));
  const ciphertext = Buffer.alloc(message.length);
  for (let i = 0; i < message.length; i++) {
    ciphertext[i] = message[i] ^ keyBytes.charCodeAt(i % keyBytes.length);
  }
  console.log('Ciphertext:', ciphertext.toString('hex'));

  // Decrypt by participant i=1: K = e(C1, x_i * P)
  const xi = userKeys[1].x;
  const Ki = mcl.mul(P, xi); // x_i * P in G1
  const K = mcl.pairing(Ki, C1); // e(x_i P, r Q) = e(P, Q)^{r x_i}
  const kBytes = new TextEncoder().encode(toHex(K.serialize()));
  const recovered = Buffer.alloc(ciphertext.length);
  for (let i = 0; i < ciphertext.length; i++) {
    recovered[i] = ciphertext[i] ^ kBytes[i % kBytes.length];
  }
  console.log('Decrypted message (participant 1):', recovered.toString('hex'));

  // Threshold decryption partials and recombination
  const partials = {};
  for (const i of S) {
    partials[i] = mcl.pairing(shares[i], C1); // e(S_i in G1, C1 in G2)
  }
  const lagrange = lagrangeCoeffs(S);
  let combined = new mcl.GT();
  combined.setInt(1);
  for (const i of S) {
    const pow = mcl.pow(partials[i], lagrange[i]);
    combined = mcl.mul(combined, pow);
  }

  const combinedBytes = new mcl.GT();
  combinedBytes.deserialize(combined.serialize());
  const recoveredThreshold = Buffer.alloc(ciphertext.length);
  const thresholdBytes = new TextEncoder().encode(toHex(combinedBytes.serialize()));
  for (let i = 0; i < ciphertext.length; i++) {
    recoveredThreshold[i] = ciphertext[i] ^ thresholdBytes[i % thresholdBytes.length];
  }
  console.log('Decrypted message (threshold):', recoveredThreshold.toString('hex'));
}

demo().catch(console.error);
