const GATEWAY_URL: string = import.meta.env.VITE_GATEWAY_URL ?? "http://localhost:8400";

export interface DemoUser {
  id: string;
  name: string;
}

export interface Session {
  token: string;
  expires_at: number;
  user: DemoUser;
}

export interface DemoEvent {
  id: string;
  name: string;
  venue: string;
  starts_at: string;
  free_seats: number;
}

export interface Seat {
  id: string;
  label: string;
  status: "free" | "held" | "reserved";
}

export interface Reservation {
  id: string;
  event_name: string;
  seat_label: string;
  status: "held" | "payment_pending" | "confirmed" | "failed" | "expired";
  failure_reason: string | null;
  hold_expires_at: string;
  seconds_left: number;
}

export interface Payment {
  id: string;
  reservation_id: string;
  status: "succeeded" | "declined" | "refunded";
}

/** The seat was taken by someone else first. */
export class SeatTakenError extends Error {}

/** The reservation can't be paid, with the reason the gateway gave. */
export class PaymentRefusedError extends Error {}

/** The gateway rejected the demo login: missing, tampered or expired. */
export class LoginRejectedError extends Error {}

async function request<T>(
  path: string,
  init: RequestInit = {},
  token?: string,
  errors: Record<number, () => Error> = {},
): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${GATEWAY_URL}${path}`, { ...init, headers });
  if (response.status === 401) throw new LoginRejectedError("Login rejected");
  if (response.status in errors) throw errors[response.status]();
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return (await response.json()) as T;
}

export const listUsers = () => request<DemoUser[]>("/api/v1/users");

export const createUser = (name: string) =>
  request<DemoUser>("/api/v1/users", { method: "POST", body: JSON.stringify({ name }) });

export const logIn = (userId: string) =>
  request<Session>("/api/v1/sessions", { method: "POST", body: JSON.stringify({ user_id: userId }) });

export const listEvents = (token: string) => request<DemoEvent[]>("/api/v1/events", {}, token);

export const listSeats = (token: string, eventId: string) =>
  request<Seat[]>(`/api/v1/events/${eventId}/seats`, {}, token);

export const holdSeat = (token: string, seatId: string) =>
  request<Reservation>(
    "/api/v1/reservations",
    { method: "POST", body: JSON.stringify({ seat_id: seatId }) },
    token,
    { 409: () => new SeatTakenError("Seat taken") },
  );

export const listReservations = (token: string) => request<Reservation[]>("/api/v1/reservations", {}, token);

export const listPayments = (token: string) => request<Payment[]>("/api/v1/payments", {}, token);

export type PaymentMethod = "accepted_card" | "declined_card";

export const payForReservation = async (
  token: string,
  reservationId: string,
  paymentMethod: PaymentMethod,
): Promise<Reservation> => {
  const response = await fetch(`${GATEWAY_URL}/api/v1/reservations/${reservationId}/payment`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ payment_method: paymentMethod }),
  });
  if (response.status === 401) throw new LoginRejectedError("Login rejected");
  if (response.status === 404 || response.status === 409) {
    const { detail } = (await response.json()) as { detail: string };
    throw new PaymentRefusedError(detail);
  }
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return (await response.json()) as Reservation;
};
