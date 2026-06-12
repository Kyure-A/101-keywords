import {
  Check,
  ClipboardPaste,
  Download,
  FileText,
  FolderCog,
  GripVertical,
  Keyboard,
  ListTree,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Trash2,
  X,
} from "lucide-react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  createInitialData,
  normalizeData,
  TARGET_COUNT,
} from "./data";
import { createSeedData } from "./seed";
import type {
  Category,
  DocumentData,
  EditorView,
  Keyword,
  KeywordFilter,
} from "./types";

const STORAGE_KEY = "pixiv-101-keywords:data:v1";
const A4_WIDTH = 1123;
const A4_HEIGHT = 794;
const PREVIEW_COLUMN_COUNT = 6;
const PREVIEW_GROUP_SIZE = 10;

const loadSavedData = (): DocumentData => {
  if (
    import.meta.env.DEV &&
    new URLSearchParams(window.location.search).get("seed") === "1"
  ) {
    return createSeedData();
  }

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? normalizeData(JSON.parse(saved) as DocumentData) : createInitialData();
  } catch {
    return createInitialData();
  }
};

const normalizeKeyword = (value: string) =>
  value.trim().replace(/\s+/g, " ").toLocaleLowerCase("ja");

const stripScrapboxSyntax = (value: string) =>
  value
    .trim()
    .replace(/^\s*[-*]\s+/, "")
    .replace(/\[([^\]]+)\]/g, "$1")
    .replace(/\s+/g, " ");

const safeFileName = (value: string) =>
  value
    .trim()
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, "_") || "101-keywords";

type PreviewGroup = {
  id: string;
  label: string;
  color: string;
  keywords: Keyword[];
};

const splitPreviewGroups = (
  categories: Category[],
  keywords: Keyword[],
): PreviewGroup[] =>
  categories.flatMap((category) => {
    const entries = keywords.filter(
      (keyword) => keyword.categoryId === category.id && keyword.text.trim(),
    );
    const chunks: PreviewGroup[] = [];
    for (let index = 0; index < entries.length; index += PREVIEW_GROUP_SIZE) {
      chunks.push({
        id: `${category.id}-${index}`,
        label: index === 0 ? category.name : `${category.name}（続き）`,
        color: category.color,
        keywords: entries.slice(index, index + PREVIEW_GROUP_SIZE),
      });
    }
    return chunks;
  });

const estimateGroupWeight = (group: PreviewGroup) =>
  group.keywords.reduce(
    (weight, keyword) =>
      weight + Math.max(1, Math.ceil([...keyword.text].length / 16)),
    0,
  ) + 2.2;

const distributeGroups = (groups: PreviewGroup[]) => {
  if (!groups.length) {
    return Array.from({ length: PREVIEW_COLUMN_COUNT }, () => []);
  }

  const columnCount = Math.min(PREVIEW_COLUMN_COUNT, groups.length);
  const prefixWeights = [0];
  groups.forEach((group) => {
    prefixWeights.push(
      prefixWeights[prefixWeights.length - 1] + estimateGroupWeight(group),
    );
  });

  const best = Array.from({ length: columnCount + 1 }, () =>
    Array(groups.length + 1).fill(Number.POSITIVE_INFINITY),
  );
  const splitAt = Array.from({ length: columnCount + 1 }, () =>
    Array(groups.length + 1).fill(-1),
  );
  best[0][0] = 0;

  for (let columns = 1; columns <= columnCount; columns += 1) {
    for (let end = columns; end <= groups.length; end += 1) {
      for (let start = columns - 1; start < end; start += 1) {
        const columnWeight = prefixWeights[end] - prefixWeights[start];
        const candidate = Math.max(best[columns - 1][start], columnWeight);
        if (candidate < best[columns][end]) {
          best[columns][end] = candidate;
          splitAt[columns][end] = start;
        }
      }
    }
  }

  const columns: PreviewGroup[][] = [];
  let end = groups.length;
  for (let column = columnCount; column > 0; column -= 1) {
    const start = splitAt[column][end];
    columns.unshift(groups.slice(start, end));
    end = start;
  }

  while (columns.length < PREVIEW_COLUMN_COUNT) columns.push([]);
  return columns;
};

type SortableKeywordRowProps = {
  categories: Category[];
  category?: Category;
  duplicate: boolean;
  index: number;
  keyword: Keyword;
  onUpdate: (index: number, patch: Partial<Keyword>) => void;
};

