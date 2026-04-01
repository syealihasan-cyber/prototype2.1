// API Configuration
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// Token management
let authToken: string | null = null;

export const setAuthToken = (token: string) => {
  authToken = token;
  localStorage.setItem('authToken', token);
};

export const getAuthToken = (): string | null => {
  if (authToken) return authToken;
  authToken = localStorage.getItem('authToken');
  return authToken;
};

export const removeAuthToken = () => {
  authToken = null;
  localStorage.removeItem('authToken');
};

// API request helper
const apiRequest = async (endpoint: string, options: RequestInit = {}) => {
  const token = getAuthToken();
  
  const headers = new Headers({
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  });

  if (token) {
    headers.append('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'API request failed');
  }

  return data;
};

// ==================== AUTH API ====================
export const authAPI = {
  login: async (username: string, password: string) => {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    if (data.token) {
      setAuthToken(data.token);
    }
    return data;
  },

  register: async (username: string, password: string) => {
    return await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  },

  changePassword: async (currentPassword: string, newPassword: string) => {
    return await apiRequest('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },

  getUsers: async () => {
    return await apiRequest('/auth/users');
  },

  logout: () => {
    removeAuthToken();
  },
};

// ==================== WEBSITE DATA API ====================
export const websiteDataAPI = {
  getSection: async (section: string) => {
    return await apiRequest(`/website-data/${section}`);
  },

  updateSection: async (section: string, data: any) => {
    return await apiRequest(`/website-data/${section}`, {
      method: 'PUT',
      body: JSON.stringify({ data }),
    });
  },
};

// ==================== MENU ITEMS API ====================
export const menuAPI = {
  getItems: async (section: string) => {
    return await apiRequest(`/items/${section}`);
  },

  createItem: async (item: {
    section: string;
    name: string;
    description?: string;
    category?: string;
    image_url?: string;
    hover_image_url?: string;
    is_highlighted?: boolean;
    badge?: string;
  }) => {
    return await apiRequest('/items', {
      method: 'POST',
      body: JSON.stringify(item),
    });
  },

  updateItem: async (id: number, item: {
    name?: string;
    description?: string;
    category?: string;
    image_url?: string;
    hover_image_url?: string;
    is_highlighted?: boolean;
    badge?: string;
  }) => {
    return await apiRequest(`/items/${id}`, {
      method: 'PUT',
      body: JSON.stringify(item),
    });
  },

  deleteItem: async (id: number) => {
    return await apiRequest(`/items/${id}`, {
      method: 'DELETE',
    });
  },
};

// ==================== TODAY'S MENU API ====================
export const todaysMenuAPI = {
  getAll: async () => {
    return await apiRequest('/todays-menu');
  },

  createItem: async (item: {
    name: string;
    description?: string;
    category?: string;
    image_url?: string;
    hover_image_url?: string;
    badge?: string;
  }) => {
    return await apiRequest('/todays-menu', {
      method: 'POST',
      body: JSON.stringify(item),
    });
  },

  updateItem: async (id: number, item: {
    name?: string;
    description?: string;
    category?: string;
    image_url?: string;
    hover_image_url?: string;
    badge?: string;
  }) => {
    return await apiRequest(`/todays-menu/${id}`, {
      method: 'PUT',
      body: JSON.stringify(item),
    });
  },

  deleteItem: async (id: number) => {
    return await apiRequest(`/todays-menu/${id}`, {
      method: 'DELETE',
    });
  },
};

// ==================== TIME SLOTS API ====================
export const slotsAPI = {
  getAll: async () => {
    return await apiRequest('/slots');
  },

  createSlot: async (slot: {
    date: string;
    time: string;
    capacity: number;
  }) => {
    return await apiRequest('/slots', {
      method: 'POST',
      body: JSON.stringify(slot),
    });
  },

  deleteSlot: async (id: number) => {
    return await apiRequest(`/slots/${id}`, {
      method: 'DELETE',
    });
  },
};

// ==================== RESERVATIONS API ====================
export const reservationsAPI = {
  getAll: async () => {
    return await apiRequest('/reservations');
  },

  createReservation: async (reservation: {
    name: string;
    email: string;
    phone: string;
    slot_id?: number;
    guests: number;
    status?: string;
  }) => {
    return await apiRequest('/reservations', {
      method: 'POST',
      body: JSON.stringify(reservation),
    });
  },

  updateReservation: async (id: number, status: string) => {
    return await apiRequest(`/reservations/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
  },

  deleteReservation: async (id: number) => {
    return await apiRequest(`/reservations/${id}`, {
      method: 'DELETE',
    });
  },
};

// ==================== FILE UPLOAD API ====================
export const uploadAPI = {
  uploadImage: async (file: File): Promise<{ url: string }> => {
    const formData = new FormData();
    formData.append('image', file);

    const token = getAuthToken();
    const response = await fetch(`${API_BASE_URL}/upload`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
      body: formData,
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Upload failed');
    }

    return data;
  },
};

// ==================== BACKUP API ====================
export const backupAPI = {
  createBackup: async () => {
    return await apiRequest('/backup');
  },

  restoreBackup: async (backupData: any) => {
    return await apiRequest('/backup/restore', {
      method: 'POST',
      body: JSON.stringify(backupData),
    });
  },
};

// ==================== HEALTH CHECK ====================
export const healthAPI = {
  check: async () => {
    return await apiRequest('/health');
  },
};

// Initialize auth token from localStorage on module load
getAuthToken();
