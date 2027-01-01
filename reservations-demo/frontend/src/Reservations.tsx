import type { Payment, PaymentMethod, Reservation } from "./api";
import { Countdown } from "./Countdown";

interface Props {
  reservations: Reservation[];
  payments: Payment[];
  paymentNotice: string | null;
  onPay: (reservation: Reservation, method: PaymentMethod) => void;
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

export function Reservations({ reservations, payments, paymentNotice, onPay }: Props) {
  const paymentOf = (reservation: Reservation) => payments.find((p) => p.reservation_id === reservation.id);

  return (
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
                  <button type="button" onClick={() => onPay(reservation, "accepted_card")} aria-label={`Pay for seat ${reservation.seat_label}`}>
                    Pay
                  </button>{" "}
                  <button
                    type="button"
                    onClick={() => onPay(reservation, "declined_card")}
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
  );
}
