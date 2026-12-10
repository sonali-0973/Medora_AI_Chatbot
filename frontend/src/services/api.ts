export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public messageTh: string, public details: Record<string, any> = {}) {
    super(message);
  }
}

const KEY = "medora.token";
const API_ORIGIN = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
const BASE = `${API_ORIGIN}/api/v1`;

function read(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}
let token: string | null = read();

export function setToken(value: string | null) {
  token = value;
  try { value ? localStorage.setItem(KEY, value) : localStorage.removeItem(KEY); } catch { /* storage may be blocked */ }
}
export const getToken = () => token;

type Query = Record<string, string | number | boolean | null | undefined>;

export async function api<T>(path: string, options: { method?: string; body?: unknown; query?: Query; headers?: Record<string, string> } = {}): Promise<T> {
  const params = new URLSearchParams();
  Object.entries(options.query ?? {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== "") params.set(k, String(v)); });
  const url = `${BASE}${path}${params.size ? `?${params}` : ""}`;
  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? (options.body !== undefined ? "POST" : "GET"),
      headers: { ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "network", "The server can't be reached. Check that Medora is running, then try again.", "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาตรวจสอบว่าระบบทำงานอยู่ แล้วลองอีกครั้ง");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const e = data?.error;
    if (e?.code === "session_expired") window.dispatchEvent(new CustomEvent("medora:session-expired"));
    throw new ApiError(response.status, e?.code ?? "error", e?.message ?? "Something went wrong. Nothing was changed.", e?.message_th ?? "เกิดข้อผิดพลาด ยังไม่มีการเปลี่ยนแปลงใดๆ", e?.details ?? {});
  }
  return data as T;
}

export function newKey(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
