// lib/api/results.ts
import { apiClient } from './client';

export interface Result {
  id: string;
  pollingUnitId?: string;
  pollingUnitName: string;
  wardId?: string;
  wardName?: string;
  zoneId?: string;
  zoneName?: string;
  agentId?: string;
  agentName: string;
  status: 'Pending' | 'Verified' | 'Rejected';
  votes: Vote[];
  submittedAt: string;
  resultFileUrl?: string;
  reviewComment?: string;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  pollingUnitCode?: string | null;
  totalVotes?: number;
  imageSha256?: string | null;
  imageCapturedAt?: string | null;
  captureLatitude?: number | null;
  captureLongitude?: number | null;
  captureAccuracy?: number | null;
  captureLocationAt?: string | null;
  captureLocationVerified?: boolean | null;
  needsLocationReview?: boolean;
  reconciliations?: IrevReconciliation[];
}

export interface IrevReconciliation {
  id: string;
  verdict: 'Match' | 'Mismatch' | 'Needs review';
  differences: Array<{
    party: string;
    electMsVotes: number | null;
    irevVotes: number | null;
  }>;
  irevImageUrl?: string | null;
  irevImageSha256?: string | null;
  irevVotes?: Array<{ partyName: string; votes: number }> | null;
  notes?: string | null;
  comparedBy?: string | null;
  comparedAt: string;
}

export interface IrevMetadataField {
  key: string;
  label: string;
  group: 'upload' | 'election' | 'location' | 'document' | 'verification';
  value: string | number | boolean | null;
  source?: string | null;
  sourceField?: string | null;
  derived?: boolean;
  availability?: string;
  reason?: string | null;
}

export interface IrevNormalizedMetadata {
  schemaVersion?: number;
  source?: { key?: string | null; label?: string | null; manual?: boolean; verified?: boolean | null; retrievedAt?: string | null };
  election?: { electionName?: string | null; electionType?: string | null; electionYear?: string | null; electionDate?: string | null; resultFormType?: string | null; formSerialNumber?: string | null };
  location?: { state?: string | null; stateCode?: string | null; lga?: string | null; lgaCode?: string | null; ward?: string | null; wardCode?: string | null; pollingUnit?: string | null; pollingUnitCode?: string | null; sourcePollingUnitCode?: string | null };
  upload?: { uploadedAt?: string | null; uploadTimezone?: string | null; uploadDevice?: string | null; deviceModel?: string | null; operatingSystem?: string | null; browser?: string | null; uploader?: string | null; lastModifiedAt?: string | null };
  document?: { documentUrl?: string | null; originalDocumentUrl?: string | null; sourceImageUrl?: string | null; documentFormat?: string | null; documentSize?: number | null; documentHash?: string | null; documentStatus?: string | null; documentAvailability?: string | null; retrievedAt?: string | null; contentType?: string | null; inecPuId?: string | null; inecResultUid?: string | null };
  verification?: { transcriptionAvailable?: boolean; analysisAvailable?: boolean; analysisStatus?: string | null; analysisLegibility?: string | null; analysisModel?: string | null; sumCheckPassed?: boolean | null; totalsConsistent?: boolean | null; pollSummary?: unknown; validity?: unknown; transcriptionNotes?: unknown; humanVerificationStatus?: string | null; reconciliationStatus?: string | null; source?: string | null; metadataCompleteness?: { score: number; total: number; percentage: number; label: string } | null };
  fields?: IrevMetadataField[];
  fieldMap?: Record<string, IrevMetadataField>;
}

