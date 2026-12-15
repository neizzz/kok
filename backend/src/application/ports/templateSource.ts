export interface StarterTemplateFile {
  filename: string;
  stem: string;
  content: Record<string, unknown>;
}

export interface StarterTemplateSource {
  loadTemplates(): Promise<StarterTemplateFile[]>;
}
