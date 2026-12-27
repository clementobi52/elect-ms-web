// lib/system-admin/api.ts

import { Ward, Pagination } from '@/components/admin/system-admin/types';
import { withTenantHeaders } from '@/lib/tenant';
import { apiClient } from '@/lib/api/client';
import { API_BASE_URL, AGENT_ONLINE_WINDOW_MS } from '@/lib/config';


// Helper to get auth headers
const getHeaders = () => {
  const token = apiClient.getAuthToken();
  return {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
};

// Helper to handle responses
const handleResponse = async (response: Response) => {
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || `API request failed: ${response.status}`);
  }
  return response.json();
};

// ==================== MAIN DATA FETCHING ====================

export const fetchAllData = async (API_BASE_URL: string) => {
  const token = apiClient.getAuthToken();
  
  if (!token) {
    throw new Error('No authentication token found');
  }

  // ✅ Fetch all data in parallel
  const [zonesRes, wardsRes, usersRes, pollingUnitsRes, statsRes] = await Promise.all([
    fetch(`${API_BASE_URL}/admin/system/zones?limit=1000`, {
      headers: withTenantHeaders({ 'Authorization': `Bearer ${token}` })
    }),
    fetch(`${API_BASE_URL}/admin/system/wards?limit=1000`, {
      headers: withTenantHeaders({ 'Authorization': `Bearer ${token}` })
    }),
    fetch(`${API_BASE_URL}/admin/system/users?limit=1000`, {
      headers: withTenantHeaders({ 'Authorization': `Bearer ${token}` })
    }),
    fetch(`${API_BASE_URL}/admin/polling-units?limit=1000`, {
      headers: withTenantHeaders({ 'Authorization': `Bearer ${token}` })
    }),
    fetch(`${API_BASE_URL}/admin/system/stats`, {
      headers: withTenantHeaders({ 'Authorization': `Bearer ${token}` })
    })
  ]);

  let zones = [];
  let wards = [];
  let pollingUnits = [];
  let users = [];
  let stats: any = {};

  if (zonesRes.ok) {
    const zonesData = await zonesRes.json();
    zones = zonesData.zones || zonesData.data || [];
  }

  if (wardsRes.ok) {
    const wardsData = await wardsRes.json();
    wards = wardsData.wards || wardsData.data || [];
  }

  if (pollingUnitsRes.ok) {
    const puData = await pollingUnitsRes.json();
    pollingUnits = puData.pollingUnits || puData.data || [];
  }

  if (usersRes.ok) {
    const usersData = await usersRes.json();
    users = usersData.users || usersData.data || [];
  }

  if (statsRes.ok) {
    const statsData = await statsRes.json();
    const raw = statsData.stats || statsData || {};

    // The endpoint (GET /admin/system/stats) returns { totals, breakdown }.
    // The dashboard reads a flat shape, so flatten it here. Flat responses from
    // other deployments are passed through unchanged.
    if (raw.totals || raw.breakdown) {
      const totals = raw.totals || {};
      const roles = raw.breakdown?.usersByRole || {};
      const resultStatuses = raw.breakdown?.resultsByStatus || {};
      const fiveMinutesAgo = Date.now() - AGENT_ONLINE_WINDOW_MS;

      stats = {
        totalUsers: totals.users || 0,
        totalZones: totals.zones || 0,
        totalWards: totals.wards || 0,
        totalPollingUnits: totals.pollingUnits || 0,
        totalAgents: roles['Polling Agent'] || 0,
        totalWardAdmins: roles['Ward Admin'] || 0,
        totalLgaAdmins: roles['LGA Admin'] || 0,
        totalStateAdmins: roles['State Admin'] || 0,
        situationRoomUsers: roles['Situation Room Admin'] || 0,
        systemAdmins: roles['System Admin'] || 0,
        activeUsers: (users as any[]).filter(
          (u: any) => u.updatedAt && new Date(u.updatedAt).getTime() > fiveMinutesAgo
        ).length,
        pendingApprovals: resultStatuses['Pending'] || 0,
        totalResults: totals.results || 0,
        verifiedResults: resultStatuses['Verified'] || 0,
        pendingResults: resultStatuses['Pending'] || 0,
        rejectedResults: resultStatuses['Rejected'] || 0,
      };
    } else {
      stats = raw;

      // ✅ Ensure we have all the stats fields
      if (!stats.totalResults) {
        const resultsCount = pollingUnits.filter((pu: any) => pu.resultStatus).length;
        const verifiedCount = pollingUnits.filter((pu: any) => pu.resultStatus === 'Verified').length;
        const pendingCount = pollingUnits.filter((pu: any) => pu.resultStatus === 'Pending').length;
        const rejectedCount = pollingUnits.filter((pu: any) => pu.resultStatus === 'Rejected').length;

        stats.totalResults = resultsCount;
        stats.verifiedResults = verifiedCount;
        stats.pendingResults = pendingCount;
        stats.rejectedResults = rejectedCount;
      }
    }
  }

  return { zones, wards, pollingUnits, users, stats };
};

