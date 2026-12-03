export type PageParams = {
  page: number;
  pageSize: number;
};

export type Page<T> = PageParams & {
  items: T[];
  total: number;
};

export const SORT_DIRECTIONS = ['asc', 'desc'] as const;
export type SortDirection = (typeof SORT_DIRECTIONS)[number];

export type Sort<TField extends string> = {
  field: TField;
  direction: SortDirection;
};

export const pageCount = ({ total, pageSize }: Pick<Page<unknown>, 'total' | 'pageSize'>): number =>
  Math.max(1, Math.ceil(total / pageSize));
