type Box = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;

export function score(a: Box, b: Box, key: string) {
  const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
  const dx = b.left - a.left + (b.width - a.width) / 2;
  const dy = b.top - a.top + (b.height - a.height) / 2;
  const forward = (horizontal ? dx : dy) * (key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1);
  const cross = Math.abs(horizontal ? dy : dx);
  const overlap = horizontal ? (a.height + b.height) / 2 : (a.width + b.width) / 2;
  if (forward < 1 || (cross >= overlap && forward < cross / 2)) return Infinity;
  return forward + cross * 2 + (cross >= overlap ? 10000 : 0);
}
