const API_BASE_URL = 'http://127.0.0.1:8000/api';

export interface Procedure {
  Procedure: string;
  ServFrom: string;
  Thru: string;
  Units: string;
  Amount: string;
  Dx1: string;
  validation?: {
    isValid: boolean;
    errors: Record<string, string>;
    warnings: Record<string, string>;
    field_scores: Record<string, number>;
  };
}

export interface Claim {
  Patient: string;
  "Patient Name": string;
  Doctor: string;
  Facility: string;
  "Refer Dr": string;
  Procedures: Procedure[];
  validation?: {
    isValid: boolean;
    errors: Record<string, string>;
    warnings: Record<string, string>;
    field_scores: Record<string, number>;
  };
}

export interface ProcessStatusResponse {
  claimId: string;
  processingStatus: string;
  currentStage: string;
  errorMessage: string | null;
  claims: Claim[];
  unknown_data?: any[];
  elapsedTime?: number;
  updatedAt?: string;
  createdAt?: string;
}

const handleResponse = async (response: Response) => {
  if (response.status === 401) {
    localStorage.removeItem('token');
    window.location.reload();
    throw new Error('Unauthorized');
  }
  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }
  return response.json();
};

export const api = {
  login: async (email: string, password: string) => {
    const response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    });
    if (!response.ok) throw new Error('Login failed');
    return response.json();
  },

  uploadPdf: async (file: File): Promise<{ claimId: string }> => {
    const formData = new FormData();
    formData.append('files', file);
    const token = localStorage.getItem('token');
    const response = await fetch(`${API_BASE_URL}/claims/upload`, {
      method: 'POST',
      headers: {
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      body: formData,
    });
    return handleResponse(response);
  },

  getStatus: async (claimId: string): Promise<ProcessStatusResponse> => {
    const token = localStorage.getItem('token');
    if (!token) throw new Error('No authentication token found');
    const response = await fetch(`${API_BASE_URL}/claims/${claimId}/status`, {
      headers: {
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      }
    });
    return handleResponse(response);
  },

  getHistory: async (): Promise<{ claims: ProcessStatusResponse[] }> => {
    const token = localStorage.getItem('token');
    if (!token) throw new Error('No authentication token found');
    const response = await fetch(`${API_BASE_URL}/claims/history`, {
      headers: {
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      }
    });
    return handleResponse(response);
  },

  getPdf: async (claimId: string): Promise<Blob> => {
    const token = localStorage.getItem('token');
    if (!token) throw new Error('No authentication token found');
    const response = await fetch(`${API_BASE_URL}/claims/${claimId}/pdf`, {
      headers: {
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      }
    });
    if (response.status === 401) {
      localStorage.removeItem('token');
      window.location.reload();
      throw new Error('Unauthorized');
    }
    if (!response.ok) {
      throw new Error(`Request failed with status ${response.status}`);
    }
    return response.blob();
  },

  getClaim: async (claimId: string): Promise<ProcessStatusResponse> => {
    const token = localStorage.getItem('token');
    if (!token) throw new Error('No authentication token found');
    const response = await fetch(`${API_BASE_URL}/claims/${claimId}`, {
      headers: {
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      }
    });
    return handleResponse(response);
  },

  logAudit: async (claimId: string, action: string, details: string = '') => {
    const token = localStorage.getItem('token');
    const response = await fetch(`${API_BASE_URL}/claims/${claimId}/audit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ action, details }),
    });
    return handleResponse(response);
  }
};
