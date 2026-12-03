# State Management (React SPA)

## Where does this state live?

Answer the questions in order and stop at the first "yes":

| # | Question | Home |
|---|---|---|
| 1 | Does it come from a server, or is it persisted on one? | **TanStack Query**. Realtime events patch the Query cache. |
| 2 | Should it survive refresh or be shareable by link (filters, sort, page, tab, selected id, open modal for a deep link)? | **URL** via `nuqs` (React Router adapter) |
| 3 | Is it form input that hasn't been submitted? | **React Hook Form** + Zod |
| 4 | Is it used by one component? | **`useState` / `useReducer`** |
| 5 | Is it shared by a subtree, such as compound component parts or a wizard? | **Context** scoped to that subtree, plus `useReducer` |
| 6 | Is it client-only state shared across distant parts of the app (cart before checkout, editor documents, multi-step workflows, UI preferences, feature flags)? | **The global store already in the project**: Redux Toolkit or Zustand |
| 7 | Should it persist locally (theme, sidebar collapsed, dismissed banners)? | The same store with a persist layer, or a typed `localStorage` adapter in `infrastructure/` |

**Hard rules**

- **Never duplicate server state** into Redux, Zustand, Context or `useState`. If two components need the same server data, both call `useQuery` with the same options; Query dedupes the request.
- **Never derive and store.** Compute derived values with selectors or during render.
- **One global store per app.** If the project uses Redux Toolkit, new global state goes there; don't add Zustand alongside it, or the reverse.

## Context (+ `useReducer`)

Good for dependency injection, compound components, low-frequency app values (theme, locale, current tenant), and scoped stores.

```tsx
const [WizardContext, useWizard] = createStrictContext<WizardContextValue>('Wizard');

export function WizardRoot({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(wizardReducer, initialWizardState);
  return <WizardContext value={{ state, dispatch }}>{children}</WizardContext>;
}
```

- Every consumer re-renders when the value changes. If values change often and many components read different slices, use a store with selectors instead.
- Split contexts by change frequency (`StateContext` and `DispatchContext`).
- Put providers as deep in the tree as possible: in the route layout or component that owns the state, not all in `main.tsx`.

## Zustand

Choose Zustand when no global store exists yet and you need cross-tree client state with selector-based subscriptions.

```ts
// features/editor/presentation/stores/editor.store.ts
type EditorState = {
  selectedIds: string[];
  zoom: number;
  actions: {
    select: (id: string, additive: boolean) => void;
    setZoom: (zoom: number) => void;
    reset: () => void;
  };
};

export const createEditorStore = (initial?: Partial<Pick<EditorState, 'zoom'>>) =>
  createStore<EditorState>()((set) => ({
    selectedIds: [],
    zoom: initial?.zoom ?? 1,
    actions: {
      select: (id, additive) =>
        set((s) => ({ selectedIds: additive ? [...s.selectedIds, id] : [id] })),
      setZoom: (zoom) => set({ zoom: Math.min(4, Math.max(0.25, zoom)) }),
      reset: () => set({ selectedIds: [], zoom: 1 }),
    },
  }));
```

- An app-wide store can be a module-level `create()` hook.
- A store that belongs to one screen or one widget instance (an editor per document) uses the vanilla `createStore` + a context provider + `useStore(storeFromContext, selector)`, created once with `useState(() => createEditorStore(initial))`, so each instance and each test gets its own store.
- Always select narrowly: `useEditorStore((s) => s.zoom)`. When selecting several values, wrap the selector in `useShallow`.
- Keep actions inside the store under `actions`, and export a `useEditorActions()` hook. Actions never change identity, so components that only dispatch never re-render.
- Stores belong to features (`presentation/`). An app-wide store is rare; when one exists, it lives in `shared/`.
- Use the `persist` middleware with `partialize` and a `version` + `migrate` for anything stored locally.

## Redux Toolkit

Choose Redux Toolkit when the project already uses it, or when you need its strengths: complex cross-slice workflows, middleware, time-travel debugging, a large team that wants strict conventions.

### Structure

```
features/cart/presentation/stores/
├── cart.slice.ts         # createSlice: reducers + extraReducers
├── cart.selectors.ts     # createSelector memoized selectors
└── cart.listeners.ts     # listener middleware effects (optional)
shared/store/
├── make-store.ts         # combines feature slices (imported via each feature's public API)
├── hooks.ts              # typed hooks
└── store-provider.tsx    # <Provider store={store}>; the store is created once in app/main.tsx
```

