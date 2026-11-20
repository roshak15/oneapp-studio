import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderMermaidSvg, renderMermaidRaster } from '../shared/ui/mermaid';

const mermaid = vi.hoisted(() => ({
  initialize: vi.fn(),
  render: vi.fn().mockResolvedValue({ svg: '<svg />' }),
}));
vi.mock('mermaid', () => ({ default: mermaid }));
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.clearAllMocks(); });

describe('Mermaid raster uses canvas-safe SVG labels', () => {
  it('disables foreignObject labels only when explicitly requested', async () => {
    await renderMermaidSvg('graph LR; A-->B', { htmlLabels: false });
    expect(mermaid.initialize).toHaveBeenLastCalledWith(expect.objectContaining({
      htmlLabels: false, flowchart: { htmlLabels: false },
    }));
    await renderMermaidSvg('graph LR; A-->B');
    expect(mermaid.initialize.mock.lastCall?.[0]).not.toHaveProperty('htmlLabels');
  });

  it('raster requests SVG text labels and cleans up when no SVG is returned', async () => {
    const host = { style: {}, innerHTML: '', querySelector: vi.fn().mockReturnValue(null) };
    const removeChild = vi.fn();
    vi.stubGlobal('document', {
      createElement: () => host,
      body: { appendChild: vi.fn(), removeChild },
    });
    expect(await renderMermaidRaster('graph LR; A-->B', { bgColor: '#fff' })).toBeNull();
    expect(mermaid.initialize).toHaveBeenLastCalledWith(expect.objectContaining({ htmlLabels: false }));
    expect(removeChild).toHaveBeenCalledWith(host);
  });
});
