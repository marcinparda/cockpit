import { BrowserRouter } from 'react-router-dom';
import { MeepleGate } from '@cockpit-app/meeple-feature';
import Router from './router';

export default function App() {
  return (
    <BrowserRouter>
      <MeepleGate>{(user) => <Router user={user} />}</MeepleGate>
    </BrowserRouter>
  );
}
