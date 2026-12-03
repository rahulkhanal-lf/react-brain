# React and Hooks Best Practices

## Mental model

- **Render is a pure calculation** from props, state and context to JSX. During render: no side effects, no mutation, no reading or writing `ref.current`.
- **Event handlers** are where things happen in response to the user.
- **Effects** keep a component *synchronized with an external system* (DOM APIs, a socket, a third-party widget, a browser subscription). If no external system is involved, you don't need an effect.

## `useState`

- Store the **minimum** state; derive everything else during render.
  ```ts
  // ❌ const [fullName, setFullName] = useState(''); plus an effect to keep it in sync
  const fullName = `${first} ${last}`; // ✅
  ```
- Use the **functional update** when the next state depends on the previous one: `setCount((c) => c + 1)`.
- Use **lazy initialization** for expensive initial values: `useState(() => parseDraft(localStorage))`.
- Never mirror props in state. To reset state when an entity changes, change the `key`: `<EditUserForm key={user.id} user={user} />`.
- Group values that always change together into one object, or use `useReducer`.
- Never store server data in state. That is TanStack Query's job.

## `useReducer`

Use it when several values change together, the next state depends on the previous state in non-trivial ways, or the transitions themselves are the logic (wizards, editors, filter builders).

```ts
type State =
  | { status: 'editing'; draft: Draft }
  | { status: 'submitting'; draft: Draft }
  | { status: 'failed'; draft: Draft; error: AppError };

type Action =
  | { type: 'changed'; field: keyof Draft; value: string }
  | { type: 'submitted' }
  | { type: 'failed'; error: AppError };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'changed': return { status: 'editing', draft: { ...state.draft, [action.field]: action.value } };
    case 'submitted': return { status: 'submitting', draft: state.draft };
    case 'failed': return { status: 'failed', draft: state.draft, error: action.error };
    default: return action satisfies never;
  }
}
```

- Reducers are pure. If one encodes **business rules**, it belongs in `domain/`; if it's UI-flow logic, keep it in `presentation/`. Either way, unit-test it without React.
- Type actions as a discriminated union, named in past tense for what happened (`'changed'`), not as commands (`'setField'`).

## `useEffect`

### You probably don't need it

