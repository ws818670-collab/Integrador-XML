export type ThemePreference = 'light' | 'dark' | 'system';
export type DensityPreference = 'comfortable' | 'compact';
export type LogsViewMode = 'executive' | 'technical';
export type LogsStatusFilter = 'all' | 'success' | 'failed' | 'processing' | 'pending';
export type LogsModeloFilter = 'all' | '55' | '57';

export interface LogsPreferences {
  statusFilter: LogsStatusFilter;
  modeloFilter: LogsModeloFilter;
  viewMode: LogsViewMode;
}

export interface UserPreferences {
  theme: ThemePreference;
  density: DensityPreference;
  logsDefaults: LogsPreferences;
}
