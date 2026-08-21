const BASE = typeof window !== 'undefined' && window.location.protocol === 'file:' 
  ? 'http://localhost:4000/api' 
  : '/api';

function getToken(): string | null {
  return localStorage.getItem('hotel_token');
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { ...options, headers });
  } catch (err) {
    throw new ApiError("Erreur de connexion : Impossible de joindre le serveur backend. Assurez-vous que 'npm run dev' est bien lancé dans le dossier backend.", 503);
  }

  if (res.status === 401) {
    localStorage.removeItem('hotel_token');
    localStorage.removeItem('hotel_user');
    if (window.location.hash !== '#/login') {
      window.location.hash = '#/login';
    }
    throw new ApiError('Session expirée', 401);
  }

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    let message = `Erreur ${res.status}`;
    if (contentType.includes('application/json')) {
      const body = await res.json().catch(() => null);
      if (body?.error) message = body.error;
    }
    throw new ApiError(message, res.status);
  }

  if (contentType.includes('application/json')) {
    return res.json();
  }
  return res as unknown as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: 'GET' }),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PUT', body: body ? JSON.stringify(body) : undefined }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};

export async function downloadPdf(path: string, filename: string) {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  } catch (err) {
    throw new ApiError("Erreur de connexion : Impossible de joindre le serveur backend.", 503);
  }

  if (!res.ok) {
    let msg = `Échec de la génération du PDF (Code ${res.status})`;
    try {
      const json = await res.json();
      if (json.error) msg = json.error;
    } catch (e) {}
    throw new ApiError(msg, res.status);
  }

  const blob = await res.blob();
  const blobUrl = window.URL.createObjectURL(blob);

  // Téléchargement forcé via élément d'ancrage <a>
  const a = document.createElement('a');
  a.style.display = 'none';
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();

  // Nettoyage après téléchargement
  setTimeout(() => {
    document.body.removeChild(a);
    window.URL.revokeObjectURL(blobUrl);
  }, 1000);
}

export async function downloadBackup() {
  const token = getToken();
  const res = await fetch(`${BASE}/backup/export`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) {
    let msg = `Échec de la sauvegarde (Code ${res.status})`;
    try {
      const json = await res.json();
      if (json.error) msg = json.error;
    } catch (e) {}
    throw new ApiError(msg, res.status);
  }
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.style.display = 'none';
  a.href = url;
  a.download = `sauvegarde_${new Date().toISOString().slice(0, 10)}.db`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  }, 1000);
}

export async function importBackup(file: File) {
  const token = getToken();
  const buffer = await file.arrayBuffer();
  const res = await fetch(`${BASE}/backup/import`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/octet-stream'
    },
    body: buffer
  });
  if (!res.ok) {
    let msg = `Échec de l'importation (Code ${res.status})`;
    try {
      const json = await res.json();
      if (json.error) msg = json.error;
    } catch (e) {}
    throw new ApiError(msg, res.status);
  }
  return res.json();
}
