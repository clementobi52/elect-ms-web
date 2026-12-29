// components/admin/system-admin/tabs/LogsTab.tsx

import React, { useState, useEffect } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { RefreshCw, Download, Filter, CheckCircle, XCircle, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';

interface Log {
  id: string;
  action: string;
  user?: { name: string; email: string };
  userEmail?: string;
  targetType?: string;
  targetName?: string;
  details?: any;
  status: 'success' | 'failed';
  createdAt: string;
}

interface LogFilters {
  action: string;
  status: string;
  startDate: string;
  endDate: string;
  search: string;
}

interface LogsTabProps {
  logs: Log[];
  loading: boolean;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  filters: LogFilters;
  availableActions: string[];
  onFilterChange: (filters: LogFilters) => void;
  onFetchLogs: (page: number) => void;
  onResetFilters: () => void;
  onExportLogs: () => void;
}

export const LogsTab: React.FC<LogsTabProps> = ({
  logs,
  loading,
  pagination,
  filters,
  availableActions,
  onFilterChange,
  onFetchLogs,
  onResetFilters,
  onExportLogs,
}) => {
  const [selectedLogDetails, setSelectedLogDetails] = useState<any>(null);
  const [localFilters, setLocalFilters] = useState<LogFilters>(filters);

  // ✅ FETCH LOGS ON INITIAL MOUNT
  useEffect(() => {
    onFetchLogs(1);
  }, []); // Empty dependency array - runs once on mount

  const handleFilterChange = (key: keyof LogFilters, value: string) => {
    const newFilters = { ...filters, [key]: value };
    setLocalFilters(newFilters);
    onFilterChange(newFilters);
  };

  const handleApplyFilters = () => {
    onFetchLogs(1);
  };

  const handleResetFilters = () => {
    const resetFilters = {
      action: '',
      status: '',
      startDate: '',
      endDate: '',
      search: '',
    };
    setLocalFilters(resetFilters);
    onResetFilters();
    onFetchLogs(1);
  };

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <CardTitle>System Logs</CardTitle>
              <CardDescription>View all system activity logs</CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" className="w-full sm:w-auto" onClick={handleResetFilters}>
                <RefreshCw className="h-4 w-4 mr-2" />
                Reset Filters
              </Button>
              <Button variant="outline" size="sm" className="w-full sm:w-auto" onClick={onExportLogs}>
                <Download className="h-4 w-4 mr-2" />
                Export Logs
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {/* Filters */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
            <Input
              placeholder="Search logs..."
              value={filters.search}
              onChange={(e) => handleFilterChange('search', e.target.value)}
              className="w-full"
            />
            <Select value={filters.action} onValueChange={(value) => handleFilterChange('action', value)}>
              <SelectTrigger>
                <SelectValue placeholder="Filter by action" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Actions</SelectItem>
                {availableActions.map((action) => (
                  <SelectItem key={action} value={action}>
                    {action.replace(/_/g, ' ')}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filters.status} onValueChange={(value) => handleFilterChange('status', value)}>
              <SelectTrigger>
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="success">Success</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={handleApplyFilters}>
              <Filter className="h-4 w-4 mr-2" />
              Apply Filters
            </Button>
          </div>

          {/* Date Range Filter */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div className="space-y-2">
              <Label>Start Date</Label>
              <Input
                type="date"
                value={filters.startDate}
                onChange={(e) => handleFilterChange('startDate', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>End Date</Label>
              <Input
                type="date"
                value={filters.endDate}
                onChange={(e) => handleFilterChange('endDate', e.target.value)}
              />
            </div>
          </div>

          {/* Logs Table */}
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Action</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>Details</TableHead>
                  <TableHead>Timestamp</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8">
                      <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
                    </TableCell>
                  </TableRow>
                ) : logs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      No logs found
                    </TableCell>
                  </TableRow>
                ) : (
                  logs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell data-label="Action">
                        <div className="font-medium whitespace-normal break-words">{log.action.replace(/_/g, ' ')}</div>
                        {log.details && Object.keys(log.details).length > 0 && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-11 px-3 text-xs md:h-6 md:px-2"
                            onClick={() => setSelectedLogDetails(log.details)}
                          >
                            View Details
                          </Button>
                        )}
                      </TableCell>
                      <TableCell data-label="User">
                        {log.user ? (
                          <div>
                            <p className="text-sm font-medium whitespace-normal break-words">{log.user.name}</p>
                            <p className="text-xs text-muted-foreground whitespace-normal break-words">{log.user.email}</p>
                          </div>
                        ) : log.userEmail ? (
                          <span className="text-sm whitespace-normal break-words">{log.userEmail}</span>
                        ) : (
                          <span className="text-sm text-muted-foreground">System</span>
                        )}
                      </TableCell>
                      <TableCell data-label="Target">
                        {log.targetName ? (
                          <div>
                            <p className="text-sm whitespace-normal break-words">{log.targetName}</p>
                            <p className="text-xs text-muted-foreground whitespace-normal break-words">{log.targetType}</p>
                          </div>
                        ) : (
                          <span className="text-sm text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell data-label="Details">
                        {log.details ? (
                          <pre className="text-xs max-w-full overflow-hidden whitespace-pre-wrap break-words bg-muted p-2 rounded">
                            {JSON.stringify(log.details, null, 2).substring(0, 100)}
                            {JSON.stringify(log.details).length > 100 ? '...' : ''}
                          </pre>
                        ) : (
                          <span className="text-sm text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell data-label="Timestamp" className="text-muted-foreground">
                        {new Date(log.createdAt).toLocaleString()}
                      </TableCell>
                      <TableCell data-label="Status">
                        {log.status === 'success' ? (
                          <Badge className="bg-green-100 text-green-800">
                            <CheckCircle className="h-3 w-3 mr-1" />
                            Success
                          </Badge>
                        ) : (
                          <Badge className="bg-red-100 text-red-800">
                            <XCircle className="h-3 w-3 mr-1" />
                            Failed
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:space-x-2">
              <div className="text-sm text-muted-foreground">
                Showing {(pagination.page - 1) * pagination.limit + 1} to{' '}
                {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total} logs
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Previous page"
                  className="h-11 w-11 md:h-9 md:w-9"
                  onClick={() => onFetchLogs(pagination.page - 1)}
                  disabled={pagination.page === 1}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-sm">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Next page"
                  className="h-11 w-11 md:h-9 md:w-9"
                  onClick={() => onFetchLogs(pagination.page + 1)}
                  disabled={pagination.page === pagination.totalPages}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Log Details Dialog */}
      <Dialog open={!!selectedLogDetails} onOpenChange={() => setSelectedLogDetails(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Log Details</DialogTitle>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto">
            <pre className="text-sm bg-muted p-4 rounded-lg">
              {JSON.stringify(selectedLogDetails, null, 2)}
            </pre>
          </div>
          <DialogFooter>
            <Button onClick={() => setSelectedLogDetails(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};