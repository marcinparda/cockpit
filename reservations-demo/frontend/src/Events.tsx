import { useEffect, useRef, useState } from "react";
import {
  type DemoEvent,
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
} from "./api";
import { Reservations } from "./Reservations";
import { useHold } from "./useHold";

interface Props {
  token: string;
  onLoginRejected: () => void;
}

export function Events({ token, onLoginRejected }: Props) {
  const [events, setEvents] = useState<DemoEvent[]>([]);
  const [selected, setSelected] = useState<DemoEvent | null>(null);
  const [seats, setSeats] = useState<Seat[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [error, setError] = useState<string | null>(null);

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
    clearNotice();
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

  const { hold, notice, clearNotice } = useHold({
    token,
    openEventId,
    fail,
    onHeld: (reservation) => {
      latestReservationsRequest.current++;
      setReservations((current) => [...current, reservation]);
    },
    reloadSeats: loadSeats,
    reloadEvents: loadEvents,
  });

  return (
    <main>
      <h1>Events</h1>
      {error && <p role="alert">{error}</p>}
      <Reservations reservations={reservations} payments={payments} paymentNotice={paymentNotice} onPay={pay} />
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
