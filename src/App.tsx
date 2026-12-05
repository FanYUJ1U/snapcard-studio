import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Globe, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { ProModal } from './components/ProModal';
import {
  CARD_RATIOS,
  CARD_THEMES,
  exportSlidesToZip,
  paginateMarkdown,
  renderSlideToCanvas,
  type CardRatioId,
  type CardSlide
} from './engines/cardEngine';
import { triggerBlobDownload } from './lib/download';
import { FREE_LIMITS, getLicenseStatus } from './lib/license';

const SAMPLE_MARKDOWN_ZH = `@tag: 效率干货
# 别再手动排图文了！10秒出整套小红书卡片
## 写完直接导高清 PNG，闲鱼/小红书通用

- 告别 PS/美图秀秀反复调字号、对齐、换配色
- 输入 Markdown 文本，自动分页生成 3:4 竖屏金卡
- 纯本地 Canvas 渲染，断网也能秒出无水印原图

> 提示：用三条短横线 --- 就能手动切分下一张卡片！

---
@tag: 痛点拆解
# 为什么排版好看的笔记点击率高 3 倍？
## 信息结构决定用户会不会停下来看

- 封面要有清晰大标题 + 副标题反差
- 正文卡片每页只讲 1 个核心结论，留白充足
- 统一字体层级和页码角标（02 / 04），读者更愿意划完

---
@tag: 实操步骤
# 3 步做完一整套爆款图文
1. 左侧粘贴大纲或直接修改这份示例文案
2. 选择「3:4 小红书」比例与高转化主题配色
3. 点击右上角「打包下载全部 PNG (ZIP)」直接上传发布

> 100% 纯本地运行：文案与图片绝不上传服务器，断网也能导出无水印原图。`;

const SAMPLE_MARKDOWN_EN = `@tag: WORKFLOW
# Turn Plain Notes into Crisp Carousel Cards
## Zero design tools needed · Instant PNG & ZIP export

- Automatic pagination by --- dividers or text length
- Built-in 3:4, 1:1, and 16:9 social media ratios
- 100% local Canvas rendering — zero cloud uploads

> Tip: Separate slides cleanly with --- on its own line.

---
@tag: STRUCTURE
# Why Structured Carousels Convert Better
- Bold headline + crisp subtitle sets instant context
- One clear takeaway per card keeps readers swiping
- Consistent theme & page badges build visual trust`;

function SlideCanvasView({
  slide,
  index,
  total,
  themeId,
  ratioId,
  author,
  previewWatermark
}: {
  slide: CardSlide;
  index: number;
  total: number;
  themeId: string;
  ratioId: CardRatioId;
  author: string;
  previewWatermark?: string;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const canvas = renderSlideToCanvas(slide, index, total, {
      themeId,
      ratioId,
      author,
      showPageNumbers: true,
      previewWatermark
    });
    canvas.className = 'card-preview-img';
    host.replaceChildren(canvas);
  }, [slide, index, total, themeId, ratioId, author, previewWatermark]);

  return <div ref={hostRef} />;
}