export interface IrevLookupResponse {
  success: boolean;
  source: string;
  sourceLabel?: string;
  manual?: boolean;
  verified?: boolean;
  puCode: string;
  office: string;
  year?: string;
  electionName?: string | null;
  sheetUrl?: string | null;
  originalSheetUrl?: string | null;
  sheetStatus?: string | null;
  sourceImage?: string | null;
  uploadedAt?: string | null;
  uploadDevice?: string | null;
  uploader?: string | null;
  retrievedAt?: string | null;
  document?: {
    url?: string | null;
    originalUrl?: string | null;
    format?: string | null;
    sizeBytes?: number | null;
    sha256?: string | null;
    status?: string | null;
    availability?: string | null;
    retrievedAt?: string | null;
    contentType?: string | null;
  } | null;
  metadata?: IrevNormalizedMetadata | null;
  diagnostics?: Array<{ source: string; message: string }>;
  analysis?: {
    status?: string | null;
    legibility?: string | null;
    model?: string | null;
    sum_check_passed?: boolean | null;
    totals_consistent?: boolean | null;
    validity_notes?: string | null;
    discrepancies?: unknown;
  } | null;
  irevVotes?: { partyName: string; votes: number; sourceParty?: string }[];
  sheets?: Array<{
    source: string;
    sourceLabel?: string;
    puCode?: string;
    electionType: string | null;
    year: string | null;
    electionName?: string | null;
    sheetUrl: string | null;
    originalSheetUrl?: string | null;
    sheetStatus: string | null;
    manual?: boolean;
    verified?: boolean;
    analysis?: unknown;
    uploadedAt?: string | null;
    uploadDevice?: string | null;
    uploader?: string | null;
    metadata?: IrevNormalizedMetadata | null;
  }>;
  form?: { election?: string; form_code?: string; serial_number?: string } | null;
  location?: {
    state?: { name?: string; code?: string };
    lga?: { name?: string; code?: string };
    registration_area?: { name?: string; code?: string };
    polling_unit?: { name?: string; code?: string };
  } | null;
  pollSummary?: Record<string, string | number | null | undefined> | null;
  validity?: unknown;
  transcriptionNotes?: unknown;
  transcription?: { pollSummary?: unknown; validity?: unknown; transcriptionNotes?: unknown } | null;
  error?: string;
  detail?: string;
}

export interface ReconcileWithIrevInput {
  irevImageUrl?: string;
  irevImageBase64?: string;
  irevVotes?: Array<{ partyName: string; votes: number }>;
  notes?: string;
  source?: string;
  electionName?: string;
  office?: string;
  year?: string;
  puCode?: string;
}

export interface Vote {
  partyId: string;
  partyName: string;
  partyLogo?: string;
  votes: number;
}

export interface ResultsResponse {
  success: boolean;
  results: Result[];
  error?: string;
  message?: string;
  pagination?: { total?: number; page?: number; limit?: number; totalPages?: number };
}

export interface ResultStats {
  total: number;
  pending: number;
  verified: number;
  rejected: number;
  totalVotes: number;
  parties: {
    partyId: string;
    partyName: string;
    votes: number;
    percentage: number;
  }[];
}