| Instead of an effect that… | Do this |
|---|---|
| computes a value from props or state | compute it during render (`useMemo` only if it's expensive and the compiler is off) |
| fetches data | TanStack Query (`useQuery` / `useSuspenseQuery`) |
| responds to a click or submit | do it in the event handler |
| resets state when a prop changes | `key` the component |
| notifies the parent after a state change | call the parent callback in the same event handler |
| subscribes to an external store | `useSyncExternalStore` |
| runs once on app start | module-level code or the app entry, guarded against double init |
| syncs a form with fetched data | pass `defaultValues`/`values` to React Hook Form, keyed by entity id |

### When you do need one

```ts
useEffect(() => {
  const controller = new AbortController();
  const unsubscribe = userEvents.subscribe(handleEvent);
  window.addEventListener('online', reconnect, { signal: controller.signal });
  return () => {
    unsubscribe();
    controller.abort();
  };
}, [handleEvent]);
```

- **Always clean up.** Every subscribe, listener, timer or connection needs an undo. StrictMode mounts twice in development to prove that the cleanup works.
- **Dependencies are honest.** Never disable `react-hooks/exhaustive-deps`. If a dependency causes re-runs you don't want, fix the design: move the value inside the effect, use a functional update, or use `useEffectEvent`.
- **`useEffectEvent`** (React 19.2+) lets an effect read the latest props and state without re-synchronizing:
  ```ts
  const onMessage = useEffectEvent((msg: Message) => {
    if (msg.roomId === activeRoomId) notify(msg); // always sees the latest activeRoomId
  });
  useEffect(() => socket.subscribe(roomId, onMessage), [roomId]);
  ```
- One effect per concern. An effect that does two unrelated things should be two effects.
- Use `useLayoutEffect` only to measure the DOM before paint (tooltip positioning, for example).

## `useRef`

- Use it for values that must survive re-renders without triggering one: timers, the previous value, an `AbortController`, imperative instances.
- Use it for DOM access: `const inputRef = useRef<HTMLInputElement>(null)`.
- Never read or write `ref.current` during render. The only exception is the one-time lazy-init pattern: `if (ref.current === null) ref.current = create()`.
- In React 19, `ref` is a regular prop, so components take `ref` directly and `forwardRef` is unnecessary. Callback refs can return a cleanup function.
- Avoid `useImperativeHandle`. A compound component or a controlled prop is almost always better.

## `useMemo`, `useCallback`, `memo`

- **React Compiler on:** don't write them. The compiler memoizes more precisely than hand-written code. Components that use `useReactTable` or `useVirtualizer` are skipped by the compiler (interior mutability), so keep those components small and pass them stable inputs.
- **Compiler off:** memoize only when one of these is true:
  1. The calculation is measurably expensive (sorting or filtering thousands of rows).
  2. The value is a dependency of another hook, and a new identity would re-run it.
  3. The value is passed to a `memo` component or a library that compares identity. TanStack Table's `data` and `columns` must be stable, or the table recomputes every render.
- Define TanStack Table `columns` at module level when they don't depend on props. That makes them stable with no memoization at all.

## `useContext` / `use(Context)`

- Context is **dependency injection and low-frequency shared values**: theme, current locale, a compound component's internal state, a scoped store instance. It is not a general state manager, because every consumer re-renders whenever the value changes.
- Always go through a strict hook that throws outside its provider (see `template/src/shared/lib/create-strict-context.ts` in your track).
- In React 19, write `<Ctx value={...}>` instead of `<Ctx.Provider>`, and read with `use(Ctx)`, which can be called conditionally.
- Split state and dispatch into separate contexts when consumers only need one of them.
- If the compiler is off, memoize the provider's value object.

## Concurrent hooks

- **`useTransition`**: mark a state update as non-urgent so the UI stays responsive (switching tabs, applying filters that re-render big lists). `isPending` drives a subtle loading hint.
- **`useDeferredValue`**: render a lagging copy of a fast-changing value. Pair it with a search box filtering a large client-side list.
- **`useSyncExternalStore`**: the correct way to read from a non-React store (WebSocket connection status, `matchMedia`, `navigator.onLine`). Pass `getServerSnapshot` when the component is server-rendered.
- **`useId`**: stable IDs for `htmlFor`, `aria-describedby` and `aria-controls`. Never use it for list keys.

## React 19 form and async hooks

- **`useActionState`** + **`useFormStatus`**: for forms whose submit is an async action function (your track's docs say when that applies).
- **`useOptimistic`**: optimistic UI for action-based flows. When the data lives in TanStack Query, use the mutation's `onMutate` optimistic update instead. Pick one mechanism per feature.
- **`use(promise)`**: read a promise created outside render, inside a `<Suspense>` boundary. Never create the promise during render.

## Custom hooks

- Extract a hook when the logic is stateful **and** either reused or complex enough to deserve a name and a test. Pure logic belongs in a plain function in `domain/` or `shared/lib`, not in a hook.
- Give each hook one concern, named for what it gives you (`useChangeUserRole`), not how it works.
- Return an object when there are more than two values; tuples only for `[value, setValue]` pairs.
- Don't wrap `useQuery` in a custom hook just to rename it. Export `queryOptions` factories and call `useQuery(userQueries.list(params))` at the call site. Write a hook when it adds behavior (combining queries, derived state, side effects).
- Test hooks with `renderHook` and real providers (see your track's `testing.md`).

## Component rules

- Use **stable keys** from data IDs, never array indexes for lists that can reorder, insert or delete.
- **Never define a component inside another component.** Its identity changes every render, so its state is lost.
- Prefer composition over prop drilling: pass `children` or slots before reaching for context.
- Keep components small: one reason to change. Split data-orchestrating containers from presentational parts when either grows large.
- Wrap async UI in `<Suspense>` with a skeleton, and in an error boundary (`react-error-boundary`, or your router's error boundary) with a retry that calls `reset` and `queryClient.resetQueries` or `QueryErrorResetBoundary`.
- Accessibility is not optional. Use semantic elements first, label every control, and keep focus visible and managed in dialogs (Radix does this; don't break it).
