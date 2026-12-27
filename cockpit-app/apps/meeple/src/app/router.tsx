import { Route, Routes } from 'react-router-dom';
import {
  DicePage,
  HomePage,
  NarratorPage,
  SettingsPage,
  SpyPage,
  TurnTimerPage,
} from '@cockpit-app/meeple-feature';
import AppLayout from './AppLayout';

export default function Router() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/timer" element={<TurnTimerPage />} />
        <Route path="/dice" element={<DicePage />} />
        <Route path="/spy" element={<SpyPage />} />
        <Route path="/narrator" element={<NarratorPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
    </Routes>
  );
}
