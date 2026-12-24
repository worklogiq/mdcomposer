import type { AcquisitionOptions, SourceAdapter } from './composer.types.js';

interface TreeEntry { path: string; mode: string; sha: string; size?: number }

// Walk only the containing directories. GitHub's Contents API can dereference
// symlinks, so require a regular blob at the exact reviewed repository path.
export const githubAdapter = (auth: AcquisitionOptions['githubAuth']): SourceAdapter => {
  const trees = new Map<string, TreeEntry[]>();
  let remaining = 64;
  const request = async (repository: string, endpoint: string, accept: string, limit: number): Promise<Buffer> => {
    if (--remaining < 0) throw new Error('GitHub request limit exceeded.');
    const headers: Record<string, string> = { Accept: `application/vnd.github${accept}` };
    if (auth && repository === auth.repository) headers.Authorization = `Bearer ${auth.token}`;
    const response = await fetch(`https://api.github.com/repos/${repository}/${endpoint}`, {
      headers, redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      throw new Error('GitHub request refused.');
    }
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > limit) throw new Error('GitHub response exceeds size limit.');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  };
  return {
    async resolve(repository, ref) {
      const revision = ref.replace(/^branch:/, 'heads/').replace(/^tag:/, 'tags/');
      return (await request(repository, `commits/${encodeURIComponent(revision)}`, '.sha', 64)).toString().trim();
    },
    async read(repository, commit, file) {
      let sha = commit;
      const parts = file.split('/');
      for (const [index, name] of parts.entries()) {
        const key = repository + '/' + sha;
        if (!trees.has(key)) {
          const raw = await request(repository, `git/trees/${sha}`, '+json', 4 * 1024 * 1024);
          const tree = JSON.parse(raw.toString('utf8'));
          if (tree.truncated !== false || !Array.isArray(tree.tree)) throw new Error('Incomplete GitHub tree.');
          trees.set(key, tree.tree);
        }
        const entries = trees.get(key)!.filter(entry => entry.path === name);
        const entry = entries[0];
        if (entries.length !== 1 || !/^[a-f0-9]{40}$/.test(entry.sha)) throw new Error('Missing or ambiguous GitHub entry.');
        if (index < parts.length - 1 ? entry.mode !== '040000' : !['100644', '100755'].includes(entry.mode)) throw new Error('Unsupported GitHub entry.');
        sha = entry.sha;
      }
      return request(repository, `git/blobs/${sha}`, '.raw+json', 1024 * 1024);
    },
  };
};
