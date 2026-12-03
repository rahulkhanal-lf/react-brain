import { isRouteErrorResponse, useRouteError } from 'react-router';
import { isAppError } from '@/shared/domain/errors';
import { toUserMessage } from '@/shared/lib/error-messages';
import { Button } from '@/shared/ui/button';

export function RouteError() {
  const error = useRouteError();
  const message = isAppError(error)
    ? toUserMessage(error)
    : isRouteErrorResponse(error) && error.status === 404
      ? "This page doesn't exist."
      : 'Something went wrong.';

  return (
    <main role="alert" className="mx-auto flex max-w-md flex-col items-center gap-4 py-24 text-center">
      <h1 className="text-xl font-semibold">{message}</h1>
      <Button variant="outline" onClick={() => { window.location.reload(); }}>
        Reload
      </Button>
    </main>
  );
}
