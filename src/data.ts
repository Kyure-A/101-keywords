import type { Category, DocumentData, Keyword } from "./types";

export const TARGET_COUNT = 101;

export const DEFAULT_CATEGORIES: Category[] = [
  { id: "belonging", name: "帰属意識", color: "#c84b4b" },
  { id: "information", name: "情報をまとめる", color: "#2b7a78" },
  { id: "belief", name: "宗教", color: "#9a6a23" },
  { id: "computing", name: "パソコンカタカタ", color: "#4068a8" },
  { id: "vrchat", name: "VRChat", color: "#8b5aa0" },
  { id: "culture", name: "カルチャー", color: "#c15c83" },
  { id: "food", name: "食べ物", color: "#ce7138" },
  { id: "drink", name: "飲み物", color: "#4d7f55" },
  { id: "thinking", name: "考え方", color: "#59626f" },
  { id: "traits", name: "特徴", color: "#247b8a" },
];

const makeKeyword = (index: number): Keyword => ({
  id: crypto.randomUUID(),
  text: "",
  categoryId:
    DEFAULT_CATEGORIES[
      Math.min(
        Math.floor(index / Math.ceil(TARGET_COUNT / DEFAULT_CATEGORIES.length)),
        DEFAULT_CATEGORIES.length - 1,
      )
    ].id,
});

export const createInitialData = (): DocumentData => ({
  title: "自分を表す101のキーワード",
  subtitle: "101 keywords that describe me",
  author: "",
  categories: DEFAULT_CATEGORIES,
  keywords: Array.from({ length: TARGET_COUNT }, (_, index) => makeKeyword(index)),
});

export const normalizeData = (data: DocumentData): DocumentData => {
  const categories =
    data.categories?.length > 0 ? data.categories : DEFAULT_CATEGORIES;
  const fallbackCategory = categories[0].id;
  const existing = Array.isArray(data.keywords) ? data.keywords : [];
  const keywords = existing.slice(0, TARGET_COUNT).map((keyword) => ({
    id: keyword.id || crypto.randomUUID(),
    text: keyword.text || "",
    categoryId: categories.some((category) => category.id === keyword.categoryId)
      ? keyword.categoryId
      : fallbackCategory,
  }));

  while (keywords.length < TARGET_COUNT) {
    const index = keywords.length;
    keywords.push({
      id: crypto.randomUUID(),
      text: "",
      categoryId:
        categories[
          Math.min(
            Math.floor(index / Math.ceil(TARGET_COUNT / categories.length)),
            categories.length - 1,
          )
        ].id,
    });
  }

  return {
    title: data.title || "自分を表す101のキーワード",
    subtitle: data.subtitle || "",
    author: data.author || "",
    categories,
    keywords,
  };
};
