import { BrowserRouter } from 'react-router-dom';
import { RequireUser } from '@cockpit-app/shared-react-feature';
import { YearGoalsGate } from '@cockpit-app/year-goals-feature';
import Router from './router';

export default function App() {
  return (
    <RequireUser>
      {(user) => (
        <YearGoalsGate>
          <BrowserRouter>
            <Router user={user} />
          </BrowserRouter>
        </YearGoalsGate>
      )}
    </RequireUser>
  );
}
