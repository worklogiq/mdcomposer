type Frame = { path: string; line: number; column: number };
type Location = Frame & { inclusionChain?: Frame[] };
type Locate = (offset: number) => Location | undefined;
type Edit = { start: number; end: number; length: number; origin?: Locate };

export class SourceResolutionError extends Error {}

export class LocatedError extends Error {
  constructor(readonly location: Location, message: string, readonly ruleId = 'composition') { super(message); }
}

const include = (frame: Frame | undefined, source: Location): Location =>
  frame ? { ...source, inclusionChain: [frame, ...source.inclusionChain ?? []] } : source;

// Track UTF-16 offsets through batches of non-overlapping edits. Keep a sparse
// reverse mapping per stage, resolving authored coordinates only on failure.
export class SourceTrace {
  constructor(public locate: Locate) {}

  static authored(path: string, text: string): SourceTrace {
    let starts: number[] | undefined;
    return new SourceTrace(offset => {
      starts ??= [text.startsWith('\uFEFF') ? 1 : 0, ...Array.from(text.matchAll(/\r\n?|\n/g), match => match.index! + match[0].length)];
      let low = 0;
      let high = starts.length;
      while (high - low > 1) {
        const middle = Math.floor((high + low) / 2);
        if (starts[middle] <= offset) low = middle;
        else high = middle;
      }
      return { path, line: low + 1, column: offset - starts[low] + 1 };
    });
  }

  copy(): SourceTrace { return new SourceTrace(this.locate); }

  edit(edits: Edit[]): void {
    if (!edits.length) return;
    const previous = this.locate;
    const sorted = [...edits].sort((a, b) => a.start - b.start);
    this.locate = offset => {
      for (const edit of sorted) {
        if (offset < edit.start) break;
        if (offset < edit.start + edit.length) return edit.origin?.(offset - edit.start);
        offset += edit.end - edit.start - edit.length;
      }
      return previous(offset);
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
    return offset => {
      if (offset < prefix || offset >= prefix + payload.length) return;
      const relative = offset - prefix;
      const source = child.locate(crlf ? payload.slice(0, relative).replace(/\r\n/g, '\n').length : relative);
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
