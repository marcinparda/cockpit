import type { UserInfoResponse } from '@cockpit-app/api-types';
import { Route, Routes } from 'react-router-dom';
import { HomePage, SettingsPage } from '@cockpit-app/meeple-feature';
import AppLayout from './AppLayout';

interface RouterProps {
  user: Pick<UserInfoResponse, 'email'>;
}

export default function Router({ user }: RouterProps) {
  return (
    <Routes>
      <Route element={<AppLayout user={user} />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
    </Routes>
  );
}
