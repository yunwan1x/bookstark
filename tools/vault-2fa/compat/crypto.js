import { gcm } from '@noble/ciphers/aes.js';
import { hmac } from '@noble/hashes/hmac.js';
import { sha1 } from '@noble/hashes/legacy.js';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256, sha512 } from '@noble/hashes/sha2.js';

const totpHashes = { 'SHA-1': sha1, 'SHA-256': sha256, 'SHA-512': sha512 };

export function deriveKey(password, salt, iterations) {
  return pbkdf2Async(sha256, password, salt, { c: iterations, dkLen: 32 });
}

export function encrypt(key, iv, plaintext) {
  return gcm(key, iv).encrypt(plaintext);
}

export function decrypt(key, iv, ciphertext) {
  return gcm(key, iv).decrypt(ciphertext);
}

export function sign(algorithm, key, data) {
  return hmac(totpHashes[algorithm], key, new Uint8Array(data));
}