export const resultsApi = {
  /**
   * Get results based on user role
   */
  getResults: async (role?: string, wardId?: string, zoneId?: string): Promise<ResultsResponse> => {
    try {
      let url = '/admin/results';
      
      if (wardId) {
        url = `/admin/ward/${wardId}/results`;
      } else if (zoneId) {
        url = `/admin/zone/${zoneId}/results`;
      }
      
      console.log('📡 Fetching results from:', url);
      const response = await apiClient.get<any>(url);
      console.log('📡 Raw response:', response);
      
      let resultsData: Result[] = [];
      
      if (Array.isArray(response)) {
        resultsData = response;
      } else if (response && response.results && Array.isArray(response.results)) {
        resultsData = response.results;
      } else if (response && response.data && response.data.results && Array.isArray(response.data.results)) {
        resultsData = response.data.results;
      } else if (response && response.data && Array.isArray(response.data)) {
        resultsData = response.data;
      }
      
      return {
        success: true,
        results: resultsData,
        message: response?.message
      };
    } catch (error) {
      console.error('❌ Error fetching results:', error);
      throw error;
    }
  },

  /**
   * Get all results (for system admin and situation room)
   */
  getAllResults: async (): Promise<ResultsResponse> => {
    try {
      const response = await apiClient.get<any>('/admin/results');
      
      let resultsData: Result[] = [];
      
      if (Array.isArray(response)) {
        resultsData = response;
      } else if (response && response.results && Array.isArray(response.results)) {
        resultsData = response.results;
      } else if (response && response.data && response.data.results && Array.isArray(response.data.results)) {
        resultsData = response.data.results;
      } else if (response && response.data && Array.isArray(response.data)) {
        resultsData = response.data;
      }
      
      return {
        success: true,
        results: resultsData,
        message: response?.message
      };
    } catch (error) {
      console.error('❌ Error fetching all results:', error);
      throw error;
    }
  },

  /**
   * Get a single result by ID
   */
  getResultById: async (resultId: string): Promise<{ success: boolean; result: Result }> => {
    try {
      const response = await apiClient.get<any>(`/admin/results/${resultId}`);
      
      let result = null;
      if (response && response.result) {
        result = response.result;
      } else if (response && response.data && response.data.result) {
        result = response.data.result;
      } else if (response && response.data) {
        result = response.data;
      } else {
        result = response;
      }
      
      return {
        success: true,
        result: result
      };
    } catch (error) {
      console.error('❌ Error fetching result:', error);
      throw error;
    }
  },

  /**
   * Get pending results for a ward
   */
  getPendingResults: async (wardId: string): Promise<ResultsResponse> => {
    try {
      const response = await apiClient.get<any>(`/admin/ward/${wardId}/pending-results`);
      
      let resultsData: Result[] = [];
      if (Array.isArray(response)) {
        resultsData = response;
      } else if (response && response.results && Array.isArray(response.results)) {
        resultsData = response.results;
      } else if (response && response.data && Array.isArray(response.data)) {
        resultsData = response.data;
      }
      
      return {
        success: true,
        results: resultsData
      };
    } catch (error) {
      console.error('❌ Error fetching pending results:', error);
      throw error;
    }
  },

  /**
   * Get results by ward
   */
  getResultsByWard: async (wardId: string): Promise<ResultsResponse> => {
    try {
      const response = await apiClient.get<any>(`/admin/ward/${wardId}/results`);
      
      let resultsData: Result[] = [];
      if (Array.isArray(response)) {
        resultsData = response;
      } else if (response && response.results && Array.isArray(response.results)) {
        resultsData = response.results;
      } else if (response && response.data && Array.isArray(response.data)) {
        resultsData = response.data;
      }
      
      return {
        success: true,
        results: resultsData
      };
    } catch (error) {
      console.error('❌ Error fetching ward results:', error);
      throw error;
    }
  },

  /**
   * Get results by zone
   */
  getResultsByZone: async (zoneId: string, kind: string = 'zone', page?: number, limit?: number): Promise<ResultsResponse> => {
    try {
      const query = page && limit ? `?page=${page}&limit=${limit}` : '';
      const response = await apiClient.get<any>(`/admin/${kind}/${zoneId}/results${query}`);
      
      let resultsData: Result[] = [];
      if (Array.isArray(response)) {
        resultsData = response;
      } else if (response && response.results && Array.isArray(response.results)) {
        resultsData = response.results;
      } else if (response && response.data && Array.isArray(response.data)) {
        resultsData = response.data;
      }
      
      return {
        success: true,
        results: resultsData,
        pagination: response?.pagination
      };
    } catch (error) {
      console.error('❌ Error fetching zone results:', error);
      throw error;
    }
  },

  /**
   * Get result statistics
   */
  getResultStats: async (wardId?: string, zoneId?: string): Promise<{ success: boolean; stats: ResultStats }> => {
    try {
      let url = '/admin/results/stats';
      
      if (wardId) {
        url = `/admin/ward/${wardId}/results/stats`;
      } else if (zoneId) {
        url = `/admin/zone/${zoneId}/results/stats`;
      }
      
      const response = await apiClient.get<any>(url);
      
      let stats: ResultStats = response?.stats || response?.data || response;
      
      return {
        success: true,
        stats: stats
      };
    } catch (error) {
      console.error('❌ Error fetching result stats:', error);
      throw error;
    }
  },

  getIrevReconciliations: async (
    resultId: string
  ): Promise<{ success: boolean; reconciliations: IrevReconciliation[] }> => {
    const response = await apiClient.get<any>(
      `/admin/results/${resultId}/irev-reconciliations`
    );

    return {
      success: true,
      reconciliations: response?.reconciliations || response?.data?.reconciliations || [],
    };
  },

  lookupIrev: async (
    resultId: string,
    office?: string,
    year?: string,
    source?: string,
    sheetUrl?: string
  ): Promise<IrevLookupResponse> => {
    const params = new URLSearchParams();
    if (office) params.set('office', office);
    if (year) params.set('year', year);
    if (source) params.set('source', source);
    if (sheetUrl) params.set('sheetUrl', sheetUrl);
    const q = params.toString();
    const response = await apiClient.get<any>(`/admin/results/${resultId}/irev-lookup${q ? `?${q}` : ''}`);
    return (response?.data || response) as IrevLookupResponse;
  },

  reconcileWithIrev: async (
    resultId: string,
    input: ReconcileWithIrevInput
  ): Promise<{
    success: boolean;
    reconciliation: IrevReconciliation;
    result: Result;
  }> => {
    const response = await apiClient.post<any>(
      `/admin/results/${resultId}/irev-reconciliation`,
      input
    );

    return {
      success: true,
      reconciliation: response?.reconciliation || response?.data?.reconciliation,
      result: response?.result || response?.data?.result,
    };
  },

  /**
   * Approve a result
   */
  approveResult: async (
    resultId: string,
    comment: string
  ): Promise<{ success: boolean; message: string; result: Result }> => {
    try {
      const response = await apiClient.post<any>(`/admin/results/${resultId}/approve`, {
        comment
      });
      
      let result = null;
      if (response && response.result) {
        result = response.result;
      } else if (response && response.data && response.data.result) {
        result = response.data.result;
      } else if (response && response.data) {
        result = response.data;
      }
      
      return {
        success: true,
        message: response?.message || 'Result approved successfully',
        result: result
      };
    } catch (error) {
      console.error('❌ Error approving result:', error);
      throw error;
    }
  },

  /**
   * Reject a result
   */
  rejectResult: async (
    resultId: string,
    comment: string
  ): Promise<{ success: boolean; message: string; result: Result }> => {
    try {
      const response = await apiClient.post<any>(`/admin/results/${resultId}/reject`, {
        comment
      });
      
      let result = null;
      if (response && response.result) {
        result = response.result;
      } else if (response && response.data && response.data.result) {
        result = response.data.result;
      } else if (response && response.data) {
        result = response.data;
      }
      
      return {
        success: true,
        message: response?.message || 'Result rejected successfully',
        result: result
      };
    } catch (error) {
      console.error('❌ Error rejecting result:', error);
      throw error;
    }
  },

  /**
   * Get vote summary for a zone
   */
  getVoteSummary: async (zoneId: string): Promise<{
    success: boolean;
    summary: Array<{
      party: string;
      partyId: string;
      partyLogo?: string;
      votes: number;
      percentage: number;
      color: string;
    }>;
    totalVotes: number;
    timestamp: string;
  }> => {
    try {
      const response = await apiClient.get<any>(`/admin/zone/${zoneId}/vote-summary`);
      
      return {
        success: true,
        summary: response?.summary || response?.data?.summary || [],
        totalVotes: response?.totalVotes || response?.data?.totalVotes || 0,
        timestamp: response?.timestamp || new Date().toISOString()
      };
    } catch (error) {
      console.error('❌ Error fetching vote summary:', error);
      throw error;
    }
  }
};

// Export a hook for easy use
export const useResultsApi = () => {
  return {
    getResults: resultsApi.getResults,
    getAllResults: resultsApi.getAllResults,
    getResultById: resultsApi.getResultById,
    getIrevReconciliations: resultsApi.getIrevReconciliations,
    lookupIrev: resultsApi.lookupIrev,
    reconcileWithIrev: resultsApi.reconcileWithIrev,
    getPendingResults: resultsApi.getPendingResults,
    getResultsByWard: resultsApi.getResultsByWard,
    getResultsByZone: resultsApi.getResultsByZone,
    getResultStats: resultsApi.getResultStats,
    approveResult: resultsApi.approveResult,
    rejectResult: resultsApi.rejectResult,
    getVoteSummary: resultsApi.getVoteSummary,
  };
};