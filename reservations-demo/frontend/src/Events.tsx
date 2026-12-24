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

  useEffect(() => {
    listEvents(token).then(setEvents, fail);
    listReservations(token).then(setReservations, fail);
  }, [token]);

  const latestRequest = useRef(0);

  const open = (event: DemoEvent) => {
    const request = ++latestRequest.current;
    setSelected(event);
    setSeats([]);
    setNotice(null);
    loadSeats(event, request);
  };

  const loadSeats = (event: DemoEvent, request: number) =>
    listSeats(token, event.id).then((loaded) => {
      if (request === latestRequest.current) setSeats(loaded);
    }, fail);

  const hold = async (event: DemoEvent, seat: Seat) => {
    const request = ++latestRequest.current;
    setNotice(null);
    try {
      const reservation = await holdSeat(token, seat.id);
      setReservations((current) => [...current, reservation]);
      setNotice(`Seat ${seat.label} is yours for now. Pay before the hold runs out.`);
    } catch (reason) {
      if (reason instanceof SeatTakenError) setNotice(`Seat ${seat.label} was just taken. Choose another seat.`);
      else fail(reason);
    }
    await loadSeats(event, request);
    listEvents(token).then(setEvents, fail);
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
