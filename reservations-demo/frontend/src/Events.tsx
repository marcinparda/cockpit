import { useEffect, useRef, useState } from "react";
import {
  type DemoEvent,
  holdSeat,
  listEvents,
  listPayments,
  listReservations,
  listSeats,
  LoginRejectedError,
  PaymentRefusedError,
  type Payment,
  type PaymentMethod,
  payForReservation,
  type Reservation,
  type Seat,
  SeatTakenError,
} from "./api";
import { Countdown } from "./Countdown";

interface Props {
  token: string;
  onLoginRejected: () => void;
}

function describe(reservation: Reservation, payment: Payment | undefined) {
  if (reservation.status === "confirmed") return "confirmed";
  if (reservation.status === "payment_pending") return "paying…";
  if (reservation.status === "expired") {
    if (payment?.status === "refunded") return "the hold expired, your payment was refunded";
    if (payment) return "the hold expired, your payment is being refunded…";
    return "the hold expired, the seat is free again";
  }
  if (reservation.status === "failed") return `payment failed (${reservation.failure_reason}), the seat is free again`;
  return (
    <>
      held, <Countdown expiresAt={reservation.hold_expires_at} /> left
    </>
  );
}

export function Events({ token, onLoginRejected }: Props) {
  const [events, setEvents] = useState<DemoEvent[]>([]);
  const [selected, setSelected] = useState<DemoEvent | null>(null);
  const [seats, setSeats] = useState<Seat[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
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
    refreshReservations();
  }, [token]);

  const latestRequest = useRef(0);
  const openEventId = useRef<string | null>(null);

  const open = (event: DemoEvent) => {
    openEventId.current = event.id;
    setSelected(event);
    setSeats([]);
    setNotice(null);
    loadSeats(event.id);
  };

  const loadSeats = (eventId: string) => {
    const request = ++latestRequest.current;
    return listSeats(token, eventId).then((loaded) => {
      if (request === latestRequest.current) setSeats(loaded);
    }, fail);
  };

  const [paymentNotice, setPaymentNotice] = useState<string | null>(null);

  // A response older than a local change (a new hold, a payment) would undo it: only the newest request counts.
  const latestReservationsRequest = useRef(0);

  const refreshReservations = () => {
    const request = ++latestReservationsRequest.current;
    return Promise.all([listReservations(token), listPayments(token)]).then(([loaded, loadedPayments]) => {
      if (request !== latestReservationsRequest.current) return;
      setReservations(loaded);
      setPayments(loadedPayments);
    }, fail);
  };

  const paymentOf = (reservation: Reservation) => payments.find((p) => p.reservation_id === reservation.id);

  // Poll while something can still change without the user acting: a paid reservation is confirmed a moment later,
  // a hold expires when its time runs out, and an expired reservation's payment is refunded a moment after that.
  const isWaiting = reservations.some(
    (reservation) =>
      reservation.status === "payment_pending" ||
      reservation.status === "held" ||
      (reservation.status === "expired" && paymentOf(reservation)?.status === "succeeded"),
  );
  useEffect(() => {
    if (!isWaiting) return;
    const timer = setInterval(async () => {
      await refreshReservations();
      loadEvents();
      if (openEventId.current) loadSeats(openEventId.current);
    }, 1000);
    return () => clearInterval(timer);
  }, [isWaiting, token]);

  const pay = async (reservation: Reservation, method: PaymentMethod) => {
    setPaymentNotice(null);
    try {
      const updated = await payForReservation(token, reservation.id, method);
      latestReservationsRequest.current++;
      setReservations((current) => current.map((r) => (r.id === updated.id ? updated : r)));
    } catch (reason) {
      if (reason instanceof PaymentRefusedError) setPaymentNotice(`Seat ${reservation.seat_label} can't be paid: ${reason.message}.`);
      else fail(reason);
    }
  };

  const hold = async (event: DemoEvent, seat: Seat) => {
    // The user can open another event while the hold is in flight: its notice and seats belong to this event only.
    const isStillOpen = () => openEventId.current === event.id;
    setNotice(null);
    try {
      const reservation = await holdSeat(token, seat.id);
      latestReservationsRequest.current++;
      setReservations((current) => [...current, reservation]);
      if (isStillOpen()) setNotice(`Seat ${seat.label} is yours for now. Pay before the hold runs out.`);
    } catch (reason) {
      if (!(reason instanceof SeatTakenError)) fail(reason);
      else if (isStillOpen()) setNotice(`Seat ${seat.label} was just taken. Choose another seat.`);
    }
    if (isStillOpen()) await loadSeats(event.id);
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
                {reservation.event_name}, seat {reservation.seat_label}: {describe(reservation, paymentOf(reservation))}
                {reservation.status === "held" && (
                  <>
                    {" "}
                    <button type="button" onClick={() => pay(reservation, "accepted_card")} aria-label={`Pay for seat ${reservation.seat_label}`}>
                      Pay
                    </button>{" "}
                    <button
                      type="button"
                      onClick={() => pay(reservation, "declined_card")}
                      aria-label={`Use a declined card for seat ${reservation.seat_label}`}
                    >
                      Pay with a declined card
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
        {paymentNotice && <p role="status">{paymentNotice}</p>}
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
