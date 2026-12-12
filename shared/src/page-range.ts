export class PageRangeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PageRangeError';
  }
}

/**
 * Parses a human page selection into 1-based source page numbers, preserving the
 * order the user wrote them in: `"1-4, 2, 9"` -> `[1, 2, 3, 4, 2, 9]`.
 *
 * Accepts `all`, `odd`, `even`, single pages and ranges, mixed and separated by
 * commas or spaces. Out-of-range numbers fail with a message a non-technical
 * user can act on.
 */
export function parsePageRange(input: string, pageCount: number): number[] {
  const raw = (input ?? '').trim().toLowerCase();
  if (pageCount <= 0) {
    throw new PageRangeError('The PDF has no pages to arrange.');
  }
  if (raw === '' || raw === 'all' || raw === '*') {
    return range(1, pageCount);
  }
  if (raw === 'odd') return range(1, pageCount).filter((page) => page % 2 === 1);
  if (raw === 'even') return range(1, pageCount).filter((page) => page % 2 === 0);

  const normalised = raw.replace(/\s*-\s*/g, '-');
  const tokens = normalised.split(/[,;]+|\s+/).filter(Boolean);
  if (tokens.length === 0) {
    throw new PageRangeError('Enter a page selection such as "1-20", "1,3,5" or "odd".');
  }

  const pages: number[] = [];
  for (const token of tokens) {
    if (token === 'odd' || token === 'even') {
      const list = range(1, pageCount).filter((page) =>
        token === 'odd' ? page % 2 === 1 : page % 2 === 0,
      );
      pages.push(...list);
      continue;
    }

    const hyphen = token.match(/^(\d+)\s*-\s*(\d+)$/);
    if (hyphen) {
      const start = Number(hyphen[1]);
      const end = Number(hyphen[2]);
      if (start > end) {
        throw new PageRangeError(
          `Page range "${token}" goes backwards. Use "${end}-${start}" instead.`,
        );
      }
      if (end > pageCount) {
        throw new PageRangeError(`Range "${token}" asks for page ${end}, but the PDF has ${pageCount}.`);
      }
      pages.push(...range(start, end));
      continue;
    }

    const single = token.match(/^(\d+)$/);
    if (single) {
      const page = Number(single[1]);
      if (page < 1) throw new PageRangeError('Pages start at 1, so "0" is not a page.');
      if (page > pageCount) {
        throw new PageRangeError(`Page ${page} does not exist. The PDF has ${pageCount} pages.`);
      }
      pages.push(page);
      continue;
    }

    throw new PageRangeError(
      `"${token}" is not a page or range. Try "1-10", "1,3,5", "odd" or "even".`,
    );
  }

  return pages;
}

export function range(start: number, end: number): number[] {
  const out: number[] = [];
  for (let i = start; i <= end; i += 1) out.push(i);
  return out;
}

/** Compresses `[1,2,3,5]` into `"1-3, 5"` for display. */
export function formatPageList(pages: number[]): string {
  if (pages.length === 0) return 'none';
  const parts: string[] = [];
  let start = pages[0];
  let previous = pages[0];
  for (let i = 1; i <= pages.length; i += 1) {
    const current = pages[i];
    if (current !== previous + 1) {
      parts.push(start === previous ? `${start}` : `${start}-${previous}`);
      start = current;
    }
    previous = current;
  }
  return parts.join(', ');
}

export function validatePageRange(input: string, pageCount: number): string | null {
  try {
    parsePageRange(input, pageCount);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}
