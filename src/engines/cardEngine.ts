import JSZip from 'jszip';

export type CardRatioId = '3:4' | '1:1' | '16:9';

export const CARD_RATIOS: {
  id: CardRatioId;
  labelZh: string;
  labelEn: string;
  width: number;
  height: number;
}[] = [
  { id: '3:4', labelZh: '竖版', labelEn: 'Portrait', width: 1080, height: 1440 },
  { id: '1:1', labelZh: '方形', labelEn: 'Square', width: 1080, height: 1080 },
  { id: '16:9', labelZh: '横版', labelEn: 'Landscape', width: 1280, height: 720 },
];

export interface CardTheme {
  id: string;
  nameZh: string;
  nameEn: string;
  pro: boolean;
  bg: string;
  cardBg: string;
  border: string;
  titleColor: string;
  bodyColor: string;
  mutedColor: string;
  accentColor: string;
  pillBg: string;
  pillColor: string;
  quoteBg: string;
}

export const CARD_THEMES: CardTheme[] = [
  {
    id: 'swiss-blue', nameZh: '瑞士蓝', nameEn: 'Swiss Blue', pro: false,
    bg: '#1545d0', cardBg: '#f2f5ff', border: '#c5d1fa', titleColor: '#142656',
    bodyColor: '#293c64', mutedColor: '#4e608a', accentColor: '#1748d0',
    pillBg: '#1748d0', pillColor: '#ffffff', quoteBg: '#e0e8ff',
  },
  {
    id: 'editorial-white', nameZh: '编辑白', nameEn: 'Editorial White', pro: false,
    bg: '#e8e4de', cardBg: '#ffffff', border: '#dbd6ce', titleColor: '#221e1b',
    bodyColor: '#403b35', mutedColor: '#625a51', accentColor: '#9a4130',
    pillBg: '#f4eae5', pillColor: '#873525', quoteBg: '#f7f1ed',
  },
  {
    id: 'finance-green', nameZh: '金融绿', nameEn: 'Finance Green', pro: false,
    bg: '#124735', cardBg: '#eef8ee', border: '#bfd8c3', titleColor: '#143e2d',
    bodyColor: '#294c3b', mutedColor: '#466656', accentColor: '#176342',
    pillBg: '#cfead6', pillColor: '#155239', quoteBg: '#deefe0',
  },
  {
    id: 'midnight-tech', nameZh: '午夜科技', nameEn: 'Midnight Tech', pro: true,
    bg: '#080d19', cardBg: '#111a2c', border: '#34425d', titleColor: '#eff5ff',
    bodyColor: '#d0dcf1', mutedColor: '#a6b6cf', accentColor: '#79e2e9',
    pillBg: '#193b49', pillColor: '#aaf4f4', quoteBg: '#192943',
  },
  {
    id: 'poster-amber', nameZh: '琥珀海报', nameEn: 'Poster Amber', pro: true,
    bg: '#c66815', cardBg: '#fff0cb', border: '#e4b76c', titleColor: '#412509',
    bodyColor: '#573b20', mutedColor: '#72512d', accentColor: '#9c3e09',
    pillBg: '#f7d892', pillColor: '#6d330d', quoteBg: '#fbe2af',
  },
  {
    id: 'apple-slate', nameZh: '极简岩灰', nameEn: 'Apple Slate', pro: true,
    bg: '#8c9aa9', cardBg: '#f5f7f9', border: '#ced6de', titleColor: '#202a35',
    bodyColor: '#354452', mutedColor: '#536474', accentColor: '#3a607e',
    pillBg: '#e0e8ef', pillColor: '#2b4b65', quoteBg: '#e8eef3',
  },
  {
    id: 'ink-paper', nameZh: '墨与纸', nameEn: 'Ink & Paper', pro: true,
    bg: '#342b23', cardBg: '#f5ebd8', border: '#ccb99c', titleColor: '#302317',
    bodyColor: '#4c3c2e', mutedColor: '#6c5947', accentColor: '#825030',
    pillBg: '#e6d6bb', pillColor: '#68432b', quoteBg: '#eee0c5',
  },
  {
    id: 'aurora-indigo', nameZh: '极光靛蓝', nameEn: 'Aurora Indigo', pro: true,
    bg: '#362477', cardBg: '#211a47', border: '#594b8c', titleColor: '#faf2ff',
    bodyColor: '#e5dcff', mutedColor: '#c6b7ea', accentColor: '#dab3ff',
    pillBg: '#4a3272', pillColor: '#f0d6ff', quoteBg: '#312457',
  },
];

