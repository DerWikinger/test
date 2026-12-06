export interface LeadPayload {
  name: string;
  email: string;
  message: string;
  requestId: string;
  hpField: string;
}

export interface ApiFieldError {
  field: string;
  code: string;
  message: string;
}

export interface ApiErrorPayload {
  ok?: false;
  error?: string;
  errors?: ApiFieldError[];
}

export type SubmitResult =
  | { ok: true }
  | { ok: false; status: number; payload: ApiErrorPayload | null };

export async function submitLead(payload: LeadPayload): Promise<SubmitResult> {
  try {
    const response = await fetch("/api/leads", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (response.status === 201) {
      return { ok: true };
    }

    let body: ApiErrorPayload | null = null;
    try {
      body = (await response.json()) as ApiErrorPayload;
    } catch {
      body = null;
    }

    return { ok: false, status: response.status, payload: body };
  } catch {
    return { ok: false, status: 0, payload: null };
  }
}
