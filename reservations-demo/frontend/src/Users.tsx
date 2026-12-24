import { type FormEvent, useEffect, useState } from "react";
import { createUser, type DemoUser, listUsers, logIn, type Session } from "./api";

interface Props {
  notice: string | null;
  onLoggedIn: (session: Session) => void;
}

export function Users({ notice, onLoggedIn }: Props) {
  const [users, setUsers] = useState<DemoUser[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listUsers().then(setUsers, () => setError("Could not load the users."));
  }, []);

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    try {
      const user = await createUser(name.trim());
      setUsers((current) => [...current, user]);
      setName("");
    } catch {
      setError("Could not create the user.");
    }
  };

  const pick = async (user: DemoUser) => {
    try {
      onLoggedIn(await logIn(user.id));
    } catch {
      setError("Could not log in.");
    }
  };

  return (
    <main>
      <h1>Pick a user</h1>
      <p>Artificial users have no password. Create as many as you like and log in as any of them.</p>
      {notice && <p role="alert">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      <form onSubmit={add}>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
        </label>
        <button type="submit">Create user</button>
      </form>
      <h2>Users</h2>
      {users.length === 0 ? (
        <p>No users yet. Create one above.</p>
      ) : (
        <ul>
          {users.map((user) => (
            <li key={user.id}>
              {user.name}{" "}
              <button type="button" onClick={() => pick(user)} aria-label={`Log in as ${user.name}`}>
                Log in
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
