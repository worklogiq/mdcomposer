import type { Diagnostic } from './composer.types.js';

type Frame = { path: string; line: number; column: number };
type Location = Frame & { inclusionChain?: Frame[] };
type Locate = (offset: number) => Location | undefined;
type Edit = { start: number; end: number; length: number; origin?: Locate };

export class CompositionError extends Error {
  constructor(readonly diagnostics: Diagnostic[]) {
    super(diagnostics.map(d => [
      [d.path, d.line, d.column].filter(Boolean).join(':') + ' ' + d.message,
      ...(d.inclusionChain ?? []).map(site => '  included from ' + [site.path, site.line, site.column].join(':')),
    ].join('\n')).join('\n'));
  }
}

export class SourceResolutionError extends Error {}

export class LocatedError extends Error {
  constructor(readonly location: Location, message: string, readonly ruleId = 'composition') { super(message); }
}

const include = (frame: Frame | undefined, source: Location): Location =>
  frame ? { ...source, inclusionChain: [frame, ...source.inclusionChain ?? []] } : source;

// Index of the last boundary at or before offset. Later edits win ties
// when successive deletions collapse multiple boundaries into one.
const preceding = (starts: number[], offset: number): number => {
  let low = -1;
  let high = starts.length;
  while (high - low > 1) {
    const middle = Math.floor((high + low) / 2);
    if (starts[middle] <= offset) low = middle;
    else high = middle;
  }
  return low;
};

const lineStarts = (text: string) => [0, ...Array.from(text.matchAll(/\r\n?|\n/g), match => match.index! + match[0].length)];

// Track UTF-16 offsets through batches of non-overlapping edits. Keep a sparse
// reverse mapping per stage, resolving authored coordinates only on failure.
export class SourceTrace {
  constructor(public locate: Locate) {}

  static authored(path: string, text: string): SourceTrace {
    let starts: number[] | undefined;
    return new SourceTrace(offset => {
      starts ??= lineStarts(text);
      const index = preceding(starts, offset);
      const bom = index === 0 && text.startsWith('\uFEFF') ? 1 : 0;
      return { path, line: index + 1, column: offset - starts[index] + 1 - bom };
    });
  }

  copy(): SourceTrace { return new SourceTrace(this.locate); }

  edit(edits: Edit[]): void {
    if (!edits.length) return;
    const previous = this.locate;
    const starts: number[] = [];
    let delta = 0;
    const editsByOutput = edits.sort((a, b) => a.start - b.start).map(({ start, end, length, origin }) => {
      starts.push(start + delta);
      delta += length - (end - start);
      return { length, origin, delta };
    });
    this.locate = offset => {
      const index = preceding(starts, offset);
      if (index < 0) return previous(offset);
      const edit = editsByOutput[index];
      const relative = offset - starts[index];
      return relative < edit.length ? edit.origin?.(relative) : previous(offset - edit.delta);
    };
  }

  remove(ranges: { start: number; end: number }[]): void {
    this.edit(ranges.map(({ start, end }) => ({ start, end, length: 0 })));
  }

  // Metadata, navigation and outline each replace one contiguous region.
  generated(before: string, after: string): string {
    if (before !== after) {
      let start = 0;
      let tail = 0;
      const limit = Math.min(before.length, after.length);
      while (start < limit && before[start] === after[start]) start++;
      while (tail < limit - start && before.at(-1 - tail) === after.at(-1 - tail)) tail++;
      this.edit([{ start, end: before.length - tail, length: after.length - start - tail }]);
    }
    return after;
  }

  imported(child: SourceTrace, directive: number, prefix: number, payload: string, crlf: boolean): Locate {
    const caller = this.locate;
    const length = payload.length;
    const rendered = crlf ? payload : undefined;
    let starts: number[] | undefined;
    return offset => {
      if (offset < prefix || offset >= prefix + length) return;
      const relative = offset - prefix;
      const extra = rendered ? preceding(starts ??= lineStarts(rendered), relative) : 0;
      const source = child.locate(relative - extra);
      return source && include(caller(directive), source);
    };
  }

  at<T>(offset: number, work: () => T, rule = 'composition'): T {
    try { return work(); }
    catch (error) {
      const frame = this.locate(offset);
      if (!frame) throw error;
      if (error instanceof LocatedError) throw new LocatedError(include(frame, error.location), error.message, error.ruleId);
      throw new LocatedError(frame, error instanceof Error ? error.message : String(error), error instanceof SourceResolutionError ? 'sources' : rule);
    }
  }
}
