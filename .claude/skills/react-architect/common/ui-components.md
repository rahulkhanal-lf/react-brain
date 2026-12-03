# UI: shadcn/ui, Tailwind, Compound Components, Tables, Virtualization

## shadcn/ui

shadcn components are **source code you own**, built on headless Radix (or Base UI) primitives. They are not a dependency to wrap.

- Configure `components.json` aliases so generated code lands in the shared layer:
  ```json
  { "aliases": { "ui": "@/shared/ui", "utils": "@/shared/lib/cn", "lib": "@/shared/lib", "hooks": "@/shared/hooks", "components": "@/shared/components" } }
  ```
- Add primitives with the CLI (`npx shadcn@latest add button table select`). Don't hand-write them.
- **Customize in place.** Need a new button variant? Add it to `buttonVariants` in `shared/ui/button.tsx`. Don't create `MyButton` that wraps `Button` and re-maps props.
- Domain-aware composites (`UserRoleSelect`, `OrderStatusBadge`) live in the feature's `presentation/components`, built from `shared/ui` primitives.
- Generic composites (`DataTable`, `VirtualTable`, `Stepper`, `ConfirmDialog`, `EmptyState`) live in `shared/ui`.
- Keep Radix's accessibility: don't replace `DialogTitle` with a styled `div` (use `VisuallyHidden` if the title shouldn't show), don't stop focus trapping, don't remove `aria-*` attributes the primitive sets.
- Use `asChild` (Radix `Slot`) to give a primitive's behavior to your own element: `<Button asChild><Link href="/users">Users</Link></Button>`. Never nest interactive elements (a `<button>` inside an `<a>`).

## Tailwind CSS (v4)

- Tokens live in CSS: shadcn's variables (`--background`, `--primary`, `--radius`) mapped with `@theme inline`. Dark mode overrides the variables under `.dark`, and components never branch on theme.
- **Only token classes:** `bg-primary text-primary-foreground border-border`. No arbitrary colors (`bg-[#1e40af]`) and no raw palette shades (`bg-blue-600`) in feature code. Add a token if one is missing.
- **Merge classes with `cn()`** (clsx + tailwind-merge) whenever a component accepts `className`. Put the caller's `className` last so it wins.
- **Variants with `cva`**, typed through `VariantProps`:
  ```ts
  const badgeVariants = cva('inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium', {
    variants: {
      tone: {
        neutral: 'bg-muted text-muted-foreground',
        success: 'bg-success/15 text-success',
        danger: 'bg-destructive/15 text-destructive',
      },
    },
    defaultVariants: { tone: 'neutral' },
  });
  type BadgeProps = ComponentProps<'span'> & VariantProps<typeof badgeVariants>;
  export function Badge({ className, tone, ...props }: BadgeProps) {
    return <span data-slot="badge" className={cn(badgeVariants({ tone }), className)} {...props} />;
  }
  ```
- Map domain values to variants with a `satisfies Record<…>` table, never a chain of ternaries:
  `const ROLE_TONE = { admin: 'danger', member: 'neutral', viewer: 'neutral' } as const satisfies Record<UserRole, BadgeTone>;`
- Never build class names by string interpolation (`bg-${color}-500`). Tailwind can't see them.
- Use `prettier-plugin-tailwindcss` for class order. Use `@apply` only in base styles, never as a component system.
- Style states with data attributes that Radix already sets: `data-[state=open]:…`, `aria-[invalid=true]:…`, `group-data-…`.
- Responsive design is mobile-first (`md:`, `lg:`). Use container queries (`@container`, `@md:`) for components that live in variable-width panels.

## Compound components

Use them when a component has several cooperating parts that the caller arranges freely (stepper, tabs-like UI, filter bars, media cards, command menus). The template is `template/src/shared/ui/stepper.tsx`.

```tsx
<StepperRoot count={3} defaultValue={0} onValueChange={track}>
  <StepperList>
    <StepperItem index={0}>Account</StepperItem>
    <StepperItem index={1}>Team</StepperItem>
    <StepperItem index={2}>Billing</StepperItem>
  </StepperList>
  <StepperPanel index={0}><AccountForm /></StepperPanel>
  <StepperPanel index={1}><TeamForm /></StepperPanel>
  <StepperPanel index={2}><BillingForm /></StepperPanel>
  <StepperPrevious>Back</StepperPrevious>
  <StepperNext>Continue</StepperNext>
</StepperRoot>
```

Rules:

1. **Shared state goes through a strict context**: `createStrictContext('Stepper')`, which throws a clear error when a part is used outside `StepperRoot`.
2. **Support controlled and uncontrolled** use: `value`/`defaultValue`/`onValueChange` via `useControllableState`, following Radix naming.
3. **Use flat named exports** (`StepperRoot`, `StepperItem`), shadcn-style, not a `Stepper.Root` object. They tree-shake and work across module boundaries that can't dot into an object.
4. Every part spreads `...props` onto its DOM element, accepts `className` (merged with `cn`), accepts `ref` (React 19), and sets `data-slot` and `data-state` so callers can style it.
5. Accessibility lives in the parts (`aria-current="step"`, `role="tabpanel"`, `aria-controls`, IDs from `useId`). Callers get it for free.
6. Avoid `React.Children.map` and `cloneElement` tricks. Parts read context; they don't inspect their siblings.
7. Prefer explicit `index`/`value` props. Avoid parts that register themselves in effects, which renders twice and flashes.

## TanStack Table

`template/src/shared/ui/data-table.tsx` (in your track) is a generic, server-driven table built on shadcn's `Table`.

```tsx
const columnHelper = createColumnHelper<User>();

// Module-level: a stable reference without memoization
export const userColumns = [
  columnHelper.accessor('name', { header: 'Name', enableSorting: true }),
  columnHelper.accessor('email', { header: 'Email', enableSorting: false }),
  columnHelper.accessor('role', {
    header: 'Role',
    cell: (info) => <RoleBadge role={info.getValue()} />,
    meta: { cellClassName: 'w-32' },
  }),
];
```

- **Columns and data must be referentially stable.** Define columns at module level, or memoize them when they close over props or handlers (or pass handlers through `table.options.meta`).
- `getRowId: (row) => row.id`, so selection and expansion survive refetches and re-sorts.
- **Server-side mode** for backend-paginated data: `manualPagination`, `manualSorting`, `manualFiltering`, and `rowCount` from the API. Table state is **controlled from the URL** (nuqs) and feeds the Query key. Don't keep a separate `useState` copy.
- **Client-side mode** only for bounded data (under about 1,000 rows): `getSortedRowModel`, `getFilteredRowModel`, `getPaginationRowModel`.
- Typed column metadata through module augmentation:
  ```ts
  // shared/types/tanstack-table.d.ts
  import type { RowData } from '@tanstack/react-table';
  declare module '@tanstack/react-table' {
    interface ColumnMeta<TData extends RowData, TValue> {
      headerClassName?: string;
      cellClassName?: string;
      align?: 'left' | 'center' | 'right';
    }
  }
  ```
- `ColumnDef<TData, any>[]` in the `DataTable` props is a documented TanStack limitation (columns with different value types). It's the one sanctioned `any`; keep the eslint-disable comment on that line.
- Sortable headers are `<button>`s with `aria-sort` on the `<th>`.
- React Compiler skips components that call `useReactTable`. Keep the table component lean; render cells through small components.

## Virtualization (TanStack Virtual)

Use `@tanstack/react-virtual` for long lists and big tables. `react-virtualized` and `react-window` are legacy, so don't add them to new code. Template: `template/src/shared/ui/virtual-table.tsx`.

- Virtualize when rendering more than about 100 complex rows, or 500+ simple ones. Paginate server-side first when that fits the UX better.
- The scroll container needs an explicit height (`h-[600px]`, or `flex-1 min-h-0` inside a flex column) and `overflow-auto`.
- Use `estimateSize` plus `measureElement` (`ref={virtualizer.measureElement}` and `data-index`) for dynamic row heights.
- **Tables:** use padding rows (a top and bottom spacer `<tr>`) to keep real `<table>` semantics. Make the header sticky inside the scroll container. Use a plain `<table>` here, not shadcn's `Table`, whose wrapper `div` becomes the scroll container and breaks sticky headers.
- Use `overscan: 5-10` for smooth scrolling.
- **Infinite scrolling:** when the last virtual item index reaches `rows.length - 1` and `hasNextPage && !isFetchingNextPage`, call `fetchNextPage()`. Do it in an effect keyed on the last index.
- React Compiler skips components that call `useVirtualizer` too.

## Forms (React Hook Form + Zod + shadcn Form)

```tsx
const form = useForm<InviteUserForm>({
  resolver: zodResolver(inviteUserFormSchema),
  defaultValues: { email: '', role: 'member' },
});

const invite = useInviteUser();
const onSubmit = form.handleSubmit((values) =>
  invite.mutate(values, {
    onSuccess: () => form.reset(),
    onError: (error) => applyServerErrors(form, error), // VALIDATION details become setError
  }),
);
```

- Every input has a visible `<FormLabel>`. `<FormMessage>` renders the error, which shadcn links to the input with `aria-describedby`.
- Disable submit only while `isPending`, never because the form is invalid. Let users submit and see the errors.
- Use `Controller` (or shadcn's `FormField`) for Radix inputs (`Select`, `Checkbox`, `Switch`).

## Performance and loading

- Code-split heavy, below-the-fold or rarely used UI (charts, rich editors, maps) with lazy loading (your track says which API).
- Skeletons should match the final layout to avoid layout shift. Use `aria-busy` on regions that are refreshing.
- Images: explicit `width`/`height` (or aspect ratio) so they don't shift layout; your track says which image component to use.
- Live regions (`aria-live="polite"`) for async results (search counts, toasts). shadcn's `Sonner` toasts already handle this.
