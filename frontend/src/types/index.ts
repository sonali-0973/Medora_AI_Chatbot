export type Lang = "en" | "th";
export type Role = "patient" | "staff" | "admin";

export interface Service { id: number; department_id: number; name_en: string; name_th: string; description_en?: string | null; description_th?: string | null; is_active: boolean }
export interface Department {
  id: number; code: string; name_en: string; name_th: string; description_en: string | null; description_th: string | null;
  location_en: string | null; location_th: string | null; phone: string | null; is_active: boolean; doctor_count?: number; services?: Service[];
}
export interface Specialization { id: number; name_en: string; name_th: string }
export interface Availability { id: number; weekday: number; start_time: string; end_time: string; slot_minutes: number; is_active: boolean }
export interface Doctor {
  id: number; doctor_code: string; full_name: string; full_name_th: string; department: { id: number; name_en: string; name_th: string };
  specializations: Specialization[]; bio_en: string | null; bio_th: string | null; is_active: boolean; availability?: Availability[];
  next_available_dates?: string[]; available_slot_count?: number;
}
export interface Slot {
  id: number; doctor_id: number; doctor_name: string; doctor_name_th: string; department_id: number; department_en: string; department_th: string;
  start_at: string; end_at: string; date: string; time: string; is_active: boolean; booked?: boolean;
}
export interface Patient {
  id: number; patient_code: string; full_name: string; phone: string; email: string; created_at: string; date_of_birth?: string; gender?: string | null;
  preferred_language?: Lang; has_account?: boolean; reason_for_visit?: string | null; registration_channel?: string | null; preferred_department?: Department | null;
}
export interface StaffMember { id: number; user_id: number; full_name: string; position: string; phone: string | null; department_id: number | null; email: string; role: Role; is_active: boolean }
export interface User { id: number; email: string; role: Role; is_active: boolean; patient: Patient | null; staff: StaffMember | null }
export type AppointmentStatus = "pending" | "confirmed" | "completed" | "cancelled" | "no_show";
export interface Appointment {
  id: number; appointment_code: string; status: AppointmentStatus; patient_id: number; patient_code: string; patient_name: string; doctor_id: number;
  doctor_name: string; doctor_name_th: string; department_id: number; department_en: string; department_th: string; slot_id: number; start_at: string; end_at: string;
  date: string; time: string; reason: string | null; channel: string; cancelled_at: string | null; cancellation_reason: string | null; created_at: string;
}
export interface Paged<T> { items: T[]; total: number; page: number; page_size: number }
export interface Overview {
  total_patients: number; total_appointments: number; today: number; this_week: number; upcoming: number; completed: number; cancelled: number; no_show: number;
  trend: { date: string; total: number; completed: number; cancelled: number }[]; by_department: { name_en: string; name_th: string; total: number }[];
}
export interface AiStatus { state: "configured" | "not_configured"; mode: "openai" | "offline_stub" | "custom_endpoint" | "none"; model: string | null }
export interface AuditEntry { id: number; actor_email: string | null; actor_role: string | null; action: string; entity_type: string | null; entity_id: string | null; ip_address: string | null; created_at: string; details: Record<string, unknown> | null }

export interface DoctorCardItem {
  id: number; full_name: string; full_name_th: string; department_en: string; department_th: string; specializations_en: string[]; specializations_th: string[];
  profile_en?: string | null; profile_th?: string | null; available_dates: string[]; next_slots: Slot[];
}
export interface DepartmentCardItem {
  id: number; name_en: string; name_th: string; description_en?: string | null; description_th?: string | null;
  location_en?: string | null; location_th?: string | null; services: string[];
}
export type ChatCard =
  | { type: "departments"; items: DepartmentCardItem[] }
  | { type: "doctors"; items: DoctorCardItem[] }
  | { type: "slots"; items: Slot[]; reschedule_appointment_id?: number | null }
  | { type: "appointments"; items: Appointment[] }
  | { type: "confirmation"; kind: "register" | "book" | "cancel" | "reschedule"; token: string; summary: Record<string, string | null> }
  | { type: "success"; kind: string; code: string; appointment?: Appointment | null; patient?: Patient | null }
  | { type: "sources"; items: string[] }
  | { type: "emergency_notice"; text: string }
  | { type: "ai_unavailable"; reason: string };
export interface ChatMessage { role: "user" | "assistant"; content: string; cards: ChatCard[]; at?: string }
export interface ChatSession { session_id: string; language: Lang; messages: ChatMessage[]; ai: AiStatus; pending_action: boolean }
export interface ChatResponse { reply: ChatMessage; status: string; ai: AiStatus; pending_action: boolean }

export interface BedWard {
  id: number;
  name: string;
  is_icu: boolean;
  total: number;
  occupied: number;
  revision: number;
  updated_at: string;
}

export interface BedCapacity { wards: number; total: number; occupied: number }
export interface DashboardDepartment { id: number; name_en: string; name_th: string; count: number }
export type DashboardPeriod = "day" | "week" | "month";
export type AppointmentMetric = "today" | "upcoming" | "completed" | "cancelled";
export interface DashboardData {
  capacity: BedCapacity;
  icu: BedCapacity;
  demographics: { age_group: "infants" | "children" | "teenagers" | "adults" | "elderly"; male: number; female: number; other: number }[];
  departments: DashboardDepartment[];
  unassigned: number;
  doctors: (Omit<DashboardDepartment, "count"> & { total: number; available: number })[];
  appointments: Record<AppointmentMetric, number>;
  trend: Overview["trend"];
  window: { from: string; to: string };
}
