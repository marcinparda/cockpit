import { useEffect, useRef } from 'react';
import type { DiceRoll, DieStyle } from '../diceShared';
import { DiceScene } from './scene';

interface DiceTable3DProps {
  /** The dice on the table: the roll being thrown, or the last one at rest. */
  roll: DiceRoll | null;
  style: DieStyle;
  /** Counts the throws: a new number throws the dice to `roll`, the same one only redraws them. */
  throwId: number;
  /** The dice stopped on `roll`. */
  onSettled: () => void;
  /** This device could not draw the table: the 2D dice take over. */
  onUnavailable: () => void;
  className?: string;
}

/** The dice thrown in 3D. Loaded on its own, so the 3D code is downloaded only when Dice opens. */
export default function DiceTable3D({
  roll,
  style,
  throwId,
  onSettled,
  onUnavailable,
  className = '',
}: DiceTable3DProps) {
  const slot = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<DiceScene | null>(null);
  const thrown = useRef(throwId);
  const callbacks = useRef({ onSettled, onUnavailable });
  callbacks.current = { onSettled, onUnavailable };

  useEffect(() => {
    try {
      scene.current = new DiceScene(canvas.current as HTMLCanvasElement);
    } catch {
      callbacks.current.onUnavailable();
      return;
    }
    const el = slot.current as HTMLDivElement;
    const observer = new ResizeObserver(() =>
      scene.current?.resize(el.clientWidth, el.clientHeight),
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    if (!roll || !scene.current) return;
    const animate = throwId !== thrown.current;
    thrown.current = throwId;
    const el = slot.current as HTMLDivElement;
    scene.current.resize(el.clientWidth, el.clientHeight);
    scene.current.show(roll, style, animate, () =>
      callbacks.current.onSettled(),
    );
  }, [roll, style, throwId]);

  return (
    <div ref={slot} className={className}>
      <canvas ref={canvas} aria-hidden className="size-full" />
    </div>
  );
}
