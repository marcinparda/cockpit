import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@cockpit-app/shared-react-ui';

export interface HelperCard {
  to: string;
  title: string;
  description: string;
  icon?: ReactNode;
}

interface HelperGridProps {
  helpers: HelperCard[];
}

/** One card per helper; every card is a link to the helper's screen. */
export function HelperGrid({ helpers }: HelperGridProps) {
  return (
    <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
      {helpers.map(({ to, title, description, icon }) => (
        <li key={to}>
          <Link
            to={to}
            className="focus-visible:ring-ring block h-full rounded-xl outline-none focus-visible:ring-2"
          >
            <Card className="hover:bg-accent h-full gap-2 py-4 transition-colors">
              <CardHeader className="px-4">
                {icon}
                <CardTitle>{title}</CardTitle>
                <CardDescription>{description}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        </li>
      ))}
    </ul>
  );
}
