'use client';

import { useId, type ComponentProps } from 'react';
import { useControllableState } from '@/shared/hooks/use-controllable-state';
import { cn } from '@/shared/lib/cn';
import { createStrictContext } from '@/shared/lib/create-strict-context';
import { Button } from '@/shared/ui/button';

type StepperContextValue = {
  activeStep: number;
  setActiveStep: (step: number) => void;
  count: number;
  baseId: string;
};

const [StepperContext, useStepperContext] = createStrictContext<StepperContextValue>('StepperRoot');

const stepState = (index: number, active: number) =>
  index < active ? 'complete' : index === active ? 'active' : 'upcoming';

type StepperRootProps = Omit<ComponentProps<'div'>, 'defaultValue'> & {
  count: number;
  value?: number;
  defaultValue?: number;
  onValueChange?: (step: number) => void;
};

export function StepperRoot({ count, value, defaultValue = 0, onValueChange, className, ...props }: StepperRootProps) {
  const [activeStep, setValue] = useControllableState({ value, defaultValue, onChange: onValueChange });
  const baseId = useId();
  const setActiveStep = (step: number) => {
    setValue(Math.min(count - 1, Math.max(0, step)));
  };

  return (
    <StepperContext value={{ activeStep, setActiveStep, count, baseId }}>
      <div data-slot="stepper" className={cn('flex flex-col gap-6', className)} {...props} />
    </StepperContext>
  );
}

export function StepperList({ className, ...props }: ComponentProps<'ol'>) {
  return <ol data-slot="stepper-list" className={cn('flex items-center gap-2', className)} {...props} />;
}

type StepperItemProps = ComponentProps<'li'> & { index: number };

export function StepperItem({ index, className, children, ...props }: StepperItemProps) {
  const { activeStep, baseId } = useStepperContext('StepperItem');
  const state = stepState(index, activeStep);
  return (
    <li
      id={`${baseId}-step-${String(index)}`}
      data-slot="stepper-item"
      data-state={state}
      aria-current={state === 'active' ? 'step' : undefined}
      className={cn(
        'flex flex-1 items-center gap-2 text-sm text-muted-foreground',
        'data-[state=active]:font-medium data-[state=active]:text-foreground data-[state=complete]:text-primary',
        className,
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className="flex size-6 shrink-0 items-center justify-center rounded-full border text-xs data-[state=active]:border-primary"
        data-state={state}
      >
        {state === 'complete' ? '✓' : index + 1}
      </span>
      {children}
    </li>
  );
}

type StepperPanelProps = ComponentProps<'section'> & { index: number };

export function StepperPanel({ index, className, ...props }: StepperPanelProps) {
  const { activeStep, baseId } = useStepperContext('StepperPanel');
  if (index !== activeStep) return null;
  return (
    <section
      data-slot="stepper-panel"
      aria-labelledby={`${baseId}-step-${String(index)}`}
      className={cn('outline-none', className)}
      {...props}
    />
  );
}

export function StepperPrevious({ onClick, disabled, ...props }: ComponentProps<typeof Button>) {
  const { activeStep, setActiveStep } = useStepperContext('StepperPrevious');
  return (
    <Button
      variant="outline"
      disabled={disabled ?? activeStep === 0}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) setActiveStep(activeStep - 1);
      }}
      {...props}
    />
  );
}

/** Call event.preventDefault() in onClick (e.g. when validation fails) to stay on the current step. */
export function StepperNext({ onClick, disabled, ...props }: ComponentProps<typeof Button>) {
  const { activeStep, setActiveStep, count } = useStepperContext('StepperNext');
  return (
    <Button
      disabled={disabled ?? activeStep === count - 1}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) setActiveStep(activeStep + 1);
      }}
      {...props}
    />
  );
}

export function useStepper() {
  const { activeStep, setActiveStep, count } = useStepperContext('useStepper');
  return { activeStep, count, isFirst: activeStep === 0, isLast: activeStep === count - 1, goTo: setActiveStep };
}