// ==================== GEOGRAPHY REFERENCE ====================

export interface StateRecord {
  id: string;
  name: string;
  code: string;
}

export interface LgaRecord {
  id: string;
  name: string;
  code?: string;
  state_id?: string;
  stateId?: string;
  state_name?: string;
  stateName?: string;
  wardCount?: number;
  pollingUnitCount?: number;
  state?: StateRecord;
}

export const fetchStates = async (API_BASE_URL: string): Promise<StateRecord[]> => {
  const token = apiClient.getAuthToken();
  const response = await fetch(`${API_BASE_URL}/admin/system/states?limit=1000`, {
    headers: withTenantHeaders({ 'Authorization': `Bearer ${token}` })
  });

  if (!response.ok) return [];

  const data = await response.json();
  return data.data || data.states || [];
};

export const fetchLgas = async (API_BASE_URL: string): Promise<LgaRecord[]> => {
  const token = apiClient.getAuthToken();
  const response = await fetch(`${API_BASE_URL}/admin/system/lgas?limit=1000`, {
    headers: withTenantHeaders({ 'Authorization': `Bearer ${token}` })
  });

  if (!response.ok) return [];

  const data = await response.json();
  return data.data || data.lgas || [];
};

// ==================== ZONES ====================

export const fetchZonesPaginated = async (API_BASE_URL: string, page: number) => {
  const token = apiClient.getAuthToken();
  const response = await fetch(`${API_BASE_URL}/admin/system/zones/paginated?page=${page}&limit=10`, {
    headers: withTenantHeaders({ 'Authorization': `Bearer ${token}` })
  });
  
  if (response.ok) {
    return await response.json();
  }
  return { data: [], pagination: { page, limit: 10, total: 0, totalPages: 0 } };
};

