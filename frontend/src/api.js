const API_URL = process.env.REACT_APP_API_URL || process.env.VITE_API_URL || 'http://localhost:5000';
const TOKEN_STORAGE_KEY = 'smartpark-token';

export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {}
}

function getAuthHeaders(extra = {}) {
  const token = getAuthToken();
  const headers = { ...extra };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function parseJson(res, fallbackError) {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`${fallbackError} (HTTP ${res.status}). Make sure backend is running on ${API_URL}.`);
    }
    throw new Error(text || fallbackError);
  }
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || fallbackError);
  return result;
}

export const api = {
  // Auth
  async sendOtp(phone) {
    const res = await fetch(`${API_URL}/otp/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone })
    });
    return { data: await parseJson(res, "Failed to send OTP") };
  },

  async verifyOtp(phone, otp) {
    const res = await fetch(`${API_URL}/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, otp })
    });
    return { data: await parseJson(res, "OTP verification failed") };
  },

  async signup(data) {
    const res = await fetch(`${API_URL}/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(data)
    });
    const parsed = await parseJson(res, "Signup failed");
    if (parsed?.token) setAuthToken(parsed.token);
    return { data: parsed };
  },

  async login(credentials) {
    const res = await fetch(`${API_URL}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(credentials)
    });
    const parsed = await parseJson(res, "Login failed");
    if (parsed?.token) setAuthToken(parsed.token);
    return { data: parsed };
  },

  async logout() {
    try {
      const res = await fetch(`${API_URL}/logout`, {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include'
      });
      return { data: await parseJson(res, "Logout failed") };
    } finally {
      setAuthToken('');
    }
  },

  async getProfile() {
    const res = await fetch(`${API_URL}/profile`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    return { data: await parseJson(res, "Failed to load profile") };
  },

  async deleteAccount() {
    const res = await fetch(`${API_URL}/account`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const parsed = await parseJson(res, "Failed to delete account");
    setAuthToken('');
    return { data: parsed };
  },

  // Parkings
  async getAllParkings() {
    const res = await fetch(`${API_URL}/all`);
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || "Failed to fetch");
    return { data: result };
  },

  async getOwnerParkings(ownerId) {
    const res = await fetch(`${API_URL}/owner/${ownerId}`);
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || "Failed to fetch");
    return { data: result };
  },

  async addParking(data, ownerId) {
    const payload = {
      ...data,
      ownerId,
      rating: 0,
      totalRatings: 0
    };
    const res = await fetch(`${API_URL}/add`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || "Failed to add");
    return { data: result };
  },

  async updateParking(id, updates) {
    const res = await fetch(`${API_URL}/update/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates)
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || "Failed to update");
    return { data: result };
  },

  async deleteParking(id) {
    const res = await fetch(`${API_URL}/delete/${id}`, {
      method: 'DELETE'
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || "Failed to delete");
    return { data: result };
  },

  async bookParking(parkingId, vehicleType, userId, vehicleNo, price, extras = {}) {
    const res = await fetch(`${API_URL}/book`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      credentials: 'include',
      body: JSON.stringify({ parkingId, vehicleType, userId, vehicleNo, price, ...extras })
    });
    return { data: await parseJson(res, "Booking failed") };
  },

  async verifyBookingQr(token) {
    const res = await fetch(`${API_URL}/verify/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token })
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || "Verification failed");
    return { data: result };
  },

  async getBookingHistory(userId) {
    const res = await fetch(`${API_URL}/history/${userId}`);
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || "Failed to fetch history");
    return { data: result };
  },

  async rateParking(parkingId, newRating) {
    const res = await fetch(`${API_URL}/rate/${parkingId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rating: newRating })
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || "Failed to rate");
    return { data: result };
  },

  async updateUser(userId, updates) {
    const res = await fetch(`${API_URL}/user/update`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      credentials: 'include',
      body: JSON.stringify({ userId, ...updates })
    });
    return { data: await parseJson(res, "Profile sync failed") };
  },

  // Registered Vehicles
  async getVehicles() {
    const res = await fetch(`${API_URL}/api/vehicles`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    return { data: await parseJson(res, "Failed to fetch vehicles") };
  },

  async getVehicleCategories() {
    const res = await fetch(`${API_URL}/api/vehicles/categories`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    return { data: await parseJson(res, "Failed to fetch vehicle categories") };
  },

  async getVehicleById(id) {
    const res = await fetch(`${API_URL}/api/vehicles/${id}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    return { data: await parseJson(res, "Failed to fetch vehicle") };
  },

  async addVehicle(vehicleData) {
    const res = await fetch(`${API_URL}/api/vehicles`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      credentials: 'include',
      body: JSON.stringify(vehicleData)
    });
    return { data: await parseJson(res, "Failed to register vehicle") };
  },

  async updateVehicle(id, vehicleData) {
    const res = await fetch(`${API_URL}/api/vehicles/${id}`, {
      method: 'PUT',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      credentials: 'include',
      body: JSON.stringify(vehicleData)
    });
    return { data: await parseJson(res, "Failed to update vehicle") };
  },

  async deleteVehicle(id) {
    const res = await fetch(`${API_URL}/api/vehicles/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    return { data: await parseJson(res, "Failed to delete vehicle") };
  },

  // In-App Find Parking Discovery, Pricing, Availability, Geocoding & Directions
  async searchNearbyParkings(params = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        qs.set(k, Array.isArray(v) ? v.join(',') : String(v));
      }
    });
    const queryStr = qs.toString();
    const res = await fetch(`${API_URL}/api/parking/nearby${queryStr ? `?${queryStr}` : ''}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    return { data: await parseJson(res, "Failed to search nearby parking") };
  },

  async getParkingById(id, vehicleType) {
    const qs = vehicleType ? `?vehicleType=${encodeURIComponent(vehicleType)}` : '';
    const res = await fetch(`${API_URL}/api/parking/${id}${qs}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    return { data: await parseJson(res, "Failed to fetch parking details") };
  },

  async getParkingAvailability(id, params = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const queryStr = qs.toString();
    const res = await fetch(`${API_URL}/api/parking/${id}/availability${queryStr ? `?${queryStr}` : ''}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    return { data: await parseJson(res, "Failed to fetch availability") };
  },

  async getParkingPricing(id) {
    const res = await fetch(`${API_URL}/api/parking/${id}/pricing`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    return { data: await parseJson(res, "Failed to fetch pricing") };
  },

  async getParkingDirections(id, originLat, originLng) {
    const qs = new URLSearchParams({
      originLat: String(originLat),
      originLng: String(originLng)
    });
    const res = await fetch(`${API_URL}/api/parking/${id}/directions?${qs.toString()}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    return { data: await parseJson(res, "Failed to load directions") };
  },

  async geocodeLocation(q) {
    const res = await fetch(`${API_URL}/api/parking/geocode?q=${encodeURIComponent(q)}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    return { data: await parseJson(res, "Failed to search location") };
  },

  async reverseGeocode(latitude, longitude, accuracy) {
    const qs = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude)
    });
    if (accuracy !== undefined && accuracy !== null) {
      qs.set('accuracy', String(accuracy));
    }
    const res = await fetch(`${API_URL}/api/parking/reverse-geocode?${qs.toString()}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    return { data: await parseJson(res, "Failed to resolve current address") };
  },

  // Owner AI Monitoring (Live Mode)
  async getOwnerAiMonitoring() {
    const res = await fetch(`${API_URL}/api/owners/ai-monitoring`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    return { data: await parseJson(res, "Failed to fetch AI monitoring telemetry") };
  },

  // Owner Property Ownership / Authorization Verification
  async getOwnerVerificationProperties() {
    const res = await fetch(`${API_URL}/api/owners/verifications/properties`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    return { data: await parseJson(res, "Failed to load verification properties") };
  },

  async getOwnerVerificationProperty(parkingId) {
    const res = await fetch(`${API_URL}/api/owners/verifications/properties/${parkingId}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    return { data: await parseJson(res, "Failed to load property verification details") };
  },

  async submitPropertyVerification(parkingId, formData) {
    const res = await fetch(`${API_URL}/api/owners/verifications/properties/${parkingId}/submit`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: formData
    });
    return { data: await parseJson(res, "Failed to submit verification documents") };
  },

  async getOwnerAccountPortfolio() {
    const res = await fetch(`${API_URL}/api/owners/account-portfolio`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    return { data: await parseJson(res, "Failed to load owner account details") };
  },

  async fetchSecureDocumentBlob(secureFilePath) {
    const url = secureFilePath.startsWith('http') ? secureFilePath : `${API_URL}${secureFilePath}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    if (!res.ok) {
      let msg = `Failed to load document (HTTP ${res.status})`;
      try {
        const errJson = await res.json();
        if (errJson?.error) msg = errJson.error;
      } catch (_) {}
      throw new Error(msg);
    }
    return await res.blob();
  },

  // Admin Property Verification Review
  async getAdminVerifications(status = 'ALL') {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    const res = await fetch(`${API_URL}/api/admin/verifications${qs}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    return { data: await parseJson(res, "Failed to load property verification requests") };
  },

  async reviewPropertyVerification(parkingId, decision, remarks = '') {
    const res = await fetch(`${API_URL}/api/admin/verifications/${parkingId}/review`, {
      method: 'PUT',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      credentials: 'include',
      body: JSON.stringify({ decision, remarks })
    });
    return { data: await parseJson(res, "Failed to submit verification review") };
  }
};
