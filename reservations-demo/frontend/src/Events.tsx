import { useEffect, useRef, useState } from "react";
import { type DemoEvent, listEvents, listSeats, LoginRejectedError, type Seat } from "./api";

interface Props {
  token: string;
  onLoginRejected: () => void;
}

export function Events({ token, onLoginRejected }: Props) {
  const [events, setEvents] = useState<DemoEvent[]>([]);
  const [selected, setSelected] = useState<DemoEvent | null>(null);
  const [seats, setSeats] = useState<Seat[]>([]);
  const [error, setError] = useState<string | null>(null);

  const fail = (reason: unknown) => {
    if (reason instanceof LoginRejectedError) onLoginRejected();
    else setError("Something went wrong. Try again.");
  };

  useEffect(() => {
    listEvents(token).then(setEvents, fail);
  }, [token]);

  const latestRequest = useRef(0);

  const open = (event: DemoEvent) => {
    const request = ++latestRequest.current;
    setSelected(event);
    setSeats([]);
    listSeats(token, event.id).then((loaded) => {
      if (request === latestRequest.current) setSeats(loaded);
    }, fail);
  };

  return (
    <main>
      <h1>Events</h1>
      {error && <p role="alert">{error}</p>}
      <ul>
        {events.map((event) => (
          <li key={event.id}>
            <button type="button" onClick={() => open(event)}>
              {event.name}
            </button>{" "}
            {event.venue}, {new Date(event.starts_at).toLocaleDateString()} · {event.free_seats} free seats
          </li>
        ))}
      </ul>
      {selected && (
        <section aria-label={`Seats for ${selected.name}`}>
          <h2>{selected.name}</h2>
          <ul className="seats">
            {seats.map((seat) => (
              <li key={seat.id} data-status={seat.status}>
                {seat.label}: {seat.status}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