```ts
// cart.slice.ts
const cartAdapter = createEntityAdapter<CartLine, ProductId>({ selectId: (line) => line.productId });

export const cartSlice = createSlice({
  name: 'cart',
  initialState: cartAdapter.getInitialState({ couponCode: null as string | null }),
  reducers: {
    lineAdded: (state, action: PayloadAction<CartLine>) => {
      const existing = state.entities[action.payload.productId];
      if (existing) existing.quantity += action.payload.quantity; // Immer: "mutation" is safe here
      else cartAdapter.addOne(state, action.payload);
    },
    lineRemoved: cartAdapter.removeOne,
    couponApplied: (state, action: PayloadAction<string>) => {
      state.couponCode = action.payload;
    },
  },
});

// make-store.ts
export const makeStore = () =>
  configureStore({
    reducer: { cart: cartSlice.reducer },
    middleware: (getDefault) => getDefault().prepend(listenerMiddleware.middleware),
  });
export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];

// hooks.ts
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
```

Rules:

- **Event-style action names** (`lineAdded`, `couponApplied`), not setters (`setLines`).
- **Normalize collections** with `createEntityAdapter`.
- **Memoize derived data** with `createSelector`. Never return new objects or arrays from an un-memoized selector.
- Only serializable values in state: no `Date`, `Map`, class instances or functions. Store ISO strings and IDs, and convert in selectors.
- **Side effects go in listener middleware** (`startListening({ actionCreator, effect })`), which keeps thunks for simple async flows. Business rules are still domain functions that the reducer or listener calls.
- **Server state:** this stack uses TanStack Query, so **don't add RTK Query** next to it. If a project already uses RTK Query, keep using it for that project's server state, and apply the same repository/DTO boundaries through `queryFn` + use cases.
- Reducers and selectors are pure, so unit-test them directly. Test components with a real store built by `makeStore()`.

### Redux in the app shell

- `app/main.tsx` calls `makeStore()` once and renders `StoreProvider` inside `AppProviders`. Tests call `makeStore()` per test.
- Loaders may dispatch through the same store instance when the router is created with it (`createRoutes({ queryClient, store })`), but server data still goes into TanStack Query, not Redux.

## URL state with nuqs

```ts
// presentation/search-params/user.search-params.ts
// imports from 'nuqs/server' (framework-free parsers) so route loaders can use it too
export const usersSearchParams = {
  page: parseAsInteger.withDefault(1),
  pageSize: parseAsInteger.withDefault(20),
  search: parseAsString.withDefault(''),
  sortBy: parseAsStringLiteral(USER_SORT_FIELDS),
  sortDir: parseAsStringLiteral(['asc', 'desc'] as const).withDefault('asc'),
};
export const loadUsersSearchParams = createLoader(usersSearchParams); // for route loaders
```

- Component: `const [params, setParams] = useQueryStates(usersSearchParams)`. Route loader: `loadUsersSearchParams(request.url)`. Both feed `toListUsersParams()`, so the Query keys match and prefetched data is reused.
- Use `history: 'replace'` (the default) for typing in filters, and `'push'` for navigational changes like tabs.
- Debounce free-text input before writing to the URL (`limitUrlUpdates: debounce(300)` in nuqs ≥2.5, or a debounced local state).
- Reset `page` to 1 whenever filters or sort change, in the same `setParams` call.
- Mount the adapter once: `NuqsAdapter` from `nuqs/adapters/react-router/v7` (or `nuqs/adapters/tanstack-router`). It must render **inside** the router, in a root layout route (`RouterProviders`), because it calls `useNavigate`. In Vitest, add `server.deps.inline: ['nuqs']` so the adapter and the app resolve the same react-router build.

## Forms

- Use React Hook Form + `zodResolver(schema)` + shadcn's `Form` components.
- The form schema lives in `presentation/<x>.form.ts`. Reuse domain constants and validators; don't reuse DTO schemas, because forms speak the UI's language.
- Submit through a mutation (`useMutation` → use case). Map `AppError('VALIDATION').details` back to fields with `form.setError`.
- To edit an entity, pass `values` (or `defaultValues` + `key={entity.id}`). Never `reset()` inside an effect.
- The API validates again; the client schema is for UX, not security.
