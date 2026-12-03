# TypeScript, Schemas and Type Definitions

Framework-neutral. Platform-specific schemas (such as env vars) are covered in your track's `architecture.md`.

## Compiler settings

```jsonc
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,     // arr[0] is T | undefined
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "verbatimModuleSyntax": true,         // forces `import type`
    "isolatedModules": true,
    "moduleResolution": "bundler",
    "target": "ES2022",
    "lib": ["ES2023", "DOM", "DOM.Iterable"],
    "jsx": "react-jsx",
    "paths": { "@/*": ["./src/*"] },
    "skipLibCheck": true
  }
}
```

`exactOptionalPropertyTypes` is worth enabling on greenfield projects, but many libraries' types fight it, so don't switch it on in an existing codebase as a side effect of another task.

## Schemas are the source of truth

```
            Zod schema ──z.infer──▶ TypeScript type
                │
  wire (JSON) ──┤ safeParse at the boundary
                ▼
   DTO (infrastructure) ──mapper──▶ domain type ──▶ use cases / UI
```

| Boundary | Schema lives in | Parsed by |
|---|---|---|
| API response | `features/x/infrastructure/dtos/x.dto.ts` | `httpClient` (`schema` option is required) |
| WebSocket and SSE messages | `infrastructure/realtime/x.realtime-source.ts` | the adapter, with `safeParse`; bad messages are dropped and logged |
| Forms | `presentation/forms/x.form.ts`, reusing domain constants | `zodResolver` |
| URL search params | `presentation/search-params/x.search-params.ts` (nuqs parsers) | nuqs |
| Env vars | the env module of your track (see its `architecture.md`) | at module load: fail fast |

Rules:

- **Never use `as` to type unvalidated data.** `response.json() as User` is a lie the compiler can't check. Parse it.
- **Infer types; don't duplicate them.** `type UserDto = z.infer<typeof userDtoSchema>`. Use `z.input<>` when the input and output differ (`coerce`, `default`, `transform`).
- **DTO names mirror the wire**, including snake_case if that's what the API sends. Mappers rename fields. Domain types use the app's own vocabulary.
- **Parse dates in mappers** (`new Date(dto.createdAt)`), not with `z.coerce.date()` in DTO schemas. That way the DTO type stays JSON-serializable, so it can be serialized again unchanged.
- **Domain constants feed schemas**: `export const USER_ROLES = ['admin','member','viewer'] as const` lives in the domain, and `z.enum(USER_ROLES)` reuses it in the DTO, form and search-param schemas.
- Contract violations throw `AppError('CONTRACT')`. Report them to error monitoring: they mean the backend changed underneath you.

## Type modeling patterns

### Branded IDs

```ts
// shared/domain/brand.ts
declare const brand: unique symbol;
export type Brand<T, B extends string> = T & { readonly [brand]: B };

// features/users/domain/entities/user.entity.ts
export type UserId = Brand<string, 'UserId'>;
export const toUserId = (value: string): UserId => value as UserId; // the only allowed cast
```

This makes it impossible to pass an `OrderId` where a `UserId` is expected.

### Discriminated unions instead of boolean flags

```ts
// ❌ impossible states are representable
type Upload = { isUploading: boolean; isDone: boolean; error?: string; url?: string };

// ✅
type Upload =
  | { status: 'idle' }
  | { status: 'uploading'; progress: number }
  | { status: 'done'; url: string }
  | { status: 'failed'; error: AppError };
```

Handle every case with an exhaustiveness check:

```ts
switch (upload.status) {
  case 'idle': return null;
  case 'uploading': return <Progress value={upload.progress} />;
  case 'done': return <a href={upload.url}>Open</a>;
  case 'failed': return <ErrorMessage error={upload.error} />;
  default: return upload satisfies never;
}
```

`ts-pattern`'s `match(...).exhaustive()` is a good alternative when matching on nested shapes.

### Constants instead of enums

```ts
export const ORDER_STATUSES = ['pending', 'paid', 'shipped'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STATUS_LABEL = {
  pending: 'Pending',
  paid: 'Paid',
  shipped: 'Shipped',
} as const satisfies Record<OrderStatus, string>; // a missing key is a compile error
```

Don't use TypeScript `enum`: it emits runtime code, conflicts with `verbatimModuleSyntax`/`erasableSyntaxOnly`, and doesn't work with `z.enum` as cleanly.

### `satisfies` for config objects

Use `satisfies` instead of an annotation when you want the value checked *and* its literal types kept:

```ts
export const ROUTES = { home: '/', users: '/users' } as const satisfies Record<string, `/${string}`>;
```

### `type` vs `interface`

- Use `interface` for **ports** (`UserRepository`), the contracts adapters implement, and for module augmentation.
- Use `type` for everything else: data, unions, props, mapped and inferred types.

### Component props

```ts
import type { ComponentProps } from 'react';

type BadgeProps = ComponentProps<'span'> & VariantProps<typeof badgeVariants>;
// Extending a shadcn component:
type ConfirmButtonProps = ComponentProps<typeof Button> & { confirmText: string };
```

- Don't use `React.FC`; type the props parameter directly.
- In React 19, `ref` is a normal prop and `forwardRef` is unnecessary. `ComponentProps<'button'>` already includes `ref`.
- For a generic component, declare it as `function DataTable<TData>(props: DataTableProps<TData>)`.

### Module augmentation for library-wide types

```ts
// shared/types/tanstack-query.d.ts
import type { AppError } from '@/shared/domain/errors';

declare module '@tanstack/react-query' {
  interface Register {
    defaultError: AppError; // query.error and mutation.error are typed AppError
  }
}
```

This is valid only because every adapter normalizes errors to `AppError` (see your track's `data-fetching.md`). The `ColumnMeta` augmentation for TanStack Table is in `ui-components.md`. Put `.d.ts` files in `shared/types/` and nowhere else.

### Imports and exports

- Every internal import starts at the `@/` root alias (`@/features/users/domain/entities/user.entity`). Never use relative paths (see your track's `architecture.md`).
- Use `import type { X }` for type-only imports. `verbatimModuleSyntax` enforces this, and it keeps server code out of client bundles.
- Use named exports only. The exceptions are files a framework requires to export a default (see your track's `architecture.md`).
- Don't build barrels inside a layer. The only barrels are the feature's public API files.

## Env validation

Validate env vars with a Zod schema once, at module load, so a missing or malformed value fails at startup instead of deep inside a request. Export one typed object and read env only through it. The exact module and variable prefix depend on the platform; see your track's `architecture.md`.

## Generics guidelines

- Constrain generics (`<T extends RowData>`) and let them be inferred at the call site; callers should rarely pass type arguments.
- Use `NoInfer<T>` when one argument should not drive inference, such as a default value.
- Write a utility type only when it is used at least three times. Name it for what it means (`Nullable<T>`), not how it works.
- Reach for conditional types only in shared infrastructure. Feature code should read like plain data definitions.
