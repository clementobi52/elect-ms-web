// lib/api/pollingUnits.ts
import { apiClient } from './client';
import { withTenantHeaders } from '@/lib/tenant';
import { API_BASE_URL } from '@/lib/config';

export interface PollingUnit {
  id: string;
  name: string;
  code: string;
  registeredVoters: number;
  wardId?: string;
  wardName?: string;
  zoneId?: string;
  zoneName?: string;
  agentId?: string;
  agentName?: string;
  agentStatus: 'Online' | 'Offline' | 'Unassigned';
  resultStatus: 'Submitted' | 'Pending' | 'Not Submitted' | 'Verified' | 'Rejected';
  location?: {
    latitude: number;
    longitude: number;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface PollingUnitOption {
  id: string;
  name: string;
}

export interface PollingUnitsResponse {
  success: boolean;
  pollingUnits: PollingUnit[];
  error?: string;
  message?: string;
}

export interface PollingUnitStats {
  total: number;
  withAgents: number;
  withoutAgents: number;
  withResults: number;
  withoutResults: number;
  verifiedResults: number;
  pendingResults: number;
  rejectedResults: number;
}

// ============================================
// SEARCH FUNCTIONS FOR SEARCHABLE SELECT
// ============================================

// lib/api/pollingUnits.ts - Updated search functions

/**
 * Search polling units with server-side filtering.
 *
 * `scope` optionally narrows the results, for the zone -> ward -> polling unit
 * cascade: `{ wardId }` restricts to a ward's units, `{ zoneId }` to a zone's.
 * The backend's getAllPollingUnits accepts both, so the same endpoint serves
 * the walk-anywhere search and the filtered walk-down.
 */
export const searchPollingUnits = async (
  search: string,
  scope?: { wardId?: string; zoneId?: string; limit?: number }
): Promise<PollingUnitOption[]> => {
  try {
    const token = apiClient.getAuthToken();
    if (!token) {
      console.warn('No auth token found');
      return [];
    }

    const params = new URLSearchParams();
    params.append('limit', String(scope?.limit || 50));
    if (search && search.length >= 2) {
      params.append('search', search);
    }
    if (scope?.wardId) {
      params.append('wardId', scope.wardId);
    }
    if (scope?.zoneId) {
      params.append('zoneId', scope.zoneId);
    }
    
    // Use the correct endpoint - matches your routes
    const url = `${API_BASE_URL}/admin/system/polling-units?${params.toString()}`;
    console.log('📤 Searching polling units:', url);
    
    const response = await fetch(url, {
      headers: withTenantHeaders({
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ API Error Response:', errorText);
      throw new Error(`HTTP error ${response.status}: ${errorText}`);
    }

    const data = await response.json();
    console.log('📥 Search response:', data);
    
    // Extract polling units from response - handle different response formats
    let units = [];
    if (data.pollingUnits && Array.isArray(data.pollingUnits)) {
      units = data.pollingUnits;
    } else if (data.data && Array.isArray(data.data)) {
      units = data.data;
    } else if (Array.isArray(data)) {
      units = data;
    }
    
    return units.map((unit: any) => ({
      id: unit.id,
      name: unit.name || unit.pollingUnitName || 'Unknown',
    }));
  } catch (error) {
    console.error('❌ Error searching polling units:', error);
    return [];
  }
};


/**
 * Search wards with server-side filtering.
 *
 * `scope.zoneId`/`scope.lgaId` narrow the results, so the Role & Assignment
 * cascade (zone -> LGA -> ward) hits the same endpoint as the walk-anywhere
 * search.
 */
export const searchWards = async (
  search: string,
  scope?: { zoneId?: string; lgaId?: string; limit?: number }
): Promise<PollingUnitOption[]> => {
  try {
    const token = apiClient.getAuthToken();
    if (!token) {
      console.warn('No auth token found');
      return [];
    }

    const params = new URLSearchParams();
    params.append('limit', String(scope?.limit || 50));
    if (search && search.length >= 2) {
      params.append('search', search);
    }
    if (scope?.zoneId) {
      params.append('zoneId', scope.zoneId);
    }
    if (scope?.lgaId) {
      params.append('lgaId', scope.lgaId);
    }
    
    const url = `${API_BASE_URL}/admin/system/wards?${params.toString()}`;
    console.log('📤 Searching wards:', url);
    
    const response = await fetch(url, {
      headers: withTenantHeaders({
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      })
    });

    if (!response.ok) {
      console.error('❌ Wards API Error:', response.status);
      return [];
    }

    const data = await response.json();
    console.log('📥 Search wards response:', data);
    
    let items = [];
    if (data.data && Array.isArray(data.data)) {
      items = data.data;
    } else if (data.wards && Array.isArray(data.wards)) {
      items = data.wards;
    } else if (Array.isArray(data)) {
      items = data;
    }
    
    return items.map((item: any) => ({
      id: item.id,
      name: item.name,
    }));
  } catch (error) {
    console.error('❌ Error searching wards:', error);
    return [];
  }
};
/**
 * Search zones with server-side filtering
 */
export const searchZones = async (search: string): Promise<PollingUnitOption[]> => {
  try {
    const token = apiClient.getAuthToken();
    if (!token) {
      console.warn('No auth token found');
      return [];
    }

    const params = new URLSearchParams();
    params.append('limit', '50');
    if (search && search.length >= 2) {
      params.append('search', search);
    }
    
    const url = `${API_BASE_URL}/admin/system/zones?${params.toString()}`;
    console.log('📤 Searching zones:', url);
    
    const response = await fetch(url, {
      headers: withTenantHeaders({
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ API Error Response:', errorText);
      throw new Error(`HTTP error ${response.status}: ${errorText}`);
    }

    const data = await response.json();
    console.log('📥 Search zones response:', data);
    
    let items = [];
    if (data.data && Array.isArray(data.data)) {
      items = data.data;
    } else if (data.zones && Array.isArray(data.zones)) {
      items = data.zones;
    } else if (Array.isArray(data)) {
      items = data;
    }
    
    return items.map((item: any) => ({
      id: item.id,
      name: item.name,
    }));
  } catch (error) {
    console.error('❌ Error searching zones:', error);
    return [];
  }
};
/**
 * Search states (server-side filtering helper).
 *
 * States/lgas are the top of the new admin hierarchy. The endpoints return the
 * full list (bounded by `limit`); we filter client-side by `search` so the
 * picker behaves like the other SearchableSelectServer sources.
 */
export const searchStates = async (search: string): Promise<PollingUnitOption[]> => {
  try {
    const token = apiClient.getAuthToken();
    if (!token) return [];

    const response = await fetch(`${API_BASE_URL}/admin/states?limit=1000`, {
      headers: withTenantHeaders({
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      })
    });

    if (!response.ok) {
      console.error('❌ States API Error:', response.status);
      return [];
    }

    const data = await response.json();
    const items = data.data || data.states || (Array.isArray(data) ? data : []);
    const term = search?.trim().toLowerCase();

    return items
      .filter((item: any) => !term || (item.name || '').toLowerCase().includes(term))
      .map((item: any) => ({ id: item.id, name: item.name }));
  } catch (error) {
    console.error('❌ Error searching states:', error);
    return [];
  }
};

/**
 * Search LGAs with server-side state filtering.
 */
export const searchLgas = async (
  search: string,
  scope?: { stateId?: string; limit?: number }
): Promise<PollingUnitOption[]> => {
  try {
    const token = apiClient.getAuthToken();
    if (!token) return [];

    const params = new URLSearchParams();
    params.append('limit', String(scope?.limit || 1000));
    if (scope?.stateId) {
      params.append('stateId', scope.stateId);
    }

    const response = await fetch(`${API_BASE_URL}/admin/lgas?${params.toString()}`, {
      headers: withTenantHeaders({
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      })
    });

    if (!response.ok) {
      console.error('❌ LGAs API Error:', response.status);
      return [];
    }

    const data = await response.json();
    const items = data.data || data.lgas || (Array.isArray(data) ? data : []);
    const term = search?.trim().toLowerCase();

    return items
      .filter((item: any) => !term || (item.name || '').toLowerCase().includes(term))
      .map((item: any) => ({ id: item.id, name: item.name }));
  } catch (error) {
    console.error('❌ Error searching LGAs:', error);
    return [];
  }
};

// ============================================
// ORIGINAL API FUNCTIONS
// ============================================

export const pollingUnitsApi = {
  /**
   * Get polling units based on user role
   */
  getPollingUnits: async (role?: string, wardId?: string, zoneId?: string): Promise<PollingUnitsResponse> => {
    try {
      let url = '/admin/polling-units';
      
      if (wardId) {
        url = `/admin/ward/${wardId}/polling-units`;
      } else if (zoneId) {
        url = `/admin/zone/${zoneId}/polling-units`;
      }
      
      console.log('📡 Fetching polling units from:', url);
      const response = await apiClient.get<any>(url);
      console.log('📡 Raw response:', response);
      
      let pollingUnitsData: PollingUnit[] = [];
      
      if (Array.isArray(response)) {
        pollingUnitsData = response;
      } else if (response && response.pollingUnits && Array.isArray(response.pollingUnits)) {
        pollingUnitsData = response.pollingUnits;
      } else if (response && response.data && response.data.pollingUnits && Array.isArray(response.data.pollingUnits)) {
        pollingUnitsData = response.data.pollingUnits;
      } else if (response && response.data && Array.isArray(response.data)) {
        pollingUnitsData = response.data;
      }
      
      return {
        success: true,
        pollingUnits: pollingUnitsData,
        message: response?.message
      };
    } catch (error) {
      console.error('❌ Error fetching polling units:', error);
      throw error;
    }
  },

  /**
   * Get all polling units (for system admin and situation room)
   */
  getAllPollingUnits: async (): Promise<PollingUnitsResponse> => {
    try {
      const response = await apiClient.get<any>('/admin/polling-units');
      
      let pollingUnitsData: PollingUnit[] = [];
      
      if (Array.isArray(response)) {
        pollingUnitsData = response;
      } else if (response && response.pollingUnits && Array.isArray(response.pollingUnits)) {
        pollingUnitsData = response.pollingUnits;
      } else if (response && response.data && response.data.pollingUnits && Array.isArray(response.data.pollingUnits)) {
        pollingUnitsData = response.data.pollingUnits;
      } else if (response && response.data && Array.isArray(response.data)) {
        pollingUnitsData = response.data;
      }
      
      return {
        success: true,
        pollingUnits: pollingUnitsData,
        message: response?.message
      };
    } catch (error) {
      console.error('❌ Error fetching all polling units:', error);
      throw error;
    }
  },

  /**
   * Get a single polling unit by ID with full details
   */
  getPollingUnitById: async (pollingUnitId: string): Promise<{ success: boolean; pollingUnit: PollingUnit }> => {
    try {
      const response = await apiClient.get<any>(`/admin/polling-units/${pollingUnitId}`);
      
      let pollingUnit = null;
      if (response && response.pollingUnit) {
        pollingUnit = response.pollingUnit;
      } else if (response && response.data && response.data.pollingUnit) {
        pollingUnit = response.data.pollingUnit;
      } else if (response && response.data) {
        pollingUnit = response.data;
      } else {
        pollingUnit = response;
      }
      
      return {
        success: true,
        pollingUnit: pollingUnit
      };
    } catch (error) {
      console.error('❌ Error fetching polling unit:', error);
      throw error;
    }
  },

  /**
   * Get polling units by ward
   */
  getPollingUnitsByWard: async (wardId: string): Promise<PollingUnitsResponse> => {
    try {
      const response = await apiClient.get<any>(`/admin/ward/${wardId}/polling-units`);
      
      let pollingUnitsData: PollingUnit[] = [];
      if (Array.isArray(response)) {
        pollingUnitsData = response;
      } else if (response && response.pollingUnits && Array.isArray(response.pollingUnits)) {
        pollingUnitsData = response.pollingUnits;
      } else if (response && response.data && Array.isArray(response.data)) {
        pollingUnitsData = response.data;
      }
      
      return {
        success: true,
        pollingUnits: pollingUnitsData
      };
    } catch (error) {
      console.error('❌ Error fetching ward polling units:', error);
      throw error;
    }
  },

  /**
   * Get polling units by zone
   */
  getPollingUnitsByZone: async (zoneId: string): Promise<PollingUnitsResponse> => {
    try {
      const response = await apiClient.get<any>(`/admin/zone/${zoneId}/polling-units`);
      
      let pollingUnitsData: PollingUnit[] = [];
      if (Array.isArray(response)) {
        pollingUnitsData = response;
      } else if (response && response.pollingUnits && Array.isArray(response.pollingUnits)) {
        pollingUnitsData = response.pollingUnits;
      } else if (response && response.data && Array.isArray(response.data)) {
        pollingUnitsData = response.data;
      }
      
      return {
        success: true,
        pollingUnits: pollingUnitsData
      };
    } catch (error) {
      console.error('❌ Error fetching zone polling units:', error);
      throw error;
    }
  },

  /**
   * Get polling unit statistics
   */
  getPollingUnitStats: async (wardId?: string, zoneId?: string): Promise<{ success: boolean; stats: PollingUnitStats }> => {
    try {
      let url = '/admin/polling-units/stats';
      
      if (wardId) {
        url = `/admin/ward/${wardId}/polling-units/stats`;
      } else if (zoneId) {
        url = `/admin/zone/${zoneId}/polling-units/stats`;
      }
      
      const response = await apiClient.get<any>(url);
      
      let stats: PollingUnitStats = response?.stats || response?.data || response;
      
      return {
        success: true,
        stats: stats
      };
    } catch (error) {
      console.error('❌ Error fetching polling unit stats:', error);
      throw error;
    }
  },

  /**
   * Create a new polling unit
   */
  createPollingUnit: async (data: {
    name: string;
    code?: string;
    wardId: string;
    registeredVoters?: number;
    latitude?: number;
    longitude?: number;
    address?: string;
  }): Promise<{ success: boolean; message: string; pollingUnit: PollingUnit }> => {
    try {
      const response = await apiClient.post<any>('/admin/polling-units', data);
      
      let pollingUnit = null;
      if (response && response.pollingUnit) {
        pollingUnit = response.pollingUnit;
      } else if (response && response.data && response.data.pollingUnit) {
        pollingUnit = response.data.pollingUnit;
      } else if (response && response.data) {
        pollingUnit = response.data;
      }
      
      return {
        success: true,
        message: response?.message || 'Polling unit created successfully',
        pollingUnit: pollingUnit
      };
    } catch (error) {
      console.error('❌ Error creating polling unit:', error);
      throw error;
    }
  },

  /**
   * Update a polling unit
   */
  updatePollingUnit: async (
    pollingUnitId: string,
    data: {
      name?: string;
      code?: string;
      wardId?: string;
      registeredVoters?: number;
      latitude?: number;
      longitude?: number;
      address?: string;
    }
  ): Promise<{ success: boolean; message: string; pollingUnit: PollingUnit }> => {
    try {
      const response: any = await apiClient.put<any>(`/admin/polling-units/${pollingUnitId}`, data);
      
      let pollingUnit = null;
      if (response && response.pollingUnit) {
        pollingUnit = response.pollingUnit;
      } else if (response && response.data && response.data.pollingUnit) {
        pollingUnit = response.data.pollingUnit;
      } else if (response && response.data) {
        pollingUnit = response.data;
      }
      
      return {
        success: true,
        message: response?.message || 'Polling unit updated successfully',
        pollingUnit: pollingUnit
      };
    } catch (error) {
      console.error('❌ Error updating polling unit:', error);
      throw error;
    }
  },

  /**
   * Delete a polling unit (system admin only)
   */
  deletePollingUnit: async (pollingUnitId: string): Promise<{ success: boolean; message: string }> => {
    try {
      const response = await apiClient.delete<any>(`/admin/polling-units/${pollingUnitId}`);
      
      return {
        success: true,
        message: response?.message || 'Polling unit deleted successfully'
      };
    } catch (error) {
      console.error('❌ Error deleting polling unit:', error);
      throw error;
    }
  },

  /**
   * Assign agent to polling unit
   */
  assignAgent: async (
    pollingUnitId: string,
    agentId: string
  ): Promise<{ success: boolean; message: string; pollingUnit: PollingUnit }> => {
    try {
      const response = await apiClient.patch<any>(`/admin/polling-units/${pollingUnitId}/assign-agent`, {
        agentId
      });
      
      let pollingUnit = null;
      if (response && response.pollingUnit) {
        pollingUnit = response.pollingUnit;
      } else if (response && response.data && response.data.pollingUnit) {
        pollingUnit = response.data.pollingUnit;
      } else if (response && response.data) {
        pollingUnit = response.data;
      }
      
      return {
        success: true,
        message: response?.message || 'Agent assigned successfully',
        pollingUnit: pollingUnit
      };
    } catch (error) {
      console.error('❌ Error assigning agent:', error);
      throw error;
    }
  },

  /**
   * Get polling units with pagination
   */
  getPollingUnitsPaginated: async (
    page: number = 1,
    limit: number = 20,
    filters?: {
      wardId?: string;
      zoneId?: string;
      hasAgent?: boolean;
      hasResults?: boolean;
      search?: string;
    }
  ): Promise<{
    success: boolean;
    pollingUnits: PollingUnit[];
    pagination: {
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    };
  }> => {
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: limit.toString(),
        ...(filters?.wardId && { wardId: filters.wardId }),
        ...(filters?.zoneId && { zoneId: filters.zoneId }),
        ...(filters?.hasAgent !== undefined && { hasAgent: filters.hasAgent.toString() }),
        ...(filters?.hasResults !== undefined && { hasResults: filters.hasResults.toString() }),
        ...(filters?.search && { search: filters.search })
      });

      const response = await apiClient.get<any>(`/admin/polling-units/paginated?${params.toString()}`);
      
      let pollingUnitsData: PollingUnit[] = [];
      let pagination = { total: 0, page: 1, limit: 20, totalPages: 0 };
      
      if (response && response.pollingUnits && Array.isArray(response.pollingUnits)) {
        pollingUnitsData = response.pollingUnits;
        pagination = response.pagination || pagination;
      } else if (response && response.data && response.data.pollingUnits && Array.isArray(response.data.pollingUnits)) {
        pollingUnitsData = response.data.pollingUnits;
        pagination = response.data.pagination || pagination;
      } else if (Array.isArray(response)) {
        pollingUnitsData = response;
        pagination = { total: response.length, page: 1, limit: response.length, totalPages: 1 };
      }
      
      return {
        success: true,
        pollingUnits: pollingUnitsData,
        pagination: pagination
      };
    } catch (error) {
      console.error('❌ Error fetching paginated polling units:', error);
      throw error;
    }
  }
};

// Export a hook for easy use
export const usePollingUnitsApi = () => {
  return {
    getPollingUnits: pollingUnitsApi.getPollingUnits,
    getAllPollingUnits: pollingUnitsApi.getAllPollingUnits,
    getPollingUnitById: pollingUnitsApi.getPollingUnitById,
    getPollingUnitsByWard: pollingUnitsApi.getPollingUnitsByWard,
    getPollingUnitsByZone: pollingUnitsApi.getPollingUnitsByZone,
    getPollingUnitStats: pollingUnitsApi.getPollingUnitStats,
    createPollingUnit: pollingUnitsApi.createPollingUnit,
    updatePollingUnit: pollingUnitsApi.updatePollingUnit,
    deletePollingUnit: pollingUnitsApi.deletePollingUnit,
    assignAgent: pollingUnitsApi.assignAgent,
    getPollingUnitsPaginated: pollingUnitsApi.getPollingUnitsPaginated,
    searchPollingUnits,
    searchWards,
    searchZones,
    searchStates,
    searchLgas,
  };
};