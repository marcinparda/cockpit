import { useState } from "react";
import type { Session } from "./api";
import { Events } from "./Events";
import { clearSession, loadSession, saveSession } from "./session";
import { Users } from "./Users";

export function App() {
  const [session, setSession] = useState<Session | null>(loadSession);
  const [notice, setNotice] = useState<string | null>(null);

  const logOut = (message: string | null) => {
    clearSession();
    setSession(null);
    setNotice(message);
  };

  if (!session) {
    return (
      <Users
        notice={notice}
        onLoggedIn={(next) => {
          saveSession(next);
          setNotice(null);
          setSession(next);
        }}
      />
    );
  }

  return (
    <>
      <header>
        <strong>Reservations demo</strong>
        <span>
          Logged in as <b>{session.user.name}</b>
        </span>
        <button type="button" onClick={() => logOut(null)}>
          Switch user
        </button>
      </header>
      <Events token={session.token} onLoginRejected={() => logOut("Your login expired or is invalid. Pick a user to log in again.")} />
    </>
  );
}