function SortableKeywordRow({
  categories,
  category,
  duplicate,
  index,
  keyword,
  onUpdate,
}: SortableKeywordRowProps) {
  const {
    attributes,
    isDragging,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: keyword.id });

  return (
    <div
      ref={setNodeRef}
      className={`keyword-row ${duplicate ? "duplicate" : ""} ${
        isDragging ? "dragging" : ""
      }`}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
    >
      <button
        ref={setActivatorNodeRef}
        className="drag-handle"
        type="button"
        title="ドラッグして並べ替え"
        aria-label={`${index + 1}番目のキーワードを並べ替え`}
        {...attributes}
        {...listeners}
      >
        <GripVertical size={16} />
      </button>
      <span
        className="category-dot"
        style={{ background: category?.color }}
        aria-hidden="true"
      />
      <input
        className="keyword-input"
        value={keyword.text}
        onChange={(event) => onUpdate(index, { text: event.target.value })}
        placeholder="キーワード"
        aria-label={`${index + 1}番目のキーワード`}
      />
      <select
        value={keyword.categoryId}
        onChange={(event) =>
          onUpdate(index, {
            categoryId: event.target.value,
          })
        }
        aria-label={`${index + 1}番目のカテゴリ`}
      >
        {categories.map((item) => (
          <option value={item.id} key={item.id}>
            {item.name}
          </option>
        ))}
      </select>
      <div className="row-actions">
        <button
          type="button"
          onClick={() => onUpdate(index, { text: "" })}
          disabled={!keyword.text}
          title="入力を消去"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}

