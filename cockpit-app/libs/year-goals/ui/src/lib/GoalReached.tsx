import { useEffect } from 'react';
import {
  ConfettiAnimation,
  usePrefersReducedMotion,
} from '@cockpit-app/shared-react-ui';

interface GoalReachedProps {
  /** What the banner says, e.g. "Goal reached: Films". */
  message: string;
  onDone: () => void;
}

const SHOWN_MS = 3000;

/**
 * The big celebration: confetti over the whole screen and a banner with the
 * goal's name. With reduced motion only the still banner shows. It lets every
 * tap through and takes itself away.
 */
export function GoalReached({ message, onDone }: GoalReachedProps) {
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const timer = setTimeout(onDone, SHOWN_MS);
    return () => clearTimeout(timer);
  }, [onDone]);

  return (
    <>
      {!reducedMotion && <ConfettiAnimation />}
      <div className="pointer-events-none fixed inset-x-0 top-6 z-50 flex justify-center px-4">
        <p
          role="status"
          className="bg-background rounded-2xl border px-5 py-3 text-lg font-bold shadow-lg"
          style={
            reducedMotion
              ? undefined
              : { animation: 'goal-reached-in 0.4s ease-out' }
          }
        >
          {!reducedMotion && (
            <style>{`@keyframes goal-reached-in { 0% { transform: translateY(-1rem) scale(0.9); opacity: 0; } 100% { transform: none; opacity: 1; } }`}</style>
          )}
          {message}
        </p>
      </div>
    </>
  );
}
