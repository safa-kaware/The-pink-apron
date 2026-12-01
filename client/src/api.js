const TOKEN_KEY = "pink-apron-token";
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

async function request(path, { method = "GET", body, formData } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (formData) {
    payload = formData;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(`/api${path}`, { method, headers, body: payload });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  register: (b) => request("/auth/register", { method: "POST", body: b }),
  login: (b) => request("/auth/login", { method: "POST", body: b }),
  me: () => request("/auth/me"),

  listRecipes: (params) => request(`/recipes?${new URLSearchParams(params)}`),
  getRecipe: (id) => request(`/recipes/${id}`),
  createRecipe: (b) => request("/recipes", { method: "POST", body: b }),
  updateRecipe: (id, b) => request(`/recipes/${id}`, { method: "PUT", body: b }),
  deleteRecipe: (id) => request(`/recipes/${id}`, { method: "DELETE" }),
  toggleLike: (id) => request(`/recipes/${id}/like`, { method: "POST" }),
  toggleFavorite: (id) => request(`/recipes/${id}/favorite`, { method: "POST" }),
  rate: (id, value) => request(`/recipes/${id}/rate`, { method: "POST", body: { value } }),
  comments: (id) => request(`/recipes/${id}/comments`),
  addComment: (id, text) => request(`/recipes/${id}/comments`, { method: "POST", body: { text } }),
  importRecipe: (id) => request(`/recipes/${id}/import`, { method: "POST" }),
  upload: (file) => {
    const fd = new FormData();
    fd.append("image", file);
    return request("/recipes/upload", { method: "POST", formData: fd });
  },

  aiImportUrl: (url) => request("/ai/import-url", { method: "POST", body: { url } }),
  aiParseText: (text) => request("/ai/parse-text", { method: "POST", body: { text } }),
  aiGenerate: (prompt) => request("/ai/generate", { method: "POST", body: { prompt } }),
};