import type { ComposerConfig } from './composer.types.js';

export interface BundleConfig extends Pick<ComposerConfig, 'toc' | 'sources' | 'maxImports' | 'maxImportBytes'> {
  product: string;
  version: string;
  revision: string;
  source?: string;
  documents: string[];
  entry?: string;
  assets?: { id: string; path: string; variants?: Record<string, string> }[];
  contexts?: Record<string, string>;
}

export interface BundleFile {
  path: string;
  sha256: string;
}

export interface BundleDocument extends BundleFile {
  id: string;
  title: string;
  headings: { text: string; slug: string; depth: number }[];
  toc?: { start: number; end: number };
}

export interface BundleManifest {
  schemaVersion: 1;
  product: string;
  version: string;
  revision: string;
  entry: string;
  documents: BundleDocument[];
  assets: (BundleFile & { id: string; variants: Record<string, BundleFile> })[];
  navigation: { id: string; parent: string | null }[];
  contexts: Record<string, string>;
}

export interface BundleOptions {
  root: string;
  outputDir: string;
  config: BundleConfig;
  dryRun?: boolean;
}
