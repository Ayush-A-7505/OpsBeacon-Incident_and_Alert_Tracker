import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api",
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
});

export function extractApiError(error) {
  const apiError = error?.response?.data?.error;
  if (apiError) {
    const fieldErrors = {};
    if (Array.isArray(apiError.details)) {
      apiError.details.forEach((d) => {
        fieldErrors[d.field] = d.message;
      });
    }
    return {
      message: apiError.message || "Request failed.",
      code: apiError.code || "ERROR",
      fieldErrors,
    };
  }
  if (error?.message === "Network Error") {
    return {
      message: "Cannot reach OpsBeacon API. Make sure the backend server is running on port 5000.",
      code: "NETWORK_ERROR",
      fieldErrors: {},
    };
  }
  return {
    message: error?.message || "Something went wrong.",
    code: "UNKNOWN",
    fieldErrors: {},
  };
}

export async function fetchHealth() {
  const { data } = await api.get("/health");
  return data;
}

export async function fetchStatsSummary() {
  const { data } = await api.get("/stats/summary");
  return data;
}

export async function fetchIncidents(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== "" && v !== undefined && v !== null)
  );
  const { data } = await api.get("/incidents", { params: cleanParams });
  return data;
}

export async function fetchIncidentById(id) {
  const { data } = await api.get(`/incidents/${id}`);
  return data.data;
}

export async function createIncident(payload) {
  const { data } = await api.post("/incidents", payload);
  return data;
}

export async function sendWebhookAlert(payload) {
  const { data } = await api.post("/alerts/webhook", payload);
  return data;
}

export async function updateIncident(id, payload) {
  const { data } = await api.patch(`/incidents/${id}`, payload);
  return data;
}

export async function transitionIncidentStatus(id, payload) {
  const { data } = await api.patch(`/incidents/${id}/status`, payload);
  return data;
}

export async function addComment(id, payload) {
  const { data } = await api.post(`/incidents/${id}/comments`, payload);
  return data;
}

export async function deleteIncident(id) {
  const { data } = await api.delete(`/incidents/${id}`);
  return data;
}
