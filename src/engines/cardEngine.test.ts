import JSZip from 'jszip';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CARD_RATIOS, CARD_THEMES, exportSlidesToZip, paginateMarkdown, renderSlideToCanvas, wrapTextByWidth,
} from './cardEngine';

describe('card presets', () => {
  it('ships three free and five pro themes with distinct palettes', () => {
    expect(CARD_THEMES.filter(({ pro }) => !pro).map(({ id }) => id)).toEqual([
      'swiss-blue', 'editorial-white', 'finance-green',
    ]);
    expect(CARD_THEMES.filter(({ pro }) => pro).map(({ id }) => id)).toEqual([
      'midnight-tech', 'poster-amber', 'apple-slate', 'ink-paper', 'aurora-indigo',
    ]);
    const palettes = CARD_THEMES.map(({ id, nameZh, nameEn, pro, ...colors }) => {
      expect(id).toMatch(/^[a-z]+-[a-z]+$/);
      expect(nameZh.trim()).not.toBe('');
      expect(nameEn.trim()).not.toBe('');
      expect(typeof pro).toBe('boolean');
      for (const color of Object.values(colors)) expect(color).toMatch(/^#[\da-f]{6}$/i);
      return Object.values(colors).join(',');
    });
    expect(new Set(palettes).size).toBe(8);
  });

  it('uses the exact output dimensions for each ratio', () => {
    expect(CARD_RATIOS.map(({ id, width, height }) => [id, width, height])).toEqual([
      ['3:4', 1080, 1440],
      ['1:1', 1080, 1080],
      ['16:9', 1280, 720],
    ]);
    for (const { labelZh, labelEn } of CARD_RATIOS) {
      expect(labelZh.trim()).not.toBe('');
      expect(labelEn.trim()).not.toBe('');
    }
  });
});

describe('paginateMarkdown', () => {
  it('splits only standalone separators and ignores empty sections', () => {
    const input = '---\r\n# 第一张\r\n甲 --- 乙\r\n  ---  \r\n---\r\n# 第二张\r\n正文\r\n---';
    expect(paginateMarkdown(input)).toEqual([
      { tag: 'CARD 01', title: '第一张', blocks: [{ kind: 'paragraph', text: '甲 --- 乙' }] },
      { tag: 'CARD 02', title: '第二张', blocks: [{ kind: 'paragraph', text: '正文' }] },
    ]);
  });

  it('parses the tag, title, subheading, bullet markers, quote and paragraph in order', () => {
    const input = '@tag: 编辑手记\n# 标题\n## 小标题\n- 第一条\n* 第二条\n12. 第三条\n> 引文\n正文';
    expect(paginateMarkdown(input)).toEqual([{
      tag: '编辑手记',
      title: '标题',
      blocks: [
        { kind: 'subtitle', text: '小标题' },
        { kind: 'bullet', text: '第一条' },
        { kind: 'bullet', text: '第二条' },
        { kind: 'bullet', text: '第三条' },
        { kind: 'quote', text: '引文' },
        { kind: 'paragraph', text: '正文' },
      ],
    }]);
  });

  it('promotes the first sentence or line and keeps the remaining content', () => {
    expect(paginateMarkdown('开场。后续正文\n- 要点\n---\nA plain title\nBody')).toEqual([
      {
        tag: 'CARD 01',
        title: '开场。',
        blocks: [{ kind: 'paragraph', text: '后续正文' }, { kind: 'bullet', text: '要点' }],
      },
      { tag: 'CARD 02', title: 'A plain title', blocks: [{ kind: 'paragraph', text: 'Body' }] },
    ]);
  });

  it('keeps whole blocks at the exact character limit and continues in order', () => {
    expect(paginateMarkdown('# 标题\n- 甲乙\n> 丙丁\n戊己\n---\n# 新标题', 4)).toEqual([
      {
        tag: 'CARD 01',
        title: '标题',
        blocks: [{ kind: 'bullet', text: '甲乙' }, { kind: 'quote', text: '丙丁' }],
      },
      { tag: 'CARD 02', title: '标题 (续)', blocks: [{ kind: 'paragraph', text: '戊己' }] },
      { tag: 'CARD 03', title: '新标题', blocks: [] },
    ]);
  });

  it('splits an oversized block and preserves its kind and explicit tag', () => {
    const slides = paginateMarkdown('@tag: 摘录\n# 标题\n> 甲乙丙丁戊己庚辛壬癸', 4);
    expect(slides.map(({ title }) => title)).toEqual(['标题', '标题 (续)', '标题 (续)']);
    expect(slides.every(({ tag }) => tag === '摘录')).toBe(true);
    expect(slides.flatMap(({ blocks }) => blocks)).toEqual([
      { kind: 'quote', text: '甲乙丙丁' },
      { kind: 'quote', text: '戊己庚辛' },
      { kind: 'quote', text: '壬癸' },
    ]);
  });

  it('paginates a long unheaded paragraph with the default limit without losing text', () => {
    const input = '长'.repeat(561);
    const slides = paginateMarkdown(input);
    expect(slides.map(({ blocks }) => blocks[0].text.length)).toEqual([260, 260, 41]);
    expect(slides.flatMap(({ blocks }) => blocks.map(({ text }) => text)).join('')).toBe(input);
  });

  it('keeps the first structured block when using the fallback title', () => {
    expect(paginateMarkdown('> 引文')).toEqual([{
      tag: 'CARD 01', title: '要点速览', blocks: [{ kind: 'quote', text: '引文' }],
    }]);
  });

  it.each(['', ' \n\t', '---\n --- '])('returns one fallback slide for %j', (input) => {
    expect(paginateMarkdown(input)).toEqual([{ tag: 'CARD 01', title: '要点速览', blocks: [] }]);
  });
});

describe('wrapTextByWidth', () => {
  const measure = (text: string) => Array.from(text).length;

  it('wraps Chinese per character', () => {
    expect(wrapTextByWidth('你好世界今天', 4, measure)).toEqual(['你好世界', '今天']);
  });

  it('keeps English and numeric words intact when they can fit', () => {
    expect(wrapTextByWidth('alpha beta 1234', 7, measure)).toEqual(['alpha', 'beta', '1234']);
    expect(wrapTextByWidth('alpha beta', 10, measure)).toEqual(['alpha beta']);
  });

  it('uses the supplied measurement for mixed-width CJK and Latin text', () => {
    const mixedWidth = (text: string) => Array.from(text).reduce(
      (width, char) => width + (/\p{Script=Han}/u.test(char) ? 2 : 1),
      0,
    );
    expect(wrapTextByWidth('你好ABC世界 42', 6, mixedWidth)).toEqual(['你好', 'ABC世', '界 42']);
  });

  it('splits an overlong word and keeps its remaining characters on the next line', () => {
    expect(wrapTextByWidth('abcdefgh xy', 4, measure)).toEqual(['abcd', 'efgh', 'xy']);
    expect(wrapTextByWidth('abcdef x', 4, measure)).toEqual(['abcd', 'ef x']);
  });

  it('always advances when a character is wider than the line', () => {
    expect(wrapTextByWidth('A😀中', 0, measure)).toEqual(['A', '😀', '中']);
  });

  it('preserves explicit line breaks, including blank and trailing lines', () => {
    expect(wrapTextByWidth('one\r\n\n你好世界\n', 3, measure)).toEqual(['one', '', '你好世', '界', '']);
    expect(wrapTextByWidth('', 3, measure)).toEqual(['']);
  });
});

describe('canvas rendering and ZIP export with browser APIs stubbed', () => {
  const options = { themeId: 'swiss-blue', ratioId: '16:9', author: '作者' } as const;
  const slides = paginateMarkdown('# 第一张\n正文\n---\n# 第二张\n> 引文');

  function stubCanvas() {
    const context = {
      scale: vi.fn(),
      beginPath: vi.fn(),
      roundRect: vi.fn(),
      fill: vi.fn(),
      fillText: vi.fn<CanvasRenderingContext2D['fillText']>(),
      measureText: (text: string) => ({ width: Array.from(text).length * 20 }),
    };
    const png = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    const toBlob = vi.fn((callback: BlobCallback, _type: string) => callback(png));
    vi.stubGlobal('document', {
      createElement: vi.fn(() => ({ getContext: () => context, toBlob })),
    });
    return { context, toBlob, png };
  }

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders at the selected dimensions and clips long text above the footer', () => {
    const { context } = stubCanvas();
    const canvas = renderSlideToCanvas({ ...slides[0], title: '长'.repeat(1000) }, 0, 2, options);
    expect([canvas.width, canvas.height]).toEqual([1280, 720]);
    expect(context.fillText.mock.calls.some(([text]) => text.endsWith('…'))).toBe(true);
    expect(context.fillText).toHaveBeenCalledWith('01 / 02', expect.any(Number), expect.any(Number));
    expect(context.fillText).toHaveBeenCalledWith('作者', expect.any(Number), expect.any(Number));

    context.fillText.mockClear();
    renderSlideToCanvas(slides[0], 0, 2, { ...options, showPageNumbers: false });
    expect(context.fillText.mock.calls.map(([text]) => text)).not.toContain('01 / 02');
  });

  it('encodes each slide as PNG and packs the numbered files in the ZIP', async () => {
    const { toBlob, png } = stubCanvas();
    vi.spyOn(URL, 'createObjectURL').mockReturnValueOnce('blob:first').mockReturnValueOnce('blob:second');
    const { items, zipBlob } = await exportSlidesToZip(slides, options);
    expect(items).toEqual([
      { index: 0, fileName: 'card-01.png', width: 1280, height: 720, blob: png, previewUrl: 'blob:first' },
      { index: 1, fileName: 'card-02.png', width: 1280, height: 720, blob: png, previewUrl: 'blob:second' },
    ]);
    expect(toBlob.mock.calls.map(([, type]) => type)).toEqual(['image/png', 'image/png']);
    const zip = await JSZip.loadAsync(await zipBlob.arrayBuffer());
    expect(Object.keys(zip.files)).toEqual(['card-01.png', 'card-02.png']);
    for (const item of items) {
      expect(await zip.file(item.fileName)?.async('uint8array')).toEqual(new Uint8Array(await png.arrayBuffer()));
    }
  });

  it('revokes previews from earlier slides if later PNG encoding fails', async () => {
    const { toBlob, png } = stubCanvas();
    toBlob.mockImplementationOnce((callback) => callback(png));
    toBlob.mockImplementationOnce((callback) => callback(null));
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:first');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    await expect(exportSlidesToZip(slides, options)).rejects.toThrow('Unable to encode card 2 as PNG');
    expect(revoke).toHaveBeenCalledExactlyOnceWith('blob:first');
  });
});
