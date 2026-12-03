import { NavLink, Outlet, useNavigation } from 'react-router';
import { cn } from '@/shared/lib/cn';

export function AppLayout() {
  const navigation = useNavigation();

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="border-b">
        <nav aria-label="Main" className="container mx-auto flex h-14 items-center gap-6">
          <NavLink
            to="/users"
            className={({ isActive }) => cn('text-sm text-muted-foreground', isActive && 'font-medium text-foreground')}
          >
            Users
          </NavLink>
        </nav>
        <div
          aria-hidden="true"
          className={cn('h-0.5 bg-primary transition-opacity', navigation.state === 'loading' ? 'opacity-100' : 'opacity-0')}
        />
      </header>
      <Outlet />
    </div>
  );
}
