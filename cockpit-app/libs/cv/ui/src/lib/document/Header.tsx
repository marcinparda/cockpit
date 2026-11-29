import { TypographyH1 } from '@cockpit-app/shared-react-ui';
import { Phone, Mail, Linkedin, MapPin } from 'lucide-react';
import type { HeaderData } from '@cockpit-app/cv-util';

export interface HeaderProps {
  headerData: HeaderData;
}

export function Header({ headerData }: HeaderProps) {
  const { name, title, phone, email, linkedin, location } = headerData;
  return (
    <div className="mb-4">
      <TypographyH1>{name}</TypographyH1>
      <h2 className="mb-4 text-xl text-gray-600">{title}</h2>
      <div className="flex flex-wrap gap-4 text-sm text-gray-600 max-sm:flex-col max-sm:gap-2">
        <div className="flex items-center gap-1">
          <Phone className="h-4 w-4 shrink-0" />
          <span>{phone}</span>
        </div>
        <div className="flex items-center gap-1">
          <Mail className="h-4 w-4 shrink-0" />
          <span className="min-w-0 wrap-break-word">{email}</span>
        </div>
        <div className="flex items-center gap-1">
          <Linkedin className="h-4 w-4 shrink-0" />
          {linkedin && (
            <a
              href={`https://${linkedin.url}`}
              className="min-w-0 wrap-break-word text-blue-600 underline"
              target="_blank"
              rel="noopener noreferrer"
            >
              {linkedin.text || linkedin.url}
            </a>
          )}
        </div>
        <div className="flex items-center gap-1">
          <MapPin className="h-4 w-4 shrink-0" />
          <span>{location}</span>
        </div>
      </div>
    </div>
  );
}
