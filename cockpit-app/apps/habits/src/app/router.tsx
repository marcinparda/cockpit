import type { UserInfoResponse } from '@cockpit-app/api-types';
import { BrowserRouter, Navigate, Routes, Route } from 'react-router-dom';
import {
  FreezesPage,
  FreezeWizardPage,
  HabitDetailPage,
  HabitsPage,
  ReportPage,
  SettingsPage,
  TodayPage,
} from '@cockpit-app/habits-feature';
import AppLayout from './AppLayout';

interface RouterProps {
  user: Pick<UserInfoResponse, 'email'>;
}

export default function Router({ user }: RouterProps) {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout user={user} />}>
          <Route path="/" element={<TodayPage />} />
          <Route path="/habits" element={<HabitsPage />} />
          <Route path="/habits/:id" element={<HabitDetailPage />} />
          <Route path="/report" element={<ReportPage />} />
          <Route path="/stats" element={<Navigate to="/report" replace />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/settings/freezes" element={<FreezesPage />} />
          <Route path="/settings/freezes/new" element={<FreezeWizardPage />} />
          <Route path="/settings/freezes/:id" element={<FreezeWizardPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
