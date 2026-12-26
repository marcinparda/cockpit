import type { UserInfoResponse } from '@cockpit-app/api-types';
import { Route, Routes } from 'react-router-dom';
import {
  GoalPage,
  MonthPage,
  PlanPage,
  YearPage,
} from '@cockpit-app/year-goals-feature';
import AppLayout from './AppLayout';

interface RouterProps {
  user: Pick<UserInfoResponse, 'email'>;
}

export default function Router({ user }: RouterProps) {
  return (
    <Routes>
      <Route element={<AppLayout user={user} />}>
        <Route path="/" element={<YearPage />} />
        <Route path="/goal/:id" element={<GoalPage />} />
        <Route path="/month" element={<MonthPage />} />
        <Route path="/plan" element={<PlanPage />} />
      </Route>
    </Routes>
  );
}
