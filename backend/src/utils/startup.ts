import fs from 'fs';
import path from 'path';

export function ensureRuntimeDirectories() {
  for (const dir of [process.env.LOG_DIR || './logs', process.env.UPLOAD_DIR || './uploads']) {
    const absolute = path.resolve(dir);
    if (!fs.existsSync(absolute)) {
      fs.mkdirSync(absolute, { recursive: true });
    }
  }
}

