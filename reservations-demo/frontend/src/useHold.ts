import { useState, type MutableRefObject } from "react";
import { type DemoEvent, holdSeat, type Reservation, type Seat, SeatTakenError } from "./api";

interface Options {
  token: string;
  /** The event whose seats are on screen: a hold that answers after another one was opened must not touch it. */
  openEventId: MutableRefObject<string | null>;
  fail: (reason: unknown) => void;
  onHeld: (reservation: Reservation) => void;
  reloadSeats: (eventId: string) => Promise<void>;
  reloadEvents: () => Promise<void>;
}

export function useHold({ token, openEventId, fail, onHeld, reloadSeats, reloadEvents }: Options) {
  const [notice, setNotice] = useState<string | null>(null);

  const hold = async (event: DemoEvent, seat: Seat) => {
    // The user can open another event while the hold is in flight: its notice and seats belong to this event only.
    const isStillOpen = () => openEventId.current === event.id;
    setNotice(null);
    try {
      const reservation = await holdSeat(token, seat.id);
      onHeld(reservation);
      if (isStillOpen()) setNotice(`Seat ${seat.label} is yours for now. Pay before the hold runs out.`);
    } catch (reason) {
      if (!(reason instanceof SeatTakenError)) fail(reason);
      else if (isStillOpen()) setNotice(`Seat ${seat.label} was just taken. Choose another seat.`);
    }
    if (isStillOpen()) await reloadSeats(event.id);
    reloadEvents();
  };

  return { hold, notice, clearNotice: () => setNotice(null) };
}
