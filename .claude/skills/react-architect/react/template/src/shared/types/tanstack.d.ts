import type { RowData } from '@tanstack/react-table';
import type { AppError } from '@/shared/domain/errors';

declare module '@tanstack/react-query' {
  interface Register {
    // Valid because every adapter normalizes IO failures to AppError.
    defaultError: AppError;
  }
}

declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- generics must match the library declaration
  interface ColumnMeta<TData extends RowData, TValue> {
    headerClassName?: string;
    cellClassName?: string;
    align?: 'left' | 'center' | 'right';
  }
}
