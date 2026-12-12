import React from 'react';

/**
 * Horizontal space between inline items (links, meta values) in running text.
 * Replaces the old middle-dot separators: 16px of air reads as a break without
 * adding a glyph. Hidden from assistive tech.
 */
export function InlineGap({ width = 16 }: { width?: number }) {
  return <span aria-hidden style={{ display: 'inline-block', width }} />;
}
