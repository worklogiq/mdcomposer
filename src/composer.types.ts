export interface Diagnostic {
  ruleId: string;
  severity: 'error' | 'warning';
  message: string;
  path?: string;
  line?: number;
  column?: number;
  /** Import sites from the outermost document to the immediate caller. */
  inclusionChain?: { path: string; line: number; column: number }[];
}
export interface RepositorySource {
  repository: string;
  ref: string;
  paths: string[];
  provider?: string;
  /** Allow reviewed content from this source in public documents. */
  publish?: boolean;
  /** Repository-relative link or image targets mapped to reviewed local files. */
  links?: Record<string, string>;
}
export interface SourceAdapter {
  resolve(repository: string, ref: string): Promise<string>;
  read(repository: string, commit: string, file: string): Promise<Uint8Array>;
}
export interface AcquisitionOptions {
  root: string;
  sources: Record<string, RepositorySource>;
  refresh?: boolean;
  adapters?: Record<string, SourceAdapter>;
  githubAuth?: { repository: string; token: string };
}
export interface ComposerConfig {
  toc?: boolean | PageOutline;
  sources?: Record<string, RepositorySource>;
  roots?: string[];
  ignore?: string[];
  audience?: 'all' | 'public' | 'internal';
  defaultAudience?: string;
  requiredMetadata?: string[];
  metadataFormat?: 'comment' | 'frontmatter';
  publicAudience?: string;
  publication?: { requirePublicMarkerForCrossRoot?: boolean };
  maxDepth?: number;
  maxExpansionBytes?: number;
  /** Cumulative include and embed visits per plan, counting every reuse. */
  maxImports?: number;
  /** Cumulative UTF-8 source bytes across all import visits before selection. */
  maxImportBytes?: number;
}
export interface PageOutline {
  minDepth?: number;
  maxDepth?: number;
  minHeadings?: number;
  exclude?: string[];
}
export interface ComposerOptions {
  root: string;
  inputs?: string[];
  config?: ComposerConfig;
}
export type Operation = 'include' | 'embed' | 'index' | 'metadata';
export interface ComposeOptions extends ComposerOptions {
  outputDir?: string;
  operations?: Operation[];
  targetMap?: Record<string, string>;
}
export interface PlannedChange {
  path: string;
  beforeHash: string | null;
  content: string;
}
export interface ComposePlan {
  format: 1;
  root: string;
  sources: Record<string, string>;
  changes: PlannedChange[];
  diagnostics: Diagnostic[];
  operations: Operation[];
}
export interface MetadataResult {
  data: Record<string, unknown>;
  hasMetadata: boolean;
  issues: string[];
}
export interface MarkdownLink {
  destination: string;
  kind: 'link' | 'image' | 'definition' | 'reference';
  referenceKind?: 'link' | 'image';
  line: number;
  column: number;
  start: number;
  end: number;
  unresolvedReference?: string;
}
export interface LintResult { ok: boolean; diagnostics: Diagnostic[] }
export interface ImportRegionIdentity {
  kind: 'include' | 'embed';
  start: number;
  end: number;
  sha256: string;
  directive?: {
    start: number;
    end: number;
    target: string;
  };
}
export interface ImportRegionInspection {
  regions: ImportRegionIdentity[];
  diagnostics: Diagnostic[];
}
