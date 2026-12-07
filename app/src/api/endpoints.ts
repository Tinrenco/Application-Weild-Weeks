// One function per API route. Types mirror what the API sends:
// keep them in sync with api/src (users.ts, routes/*.ts).
import { API_URL, apiFetch } from "./client";

export type Role = "STUDENT" | "ORGANIZER";

export type FamilyMember = {
  id: number;
  firstName: string;
  lastName: string;
  isFamilyHead: boolean;
};

export type Profile = {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  promo: number | null;
  role: Role;
  isFamilyHead: boolean;
  language: string;
  family: { id: number; name: string; members: FamilyMember[] } | null;
};

/** What every login method returns (dev login now, ViaRézo later). */
export type Session = { token: string; user: Profile };

export type Health = { status: "ok" | "error"; database: "ok" | "unreachable" };

export type DevUser = {
  id: number;
  firstName: string;
  lastName: string;
  role: Role;
  isFamilyHead: boolean;
  family: { name: string } | null;
};

export type EventType = "PARTY" | "SNACK" | "ASSOCIATION" | "SPORT" | "SCHOOL";

/** See api/src/events.ts. Dates are ISO strings (JSON has no date type). */
export type Event = {
  id: number;
  title: string;
  description: string;
  type: EventType;
  startsAt: string;
  endsAt: string;
  place: { id: number; name: string; latitude: number; longitude: number } | null;
  associations: { id: number; name: string; slug: string; logoUrl: string | null }[];
  isFavorite: boolean;
  /** Null when the event has no shotgun. `url` is only sent to family heads and organizers. */
  shotgun: { opensAt: string | null; url: string | null } | null;
};

export const getHealth = () => apiFetch<Health>("/health");

export const getMe = () => apiFetch<Profile>("/me");

export const getEvents = () => apiFetch<Event[]>("/events");

/** What an organizer sends to create an event (see eventBody in api/src/routes/events.ts). */
export type EventInput = {
  title: string;
  description: string;
  type: EventType;
  startsAt: string;
  endsAt: string;
  placeId: number | null;
  associationIds: number[];
  shotgunUrl: string | null;
  shotgunOpensAt: string | null;
};

export type Place = {
  id: number;
  name: string;
  type: "SCHOOL" | "ASSOCIATION" | "SPORT" | "OUTDOOR" | "OTHER";
  latitude: number;
  longitude: number;
};

/** An association that can organize events (see GET /api/associations). */
export type Association = {
  id: number;
  name: string;
  slug: string;
  logoUrl: string | null;
  description: string;
  instagramUrl: string | null;
  websiteUrl: string | null;
};

export const createEvent = (event: EventInput) =>
  apiFetch<Event>("/events", { method: "POST", body: event });

export const updateEvent = (eventId: number, event: EventInput) =>
  apiFetch<Event>(`/events/${eventId}`, { method: "PUT", body: event });

export const deleteEvent = (eventId: number) =>
  apiFetch<null>(`/events/${eventId}`, { method: "DELETE" });

export const getPlaces = () => apiFetch<Place[]>("/places");

export const getAssociations = () => apiFetch<Association[]>("/associations");

// --- Organizer space: places, associations, announcements, families ---

export type PlaceInput = Omit<Place, "id">;

export const createPlace = (place: PlaceInput) =>
  apiFetch<Place>("/places", { method: "POST", body: place });

export const deletePlace = (placeId: number) =>
  apiFetch<null>(`/places/${placeId}`, { method: "DELETE" });

export type AssociationInput = {
  name: string;
  description: string;
  instagramUrl: string | null;
  websiteUrl: string | null;
};

export const createAssociation = (association: AssociationInput) =>
  apiFetch<Association>("/associations", { method: "POST", body: association });

export const deleteAssociation = (associationId: number) =>
  apiFetch<null>(`/associations/${associationId}`, { method: "DELETE" });

/** See api/src/routes/announcements.ts. */
export type Announcement = {
  id: number;
  title: string;
  content: string;
  publishedAt: string;
  author: { firstName: string; lastName: string } | null;
};

export const getAnnouncements = () => apiFetch<Announcement[]>("/announcements");

export const createAnnouncement = (announcement: { title: string; content: string }) =>
  apiFetch<Announcement>("/announcements", { method: "POST", body: announcement });

export const deleteAnnouncement = (announcementId: number) =>
  apiFetch<null>(`/announcements/${announcementId}`, { method: "DELETE" });

/** A family as the organizer space shows it (see api/src/routes/families.ts). */
export type FamilyOverview = {
  id: number;
  name: string;
  members: (FamilyMember & { hasLoggedIn: boolean })[];
};

/** A problem in the families CSV (see CsvProblem in api/src/families.ts). */
export type CsvProblem = {
  line: number;
  code:
    | "empty_file"
    | "missing_column"
    | "missing_value"
    | "invalid_email"
    | "duplicate_email"
    | "invalid_head_value"
    | "two_heads";
  detail?: string;
};

export type FamiliesImportSummary = {
  families: number;
  people: number;
  created: number;
  familiesWithoutHead: string[];
};

export const getFamilies = () => apiFetch<FamilyOverview[]>("/families");

/** Replaces ALL the families with the content of the CSV file. */
export const importFamilies = (csv: string) =>
  apiFetch<FamiliesImportSummary>("/families/import", { method: "POST", body: { csv } });

export const addFavorite = (eventId: number) =>
  apiFetch<null>(`/favorites/${eventId}`, { method: "PUT" });

export const removeFavorite = (eventId: number) =>
  apiFetch<null>(`/favorites/${eventId}`, { method: "DELETE" });

// --- ViaRézo login (see src/auth/viarezoLogin.ts) ---

/** Page that starts the login; opened in a browser, not fetched. */
export const viarezoStartUrl = (returnUrl: string) =>
  `${API_URL}/auth/viarezo/start?returnUrl=${encodeURIComponent(returnUrl)}`;

export const viarezoExchange = (code: string) =>
  apiFetch<Session>("/auth/viarezo/exchange", { method: "POST", body: { code } });

// --- Development login (only works when the API has DEV_LOGIN_ENABLED=true) ---

export const getDevUsers = () => apiFetch<DevUser[]>("/auth/dev-users");

export const devLogin = (userId: number) =>
  apiFetch<Session>("/auth/dev-login", { method: "POST", body: { userId } });