export function App() {
  const [locale, setLocale] = useState<'zh' | 'en'>('zh');
  const [markdown, setMarkdown] = useState(SAMPLE_MARKDOWN_ZH);
  const [author, setAuthor] = useState('@本地方盒效率工坊');
  const [ratioId, setRatioId] = useState<CardRatioId>('3:4');
  const [themeId, setThemeId] = useState<string>('swiss-blue');
  const [licenseStatus, setLicenseStatus] = useState(() => getLicenseStatus());
  const [proModalOpen, setProModalOpen] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const exportRevisionRef = useRef(0);

  const isZh = locale === 'zh';
  const slides = useMemo(() => paginateMarkdown(markdown, 260, locale), [markdown, locale]);
  const selectedTheme = useMemo(
    () => CARD_THEMES.find((t) => t.id === themeId) ?? CARD_THEMES[0],
    [themeId]
  );

  const isFreeTheme = (FREE_LIMITS.freeThemeIds as readonly string[]).includes(selectedTheme.id);
  const limitBlocked =
    !licenseStatus.active &&
    (slides.length > FREE_LIMITS.maxSlides || !isFreeTheme);

  useEffect(() => {
    exportRevisionRef.current += 1;
  }, [markdown, author, ratioId, selectedTheme.id, licenseStatus.active]);

  useEffect(() => {
    return () => {
      exportRevisionRef.current += 1;
    };
  }, []);

  function toggleLocale() {
    const next = locale === 'zh' ? 'en' : 'zh';
    setLocale(next);
    if (next === 'en') {
      if (markdown === SAMPLE_MARKDOWN_ZH) setMarkdown(SAMPLE_MARKDOWN_EN);
      if (author === '@本地方盒效率工坊') setAuthor('@SnapCardStudio');
    } else {
      if (markdown === SAMPLE_MARKDOWN_EN) setMarkdown(SAMPLE_MARKDOWN_ZH);
      if (author === '@SnapCardStudio') setAuthor('@本地方盒效率工坊');
    }
  }

  function handleDownloadSingle(index: number) {
    if (limitBlocked) {
      setProModalOpen(true);
      return;
    }
    const myRev = exportRevisionRef.current;
    const canvas = renderSlideToCanvas(slides[index], index, slides.length, {
      themeId: selectedTheme.id,
      ratioId,
      author,
      showPageNumbers: true
    });
    canvas.toBlob((blob) => {
      if (blob && myRev === exportRevisionRef.current) {
        triggerBlobDownload(blob, `snapcard-${String(index + 1).padStart(2, '0')}.png`, 'image/png');
      }
    }, 'image/png');
  }

  async function handleExportZip() {
    if (limitBlocked || exportBusy) return;
    const myRev = exportRevisionRef.current;
    setExportBusy(true);
    setErrorMsg(null);
    try {
      const { items, zipBlob } = await exportSlidesToZip(slides, {
        themeId: selectedTheme.id,
        ratioId,
        author,
        showPageNumbers: true
      });
      for (const item of items) URL.revokeObjectURL(item.previewUrl);
      if (myRev !== exportRevisionRef.current) return;
      triggerBlobDownload(zipBlob, 'SnapCard-Export.zip', 'application/zip');
    } catch (err) {
      if (myRev === exportRevisionRef.current) {
        setErrorMsg(err instanceof Error ? err.message : String(err));
      }
    } finally {
      setExportBusy(false);
    }
  }

  const planText = licenseStatus.preset
    ? isZh
      ? '离线买断 Pro 版'
      : 'Offline Pro'
    : licenseStatus.active
      ? isZh
        ? 'Pro 已激活'
        : 'Pro Active'
      : isZh
        ? '免费体验版'
        : 'Free Trial';

  return (
    <div className="studio-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">SC</div>
          <div>
            <div className="brand-title">
              {isZh ? '轻卡工坊 · SnapCard Studio' : 'SnapCard Studio'}
            </div>
            <div className="brand-sub">
              {isZh
                ? '文字一键生成小红书 / 闲鱼 / 公众号高清图文卡片'
                : 'Turn Markdown & notes into crisp carousel PNGs offline'}
            </div>
          </div>
        </div>

        <div className="topbar-right">
          <span className="pill-safe">
            <ShieldCheck size={14} />
            <span>{isZh ? '100% 纯本地渲染 · 不上传' : '100% Local · Offline'}</span>
          </span>
          <button
            type="button"
            className={`btn btn-sm ${licenseStatus.active ? '' : 'btn-primary'}`}
            onClick={() => setProModalOpen(true)}
          >
            <KeyRound size={14} />
            <span>{planText}</span>
          </button>
          <button type="button" className="btn btn-sm" onClick={toggleLocale}>
            <Globe size={14} />
            <span>{isZh ? 'EN' : '中文'}</span>
          </button>
        </div>
      </header>

      <main className="workspace">
        <section className="panel control-stack">
          <div>
            <div className="field-label">
              <span>{isZh ? '卡片文案（支持 # 标题、- 列表、> 引用、--- 分页）' : 'Card Copy (Markdown)'}</span>
              <span style={{ fontWeight: 500, color: '#64748B' }}>
                {slides.length} {isZh ? '页' : 'slides'}
              </span>
            </div>
            <textarea
              className="textarea"
              value={markdown}
              onChange={(e) => setMarkdown(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="author-input" className="field-label">
              <span>{isZh ? '底部账号 / 水印署名' : 'Footer Handle / Signature'}</span>
            </label>
            <input
              id="author-input"
              type="text"
              className="input"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
            />
          </div>

          <div>
            <div className="field-label">
              <span>{isZh ? '画幅比例' : 'Aspect Ratio'}</span>
            </div>
            <div className="ratio-row">
              {CARD_RATIOS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className={`ratio-btn ${ratioId === r.id ? 'active' : ''}`}
                  onClick={() => setRatioId(r.id)}
                >
                  <div>{isZh ? r.labelZh : r.labelEn}</div>
                  <div style={{ fontSize: 10.5, color: '#64748B' }}>
                    {r.width}×{r.height}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="field-label">
              <span>{isZh ? '高点击配色主题（8 套）' : 'Themes (8 presets)'}</span>
            </div>
            <div className="theme-grid">
              {CARD_THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  className={`theme-chip ${themeId === theme.id ? 'active' : ''}`}
                  onClick={() => setThemeId(theme.id)}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <span
                      className="theme-swatch"
                      style={{ background: theme.bg, borderColor: theme.accentColor }}
                    />
                    <span>{isZh ? theme.nameZh : theme.nameEn}</span>
                  </span>
                  {theme.pro && !licenseStatus.active && (
                    <span className="pro-tag">
                      <Lock size={10} style={{ verticalAlign: 'middle' }} /> PRO
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="preview-header">
            <div>
              <strong style={{ fontSize: 15 }}>
                {isZh ? `实时预览（共 ${slides.length} 张高清卡片）` : `Live Preview (${slides.length} slides)`}
              </strong>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              disabled={exportBusy || limitBlocked}
              onClick={handleExportZip}
            >
              <Download size={15} />
              <span>
                {exportBusy
                  ? isZh
                    ? '正在打包...'
                    : 'Packing...'
                  : isZh
                    ? '打包下载全部 PNG (ZIP)'
                    : 'Export All PNGs (ZIP)'}
              </span>
            </button>
          </div>

          {limitBlocked && (
            <div className="banner banner-warn" style={{ marginBottom: 14 }}>
              <span>
                {isZh
                  ? `免费体验版限制：最多导出 ${FREE_LIMITS.maxSlides} 张卡片且仅含 3 套基础主题（当前 ${slides.length} 张 / ${selectedTheme.nameZh}）。`
                  : `Free Trial allows up to ${FREE_LIMITS.maxSlides} slides and 3 basic themes.`}
              </span>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => setProModalOpen(true)}>
                {isZh ? '解锁 Pro' : 'Unlock Pro'}
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="banner banner-err" style={{ marginBottom: 14 }}>
              {errorMsg}
            </div>
          )}

          <div className="cards-grid">
            {slides.map((slide, idx) => (
              <div key={`${idx}-${slide.title}`} className="card-preview-item">
                <SlideCanvasView
                  slide={slide}
                  index={idx}
                  total={slides.length}
                  themeId={selectedTheme.id}
                  ratioId={ratioId}
                  author={author}
                  previewWatermark={limitBlocked ? 'SnapCard Preview' : undefined}
                />
                <div className="card-preview-foot">
                  <span>
                    #{String(idx + 1).padStart(2, '0')} · {slide.title.slice(0, 14)}
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={limitBlocked}
                    onClick={() => handleDownloadSingle(idx)}
                  >
                    <Download size={12} />
                    <span>PNG</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <ProModal
        open={proModalOpen}
        onClose={() => setProModalOpen(false)}
        locale={locale}
        licenseStatus={licenseStatus}
        onLicenseChange={() => setLicenseStatus(getLicenseStatus())}
      />
    </div>
  );
}

export default App;
