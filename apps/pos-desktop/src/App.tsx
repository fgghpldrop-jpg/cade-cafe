import { useState } from 'react';
import { Login } from './Login';
import { Pos } from './Pos';
import { ErrorBoundary } from './ErrorBoundary';

export default function App() {
  const [loggedIn, setLoggedIn] = useState(!!localStorage.getItem('accessToken'));

  if (!loggedIn) {
    return (
      <ErrorBoundary fallbackTitle="Ошибка входа">
        <Login onSuccess={() => setLoggedIn(true)} />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary fallbackTitle="Ошибка кассы">
      <Pos onLogout={() => setLoggedIn(false)} />
    </ErrorBoundary>
  );
}
