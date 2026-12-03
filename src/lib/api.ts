import axios from "axios";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api/v1",
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("pesduls_staff_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const unwrap = <T>(response: { data: { data: T } }): T =>
  response.data.data;