function App() {
  const [data, setData] = useState<DocumentData>(loadSavedData);
  const [view, setView] = useState<EditorView>("keywords");
  const [filter, setFilter] = useState<KeywordFilter>("all");
  const [query, setQuery] = useState("");
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [bulkCategory, setBulkCategory] = useState(data.categories[0].id);
  const [saved, setSaved] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [previewScale, setPreviewScale] = useState(0.72);
  const previewRef = useRef<HTMLDivElement>(null);
  const previewAreaRef = useRef<HTMLDivElement>(null);

  const filledKeywords = useMemo(
    () => data.keywords.filter((keyword) => keyword.text.trim()),
    [data.keywords],
  );

  const duplicateValues = useMemo(() => {
    const counts = new Map<string, number>();
    filledKeywords.forEach((keyword) => {
      const normalized = normalizeKeyword(keyword.text);
      counts.set(normalized, (counts.get(normalized) || 0) + 1);
    });
    return new Set(
      [...counts.entries()]
        .filter(([, count]) => count > 1)
        .map(([value]) => value),
    );
  }, [filledKeywords]);

  const filteredKeywords = useMemo(() => {
    const normalizedQuery = normalizeKeyword(query);
    return data.keywords
      .map((keyword, index) => ({ keyword, index }))
      .filter(({ keyword }) => {
        const text = keyword.text.trim();
        const matchesQuery =
          !normalizedQuery ||
          normalizeKeyword(text).includes(normalizedQuery) ||
          data.categories
            .find((category) => category.id === keyword.categoryId)
            ?.name.toLocaleLowerCase("ja")
            .includes(normalizedQuery);

        if (!matchesQuery) return false;
        if (filter === "filled") return Boolean(text);
        if (filter === "empty") return !text;
        if (filter === "duplicates") {
          return Boolean(text) && duplicateValues.has(normalizeKeyword(text));
        }
        return true;
      });
  }, [data.categories, data.keywords, duplicateValues, filter, query]);

  const previewColumns = useMemo(
    () => distributeGroups(splitPreviewGroups(data.categories, data.keywords)),
    [data.categories, data.keywords],
  );
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  useEffect(() => {
    setSaved(false);
    const timeout = window.setTimeout(() => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      setSaved(true);
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [data]);

  useEffect(() => {
    const resize = () => {
      const width = previewAreaRef.current?.clientWidth || 900;
      setPreviewScale(Math.min(0.82, Math.max(0.32, (width - 48) / A4_WIDTH)));
    };
    resize();
    const observer = new ResizeObserver(resize);
    if (previewAreaRef.current) observer.observe(previewAreaRef.current);
    return () => observer.disconnect();
  }, []);

  const updateKeyword = (index: number, patch: Partial<Keyword>) => {
    setData((current) => ({
      ...current,
      keywords: current.keywords.map((keyword, keywordIndex) =>
        keywordIndex === index ? { ...keyword, ...patch } : keyword,
      ),
    }));
  };

  const reorderKeywords = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    setData((current) => {
      const previousIndex = current.keywords.findIndex(
        (keyword) => keyword.id === active.id,
      );
      const nextIndex = current.keywords.findIndex(
        (keyword) => keyword.id === over.id,
      );
      if (previousIndex < 0 || nextIndex < 0) return current;
      return {
        ...current,
        keywords: arrayMove(current.keywords, previousIndex, nextIndex),
      };
    });
  };

  const sortKeywordsByCategory = () => {
    setData((current) => {
      const categoryOrder = new Map(
        current.categories.map((category, index) => [category.id, index]),
      );
      const filled = current.keywords
        .map((keyword, index) => ({ keyword, index }))
        .filter(({ keyword }) => keyword.text.trim())
        .sort(
          (left, right) =>
            (categoryOrder.get(left.keyword.categoryId) ??
              current.categories.length) -
              (categoryOrder.get(right.keyword.categoryId) ??
                current.categories.length) ||
            left.index - right.index,
        )
        .map(({ keyword }) => keyword);
      const empty = current.keywords.filter(
        (keyword) => !keyword.text.trim(),
      );
      return { ...current, keywords: [...filled, ...empty] };
    });
  };

  const updateCategory = (id: string, patch: Partial<Category>) => {
    setData((current) => ({
      ...current,
      categories: current.categories.map((category) =>
        category.id === id ? { ...category, ...patch } : category,
      ),
    }));
  };

  const addCategory = () => {
    const category: Category = {
      id: crypto.randomUUID(),
      name: "新しいカテゴリ",
      color: "#64748b",
    };
    setData((current) => ({
      ...current,
      categories: [...current.categories, category],
    }));
    setBulkCategory(category.id);
  };

  const removeCategory = (id: string) => {
    if (data.categories.length === 1) return;
    const fallback = data.categories.find((category) => category.id !== id)!;
    setData((current) => ({
      ...current,
      categories: current.categories.filter((category) => category.id !== id),
      keywords: current.keywords.map((keyword) =>
        keyword.categoryId === id
          ? { ...keyword, categoryId: fallback.id }
          : keyword,
      ),
    }));
    if (bulkCategory === id) setBulkCategory(fallback.id);
  };

  const importBulk = () => {
    const incoming = bulkText
      .split(/\r?\n/)
      .map(stripScrapboxSyntax)
      .filter(Boolean);
    if (!incoming.length) return;

    setData((current) => {
      const keywords = [...current.keywords];
      const emptyIndexes = keywords
        .map((keyword, index) => (!keyword.text.trim() ? index : -1))
        .filter((index) => index >= 0);
      incoming.slice(0, emptyIndexes.length).forEach((text, incomingIndex) => {
        const target = emptyIndexes[incomingIndex];
        keywords[target] = {
          ...keywords[target],
          text,
          categoryId: bulkCategory,
        };
      });
      return { ...current, keywords };
    });
    setBulkText("");
    setBulkOpen(false);
  };

  const resetAll = () => {
    if (!window.confirm("入力内容とカテゴリをすべて初期化しますか？")) return;
    setData(createInitialData());
    setQuery("");
    setFilter("all");
  };

  const exportPdf = async () => {
    if (!previewRef.current || exporting) return;
    setExporting(true);
    try {
      const [{ toPng }, { jsPDF }] = await Promise.all([
        import("html-to-image"),
        import("jspdf"),
      ]);
      await document.fonts.ready;
      const image = await toPng(previewRef.current, {
        backgroundColor: "#ffffff",
        cacheBust: true,
        height: A4_HEIGHT,
        pixelRatio: 2,
        width: A4_WIDTH,
        style: {
          transform: "none",
          transformOrigin: "top left",
        },
      });
      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
        compress: true,
      });
      pdf.addImage(image, "PNG", 0, 0, 297, 210, undefined, "FAST");
      pdf.save(`${safeFileName(data.title)}.pdf`);
    } finally {
      setExporting(false);
    }
  };

  const progress = Math.round((filledKeywords.length / TARGET_COUNT) * 100);

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <span>101</span>
          </div>
          <div>
            <h1>101 Keywords</h1>
            <p>自分を表す言葉を、一枚に。</p>
          </div>
        </div>

        <div className="header-actions">
          <div className="save-status" aria-live="polite">
            <Check size={15} />
            {saved ? "保存済み" : "保存中"}
          </div>
          <button
            className="button button-primary"
            type="button"
            onClick={exportPdf}
            disabled={exporting || filledKeywords.length === 0}
          >
            <Download size={17} />
            {exporting ? "PDFを作成中" : "PDFをダウンロード"}
          </button>
        </div>
      </header>

      <main className="workspace">
        <section className="editor-panel" aria-label="キーワード編集">
          <div className="progress-panel">
            <div className="progress-summary">
              <div>
                <span className="progress-count">{filledKeywords.length}</span>
                <span className="progress-target"> / {TARGET_COUNT}</span>
              </div>
              <span>{progress}%</span>
            </div>
            <div className="progress-track" aria-label={`入力済み ${progress}%`}>
              <span style={{ width: `${progress}%` }} />
            </div>
            <div className="progress-meta">
              <span>残り {TARGET_COUNT - filledKeywords.length} 個</span>
              <span className={duplicateValues.size ? "warning-text" : ""}>
                重複 {duplicateValues.size} 件
              </span>
            </div>
          </div>

          <nav className="editor-tabs" aria-label="編集内容">
            <button
              className={view === "keywords" ? "active" : ""}
              onClick={() => setView("keywords")}
              type="button"
            >
              <Keyboard size={16} />
              キーワード
            </button>
            <button
              className={view === "categories" ? "active" : ""}
              onClick={() => setView("categories")}
              type="button"
            >
              <FolderCog size={16} />
              カテゴリ
            </button>
            <button
              className={view === "document" ? "active" : ""}
              onClick={() => setView("document")}
              type="button"
            >
              <Settings2 size={16} />
              表紙設定
            </button>
          </nav>

          {view === "keywords" && (
            <>
              <div className="keyword-tools">
                <label className="search-field">
                  <Search size={16} />
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="キーワードを検索"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      title="検索をクリア"
                    >
                      <X size={15} />
                    </button>
                  )}
                </label>
                <button
                  className="icon-button"
                  type="button"
                  onClick={sortKeywordsByCategory}
                  title="カテゴリ順に並べ替え"
                  aria-label="カテゴリ順に並べ替え"
                >
                  <ListTree size={18} />
                </button>
                <button
                  className="icon-button"
                  type="button"
                  onClick={() => setBulkOpen(true)}
                  title="複数行をまとめて追加"
                >
                  <ClipboardPaste size={18} />
                </button>
              </div>

              <div className="filter-row" aria-label="表示フィルタ">
                {(
                  [
                    ["all", "すべて"],
                    ["filled", "入力済み"],
                    ["empty", "未入力"],
                    ["duplicates", "重複"],
                  ] as [KeywordFilter, string][]
                ).map(([value, label]) => (
                  <button
                    type="button"
                    className={filter === value ? "active" : ""}
                    onClick={() => setFilter(value)}
                    key={value}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={reorderKeywords}
              >
                <SortableContext
                  items={filteredKeywords.map(({ keyword }) => keyword.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="keyword-list">
                    {filteredKeywords.map(({ keyword, index }) => (
                      <SortableKeywordRow
                        categories={data.categories}
                        category={data.categories.find(
                          (item) => item.id === keyword.categoryId,
                        )}
                        duplicate={
                          Boolean(keyword.text.trim()) &&
                          duplicateValues.has(normalizeKeyword(keyword.text))
                        }
                        index={index}
                        keyword={keyword}
                        onUpdate={updateKeyword}
                        key={keyword.id}
                      />
                    ))}
                    {!filteredKeywords.length && (
                      <div className="empty-state">
                        条件に一致するキーワードはありません。
                      </div>
                    )}
                  </div>
                </SortableContext>
              </DndContext>
            </>
          )}

          {view === "categories" && (
            <div className="settings-view">
              <div className="section-heading">
                <div>
                  <h2>カテゴリ</h2>
                  <p>色と名前はPDFにも反映されます。</p>
                </div>
                <button className="button" type="button" onClick={addCategory}>
                  <Plus size={16} />
                  追加
                </button>
              </div>
              <div className="category-list">
                {data.categories.map((category) => {
                  const count = filledKeywords.filter(
                    (keyword) => keyword.categoryId === category.id,
                  ).length;
                  return (
                    <div className="category-row" key={category.id}>
                      <input
                        className="color-input"
                        type="color"
                        value={category.color}
                        onChange={(event) =>
                          updateCategory(category.id, {
                            color: event.target.value,
                          })
                        }
                        aria-label={`${category.name}の色`}
                      />
                      <input
                        value={category.name}
                        onChange={(event) =>
                          updateCategory(category.id, {
                            name: event.target.value,
                          })
                        }
                        aria-label="カテゴリ名"
                      />
                      <span>{count}件</span>
                      <button
                        className="icon-button danger"
                        type="button"
                        onClick={() => removeCategory(category.id)}
                        disabled={data.categories.length === 1}
                        title="カテゴリを削除"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {view === "document" && (
            <div className="settings-view">
              <div className="section-heading">
                <div>
                  <h2>表紙設定</h2>
                  <p>PDF上部のタイトルと署名を設定します。</p>
                </div>
              </div>
              <label className="form-field">
                <span>タイトル</span>
                <input
                  value={data.title}
                  onChange={(event) =>
                    setData((current) => ({
                      ...current,
                      title: event.target.value,
                    }))
                  }
                />
              </label>
              <label className="form-field">
                <span>サブタイトル</span>
                <input
                  value={data.subtitle}
                  onChange={(event) =>
                    setData((current) => ({
                      ...current,
                      subtitle: event.target.value,
                    }))
                  }
                  placeholder="任意"
                />
              </label>
              <label className="form-field">
                <span>名前</span>
                <input
                  value={data.author}
                  onChange={(event) =>
                    setData((current) => ({
                      ...current,
                      author: event.target.value,
                    }))
                  }
                  placeholder="任意"
                />
              </label>
              <div className="document-actions">
                <button className="button danger" type="button" onClick={resetAll}>
                  <RotateCcw size={16} />
                  すべて初期化
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="preview-panel" ref={previewAreaRef}>
          <div className="preview-toolbar">
            <div>
              <FileText size={17} />
              <span>PDFプレビュー</span>
            </div>
            <span>A4 横</span>
          </div>
          <div
            className="preview-stage"
            style={
              {
                "--preview-scale": previewScale,
                "--scaled-height": `${A4_HEIGHT * previewScale}px`,
              } as CSSProperties
            }
          >
            <div className="pdf-page" ref={previewRef}>
              <div className="pdf-accent" />
              <header className="pdf-header">
                <div>
                  <p className="pdf-kicker">PERSONAL KEYWORD MAP</p>
                  <h2>{data.title || "自分を表す101のキーワード"}</h2>
                  {data.subtitle && <p className="pdf-subtitle">{data.subtitle}</p>}
                </div>
                <div className="pdf-header-meta">
                  {data.author && <strong>{data.author}</strong>}
                  <span>
                    {filledKeywords.length} / {TARGET_COUNT} KEYWORDS
                  </span>
                </div>
              </header>

              <div className="pdf-columns">
                {previewColumns.map((column, columnIndex) => (
                  <div className="pdf-column" key={columnIndex}>
                    {column.map((group) => (
                      <section
                        className="pdf-group"
                        style={{ "--group-color": group.color } as CSSProperties}
                        key={group.id}
                      >
                        <h3>{group.label}</h3>
                        <div className="pdf-keywords">
                          {group.keywords.map((keyword) => (
                            <div className="pdf-keyword" key={keyword.id}>
                              <strong>{keyword.text}</strong>
                            </div>
                          ))}
                        </div>
                      </section>
                    ))}
                  </div>
                ))}
              </div>

              {!filledKeywords.length && (
                <div className="pdf-empty">
                  <div className="pdf-empty-mark">101</div>
                  <p>左のフォームからキーワードを入力してください。</p>
                </div>
              )}

              <footer className="pdf-footer">
                <span>101 KEYWORDS</span>
                <span>{new Date().getFullYear()}</span>
              </footer>
            </div>
          </div>
        </section>
      </main>

      {bulkOpen && (
        <div className="modal-backdrop" role="presentation">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bulk-title"
          >
            <div className="modal-header">
              <div>
                <h2 id="bulk-title">まとめて追加</h2>
                <p>1行を1キーワードとして、空いている枠に追加します。</p>
              </div>
              <button
                className="icon-button"
                type="button"
                onClick={() => setBulkOpen(false)}
                title="閉じる"
              >
                <X size={18} />
              </button>
            </div>
            <label className="form-field">
              <span>追加先カテゴリ</span>
              <select
                value={bulkCategory}
                onChange={(event) => setBulkCategory(event.target.value)}
              >
                {data.categories.map((category) => (
                  <option value={category.id} key={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-field">
              <span>キーワード</span>
              <textarea
                autoFocus
                rows={12}
                value={bulkText}
                onChange={(event) => setBulkText(event.target.value)}
                placeholder={"大阪人\n筑波大学\n図書館情報学"}
              />
            </label>
            <div className="modal-actions">
              <span>
                {bulkText.split(/\r?\n/).filter((line) => line.trim()).length} 行
              </span>
              <div>
                <button
                  className="button"
                  type="button"
                  onClick={() => setBulkOpen(false)}
                >
                  キャンセル
                </button>
                <button
                  className="button button-primary"
                  type="button"
                  onClick={importBulk}
                  disabled={!bulkText.trim()}
                >
                  <ClipboardPaste size={16} />
                  追加する
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default App;
