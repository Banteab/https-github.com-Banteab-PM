import crypto from 'crypto';
import { db } from '../db.js';
import { v4 as uuidv4 } from 'uuid';

let ENCRYPTION_KEY = process.env.ENCRYPTION_KEY;
if (!ENCRYPTION_KEY || ENCRYPTION_KEY.length !== 32) {
  console.warn("WARNING: ENCRYPTION_KEY environment variable is missing or not 32 characters long. Using a default unsafe key for development/preview.");
  ENCRYPTION_KEY = "default-unsafe-dev-key-32-chars!!";
}
const IV_LENGTH = 16;

export class SecretService {
  private static encrypt(text: string): string {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(ENCRYPTION_KEY), iv);
    let encrypted = cipher.update(text);
    encrypted = Buffer.concat([encrypted, cipher.final()]);
    return iv.toString('hex') + ':' + encrypted.toString('hex');
  }

  private static decrypt(text: string): string {
    const textParts = text.split(':');
    const iv = Buffer.from(textParts.shift()!, 'hex');
    const encryptedText = Buffer.from(textParts.join(':'), 'hex');
    const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(ENCRYPTION_KEY), iv);
    let decrypted = decipher.update(encryptedText);
    decrypted = Buffer.concat([decrypted, decipher.final()]);
    return decrypted.toString();
  }

  static async setSecret(orgId: string, service: string, keyName: string, value: string) {
    const encrypted = this.encrypt(value);
    db.prepare(`
      INSERT INTO organization_secrets (id, orgId, service, keyName, encryptedValue)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(orgId, service, keyName) DO UPDATE SET
        encryptedValue = EXCLUDED.encryptedValue,
        updatedAt = CURRENT_TIMESTAMP
    `).run(uuidv4(), orgId, service, keyName, encrypted);
  }

  static async getSecret(orgId: string, service: string, keyName: string): Promise<string | null> {
    const row = db.prepare('SELECT encryptedValue FROM organization_secrets WHERE orgId = ? AND service = ? AND keyName = ?')
      .get(orgId, service, keyName) as any;
    
    if (!row) return null;
    return this.decrypt(row.encryptedValue);
  }

  static listSecrets(orgId: string) {
    return db.prepare('SELECT id, service, keyName, updatedAt FROM organization_secrets WHERE orgId = ?').all(orgId);
  }

  static deleteSecret(id: string, orgId: string) {
    db.prepare('DELETE FROM organization_secrets WHERE id = ? AND orgId = ?').run(id, orgId);
  }
}
