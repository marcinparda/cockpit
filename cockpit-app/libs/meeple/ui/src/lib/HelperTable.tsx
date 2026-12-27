import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { MatPattern } from './table/art';
import { woodClass } from './table/woodStyles';

/** A helper lying on the mat: where it goes, what it looks like and where it is placed. */
export interface HelperObject {
  to: string;
  title: string;
  /** Decorative art of the object (an SVG filling its box). */
  art: ReactNode;
  /** Centre of the object, in percent of the screen. */
  x: number;
  y: number;
  /** Width of the art box, in rem. Defaults to 9. */
  size?: number;
  /** Turn of the object on the mat, in degrees. */
  turn?: number;
}

interface HelperTableProps {
  helpers: HelperObject[];
}

/** The home screen: each helper is an object on the mat with a wooden label; every one is a link. */
export function HelperTable({ helpers }: HelperTableProps) {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <MatPattern />
      <h1 className="absolute inset-x-0 top-3 text-center font-serif text-4xl font-bold">
        Meeple
      </h1>
      <ul>
        {helpers.map(({ to, title, art, x, y, size = 9, turn = 0 }) => (
          <li
            key={to}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${x}%`, top: `${y}%` }}
          >
            <Link
              to={to}
              className="flex flex-col items-center gap-2 rounded-xl outline-none focus-visible:ring-4 focus-visible:ring-[#f3ead7]"
            >
              <span
                aria-hidden
                className="block"
                style={{
                  width: `${size}rem`,
                  height: `${size}rem`,
                  transform: `rotate(${turn}deg)`,
                }}
              >
                {art}
              </span>
              <span className={woodClass}>{title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