export const createZone = async (API_BASE_URL: string, name: string) => {
  const token = apiClient.getAuthToken();
  const response = await fetch(`${API_BASE_URL}/admin/system/zones`, {
    method: 'POST',
    headers: withTenantHeaders({
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify({ name })
  });
  return handleResponse(response);
};

export const updateZone = async (API_BASE_URL: string, id: string, name: string) => {
  const token = apiClient.getAuthToken();
  const response = await fetch(`${API_BASE_URL}/admin/system/zones/${id}`, {
    method: 'PUT',
    headers: withTenantHeaders({
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify({ name })
  });
  return handleResponse(response);
};

export const deleteZone = async (API_BASE_URL: string, id: string) => {
  const token = apiClient.getAuthToken();
  const response = await fetch(`${API_BASE_URL}/admin/system/zones/${id}`, {
    method: 'DELETE',
    headers: withTenantHeaders({ 'Authorization': `Bearer ${token}` })
  });
  return handleResponse(response);
};

// ==================== WARDS ====================

export const fetchWardsPaginated = async (
  API_BASE_URL: string,
  page: number = 1,
  filters?: any
): Promise<{ data: Ward[]; pagination: Pagination }> => {
  try {
    const token = apiClient.getAuthToken();
    if (!token) {
      console.warn('No auth token found');
      return { data: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } };
    }

    const params = new URLSearchParams({
      page: page.toString(),
      limit: (filters?.limit || 10).toString(),
    });

    if (filters?.search) params.append('search', filters.search);
    if (filters?.zoneId) params.append('zoneId', filters.zoneId);
    if (filters?.stateId) params.append('stateId', filters.stateId);
    if (filters?.lgaId) params.append('lgaId', filters.lgaId);

    const url = `${API_BASE_URL}/admin/system/wards?${params.toString()}`;
    console.log('📡 Fetching wards from:', url);

    const response = await fetch(url, {
      method: 'GET',
      headers: withTenantHeaders({
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      }),
    });

    console.log('📡 Response status:', response.status);

    if (!response.ok) {
      let errorMessage = `Failed to fetch wards: ${response.status}`;
      try {
        const errorData = await response.json();
        console.error('API Error Response:', errorData);
        errorMessage = errorData.message || errorData.error || errorMessage;
      } catch (e) {
        console.error('Could not parse error response:', e);
      }
      throw new Error(errorMessage);
    }

    const result = await response.json();
    console.log('📊 Wards API response:', {
      success: result.success,
      dataCount: result.data?.length || 0,
      total: result.pagination?.total || 0,
      page: result.pagination?.page || 1
    });

    let data = [];
    let pagination = { page: 1, limit: 10, total: 0, totalPages: 0 };

    if (result.success && result.data) {
      data = result.data;
      pagination = result.pagination || { page: 1, limit: 10, total: 0, totalPages: 0 };
    } else if (result.wards) {
      data = result.wards;
      pagination = { page: 1, limit: 10, total: data.length, totalPages: Math.ceil(data.length / 10) };
    } else if (Array.isArray(result)) {
      data = result;
      pagination = { page: 1, limit: 10, total: data.length, totalPages: Math.ceil(data.length / 10) };
    }

    return {
      data: data,
      pagination: pagination
    };
  } catch (error) {
    console.error('Error fetching wards:', error);
    return { data: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } };
  }
};

export const updateWard = async (API_BASE_URL: string, id: string, name: string) => {
  const token = apiClient.getAuthToken();
  const response = await fetch(`${API_BASE_URL}/admin/system/wards/${id}`, {
    method: 'PUT',
    headers: withTenantHeaders({
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify({ name })
  });
  return handleResponse(response);
};

export const deleteWard = async (API_BASE_URL: string, id: string) => {
  const token = apiClient.getAuthToken();
  const response = await fetch(`${API_BASE_URL}/admin/system/wards/${id}`, {
    method: 'DELETE',
    headers: withTenantHeaders({ 'Authorization': `Bearer ${token}` })
  });
  return handleResponse(response);
};

export const fetchWardsInZone = async (API_BASE_URL: string, zoneId: string) => {
  const token = apiClient.getAuthToken();
  const response = await fetch(`${API_BASE_URL}/admin/system/zones/${zoneId}/wards`, {
    headers: withTenantHeaders({ 'Authorization': `Bearer ${token}` })
  });
  
  if (response.ok) {
    return await response.json();
  }
  return { wards: [] };
};

export const createWard = async (API_BASE_URL: string, data: { name: string; zoneId: string }) => {
  const token = apiClient.getAuthToken();
  const response = await fetch(`${API_BASE_URL}/admin/system/wards`, {
    method: 'POST',
    headers: withTenantHeaders({
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify(data)
  });
  return handleResponse(response);
};

// ==================== POLLING UNITS ====================

export const fetchPollingUnits = async (
  baseUrl: string,
  page: number = 1,
  filters: any = {}
): Promise<any> => {
  try {
    const token = apiClient.getAuthToken();
    if (!token) {
      throw new Error('No authentication token found');
    }

    const params = new URLSearchParams();
    
    params.append('page', page.toString());
    params.append('limit', (filters.limit || 50).toString());
    
    if (filters.zoneId && filters.zoneId !== 'undefined' && filters.zoneId !== 'null' && filters.zoneId !== 'all') {
      params.append('zoneId', filters.zoneId);
    }
    
    if (filters.stateId && filters.stateId !== 'undefined' && filters.stateId !== 'null' && filters.stateId !== 'all') {
      params.append('stateId', filters.stateId);
    }
    
    if (filters.lgaId && filters.lgaId !== 'undefined' && filters.lgaId !== 'null' && filters.lgaId !== 'all') {
      params.append('lgaId', filters.lgaId);
    }
    
    if (filters.wardId && filters.wardId !== 'undefined' && filters.wardId !== 'null' && filters.wardId !== 'all') {
      params.append('wardId', filters.wardId);
    }
    
    if (filters.search && filters.search.trim()) {
      params.append('search', filters.search.trim());
    }
    
    if (filters.unassigned) {
      params.append('unassigned', 'true');
    }

    if (filters.hasAgent && filters.hasAgent !== 'all') {
      params.append('hasAgent', filters.hasAgent);
    }

    if (filters.hasResults && filters.hasResults !== 'all') {
      params.append('hasResults', filters.hasResults);
    }

    if (filters.status && filters.status !== 'all') {
      params.append('status', filters.status);
    }

    const url = `${baseUrl}/admin/polling-units?${params.toString()}`;
    console.log('📤 API Request URL:', url);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60000);

    const response = await fetch(url, {
      method: 'GET',
      headers: withTenantHeaders({
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      }),
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      let errorMessage = `Failed to fetch polling units: ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.message || errorData.error || errorMessage;
      } catch (e) {
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    const data = await response.json();
    console.log('📥 API Response:', {
      success: data.success,
      pollingUnitsCount: data.pollingUnits?.length || data.data?.length || 0,
      total: data.pagination?.total || 0,
    });

    return {
      success: data.success || true,
      data: data.pollingUnits || data.data || [],
      pagination: data.pagination || { 
        page: page, 
        limit: filters.limit || 50, 
        total: data.pollingUnits?.length || data.data?.length || 0, 
        totalPages: 1 
      },
      stats: data.stats || {},
      filters: data.filters || {},
    };
  } catch (error: unknown) {
    console.error('❌ API Error in fetchPollingUnits:', error);
    const err = error as { name?: string; message?: string };
    if (err.name === 'AbortError') {
      throw new Error('Request timed out. The server is taking too long to respond. Please try again with fewer filters.');
    }
    if (String(err.message || '').includes('Failed to fetch') || String(err.message || '').includes('NetworkError')) {
      throw new Error('Network error. Please check your connection.');
    }
    throw error;
  }
};

export const fetchUnassignedPollingUnits = async (
  baseUrl: string,
  page: number = 1
): Promise<any> => {
  try {
    const token = apiClient.getAuthToken();
    if (!token) {
      throw new Error('No authentication token found');
    }

    const params = new URLSearchParams();
    params.append('page', page.toString());
    params.append('limit', '50');
    params.append('unassigned', 'true');

    const url = `${baseUrl}/admin/polling-units?${params.toString()}`;
    console.log('📤 API Request URL (unassigned):', url);

    const response = await fetch(url, {
      method: 'GET',
      headers: withTenantHeaders({
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || `Failed to fetch unassigned polling units: ${response.status}`);
    }

    const data = await response.json();
    console.log('📥 API Response (unassigned):', {
      success: data.success,
      pollingUnitsCount: data.pollingUnits?.length || 0,
      total: data.pagination?.total || 0,
    });

    return {
      data: data.pollingUnits || data.data || [],
      pagination: data.pagination || { 
        page: page, 
        limit: 50, 
        total: 0, 
        totalPages: 0 
      },
      filters: data.filters || {},
      success: data.success
    };
  } catch (error) {
    console.error('❌ API Error in fetchUnassignedPollingUnits:', error);
    throw error;
  }
};

export const createPollingUnit = async (API_BASE_URL: string, data: any) => {
  const token = apiClient.getAuthToken();
  const response = await fetch(`${API_BASE_URL}/admin/polling-units`, {
    method: 'POST',
    headers: withTenantHeaders({
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify(data)
  });
  return handleResponse(response);
};

export const updatePollingUnit = async (API_BASE_URL: string, id: string, data: any) => {
  const token = apiClient.getAuthToken();
  const response = await fetch(`${API_BASE_URL}/admin/polling-units/${id}`, {
    method: 'PUT',
    headers: withTenantHeaders({
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify(data)
  });
  return handleResponse(response);
};

export const deletePollingUnit = async (API_BASE_URL: string, id: string) => {
  const token = apiClient.getAuthToken();
  const response = await fetch(`${API_BASE_URL}/admin/polling-units/${id}`, {
    method: 'DELETE',
    headers: withTenantHeaders({ 'Authorization': `Bearer ${token}` })
  });
  return handleResponse(response);
};

export const bulkImportPollingUnits = async (API_BASE_URL: string, pollingUnits: any[]) => {
  const token = apiClient.getAuthToken();
  const response = await fetch(`${API_BASE_URL}/admin/polling-units/bulk-import`, {
    method: 'POST',
    headers: withTenantHeaders({
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify({ pollingUnits })
  });
  return handleResponse(response);
};

// ==================== USERS ====================

export const createUser = async (API_BASE_URL: string, userData: any) => {
  const token = apiClient.getAuthToken();
  const response = await fetch(`${API_BASE_URL}/admin/system/create-user`, {
    method: 'POST',
    headers: withTenantHeaders({
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify(userData)
  });
  return handleResponse(response);
};

export const updateUser = async (API_BASE_URL: string, id: string, userData: any) => {
  const token = apiClient.getAuthToken();
  const response = await fetch(`${API_BASE_URL}/admin/system/users/${id}`, {
    method: 'PUT',
    headers: withTenantHeaders({
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify(userData)
  });
  return handleResponse(response);
};

export const deleteUser = async (API_BASE_URL: string, id: string) => {
  const token = apiClient.getAuthToken();
  const response = await fetch(`${API_BASE_URL}/admin/system/users/${id}`, {
    method: 'DELETE',
    headers: withTenantHeaders({ 'Authorization': `Bearer ${token}` })
  });
  return handleResponse(response);
};

// ==================== AGENTS ====================

/**
 * Fetch all agents with stats
 */
export const fetchAgents = async (
  baseUrl: string,
  page: number = 1,
  filters: any = {}
): Promise<any> => {
  try {
    const token = apiClient.getAuthToken();
    if (!token) {
      throw new Error('No authentication token found');
    }

    const params = new URLSearchParams();
    params.append('page', page.toString());
    params.append('limit', (filters.limit || 50).toString());
    
    if (filters.search && filters.search.trim()) {
      params.append('search', filters.search.trim());
    }
    if (filters.status && filters.status !== 'all') {
      params.append('status', filters.status);
    }
    if (filters.zoneId && filters.zoneId !== 'all') {
      params.append('zoneId', filters.zoneId);
    }
    if (filters.wardId && filters.wardId !== 'all') {
      params.append('wardId', filters.wardId);
    }
    if (filters.hasIncidents && filters.hasIncidents !== 'all') {
      params.append('hasIncidents', filters.hasIncidents);
    }
    if (filters.hasResults && filters.hasResults !== 'all') {
      params.append('hasResults', filters.hasResults);
    }
    if (filters.sortBy && filters.sortBy !== 'name') {
      params.append('sortBy', filters.sortBy);
    }

    const url = `${baseUrl}/admin/system/agents?${params.toString()}`;
    console.log('📤 API Request URL (agents):', url);

    const response = await fetch(url, {
      method: 'GET',
      headers: withTenantHeaders({
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || `Failed to fetch agents: ${response.status}`);
    }

    const data = await response.json();
    console.log('📥 API Response (agents):', {
      success: data.success,
      agentsCount: data.agents?.length || 0,
      total: data.pagination?.total || 0,
      stats: data.stats,
    });

    return {
      success: data.success || true,
      data: data.agents || [],
      pagination: data.pagination || { 
        page: page, 
        limit: filters.limit || 50, 
        total: 0, 
        totalPages: 0 
      },
      stats: data.stats || {
        total: 0,
        active: 0,
        inactive: 0,
        pending: 0,
        withIncidents: 0,
        withResults: 0,
        online: 0,
        offline: 0,
        unassigned: 0,
      },
      filters: data.filters || {},
    };
  } catch (error) {
    console.error('❌ API Error in fetchAgents:', error);
    throw error;
  }
};

/**
 * Get agent by ID
 */
export const fetchAgentById = async (baseUrl: string, id: string): Promise<any> => {
  try {
    const token = apiClient.getAuthToken();
    if (!token) {
      throw new Error('No authentication token found');
    }

    const url = `${baseUrl}/admin/system/agents/${id}`;
    console.log('📤 API Request URL (agent by ID):', url);

    const response = await fetch(url, {
      method: 'GET',
      headers: withTenantHeaders({
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || `Failed to fetch agent: ${response.status}`);
    }

    const data = await response.json();
    return {
      success: data.success || true,
      data: data.data || data.agent || null,
    };
  } catch (error) {
    console.error('❌ API Error in fetchAgentById:', error);
    throw error;
  }
};

/**
 * Update agent
 */
export const updateAgent = async (baseUrl: string, id: string, agentData: any): Promise<any> => {
  try {
    const token = apiClient.getAuthToken();
    if (!token) {
      throw new Error('No authentication token found');
    }

    const url = `${baseUrl}/admin/system/agents/${id}`;
    console.log('📤 API Request URL (update agent):', url);

    const response = await fetch(url, {
      method: 'PATCH',
      headers: withTenantHeaders({
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      }),
      body: JSON.stringify(agentData),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || `Failed to update agent: ${response.status}`);
    }

    const data = await response.json();
    return {
      success: data.success || true,
      data: data.data || data.agent || null,
    };
  } catch (error) {
    console.error('❌ API Error in updateAgent:', error);
    throw error;
  }
};

/**
 * Delete agent
 */
export const deleteAgent = async (baseUrl: string, id: string): Promise<any> => {
  try {
    const token = apiClient.getAuthToken();
    if (!token) {
      throw new Error('No authentication token found');
    }

    const url = `${baseUrl}/admin/system/agents/${id}`;
    console.log('📤 API Request URL (delete agent):', url);

    const response = await fetch(url, {
      method: 'DELETE',
      headers: withTenantHeaders({
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || `Failed to delete agent: ${response.status}`);
    }

    const data = await response.json();
    return {
      success: data.success || true,
      message: data.message || 'Agent deleted successfully',
    };
  } catch (error) {
    console.error('❌ API Error in deleteAgent:', error);
    throw error;
  }
};

// ==================== PARTIES ====================

export interface PartyData {
  name: string;
  logoUrl?: string;
  slogan?: string;
  registrationNumber?: string;
}

export const fetchParties = async (API_BASE_URL: string) => {
  const token = apiClient.getAuthToken();
  const response = await fetch(`${API_BASE_URL}/parties`, {
    headers: withTenantHeaders({ 'Authorization': `Bearer ${token}` })
  });
  
  if (response.ok) {
    const data = await response.json();
    return data.parties || [];
  }
  return [];
};

export const createParty = async (API_BASE_URL: string, data: PartyData) => {
  const token = apiClient.getAuthToken();
  const response = await fetch(`${API_BASE_URL}/parties/add`, {
    method: 'POST',
    headers: withTenantHeaders({
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    }),
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || 'Failed to create party');
  }
  return response.json();
};

export const updateParty = async (API_BASE_URL: string, id: string, data: PartyData) => {
  const token = apiClient.getAuthToken();
  const response = await fetch(`${API_BASE_URL}/parties/${id}`, {
    method: 'PUT',
    headers: withTenantHeaders({
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    }),
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || 'Failed to update party');
  }
  return response.json();
};

export const deleteParty = async (API_BASE_URL: string, id: string) => {
  const token = apiClient.getAuthToken();
  const response = await fetch(`${API_BASE_URL}/parties/${id}`, {
    method: 'DELETE',
    headers: withTenantHeaders({ 'Authorization': `Bearer ${token}` })
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || 'Failed to delete party');
  }
  return response.json();
};

// ==================== SYSTEM STATS ====================

/**
 * Fetch system stats
 */
export const fetchSystemStats = async (API_BASE_URL: string) => {
  const token = apiClient.getAuthToken();
  const response = await fetch(`${API_BASE_URL}/admin/system/stats`, {
    headers: withTenantHeaders({ 'Authorization': `Bearer ${token}` }),
  });
  
  if (response.ok) {
    return await response.json();
  }
  return { stats: {} };
};

/**
 * Fetch polling unit statistics
 */
export const fetchPollingUnitStats = async (baseUrl: string): Promise<any> => {
  try {
    const token = apiClient.getAuthToken();
    if (!token) {
      throw new Error('No authentication token found');
    }

    const url = `${baseUrl}/admin/system/polling-units/stats`;
    console.log('📤 Fetching polling unit stats from:', url);

    const response = await fetch(url, {
      method: 'GET',
      headers: withTenantHeaders({
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || `Failed to fetch stats: ${response.status}`);
    }

    const data = await response.json();
    console.log('📥 Stats Response:', data);

    return {
      success: data.success || false,
      stats: data.stats || {
        total: 0,
        withAgents: 0,
        withoutAgents: 0,
        withResults: 0,
        withoutResults: 0,
        verifiedResults: 0,
        pendingResults: 0,
        rejectedResults: 0,
      },
      cached: data.cached || false
    };
  } catch (error: unknown) {
    console.error('❌ Error fetching polling unit stats:', error);
    return {
      success: false,
      stats: {
        total: 0,
        withAgents: 0,
        withoutAgents: 0,
        withResults: 0,
        withoutResults: 0,
        verifiedResults: 0,
        pendingResults: 0,
        rejectedResults: 0,
      },
      error: (error as any)?.message || 'Failed to fetch stats'
    };
  }
};

/**
 * Fetch complete polling unit stats including agents and results
 */
export const fetchCompletePollingUnitStats = async (baseUrl: string): Promise<{
  total: number;
  withAgents: number;
  withoutAgents: number;
  withResults: number;
  withoutResults: number;
  verifiedResults: number;
  pendingResults: number;
  rejectedResults: number;
}> => {
  try {
    const token = apiClient.getAuthToken();
    if (!token) {
      throw new Error('No authentication token found');
    }

    const [statsRes, agentsRes, resultsRes] = await Promise.all([
      fetch(`${baseUrl}/admin/system/polling-units/stats`, {
        headers: withTenantHeaders({ 'Authorization': `Bearer ${token}` })
      }),
      fetch(`${baseUrl}/admin/system/users?role=Polling Agent&limit=1`, {
        headers: withTenantHeaders({ 'Authorization': `Bearer ${token}` })
      }),
      fetch(`${baseUrl}/admin/system/election-results/stats`, {
        headers: withTenantHeaders({ 'Authorization': `Bearer ${token}` })
      }).catch(() => ({ ok: false }))
    ]);

    let total = 0;
    if (statsRes && 'ok' in statsRes && statsRes.ok && 'json' in statsRes) {
      const statsData = await (statsRes as Response).json();
      total = statsData.stats?.total || 0;
    }

    let withAgents = 0;
    if (agentsRes && 'ok' in agentsRes && agentsRes.ok && 'json' in agentsRes) {
      const agentsData = await (agentsRes as Response).json();
      withAgents = agentsData.users?.filter((u: any) => u.pollingUnitId).length || 0;
    }

    let verifiedResults = 0;
    let pendingResults = 0;
    let rejectedResults = 0;
    let withResults = 0;

    if (resultsRes && 'ok' in resultsRes && resultsRes.ok && 'json' in resultsRes) {
      const resultsData = await (resultsRes as Response).json();
      verifiedResults = resultsData.stats?.verified || 0;
      pendingResults = resultsData.stats?.pending || 0;
      rejectedResults = resultsData.stats?.rejected || 0;
      withResults = verifiedResults + pendingResults + rejectedResults;
    }

    return {
      total,
      withAgents,
      withoutAgents: total - withAgents,
      withResults,
      withoutResults: total - withResults,
      verifiedResults,
      pendingResults,
      rejectedResults,
    };
  } catch (error: unknown) {
    console.error('❌ Error fetching complete polling unit stats:', error);
    return {
      total: 0,
      withAgents: 0,
      withoutAgents: 0,
      withResults: 0,
      withoutResults: 0,
      verifiedResults: 0,
      pendingResults: 0,
      rejectedResults: 0,
    };
  }
};

// ==================== SYSTEM LOGS ====================

export const fetchSystemLogs = async (API_BASE_URL: string, page: number, filters: any) => {
  const token = apiClient.getAuthToken();
  let url = `${API_BASE_URL}/admin/system/logs?page=${page}&limit=20`;
  
  if (filters.action && filters.action !== 'all') {
    url += `&action=${filters.action}`;
  }
  if (filters.status && filters.status !== 'all') {
    url += `&status=${filters.status}`;
  }
  if (filters.startDate) {
    url += `&startDate=${filters.startDate}`;
  }
  if (filters.endDate) {
    url += `&endDate=${filters.endDate}`;
  }
  if (filters.search) {
    url += `&search=${filters.search}`;
  }
  
  const response = await fetch(url, {
    headers: withTenantHeaders({ 'Authorization': `Bearer ${token}` })
  });
  
  if (response.ok) {
    return await response.json();
  }
  return { data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 }, filters: { actions: [] } };
};

export const exportLogs = (logs: any[]) => {
  if (logs.length === 0) return;

  const headers = ['Action', 'User', 'Email', 'Target Type', 'Target Name', 'Details', 'Timestamp', 'Status'];
  const csvData = logs.map(log => [
    log.action,
    log.user?.name || log.userEmail || 'System',
    log.user?.email || log.userEmail || '',
    log.targetType || '',
    log.targetName || '',
    JSON.stringify(log.details || {}),
    new Date(log.createdAt).toLocaleString(),
    log.status
  ]);

  const csvContent = [
    headers.join(','),
    ...csvData.map(row => row.map(cell => `"${cell}"`).join(','))
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv' });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `system-logs-${new Date().toISOString().split('T')[0]}.csv`;
  a.click();
  window.URL.revokeObjectURL(url);
};

// ==================== EXPORTS ====================

