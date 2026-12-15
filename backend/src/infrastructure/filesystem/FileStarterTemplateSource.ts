import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type {
  StarterTemplateFile,
  StarterTemplateSource,
} from '../../application/ports/templateSource.js';
import { NotFoundError } from '../../domain/errors.js';

export class FileStarterTemplateSource implements StarterTemplateSource {
  constructor(private readonly templatesDir: string) {}

  async loadTemplates(): Promise<StarterTemplateFile[]> {
    if (!existsSync(this.templatesDir)) {
      throw new NotFoundError(`Templates directory not found: ${this.templatesDir}`);
    }

    const entries = await readdir(this.templatesDir);
    const jsonFiles = entries.filter((name) => name.endsWith('.json')).sort();

    const templates: StarterTemplateFile[] = [];
    for (const filename of jsonFiles) {
      const fullPath = path.join(this.templatesDir, filename);
      const rawText = await readFile(fullPath, 'utf-8');
      const content = JSON.parse(rawText) as Record<string, unknown>;
      templates.push({
        filename,
        stem: path.basename(filename, '.json'),
        content,
      });
    }

    return templates;
  }
}
