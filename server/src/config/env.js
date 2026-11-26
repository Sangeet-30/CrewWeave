import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load server/.env immediately upon module evaluation while preserving test environment
const originalEnv = process.env.NODE_ENV;
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
if (originalEnv === 'test') {
  process.env.NODE_ENV = 'test';
}

export default process.env;