export interface CardBlock {
  kind: 'subtitle' | 'bullet' | 'quote' | 'paragraph';
  text: string;
}

export interface CardSlide {
  tag: string;
  title: string;
  blocks: CardBlock[];
}

export interface RenderOptions {
  themeId: string;
  ratioId: CardRatioId;
  author: string;
  showPageNumbers?: boolean;
  previewWatermark?: string;
}

export interface RenderedSlideItem {
  index: number;
  fileName: string;
  width: number;
  height: number;
  blob: Blob;
  previewUrl: string;
}

const formatNumber = (value: number) => String(value).padStart(2, '0');

export function paginateMarkdown(
  input: string,
  maxCharsPerSlide = 260,
  locale: 'zh' | 'en' = 'zh',
): CardSlide[] {
  const defaultTitle = locale === 'en' ? 'Highlights' : '要点速览';
  const contSuffix = locale === 'en' ? ' (cont.)' : ' (续)';
  const limit = Number.isNaN(maxCharsPerSlide) ? 260 : Math.max(1, Math.floor(maxCharsPerSlide));
  const slides: CardSlide[] = [];
  let title = '';
  let tag = '';
  let blocks: CardBlock[] = [];

  function finishSection() {
    if (!title && !tag && !blocks.length) return;
    const first = blocks[0];
    if (!title && first?.kind === 'paragraph') {
      const sentence = first.text.match(/^.*?(?:[。！？]|[.!?](?=\s|$))/u)?.[0];
      const heading = sentence ?? first.text;
      // Long unheaded paragraphs should still be paginated as body text.
      if (heading.length <= limit) {
        title = heading;
        const remainder = first.text.slice(heading.length).trim();
        if (remainder) first.text = remainder;
        else blocks.shift();
      }
    }

    const sectionTitle = title || defaultTitle;
    let pageBlocks: CardBlock[] = [];
    let used = 0;
    let continuation = false;
    function addPage() {
      slides.push({
        tag: tag || `CARD ${formatNumber(slides.length + 1)}`,
        title: continuation ? `${sectionTitle}${contSuffix}` : sectionTitle,
        blocks: pageBlocks,
      });
      continuation = true;
      pageBlocks = [];
      used = 0;
    }

    for (const block of blocks) {
      const characters = Array.from(block.text);
      if (used && used + characters.length > limit) addPage();
      for (let start = 0; start < characters.length;) {
        let end = Math.min(start + limit, characters.length);
        if (end < characters.length) {
          const minimum = start + Math.floor(limit / 2);
          for (let boundary = end; boundary > minimum; boundary--) {
            if (/[\s。！？；，]/u.test(characters[boundary - 1])) {
              end = boundary;
              break;
            }
          }
        }
        const text = characters.slice(start, end).join('').trim();
        if (text) {
          pageBlocks.push({ kind: block.kind, text });
          used += end - start;
        }
        start = end;
        if (start < characters.length && used) addPage();
      }
    }
    if (pageBlocks.length || !continuation) addPage();
    title = '';
    tag = '';
    blocks = [];
  }

  for (const rawLine of input.split(/\r\n?|\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line === '---') {
      finishSection();
      continue;
    }
    const badge = line.match(/^@tag:\s*(.*)$/i);
    const heading = line.match(/^#\s+(.+)$/);
    if (badge) {
      tag = badge[1];
    } else if (heading && !title) {
      title = heading[1];
    } else {
      const marker = line.match(/^(##|[-*]|\d+\.)\s+(.+)$|^(>)\s*(.+)$/);
      if (!marker) blocks.push({ kind: 'paragraph', text: line });
      else if (marker[3]) blocks.push({ kind: 'quote', text: marker[4] });
      else blocks.push({ kind: marker[1] === '##' ? 'subtitle' : 'bullet', text: marker[2] });
    }
  }
  finishSection();
  return slides.length ? slides : [{ tag: 'CARD 01', title: defaultTitle, blocks: [] }];
}

export function wrapTextByWidth(
  text: string,
  maxWidth: number,
  measureWidth: (s: string) => number,
): string[] {
  const lines: string[] = [];
  for (const explicitLine of text.split(/\r\n?|\n/)) {
    const tokens = explicitLine.split(/(\s+|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303f\uff00-\uffef])/u);
    let line = '';
    let space = '';
    for (const token of tokens) {
      if (!token) continue;
      if (/^\s/u.test(token)) {
        space = line ? token : '';
        continue;
      }
      const candidate = line + space + token;
      if (measureWidth(candidate) <= maxWidth) {
        line = candidate;
      } else {
        if (line) lines.push(line);
        line = '';
        if (measureWidth(token) <= maxWidth) {
          line = token;
        } else {
          for (const character of token) {
            if (line && measureWidth(line + character) > maxWidth) {
              lines.push(line);
              line = '';
            }
            line += character;
          }
        }
      }
      space = '';
    }
    lines.push(line);
  }
  return lines;
}

export function renderSlideToCanvas(
  slide: CardSlide,
  index: number,
  total: number,
  options: RenderOptions,
): HTMLCanvasElement {
  const ratio = CARD_RATIOS.find(({ id }) => id === options.ratioId) ?? CARD_RATIOS[0];
  const theme = CARD_THEMES.find(({ id }) => id === options.themeId) ?? CARD_THEMES[0];
  const canvas = document.createElement('canvas');
  canvas.width = ratio.width;
  canvas.height = ratio.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create a 2D canvas context');
  const ctx = context;

  const scale = Math.min(canvas.width / 1080, canvas.height / 900);
  ctx.scale(scale, scale);
  const width = canvas.width / scale;
  const height = canvas.height / scale;
  const frame = 34;
  const left = 88;
  const right = width - left;
  const contentWidth = right - left;
  const footerTop = height - 124;
  const bodyBottom = footerTop - 22;
  const fontFamily = 'system-ui, "Microsoft YaHei", "PingFang SC", sans-serif';

  function fillRect(x: number, y: number, w: number, h: number, color: string, radius = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fill();
  }

  const measure = (text: string) => ctx.measureText(text).width;
  function ellipsize(text: string, maxWidth: number, force = false) {
    if (!force && measure(text) <= maxWidth) return text;
    const chars = Array.from(text.trimEnd());
    let low = 0;
    let high = chars.length;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (measure(chars.slice(0, mid).join('') + '…') <= maxWidth) low = mid;
      else high = mid - 1;
    }
    return chars.slice(0, low).join('').trimEnd() + '…';
  }

  fillRect(0, 0, width, height, theme.bg);
  fillRect(frame, frame, width - frame * 2, height - frame * 2, theme.border, 28);
  fillRect(frame + 2, frame + 2, width - frame * 2 - 4, height - frame * 2 - 4, theme.cardBg, 26);
  ctx.textBaseline = 'middle';

  ctx.font = `700 22px ${fontFamily}`;
  const tag = ellipsize(slide.tag.replace(/\s+/g, ' '), contentWidth - 36);
  fillRect(left, 76, measure(tag) + 36, 44, theme.pillBg, 22);
  ctx.fillStyle = theme.pillColor;
  ctx.fillText(tag, left + 18, 98);

  let y = 150;
  const groups: { kind: 'title' | CardBlock['kind']; text: string }[] = [
    { kind: 'title', text: slide.title },
    ...slide.blocks,
  ];
  const styles = {
    title: { size: 72, weight: 800, height: 86, gap: 26, color: theme.titleColor },
    subtitle: { size: 36, weight: 700, height: 48, gap: 12, color: theme.accentColor },
    bullet: { size: 32, weight: 500, height: 45, gap: 10, color: theme.bodyColor },
    quote: { size: 31, weight: 500, height: 44, gap: 16, color: theme.bodyColor },
    paragraph: { size: 32, weight: 400, height: 45, gap: 16, color: theme.bodyColor },
  };
  for (const [groupIndex, group] of groups.entries()) {
    const style = styles[group.kind];
    const quote = group.kind === 'quote';
    const bullet = group.kind === 'bullet';
    const padding = quote ? 16 : 0;
    const indent = quote ? 28 : bullet ? 34 : 0;
    const textWidth = contentWidth - indent - padding;
    ctx.font = `${style.weight} ${style.size}px ${fontFamily}`;
    const lines = wrapTextByWidth(group.text, textWidth, measure);
    const count = Math.min(lines.length, Math.floor((bodyBottom - y - padding * 2) / style.height));
    if (count < 1) {
      ctx.font = `500 26px ${fontFamily}`;
      ctx.fillStyle = theme.mutedColor;
      ctx.fillText('…', left, Math.min(y + 13, bodyBottom - 13));
      break;
    }
    const boxHeight = count * style.height + padding * 2;
    if (quote) {
      fillRect(left, y, contentWidth, boxHeight, theme.quoteBg, 12);
      fillRect(left, y, 5, boxHeight, theme.accentColor, 2);
    }
    if (bullet) fillRect(left + 4, y + style.height / 2 - 5, 10, 10, theme.accentColor, 5);
    ctx.fillStyle = style.color;
    const next = groups[groupIndex + 1];
    const nextHeight = next ? styles[next.kind].height + (next.kind === 'quote' ? 32 : 0) : 0;
    const overflow = count < lines.length || (next && y + boxHeight + style.gap + nextHeight > bodyBottom);
    for (let lineIndex = 0; lineIndex < count; lineIndex++) {
      const line = ellipsize(lines[lineIndex], textWidth, overflow && lineIndex === count - 1);
      ctx.fillText(line, left + indent, y + padding + (lineIndex + 0.5) * style.height, textWidth);
    }
    if (overflow) break;
    y += boxHeight + style.gap;
  }

  fillRect(left, footerTop, contentWidth, 2, theme.border);
  const page = options.showPageNumbers !== false
    ? `${formatNumber(index + 1)} / ${formatNumber(total)}`
    : '';
  ctx.font = '600 22px monospace';
  const pageWidth = page ? measure(page) + 32 : 0;
  if (page) {
    fillRect(right - pageWidth, footerTop + 19, pageWidth, 40, theme.pillBg, 20);
    ctx.fillStyle = theme.pillColor;
    ctx.fillText(page, right - pageWidth + 16, footerTop + 39);
  }
  ctx.font = `600 24px ${fontFamily}`;
  ctx.fillStyle = theme.mutedColor;
  ctx.fillText(ellipsize(options.author.replace(/\s+/g, ' '), contentWidth - pageWidth - 24), left, footerTop + 39);

  if (options.previewWatermark) {
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = theme.titleColor;
    ctx.font = `800 44px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.translate(width / 2, height / 2);
    ctx.rotate(-Math.PI / 6);
    for (let wy = -height; wy <= height; wy += 240) {
      for (let wx = -width; wx <= width; wx += 480) {
        ctx.fillText(options.previewWatermark, wx, wy);
      }
    }
    ctx.restore();
  }

  return canvas;
}

export async function exportSlidesToZip(
  slides: CardSlide[],
  options: RenderOptions,
): Promise<{ items: RenderedSlideItem[]; zipBlob: Blob }> {
  const zip = new JSZip();
  const items: RenderedSlideItem[] = [];
  try {
    for (const [index, slide] of slides.entries()) {
      const canvas = renderSlideToCanvas(slide, index, slides.length, options);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((png) => {
          if (png) resolve(png);
          else reject(new Error(`Unable to encode card ${index + 1} as PNG`));
        }, 'image/png');
      });
      const fileName = `card-${formatNumber(index + 1)}.png`;
      items.push({
        index, fileName, width: canvas.width, height: canvas.height, blob,
        previewUrl: URL.createObjectURL(blob),
      });
      zip.file(fileName, await blob.arrayBuffer());
    }
    return { items, zipBlob: await zip.generateAsync({ type: 'blob' }) };
  } catch (error) {
    for (const { previewUrl } of items) URL.revokeObjectURL(previewUrl);
    throw error;
  }
}
