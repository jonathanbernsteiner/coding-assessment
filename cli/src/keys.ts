import { generateKeyPairSync, randomBytes } from "node:crypto";

/** An SSH key pair in the files ssh expects: OpenSSH private key format and an authorized_keys line. */
export interface SshKeyPair {
  readonly privateKey: string;
  /** "ssh-ed25519 AAAA…" without a comment. */
  readonly publicKey: string;
}

const KEY_TYPE = "ssh-ed25519";
const AUTH_MAGIC = "openssh-key-v1\0";
const NO_ENCRYPTION = "none";
const BLOCK_SIZE = 8;
const PEM_LINE_CHARS = 70;
const CHECK_BYTES = 4;

const uint32 = (value: number): Buffer => {
  const buffer = Buffer.alloc(4);
  buffer.writeUInt32BE(value);
  return buffer;
};

/** An SSH wire "string": 4 byte length, then the bytes. */
const sshString = (value: Buffer | string): Buffer => {
  const bytes = typeof value === "string" ? Buffer.from(value, "utf8") : value;
  return Buffer.concat([uint32(bytes.length), bytes]);
};

/** The public key blob: string "ssh-ed25519", string 32 byte key. */
export function publicKeyBlob(publicKey: Buffer): Buffer {
  return Buffer.concat([sshString(KEY_TYPE), sshString(publicKey)]);
}

/** Padding 1, 2, 3, … up to the cipher block size, as OpenSSH writes it. */
function padded(section: Buffer): Buffer {
  const padLength = (BLOCK_SIZE - (section.length % BLOCK_SIZE)) % BLOCK_SIZE;
  return Buffer.concat([section, Buffer.from(Array.from({ length: padLength }, (_, index) => index + 1))]);
}

function privateSection(seed: Buffer, publicKey: Buffer, comment: string): Buffer {
  const check = randomBytes(CHECK_BYTES);
  return padded(
    Buffer.concat([check, check, sshString(KEY_TYPE), sshString(publicKey), sshString(Buffer.concat([seed, publicKey])), sshString(comment)]),
  );
}

/** Writes an unencrypted ed25519 key in the "openssh-key-v1" format (PROTOCOL.key in OpenSSH). */
export function openSshPrivateKey(seed: Buffer, publicKey: Buffer, comment: string): string {
  const body = Buffer.concat([
    Buffer.from(AUTH_MAGIC, "binary"),
    sshString(NO_ENCRYPTION),
    sshString(NO_ENCRYPTION),
    sshString(""),
    uint32(1),
    sshString(publicKeyBlob(publicKey)),
    sshString(privateSection(seed, publicKey, comment)),
  ]);
  const lines = body.toString("base64").match(new RegExp(`.{1,${PEM_LINE_CHARS}}`, "g")) ?? [];
  return ["-----BEGIN OPENSSH PRIVATE KEY-----", ...lines, "-----END OPENSSH PRIVATE KEY-----", ""].join("\n");
}

/** A fresh ed25519 key pair, generated on this machine. The private key never leaves it. */
export function generateSshKeyPair(comment: string): SshKeyPair {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const publicJwk = publicKey.export({ format: "jwk" });
  const privateJwk = privateKey.export({ format: "jwk" });
  if (publicJwk.x === undefined || privateJwk.d === undefined) throw new Error("Node.js returned an ed25519 key without its key material");
  const raw = Buffer.from(publicJwk.x, "base64url");
  const seed = Buffer.from(privateJwk.d, "base64url");
  return {
    privateKey: openSshPrivateKey(seed, raw, comment),
    publicKey: `${KEY_TYPE} ${publicKeyBlob(raw).toString("base64")}`,
  };
}
