import { useEffect, useRef, useState } from "react";
import {
  type DemoEvent,
  holdSeat,
  listEvents,
  listReservations,
  listSeats,
  LoginRejectedError,
  type Reservation,
  type Seat,
  SeatTakenError,
} from "./api";
import { Countdown } from "./Countdown";

interface Props {
  token: string;
  onLoginRejected: () => void;
}

export function Events({ token, onLoginRejected }: Props) {
  const [events, setEvents] = useState<DemoEvent[]>([]);
  const [selected, setSelected] = useState<DemoEvent | null>(null);
  const [seats, setSeats] = useState<Seat[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const fail = (reason: unknown) => {
    if (reason instanceof LoginRejectedError) onLoginRejected();
    else setError("Something went wrong. Try again.");
  };

  const latestEventsRequest = useRef(0);

  const loadEvents = () => {
    const request = ++latestEventsRequest.current;
    return listEvents(token).then((loaded) => {
      if (request === latestEventsRequest.current) setEvents(loaded);
    }, fail);
  };

  useEffect(() => {
    loadEvents();
    listReservations(token).then(setReservations, fail);
  }, [token]);

  const latestRequest = useRef(0);
  const openEventId = useRef<string | null>(null);

  const open = (event: DemoEvent) => {
    openEventId.current = event.id;
    setSelected(event);
    setSeats([]);
    setNotice(null);
    loadSeats(event);
  };

  const loadSeats = (event: DemoEvent) => {
    const request = ++latestRequest.current;
    return listSeats(token, event.id).then((loaded) => {
      if (request === latestRequest.current) setSeats(loaded);
    }, fail);
  };

  const hold = async (event: DemoEvent, seat: Seat) => {
    // The user can open another event while the hold is in flight: its notice and seats belong to this event only.
    const isStillOpen = () => openEventId.current === event.id;
    setNotice(null);
    try {
      const reservation = await holdSeat(token, seat.id);
      setReservations((current) => [...current, reservation]);
      if (isStillOpen()) setNotice(`Seat ${seat.label} is yours for now. Pay before the hold runs out.`);
    } catch (reason) {
      if (!(reason instanceof SeatTakenError)) fail(reason);
      else if (isStillOpen()) setNotice(`Seat ${seat.label} was just taken. Choose another seat.`);
    }
    if (isStillOpen()) await loadSeats(event);
    loadEvents();
  };

  return (
    <main>
      <h1>Events</h1>
      {error && <p role="alert">{error}</p>}
      <section aria-label="Your reservations">
        <h2>Your reservations</h2>
        {reservations.length === 0 ? (
          <p>You hold no seats yet.</p>
        ) : (
          <ul>
            {reservations.map((reservation) => (
              <li key={reservation.id}>
                {reservation.event_name}, seat {reservation.seat_label}: held,{" "}
                <Countdown expiresAt={reservation.hold_expires_at} /> left
              </li>
            ))}
          </ul>
        )}
      </section>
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
          {notice && <p role="status">{notice}</p>}
          <ul className="seats">
            {seats.map((seat) => (
              <li key={seat.id} data-status={seat.status}>
                {seat.label}: {seat.status}
                {seat.status === "free" && (
                  <>
                    {" "}
                    <button type="button" onClick={() => hold(selected, seat)} aria-label={`Hold seat ${seat.label}`}>
                      Hold
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
