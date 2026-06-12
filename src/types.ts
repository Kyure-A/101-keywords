export type Category = {
  id: string;
  name: string;
  color: string;
};

export type Keyword = {
  id: string;
  text: string;
  categoryId: string;
};

export type DocumentData = {
  title: string;
  subtitle: string;
  author: string;
  categories: Category[];
  keywords: Keyword[];
};

export type EditorView = "keywords" | "categories" | "document";
export type KeywordFilter = "all" | "filled" | "empty" | "duplicates";
